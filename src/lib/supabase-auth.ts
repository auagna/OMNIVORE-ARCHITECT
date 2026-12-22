import type { SupabaseClient, User as SupabaseUser } from "@supabase/supabase-js";

import { PASSWORD_MIN_LENGTH } from "./auth/password-policy";
import { PasswordChangeError } from "./auth/types";
import type {
  AuthSeasonOption,
  PasswordAuthSessionRepository,
  PasswordChangeInput,
  PasswordSignInInput,
  PasswordSignUpInput,
  PasswordSignUpResult,
} from "./auth/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireText(value: string, field: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${field} is required.`);
  return normalized;
}

function normalizeSeasonIds(seasonIds: string[]): string[] {
  const normalized = [...new Set(seasonIds.map((id) => id.trim()).filter(Boolean))];
  if (normalized.length === 0) throw new Error("At least one season is required.");
  if (normalized.length > 32) throw new Error("At most 32 seasons can be selected.");
  if (normalized.some((id) => !UUID_PATTERN.test(id))) {
    throw new Error("Every season id must be a valid UUID.");
  }
  return normalized;
}

function isMissingSession(error: { name?: string } | null): boolean {
  return error?.name === "AuthSessionMissingError";
}

function passwordChangeError(reason: unknown): PasswordChangeError {
  if (reason instanceof PasswordChangeError) return reason;
  if (reason && typeof reason === "object") {
    if ("status" in reason && reason.status === 429) return new PasswordChangeError("RATE_LIMITED");
    switch ("code" in reason ? reason.code : undefined) {
      case "invalid_credentials":
      case "current_password_mismatch":
      case "current_password_required":
        return new PasswordChangeError("INVALID_CURRENT_PASSWORD");
      case "session_expired":
      case "session_not_found":
      case "bad_jwt":
      case "reauthentication_needed":
        return new PasswordChangeError("SESSION_CHANGED");
      case "weak_password": return new PasswordChangeError("WEAK_PASSWORD");
      case "same_password": return new PasswordChangeError("SAME_PASSWORD");
      case "over_request_rate_limit": return new PasswordChangeError("RATE_LIMITED");
    }
    if ("status" in reason && reason.status === 401) return new PasswordChangeError("SESSION_CHANGED");
  }
  return new PasswordChangeError("UPDATE_FAILED");
}

/**
 * Browser session adapter. Identity comes from verified JWT claims, never from
 * the unverified user object returned by getSession().
 */
export class SupabaseAuthSessionRepository implements PasswordAuthSessionRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getCurrentUserId(): Promise<string | null> {
    const { data, error } = await this.client.auth.getClaims();
    if (isMissingSession(error)) return null;
    if (error) throw error;
    return typeof data?.claims.sub === "string" ? data.claims.sub : null;
  }

  /** Fetches the current, server-confirmed Auth user when fresh metadata matters. */
  async getCurrentAuthUser(): Promise<SupabaseUser | null> {
    const { data, error } = await this.client.auth.getUser();
    if (isMissingSession(error)) return null;
    if (error) throw error;
    return data.user;
  }

  async listSeasons(): Promise<AuthSeasonOption[]> {
    const { data, error } = await this.client
      .from("seasons")
      .select("id, name, is_current")
      .order("is_current", { ascending: false })
      .order("start_at", { ascending: false, nullsFirst: false })
      .order("name", { ascending: true });
    if (error) throw error;

    const rows = (data ?? []) as Array<{
      id: unknown;
      name: unknown;
      is_current: unknown;
    }>;
    return rows.map((row) => {
      if (
        typeof row.id !== "string" ||
        typeof row.name !== "string" ||
        typeof row.is_current !== "boolean"
      ) {
        throw new Error("Supabase returned an invalid season row.");
      }
      return { id: row.id, name: row.name, isCurrent: row.is_current };
    });
  }

  async signInWithPassword(input: PasswordSignInInput): Promise<void> {
    const email = requireText(input.email, "Email");
    if (!input.password) throw new Error("Password is required.");
    const { error } = await this.client.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (error) throw error;
  }

  async changePassword(expectedUserId: string, input: PasswordChangeInput): Promise<void> {
    const { currentPassword, newPassword } = input;
    if (!currentPassword) throw new PasswordChangeError("INVALID_CURRENT_PASSWORD");
    if (newPassword === currentPassword) throw new PasswordChangeError("SAME_PASSWORD");
    if (Array.from(newPassword).length < PASSWORD_MIN_LENGTH) {
      throw new PasswordChangeError("WEAK_PASSWORD");
    }

    try {
      const user = await this.getCurrentAuthUser();
      if (!user?.email || user.id !== expectedUserId) throw new PasswordChangeError("SESSION_CHANGED");

      // Supabase only enforces current_password when the project requires it.
      // Reauthenticate against the verified account, never a form-supplied email.
      const verified = await this.client.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (verified.error) throw verified.error;
      if (
        verified.data.user?.id !== expectedUserId ||
        !verified.data.session ||
        (await this.getCurrentUserId()) !== expectedUserId
      ) {
        throw new PasswordChangeError("SESSION_CHANGED");
      }

      const { data, error } = await this.client.auth.updateUser({
        current_password: currentPassword,
        password: newPassword,
      });
      if (error) throw error;
      if (data.user?.id !== expectedUserId) throw new PasswordChangeError("SESSION_CHANGED");
    } catch (reason) {
      throw passwordChangeError(reason);
    }
  }

  async signUp(input: PasswordSignUpInput): Promise<PasswordSignUpResult> {
    const name = requireText(input.name, "Name");
    if (name.length > 100) throw new Error("Name must be 100 characters or fewer.");
    const email = requireText(input.email, "Email");
    if (!input.password) throw new Error("Password is required.");
    const seasonIds = normalizeSeasonIds(input.seasonIds);
    const { data, error } = await this.client.auth.signUp({
      email,
      password: input.password,
      options: {
        data: {
          name,
          season_ids: seasonIds,
        },
      },
    });
    if (error) throw error;
    if (!data.user) throw new Error("Supabase did not return the registered user.");

    return data.session
      ? { status: "SIGNED_IN", userId: data.user.id }
      : { status: "EMAIL_CONFIRMATION_REQUIRED", userId: data.user.id };
  }

  subscribe(listener: (userId: string | null) => void): () => void {
    let generation = 0;
    const { data } = this.client.auth.onAuthStateChange((event) => {
      const version = ++generation;
      if (event === "SIGNED_OUT") {
        listener(null);
        return;
      }
      // Avoid awaiting another Auth call inside the SDK callback lock.
      queueMicrotask(async () => {
        if (version !== generation) return;
        const id = await this.getCurrentUserId().catch(() => null);
        if (version === generation) listener(id);
      });
    });
    return () => {
      generation++;
      data.subscription.unsubscribe();
    };
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut({ scope: "local" });
    if (error) throw error;
  }
}

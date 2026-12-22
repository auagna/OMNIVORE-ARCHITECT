import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { PasswordChangeError } from "@/lib/auth/types";
import { SupabaseAuthSessionRepository } from "@/lib/supabase-auth";

const SEASON_ID = "11111111-1111-4111-8111-111111111111";

describe("Supabase password change", () => {
  const user = { id: "member", email: "member@oa.test" };
  const input = { currentPassword: " old value ", newPassword: " new value " };

  function setup() {
    const api = {
      getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
      signInWithPassword: vi.fn().mockResolvedValue({ data: { user, session: { user } }, error: null }),
      getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: user.id } }, error: null }),
      updateUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    };
    const auth = new SupabaseAuthSessionRepository({ auth: api } as unknown as SupabaseClient);
    return { api, auth };
  }

  it("reauthenticates the server-verified account and preserves password whitespace", async () => {
    const { auth, api } = setup();
    await auth.changePassword(user.id, input);
    expect(api.signInWithPassword).toHaveBeenCalledWith({
      email: user.email,
      password: input.currentPassword,
    });
    expect(api.updateUser).toHaveBeenCalledWith({
      current_password: input.currentPassword,
      password: input.newPassword,
    });
    expect(api.signInWithPassword).toHaveBeenCalledBefore(api.updateUser);
  });

  it.each([
    [{ ...input, currentPassword: "" }, "INVALID_CURRENT_PASSWORD"],
    [{ ...input, newPassword: "short" }, "WEAK_PASSWORD"],
    [{ ...input, newPassword: input.currentPassword }, "SAME_PASSWORD"],
  ] as const)("rejects invalid input without contacting Auth (case %#)", async (values, code) => {
    const { auth, api } = setup();
    await expect(auth.changePassword(user.id, values)).rejects.toMatchObject({ code });
    expect(api.getUser).not.toHaveBeenCalled();
    expect(api.signInWithPassword).not.toHaveBeenCalled();
    expect(api.updateUser).not.toHaveBeenCalled();
  });

  it.each([null, { id: "other", email: "other@oa.test" }, { id: "member" }])(
    "requires the current member with a verified account email (case %#)",
    async (identity) => {
      const { auth, api } = setup();
      api.getUser.mockResolvedValue({ data: { user: identity }, error: null });
      await expect(auth.changePassword(user.id, input)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
      expect(api.signInWithPassword).not.toHaveBeenCalled();
      expect(api.updateUser).not.toHaveBeenCalled();
    },
  );

  it("does not change the password when the current password is wrong", async () => {
    const { auth, api } = setup();
    api.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    await expect(auth.changePassword(user.id, input)).rejects.toMatchObject({ code: "INVALID_CURRENT_PASSWORD" });
    expect(api.updateUser).not.toHaveBeenCalled();
  });

  it("stops if identity changes during reauthentication or before update", async () => {
    const { auth, api } = setup();
    api.signInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "other" }, session: {} }, error: null,
    });
    await expect(auth.changePassword(user.id, input)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    api.getClaims.mockResolvedValue({ data: { claims: { sub: "other" } }, error: null });
    await expect(auth.changePassword(user.id, input)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(api.updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["same_password", "SAME_PASSWORD"],
    ["weak_password", "WEAK_PASSWORD"],
    ["over_request_rate_limit", "RATE_LIMITED"],
    ["current_password_mismatch", "INVALID_CURRENT_PASSWORD"],
    ["session_expired", "SESSION_CHANGED"],
    ["unexpected_failure", "UPDATE_FAILED"],
  ])("exposes only a safe error code for %s", async (serverCode, code) => {
    const { auth, api } = setup();
    api.updateUser.mockResolvedValue({ error: { code: serverCode, message: "internal diagnostic" } });
    const result = auth.changePassword(user.id, input);
    await expect(result).rejects.toBeInstanceOf(PasswordChangeError);
    await expect(result).rejects.toMatchObject({ code, message: code });
  });
});

describe("Supabase password authentication", () => {
  it("signs in with a trimmed email without altering the password", async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: null });
    const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;
    const auth = new SupabaseAuthSessionRepository(client);

    await auth.signInWithPassword({ email: "  member@oa.test ", password: " p a s s " });

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "member@oa.test",
      password: " p a s s ",
    });
  });

  it("passes normalized signup metadata and reports an email-confirmation result", async () => {
    const signUp = vi.fn().mockResolvedValue({
      data: { user: { id: "new-user" }, session: null },
      error: null,
    });
    const client = { auth: { signUp } } as unknown as SupabaseClient;
    const auth = new SupabaseAuthSessionRepository(client);

    await expect(
      auth.signUp({
        name: "  김유진  ",
        email: " new@oa.test ",
        password: "secret",
        seasonIds: [SEASON_ID, SEASON_ID],
      }),
    ).resolves.toEqual({ status: "EMAIL_CONFIRMATION_REQUIRED", userId: "new-user" });
    expect(signUp).toHaveBeenCalledWith({
      email: "new@oa.test",
      password: "secret",
      options: { data: { name: "김유진", season_ids: [SEASON_ID] } },
    });
  });

  it("rejects an empty or malformed season selection before signup", async () => {
    const signUp = vi.fn();
    const client = { auth: { signUp } } as unknown as SupabaseClient;
    const auth = new SupabaseAuthSessionRepository(client);

    await expect(
      auth.signUp({ name: "OA", email: "oa@example.com", password: "secret", seasonIds: [] }),
    ).rejects.toThrow("At least one season");
    await expect(
      auth.signUp({
        name: "OA",
        email: "oa@example.com",
        password: "secret",
        seasonIds: ["not-a-uuid"],
      }),
    ).rejects.toThrow("valid UUID");
    await expect(
      auth.signUp({
        name: "OA",
        email: "oa@example.com",
        password: "secret",
        seasonIds: Array.from(
          { length: 33 },
          (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
        ),
      }),
    ).rejects.toThrow("At most 32 seasons");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("maps only the public season fields", async () => {
    const order = vi.fn();
    const query = {
      select: vi.fn(),
      order,
    };
    query.select.mockReturnValue(query);
    order
      .mockReturnValueOnce(query)
      .mockReturnValueOnce(query)
      .mockResolvedValueOnce({
        data: [{ id: SEASON_ID, name: "3기", is_current: true }],
        error: null,
      });
    const from = vi.fn().mockReturnValue(query);
    const client = { auth: {}, from } as unknown as SupabaseClient;
    const auth = new SupabaseAuthSessionRepository(client);

    await expect(auth.listSeasons()).resolves.toEqual([
      { id: SEASON_ID, name: "3기", isCurrent: true },
    ]);
    expect(from).toHaveBeenCalledWith("seasons");
    expect(query.select).toHaveBeenCalledWith("id, name, is_current");
  });
});

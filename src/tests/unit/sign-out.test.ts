import type { AuthChangeEvent, SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BrowserMockAuthRepository } from "@/lib/auth/mock-auth";
import { SupabaseAuthSessionRepository } from "@/lib/supabase-auth";

const storageKey = "test:sign-out";

function supabaseSession(auth: Record<string, unknown>) {
  return new SupabaseAuthSessionRepository({ auth } as unknown as SupabaseClient);
}

describe("sign-out session persistence", () => {
  afterEach(() => {
    window.localStorage.removeItem(storageKey);
  });

  it("distinguishes the first demo visit from a reload after signing out", async () => {
    const reload = () => new BrowserMockAuthRepository(storageKey, "default-member");
    const initial = reload();
    await expect(initial.getCurrentUserId()).resolves.toBe("default-member");
    await initial.setCurrentUserId("another-member");
    const listener = vi.fn();
    initial.subscribe(listener);
    await initial.signOut();
    expect(listener).toHaveBeenCalledWith(null);
    await expect(initial.getCurrentUserId()).resolves.toBeNull();

    const signedOut = reload();
    await expect(signedOut.getCurrentUserId()).resolves.toBeNull();
    await signedOut.setCurrentUserId("returning-member");
    await expect(reload().getCurrentUserId()).resolves.toBe("returning-member");
  });

  it("only ends the current Supabase session and propagates failures", async () => {
    const failure = new Error("offline");
    const signOut = vi.fn()
      .mockResolvedValueOnce({ error: failure })
      .mockResolvedValueOnce({ error: null });
    const session = supabaseSession({ signOut });
    await expect(session.signOut()).rejects.toBe(failure);
    await expect(session.signOut()).resolves.toBeUndefined();
    expect(signOut.mock.calls).toEqual([[{ scope: "local" }], [{ scope: "local" }]]);
  });

  it("discards verified claims that resolve after SIGNED_OUT", async () => {
    let emit!: (event: AuthChangeEvent) => void;
    let resolveClaims!: (result: { data: { claims: { sub: string } }; error: null }) => void;
    const claims = new Promise((resolve) => { resolveClaims = resolve; });
    const getClaims = vi.fn().mockReturnValue(claims);
    const unsubscribe = vi.fn();
    const session = supabaseSession({
      getClaims,
      onAuthStateChange(callback: typeof emit) {
        emit = callback;
        return { data: { subscription: { unsubscribe } } };
      },
    });
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    emit("SIGNED_IN");
    await Promise.resolve();
    expect(getClaims).toHaveBeenCalledOnce();
    emit("SIGNED_OUT");
    expect(listener).toHaveBeenCalledWith(null);
    resolveClaims({ data: { claims: { sub: "old-member" } }, error: null });
    // Flush the pending claims lookup and its subscription callback.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(listener.mock.calls).toEqual([[null]]);
    stop();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});

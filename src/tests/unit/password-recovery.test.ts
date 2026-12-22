import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPasswordRecovery } from "@/lib/auth/password-recovery";

// Run the installed SDK's PKCE and event handling, replacing only the network.
describe("isolated email recovery", () => {
  const user = { id: "recovery-user", email: "recovery@oa.test" };
  const network = vi.fn(async (url: string) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/token")) return Response.json({
      user, access_token: "test-session", refresh_token: "test-refresh", expires_in: 3600, token_type: "bearer",
    });
    if (path.endsWith("/user")) return Response.json(user);
    if (path.endsWith("/recover") || path.endsWith("/logout")) return Response.json({});
    throw new Error("Unexpected endpoint");
  });

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://recovery.oa.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-only");
    vi.stubGlobal("fetch", network);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("oa-recovery-")) localStorage.removeItem(key);
    }
  });

  it("sends a fixed redirect, exchanges a recovery code in another tab and updates only once", async () => {
    const request = createPasswordRecovery();
    await request.request(" recovery@oa.test ");
    request.dispose();
    expect(new URL(network.mock.calls[0][0]).searchParams.get("redirect_to"))
      .toBe(window.location.origin + "/reset-password");
    const callback = createPasswordRecovery();
    try {
      expect(await callback.verify("email-code")).toBe(true);
      expect(Object.values(localStorage).join("")).not.toContain("test-session");
      await expect(callback.save("short")).rejects.toThrow("weak_password");
      await callback.save("new password");
      await expect(callback.save("other password")).rejects.toThrow("expired");
      expect(network.mock.calls.filter(([url]) => url.includes("/user"))).toHaveLength(1);
    } finally {
      callback.dispose();
    }
  });

  it("rejects a missing verifier, and a direct visit never grants a reset", async () => {
    const callback = createPasswordRecovery();
    try {
      expect(await callback.verify("unrequested")).toBe(false);
      await expect(callback.save("new password")).rejects.toThrow("expired");
      expect(network).not.toHaveBeenCalled();
    } finally {
      callback.dispose();
    }
  });

  it("does not reveal an unknown account, but allows the UI to handle throttling", async () => {
    const session = createPasswordRecovery();
    try {
      network.mockResolvedValueOnce(Response.json({ message: "not found" }, { status: 404 }));
      await expect(session.request(user.email)).resolves.toBeUndefined();
      network.mockResolvedValueOnce(Response.json({ error_code: "user_not_found" }, { status: 400 }));
      await expect(session.request(user.email)).resolves.toBeUndefined();
      network.mockResolvedValueOnce(Response.json({ message: "limited" }, { status: 429 }));
      await expect(session.request(user.email)).rejects.toMatchObject({ status: 429 });
    } finally {
      session.dispose();
    }
  });
});

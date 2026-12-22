import { createClient } from "@supabase/supabase-js";
import { readRuntimeEnvironment, resolveSupabasePublicConfig } from "../runtime-config";
import { PASSWORD_MIN_LENGTH } from "./password-policy";

export const RECOVERY_PATH = "/reset-password";

// The verifier must survive opening the email in another tab. Recovery tokens
// stay in this page's memory and never replace the site's regular auth cookies.
function createRecoveryAuth() {
  const { url, key } = resolveSupabasePublicConfig(readRuntimeEnvironment());
  const memory = new Map<string, string>();
  return createClient(url, key, {
    auth: {
      flowType: "pkce",
      storageKey: "oa-recovery-" + new URL(url).host,
      detectSessionInUrl: false,
      autoRefreshToken: false,
      storage: {
        getItem(key) {
          return key.endsWith("-code-verifier") ? localStorage.getItem(key) : memory.get(key) ?? null;
        },
        setItem(key, value) {
          if (key.endsWith("-code-verifier")) localStorage.setItem(key, value);
          else memory.set(key, value);
        },
        removeItem(key) {
          if (key.endsWith("-code-verifier")) localStorage.removeItem(key);
          else memory.delete(key);
        },
      },
    },
  }).auth;
}

export function createPasswordRecovery() {
  const auth = createRecoveryAuth();
  let recoveryUser: string | undefined;
  let expiresAt = 0;

  return {
    async request(email: string) {
      const { error } = await auth.resetPasswordForEmail(email.trim(), {
        redirectTo: new URL(RECOVERY_PATH, window.location.origin).href,
      });
      // Older Auth responses can return a bare 404 without a typed code.
      if (error && error.code !== "user_not_found" && error.status !== 404) throw error;
    },

    async verify(code: string) {
      recoveryUser = undefined;
      if (!code) return false;
      let verifiedId: string | undefined;
      const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") verifiedId = session?.user.id;
      });
      try {
        const { data, error } = await auth.exchangeCodeForSession(code);
        if (error || !verifiedId || data.user?.id !== verifiedId || !data.session?.expires_at) return false;
        recoveryUser = verifiedId;
        expiresAt = data.session.expires_at * 1000;
        return true;
      } finally {
        subscription.unsubscribe();
      }
    },

    async save(password: string) {
      if (!recoveryUser || Date.now() >= expiresAt) throw new Error("expired");
      if (Array.from(password).length < PASSWORD_MIN_LENGTH) throw new Error("weak_password");
      const { data, error } = await auth.updateUser({ password });
      if (error) throw error;
      if (data.user?.id !== recoveryUser) throw new Error("expired");
      recoveryUser = undefined;
      // A cleanup failure must not ask the user to repeat a successful change.
      await auth.signOut({ scope: "local" }).catch(() => undefined);
    },

    dispose() {
      recoveryUser = undefined;
      void auth.dispose();
    },
  };
}

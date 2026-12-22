"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAppState } from "@/features/app-state/app-state-provider";
import { PASSWORD_HELP, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import { createPasswordRecovery, RECOVERY_PATH } from "@/lib/auth/password-recovery";

type Step = "checking" | "request" | "sent" | "expired" | "reset" | "done";
type Issue = { field?: "email" | "password" | "confirm"; message: string };
const fieldClass = "mt-2 min-h-14 w-full border border-[var(--oa-line)] bg-[var(--oa-surface)] px-4 text-base font-normal";
const actionClass = "oa-pressable flex min-h-14 items-center justify-center bg-[var(--oa-ink)] px-4 text-sm font-bold text-[var(--oa-paper)] disabled:opacity-60";

function recoveryError(reason: unknown): Issue | "expired" {
  const { code, status } = (reason ?? {}) as { code?: string; status?: number };
  if (status === 429 || code === "over_email_send_rate_limit") {
    return { message: "요청이 많습니다. 잠시 후 다시 시도해 주세요." };
  }
  if (status === 401 || status === 403 || code === "session_not_found" ||
    code === "session_expired" || (reason instanceof Error && reason.message === "expired")) return "expired";
  if (code === "same_password") return { field: "password", message: "기존과 다른 비밀번호를 입력해 주세요." };
  if (code === "weak_password") return { field: "password", message: "더 긴 비밀번호를 사용하거나 문자와 숫자를 섞어 주세요." };
  return { message: "요청을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요." };
}

export default function ResetPasswordPage() {
  const { mode } = useAppState();
  const [step, setStep] = useState<Step>("checking");
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<Issue | null>(null);
  const recovery = useRef<ReturnType<typeof createPasswordRecovery> | null>(null);
  const busy = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (mode !== "supabase") return;
    let active = true;
    // Defer until after Strict Mode's setup/cleanup pair: a code is single use.
    queueMicrotask(async () => {
      if (!active) return;
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const callback = code !== null || url.searchParams.has("error") || Boolean(url.hash);
      if (callback) window.history.replaceState(null, "", RECOVERY_PATH);
      const client = createPasswordRecovery();
      recovery.current = client;
      const verified = code && await client.verify(code).catch(() => false);
      if (active) setStep(verified ? "reset" : callback ? "expired" : "request");
    });
    return () => {
      active = false;
      recovery.current?.dispose();
      recovery.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (issue?.field && !pending) {
      const field = form.current?.elements.namedItem(issue.field);
      if (field instanceof HTMLInputElement) field.focus();
    }
  }, [issue, pending]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recovery.current || busy.current) return;
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    if (step === "request" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setIssue({ field: "email", message: "올바른 이메일 주소를 입력해 주세요." });
    }
    if (step === "reset") {
      if (Array.from(password).length < PASSWORD_MIN_LENGTH) {
        return setIssue({ field: "password", message: `새 비밀번호를 ${PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.` });
      }
      if (password !== values.get("confirm")) {
        return setIssue({ field: "confirm", message: "새 비밀번호가 일치하지 않습니다. 두 칸에 같은 비밀번호를 입력해 주세요." });
      }
    }
    busy.current = true;
    setPending(true);
    setIssue(null);
    try {
      if (step === "request") {
        await recovery.current.request(email);
        setStep("sent");
      } else if (step === "reset") {
        await recovery.current.save(password);
        setStep("done");
      }
    } catch (reason) {
      const problem = recoveryError(reason);
      if (problem === "expired") setStep("expired");
      else setIssue(problem);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-[520px] content-center gap-6 break-keep px-5 py-12">
      <p className="oa-overline text-xs font-bold tracking-[var(--oa-tracking-label)]">OA / AUTH</p>
      <h1 className="text-3xl font-semibold tracking-tight">{step === "reset" || step === "done" ? "새 비밀번호 설정" : "비밀번호 찾기"}</h1>
      {mode === "mock" ? <p>이메일 인증은 Supabase 연결 환경에서만 이용할 수 있습니다.</p> : (
        <>
          {step === "checking" ? <p role="status">링크를 확인하고 있습니다.</p> : null}
          {step === "sent" ? <p role="status">가입한 이메일이라면 재설정 링크가 발송됩니다. 이 브라우저에서 가장 최근 메일의 링크를 열어 주세요. 메일이 없으면 스팸함도 확인해 주세요.</p> : null}
          {step === "expired" ? <p role="alert">링크가 만료됐거나 유효하지 않습니다. 링크를 다시 요청하고 같은 브라우저에서 열어 주세요.</p> : null}
          {step === "done" ? <p role="status">비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.</p> : null}
          {step === "expired" || step === "sent" ? (
            <button type="button" className={actionClass} onClick={() => setStep("request")}>링크 다시 요청하기</button>
          ) : null}
          {step === "request" || step === "reset" ? (
            <form ref={form} className="grid gap-5" noValidate onSubmit={submit} onChange={() => setIssue(null)}>
              {step === "request" ? (
                <>
                  <p id="help" className="text-sm leading-relaxed text-[var(--oa-secondary)]">가입한 이메일로 재설정 링크를 보내드립니다. 메일의 링크는 이 브라우저에서 열어 주세요.</p>
                  <label className="text-sm font-bold">이메일
                    <input className={fieldClass} name="email" type="email" required autoComplete="email" spellCheck={false}
                      disabled={pending} aria-invalid={issue?.field === "email"} aria-describedby={issue?.field === "email" ? "issue help" : "help"} />
                  </label>
                </>
              ) : (
                <>
                  <p id="help" className="text-sm leading-relaxed text-[var(--oa-secondary)]">{PASSWORD_HELP}</p>
                  {(["password", "confirm"] as const).map((name) => (
                    <label key={name} className="text-sm font-bold">{name === "password" ? "새 비밀번호" : "새 비밀번호 확인"}
                      <input className={fieldClass} name={name} type="password" required autoComplete="new-password"
                        minLength={PASSWORD_MIN_LENGTH} disabled={pending} aria-invalid={issue?.field === name}
                        aria-describedby={issue?.field === name ? "issue help" : "help"} />
                    </label>
                  ))}
                </>
              )}
              {issue ? <p id="issue" className="text-sm leading-relaxed" role="alert">{issue.message}</p> : null}
              <button className={actionClass} type="submit" disabled={pending} aria-busy={pending}>
                {pending ? "처리 중…" : step === "reset" ? "비밀번호 저장" : "재설정 링크 받기"}
              </button>
            </form>
          ) : null}
        </>
      )}
      <Link className="flex min-h-11 items-center justify-center text-sm underline underline-offset-4" href="/login" replace>
        {step === "done" ? "로그인하기" : "로그인으로 돌아가기"}
      </Link>
    </main>
  );
}

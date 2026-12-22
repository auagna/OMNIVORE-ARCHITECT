"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useAppState } from "@/features/app-state/app-state-provider";
import { PASSWORD_HELP, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import { PasswordChangeError } from "@/lib/auth/types";

const fields = [
  { name: "currentPassword", label: "현재 비밀번호" },
  { name: "newPassword", label: "새 비밀번호" },
  { name: "confirmation", label: "새 비밀번호 확인" },
] as const;

type Field = (typeof fields)[number]["name"];
type Issue = { field?: Field; message: string };
const samePassword: Issue = { field: "newPassword", message: "현재 비밀번호와 다른 비밀번호를 입력해 주세요." };

function changeIssue(reason: unknown): Issue {
  if (reason instanceof PasswordChangeError) {
    switch (reason.code) {
      case "INVALID_CURRENT_PASSWORD": return { field: "currentPassword", message: "현재 비밀번호가 맞지 않습니다. 다시 입력해 주세요." };
      case "SAME_PASSWORD": return samePassword;
      case "WEAK_PASSWORD": return { field: "newPassword", message: "더 긴 비밀번호를 사용하거나 문자와 숫자를 섞어 주세요." };
      case "SESSION_CHANGED": return { message: "로그인 상태가 바뀌었습니다. 다시 로그인해 주세요." };
      case "RATE_LIMITED": return { message: "요청이 많습니다. 잠시 후 다시 시도해 주세요." };
    }
  }
  return { message: "비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요." };
}

export function ChangePassword() {
  const { mode, currentUserId, sessionLoading, changePassword } = useAppState();
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const inFlight = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!issue?.field) return;
    const input = form.current?.elements.namedItem(issue.field);
    if (input instanceof HTMLInputElement) input.focus();
  }, [issue]);

  if (mode !== "supabase" || sessionLoading || !currentUserId) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const values = new FormData(event.currentTarget);
    const currentPassword = String(values.get("currentPassword") ?? "");
    const newPassword = String(values.get("newPassword") ?? "");
    if (!currentPassword) return setIssue({ field: "currentPassword", message: "현재 비밀번호를 입력해 주세요." });
    if (Array.from(newPassword).length < PASSWORD_MIN_LENGTH) {
      return setIssue({ field: "newPassword", message: `새 비밀번호를 ${PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.` });
    }
    if (newPassword === currentPassword) return setIssue({ ...samePassword });
    if (newPassword !== values.get("confirmation")) {
      return setIssue({ field: "confirmation", message: "새 비밀번호가 일치하지 않습니다. 두 칸에 같은 비밀번호를 입력해 주세요." });
    }
    inFlight.current = true;
    setPending(true);
    setIssue(null);
    try {
      await changePassword({ currentPassword, newPassword });
      setOpen(false);
      setSaved(true);
      toggle.current?.focus();
    } catch (reason) {
      setIssue({ ...changeIssue(reason) });
    } finally {
      setPending(false);
      inFlight.current = false;
    }
  }

  return (
    <section className="mt-8 border-t border-[var(--oa-line)]">
      <button
        type="button"
        className="flex min-h-14 w-full items-center justify-between text-sm font-bold"
        aria-controls={id}
        aria-expanded={open}
        aria-disabled={pending}
        ref={toggle}
        onClick={() => {
          if (inFlight.current) return;
          setOpen(!open);
          setIssue(null);
          setSaved(false);
        }}
      >
        비밀번호 변경 <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      <div id={id} hidden={!open}>
        {open ? (
          <form className="oa-profile-form" aria-label="비밀번호 변경" ref={form} onSubmit={submit} noValidate>
            <p className="oa-field-help">세 항목을 모두 입력해 주세요.</p>
            {fields.map(({ name, label }) => {
              const fieldId = `${id}-${name}`;
              const error = issue?.field === name;
              const hint = name === "newPassword";
              return (
                <div key={name} className="oa-field">
                  <label htmlFor={fieldId}>{label}</label>
                  {hint ? <p className="oa-field-help" id={`${fieldId}-help`}>{PASSWORD_HELP}</p> : null}
                  <input
                    id={fieldId}
                    name={name}
                    type="password"
                    autoComplete={name === "currentPassword" ? "current-password" : "new-password"}
                    minLength={hint ? PASSWORD_MIN_LENGTH : undefined}
                    required
                    readOnly={pending}
                    aria-invalid={error || undefined}
                    aria-describedby={[error && `${fieldId}-error`, hint && `${fieldId}-help`].filter(Boolean).join(" ") || undefined}
                    onChange={() => { if (issue) setIssue(null); }}
                  />
                  {error ? <p className="oa-field-error" id={`${fieldId}-error`}>{issue.message}</p> : null}
                </div>
              );
            })}
            {issue && !issue.field ? <p className="oa-field-error" role="alert">{issue.message}</p> : null}
            <button className="oa-primary-button" type="submit" disabled={pending} aria-busy={pending}>
              새 비밀번호 저장
            </button>
          </form>
        ) : null}
      </div>
      <p className="oa-field-help" role="status">
        {pending ? "비밀번호를 변경하고 있습니다." : saved ? "비밀번호를 변경했습니다. 다음 로그인부터 새 비밀번호를 사용해 주세요." : null}
      </p>
    </section>
  );
}

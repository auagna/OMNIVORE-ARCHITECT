"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { ConfirmationDialog } from "@/components/feedback";
import { useAppState } from "@/features/app-state/app-state-provider";

export function SignOutButton({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  const { signOut } = useAppState();
  const submitting = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await signOut();
      setOpen(false);
      router.replace("/login");
    } catch {
      submitting.current = false;
      setPending(false);
      setError("로그아웃하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
    }
  }

  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" disabled={pending}
        onClick={() => { setError(null); setOpen(true); }}>
        {children}
      </button>
      <ConfirmationDialog
        open={open}
        eyebrow="OA / ACCOUNT"
        title="로그아웃할까요?"
        description="이 브라우저에서만 로그아웃합니다. 저장하지 않은 변경 사항은 사라집니다."
        cancelLabel="취소"
        confirmLabel="로그아웃"
        pending={pending}
        error={error}
        onCancel={() => setOpen(false)}
        onConfirm={() => void confirm()}
      />
    </>
  );
}

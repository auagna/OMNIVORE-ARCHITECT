"use client";

import { useCallback, useMemo, useState } from "react";
import { ConfirmationDialog } from "@/components/feedback";
import { USER_STATUSES } from "@/constants";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import type { OARepository } from "@/lib/repositories";
import type { User, UserStatus } from "@/types";
import { AdminError, AdminLoading, AdminPageHeader, AdminState } from "./admin-ui";

type MemberFilter = "ALL" | UserStatus;

export function AdminMembers() {
  const { repository, currentUserId } = useAppState();
  const [filter, setFilter] = useState<MemberFilter>("PENDING");
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [roleTarget, setRoleTarget] = useState<User | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const query = useCallback(
    (currentRepository: OARepository) => {
      if (!currentUserId) throw new Error("관리자 로그인이 필요합니다.");
      return currentRepository.listAdminMemberRegistrations(currentUserId);
    },
    [currentUserId],
  );
  const { data, loading, error, reload } = useRepositoryQuery(query, [currentUserId]);
  const filtered = useMemo(
    () =>
      (error ? [] : data ?? []).filter(({ user }) => filter === "ALL" || user.status === filter),
    [data, error, filter],
  );
  const granting = roleTarget?.status === "MEMBER";

  async function updateMember(user: User) {
    if (!currentUserId || pendingUserId || error || user.id === currentUserId) return;
    if (user.status !== "PENDING" && roleTarget?.id !== user.id) return;
    setPendingUserId(user.id);
    setActionError(null);
    setActionStatus(null);
    try {
      if (user.status === "PENDING") {
        await repository.approvePendingMember(user.id, currentUserId, new Date().toISOString());
        setActionStatus(`${user.name} 님을 MEMBER로 승인했습니다.`);
      } else {
        const role = user.status === "MEMBER" ? "ADMIN" : "MEMBER";
        await repository.setMemberRole(user.id, role, currentUserId);
        setRoleTarget(null);
        setActionStatus(granting
          ? `${user.name} 님에게 운영진 권한을 부여했습니다.`
          : `${user.name} 님의 운영진 권한을 해제했습니다.`);
      }
    } catch (reason) {
      setActionError(
        reason instanceof Error ? reason.message : "회원 상태를 변경하지 못했습니다.",
      );
    } finally {
      setPendingUserId(null);
    }
  }

  return (
    <main className="oa-admin-page" style={{ overflowWrap: "anywhere" }}>
      <AdminPageHeader
        eyebrow="OA / ADMIN / MEMBERS"
        title="MEMBERS"
        description="PENDING에서 가입을 승인하고 MEMBER와 ADMIN에서 운영진 권한을 부여하거나 해제합니다."
      />
      <div className="oa-admin-toolbar">
        <div className="oa-admin-filters" role="group" aria-label="Member status">
          {(["ALL", ...USER_STATUSES] as const).map((value) => (
            <button
              className="oa-admin-filter"
              type="button"
              key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="oa-admin-action-feedback" aria-live="polite">
        {actionError && !roleTarget ? <p role="alert">ERROR · {actionError}</p> : null}
        {actionStatus ? <p role="status">{actionStatus}</p> : null}
      </div>
      {loading ? <AdminLoading label="회원 목록을 불러오는 중입니다." /> : null}
      {error ? <AdminError message={error.message} onRetry={reload} /> : null}
      {data && !error && filtered.length === 0 ? (
        <AdminState
          label="MEMBERS"
          title={filter === "PENDING" ? "NO PENDING MEMBERS" : "NO MEMBERS"}
          description={
            filter === "PENDING"
              ? "승인을 기다리는 가입자가 없습니다."
              : "선택한 상태의 Member가 없습니다."
          }
        />
      ) : null}
      {filtered.length > 0 ? (
        <ol className="oa-admin-worklist">
          {filtered.map(({ user, participatingSeasons }) => (
            <li className="oa-admin-work-row" key={user.id}>
              <span className="oa-admin-work-main">
                <small>MEMBER / {user.status}</small>
                <strong>{user.name}</strong>
                <em>{user.occupation ?? "OCCUPATION NOT SET"}</em>
              </span>
              <span className="oa-admin-work-meta">
                <small>ACCOUNT / SEASON</small>
                <strong>{user.email}</strong>
                <span>{participatingSeasons.join(" · ") || "SEASON NOT SET"}</span>
              </span>
              <dl className="oa-admin-work-stats" style={{ gridTemplateColumns: "1fr" }}>
                <div>
                  <dt>JOINED</dt>
                  <dd>{new Intl.DateTimeFormat("en-CA").format(new Date(user.createdAt))}</dd>
                </div>
              </dl>
              {user.status === "PENDING" ? (
                <button
                  className="oa-admin-work-action"
                  type="button"
                  aria-label={
                    pendingUserId === user.id
                      ? `${user.name} APPROVING…`
                      : `${user.name} APPROVE →`
                  }
                  disabled={pendingUserId !== null}
                  onClick={() => void updateMember(user)}
                >
                  {pendingUserId === user.id ? "APPROVING…" : "APPROVE →"}
                </button>
              ) : user.id === currentUserId ? (
                <span className="oa-admin-work-action">내 계정</span>
              ) : (
                <button
                  className="oa-admin-work-action"
                  type="button"
                  aria-haspopup="dialog"
                  disabled={pendingUserId !== null}
                  onClick={() => {
                    setActionError(null);
                    setActionStatus(null);
                    setRoleTarget(user);
                  }}
                >
                  <span className="oa-visually-hidden">{user.name} </span>
                  {user.status === "MEMBER" ? "운영진 권한 부여" : "운영진 권한 해제"}
                </button>
              )}
            </li>
          ))}
        </ol>
      ) : null}
      <ConfirmationDialog
        open={Boolean(roleTarget && !error)}
        eyebrow={granting ? "MEMBER → ADMIN" : "ADMIN → MEMBER"}
        title={granting ? "운영진 권한을 부여할까요?" : "운영진 권한을 해제할까요?"}
        description={roleTarget && !error
          ? `${roleTarget.name} (${roleTarget.email}) 계정은 ${granting
            ? "회원 권한과 프로그램을 관리하고 모든 프로그램 대화를 볼 수 있게 됩니다."
            : "운영진 페이지에 접근할 수 없게 됩니다. 일반 회원 자격은 유지됩니다."}`
          : ""}
        confirmLabel={granting ? "권한 부여" : "권한 해제"}
        cancelLabel="취소"
        danger={!granting}
        pending={pendingUserId !== null}
        error={roleTarget ? actionError : null}
        onCancel={() => {
          setRoleTarget(null);
          setActionError(null);
        }}
        onConfirm={() => { if (roleTarget) void updateMember(roleTarget); }}
      />
    </main>
  );
}

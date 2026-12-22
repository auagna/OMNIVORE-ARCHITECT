"use client";

import Link from "next/link";
import { useCallback } from "react";
import { LockedState } from "@/components/feedback";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { QueryEmpty, QueryError, QueryLoading } from "@/features/programs/views/query-state";
import { currentTimestamp } from "@/lib/current-time";
import { formatLongDate } from "@/lib/format";
import type { OARepository } from "@/lib/repositories";
import type { HomeActionType } from "@/types";

const NOTICE_PROGRAM_LIMIT = 3;
const NOTICE_LIMIT = 6;

const UPDATE_ACTIONS = {
  CHANGES_REQUESTED: {
    label: "수정 요청",
    href: (id: string) => `/gatherings/propose?edit=${id}`,
  },
  RECORD_REQUIRED: {
    label: "기록 필요",
    href: (id: string) => `/program/${id}?tab=record`,
  },
  PAYMENT_REQUIRED: {
    label: "납부 확인",
    href: (id: string) => `/program/${id}`,
  },
} satisfies Record<HomeActionType, { label: string; href: (id: string) => string }>;

async function listUpdates(repo: OARepository, userId: string) {
  const now = currentTimestamp();
  const [actions, upcoming] = await Promise.all([
    repo.listMyActions(userId, now),
    repo.listMyUpcoming(userId, now),
  ]);
  const noticeResults = await Promise.allSettled(
    upcoming.slice(0, NOTICE_PROGRAM_LIMIT).map(async ({ program }) => {
      const participation = await repo.getParticipation(program.id, userId);
      if (participation?.status !== "CONFIRMED") return [];

      const messages = await repo.listProgramMessages(program.id, userId);
      return messages
        .filter((message) => message.type === "NOTICE" && !message.isHidden && message.programId === program.id)
        .map((message) => ({ message, title: program.title }));
    }),
  );
  const notices = noticeResults
    .flatMap((result) => result.status === "fulfilled" ? result.value : [])
    .sort((left, right) => Date.parse(right.message.createdAt) - Date.parse(left.message.createdAt))
    .slice(0, NOTICE_LIMIT);

  return {
    actions,
    notices,
    noticeError: noticeResults.some((result) => result.status === "rejected"),
  };
}

function UpdateRow({
  heading,
  label,
  description,
  createdAt,
  href,
}: {
  heading: string;
  label: string;
  description: string;
  createdAt: string;
  href: string;
}) {
  return (
    <li>
      <Link className="oa-home-action" href={href}>
        <div className="oa-home-action__content">
          <p className="oa-overline">{label}</p>
          <h3 className="oa-home-action__title">{heading}</h3>
          <p className="oa-home-action__description oa-updates-preview">{description}</p>
        </div>
        <time className="oa-meta oa-muted oa-mono" dateTime={createdAt}>{formatLongDate(createdAt)}</time>
      </Link>
    </li>
  );
}

function UpdatesContent({ userId }: { userId: string }) {
  const query = useCallback((repo: OARepository) => listUpdates(repo, userId), [userId]);
  const { data, loading, error, reload } = useRepositoryQuery(query, [userId]);

  if (loading) return <QueryLoading label="알림을 불러오는 중입니다." />;
  if (error) return <QueryError title="알림을 불러오지 못했습니다." message="잠시 후 다시 시도해 주세요." onRetry={reload} />;
  if (!data) return null;

  return (
    <>
      {data.actions.length ? (
        <section className="oa-section" aria-labelledby="updates-actions-heading">
          <div className="oa-section-heading"><h2 id="updates-actions-heading">확인할 일</h2></div>
          <ul className="oa-home-action-list oa-updates-list">
            {data.actions.map((action) => {
              const presentation = UPDATE_ACTIONS[action.type];
              return (
                <UpdateRow
                  key={`${action.type}:${action.programId}`}
                  heading={action.programTitle}
                  label={presentation.label}
                  description={action.description}
                  createdAt={action.createdAt}
                  href={presentation.href(action.programId)}
                />
              );
            })}
          </ul>
        </section>
      ) : null}
      {data.notices.length ? (
        <section className="oa-section" aria-labelledby="updates-notices-heading">
          <div className="oa-section-heading"><h2 id="updates-notices-heading">최근 프로그램 공지</h2></div>
          <ul className="oa-home-action-list oa-updates-list">
            {data.notices.map(({ message, title }) => (
              <UpdateRow
                key={message.id}
                heading={title}
                label="공지"
                description={message.content}
                createdAt={message.createdAt}
                href={`/program/${message.programId}?tab=talk&message=${encodeURIComponent(message.id)}`}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {data.noticeError ? <QueryError message="일부 프로그램 공지를 불러오지 못했습니다." onRetry={reload} /> : null}
      {!data.noticeError && !data.actions.length && !data.notices.length ? (
        <QueryEmpty title="표시할 알림이 없습니다." description="확인할 일이나 참여 확정된 프로그램의 공지가 생기면 여기에 표시됩니다." />
      ) : null}
    </>
  );
}

export function MyUpdates() {
  const { currentUserId, sessionLoading } = useAppState();

  return (
    <main className="oa-page oa-page--narrow oa-page--updates">
      <header className="oa-page-head oa-page-head--compact">
        <Link className="oa-label oa-updates-back" href="/my">← MY</Link>
        <h1 className="oa-page-title oa-page-title--system">알림</h1>
      </header>
      {sessionLoading ? (
        <QueryLoading label="알림을 불러오는 중입니다." />
      ) : currentUserId ? (
        <UpdatesContent key={currentUserId} userId={currentUserId} />
      ) : (
        <LockedState
          title="LOGIN REQUIRED"
          description="로그인하면 프로그램 알림을 확인할 수 있습니다."
          action={<Link className="oa-label" href="/login">LOGIN →</Link>}
        />
      )}
    </main>
  );
}

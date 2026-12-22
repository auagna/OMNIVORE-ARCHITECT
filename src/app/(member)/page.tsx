"use client";

import Link from "next/link";
import { useCallback } from "react";
import { OAParticleWordmark } from "@/components/ui";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { browseHref } from "@/features/programs/model/month-grid";
import { ProgramEditorialLink, ProgramEditorialList, RecordEditorialLink } from "@/features/programs/views/program-editorial-link";
import { QueryError, QueryLoading } from "@/features/programs/views/query-state";
import { currentDate, currentTimestamp } from "@/lib/current-time";
import { toInputDate } from "@/lib/format";
import type { OARepository } from "@/lib/repositories";
import type { HomeAction } from "@/types";

function homeActionPresentation(action: HomeAction) {
  switch (action.type) {
    case "CHANGES_REQUESTED":
      return {
        label: "CHANGES REQUESTED",
        actionLabel: "REVIEW →",
        href: `/gatherings/propose?edit=${action.programId}`,
      } as const;
    case "RECORD_REQUIRED":
      return {
        label: "RECORD REQUIRED",
        actionLabel: "WRITE →",
        href: `/program/${action.programId}?tab=record`,
      } as const;
    case "PAYMENT_REQUIRED":
      return {
        label: "PAYMENT REQUIRED",
        actionLabel: "REVIEW →",
        href: `/program/${action.programId}`,
      } as const;
  }
}

export default function HomePage() {
  const { currentUserId, sessionLoading } = useAppState();
  const query = useCallback(async (repository: OARepository) => {
    const now = currentTimestamp();
    const [home, content, actions] = await Promise.all([
      repository.getHomeData(now, currentUserId),
      repository.getPageContent("home"),
      currentUserId
        ? repository.listMyActions(currentUserId, now)
        : Promise.resolve([]),
    ]);
    return { home, content, actions, viewerId: currentUserId };
  }, [currentUserId]);
  const { data: result, loading, error, reload } = useRepositoryQuery(query, [currentUserId]);
  const data = !sessionLoading && !error && result?.viewerId === currentUserId ? result : null;
  const date = currentDate();
  const day = new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: "Asia/Seoul" }).format(date);
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Asia/Seoul" }).format(date).toUpperCase();
  const year = new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: "Asia/Seoul" }).format(date);
  const dateTime = toInputDate(date.toISOString());
  const myNext = data?.home.myNext;
  const myDate = myNext ? toInputDate(myNext.program.startAt) : dateTime;
  const next = data?.home.next;
  const nextDate = next ? toInputDate(next.program.startAt) : dateTime;
  const otherOpenPrograms = data?.home.open.filter(({ program }) => program.id !== next?.program.id) ?? [];

  return (
    <main className="oa-page oa-page--browsing oa-page--home">
      <header className="oa-home-masthead">
        <div className="oa-home-context">
          <p>OA / TODAY</p>
          <time dateTime={dateTime}>{day} {month} {year}</time>
          <span>SEOUL</span>
        </div>
        <OAParticleWordmark />
        {data?.content?.headline ? <p className="oa-home-headline">{data.content.headline}</p> : null}
        {data?.content?.description ? <p className="oa-home-intro">{data.content.description}</p> : null}
      </header>

      {loading || (!data && !error) ? <QueryLoading /> : null}
      {error ? <QueryError message={error.message} onRetry={reload} /> : null}

      {data ? (
        <>
          {currentUserId ? (
            <section className="oa-section oa-home-mine" aria-labelledby="my-schedule-heading">
              <div className="oa-section-heading">
                <h2 id="my-schedule-heading">내 일정</h2>
                <Link className="oa-label" href={browseHref({ calendar: true, scope: "MINE", date: myDate })}>내 캘린더 →</Link>
              </div>
              {myNext ? (
                <ProgramEditorialList programs={[myNext]} headingLevel="h3" withCovers />
              ) : (
                <p className="oa-home-empty">예정된 내 일정이 없습니다.</p>
              )}
            </section>
          ) : null}

          <section className="oa-section oa-home-next" aria-labelledby="next-heading">
            <div className="oa-section-heading">
              <h2 id="next-heading">NEXT</h2>
              <Link className="oa-label" href={browseHref({ calendar: true, date: nextDate })}>CALENDAR →</Link>
            </div>
            {next ? (
              <ProgramEditorialLink snapshot={next} action="DETAIL →" headingLevel="h3" layout="feature" />
            ) : (
              <p className="oa-home-empty">{data.content?.emptyState || "예정된 프로그램이 없습니다."}</p>
            )}
          </section>

          {data.actions.length > 0 ? (
            <section className="oa-section oa-home-actions" aria-labelledby="my-action-heading">
              <div className="oa-section-heading">
                <h2 id="my-action-heading">MY ACTION</h2>
                <Link className="oa-label" href="/my">MY →</Link>
              </div>
              <div className="oa-home-action-list">
                {data.actions.map((action) => {
                  const presentation = homeActionPresentation(action);
                  return (
                    <Link
                      className="oa-home-action"
                      href={presentation.href}
                      key={`${action.type}-${action.programId}`}
                    >
                      <div className="oa-home-action__content">
                        <p className="oa-overline">{presentation.label}</p>
                        <h3 className="oa-home-action__title">{action.programTitle}</h3>
                        <p className="oa-home-action__description">{action.description}</p>
                      </div>
                      <span className="oa-home-action__link">{presentation.actionLabel}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="oa-section oa-home-open" aria-labelledby="open-heading">
            <div className="oa-section-heading">
              <h2 id="open-heading">OPEN</h2>
              <Link className="oa-label" href="/programs">ALL PROGRAMS →</Link>
            </div>
            {otherOpenPrograms.length > 0 ? (
              <ProgramEditorialList programs={otherOpenPrograms} headingLevel="h3" withCovers />
            ) : (
              <p className="oa-home-empty">{data.home.open.length > 0 ? "모집 중인 다음 일정은 위 NEXT에서 확인할 수 있습니다." : "현재 모집 중인 Program이 없습니다."}</p>
            )}
          </section>

          <section className="oa-section oa-home-records" aria-labelledby="record-heading">
            <div className="oa-section-heading">
              <h2 id="record-heading">FROM OMNIVORE</h2>
            </div>
            {data.home.recentRecords.length ? (
              <div className="oa-editorial-list">
                {data.home.recentRecords.map((item, index) => (
                  <RecordEditorialLink key={item.record.id} item={item} number={index + 27} />
                ))}
              </div>
            ) : (
              <p className="oa-home-empty">아직 Record가 없습니다.</p>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { CalendarAgenda } from "@/features/programs/components/calendar-agenda";
import { MonthCalendar } from "@/features/programs/components/month-calendar";
import { browseHref, normalizeCalendarDate, type BrowseFilters } from "@/features/programs/model/month-grid";
import { matchesFilter } from "@/features/programs/model/selectors";
import { ProgramSchedule } from "@/features/programs/views/program-schedule";
import { QueryEmpty, QueryError, QueryLoading } from "@/features/programs/views/query-state";
import { currentTimestamp } from "@/lib/current-time";
import { shiftMonth, toInputDate } from "@/lib/format";
import type { OARepository } from "@/lib/repositories";
import type { GatheringCategory, PageContentKey, ProgramType } from "@/types";

const TYPE_FILTERS: Array<{ label: string; value: ProgramType | null }> = [
  { label: "ALL", value: null },
  { label: "TALK", value: "TALK" },
  { label: "READING", value: "READING" },
  { label: "GATHERING", value: "GATHERING" },
];

const CATEGORY_FILTERS: Array<{ label: string; value: GatheringCategory | null }> = [
  { label: "ALL", value: null },
  { label: "WORKSHOP", value: "WORKSHOP" },
  { label: "FIELD TRIP", value: "FIELD_TRIP" },
  { label: "EXHIBITION", value: "EXHIBITION" },
  { label: "STUDY", value: "STUDY" },
  { label: "DINING", value: "DINING" },
  { label: "CASUAL", value: "CASUAL" },
  { label: "OTHER", value: "OTHER" },
];

function isProgramType(value: string | null): value is ProgramType {
  return value !== null && TYPE_FILTERS.some((item) => item.value === value);
}

function isGatheringCategory(value: string | null): value is GatheringCategory {
  return value !== null && CATEGORY_FILTERS.some((item) => item.value === value);
}

export default function ProgramsPage() {
  const searchParams = useSearchParams();
  const { currentUserId, sessionLoading } = useAppState();
  const calendar = searchParams.get("view") === "calendar";
  const scope = currentUserId && searchParams.get("scope")?.toLowerCase() === "mine" ? "MINE" : "ALL";
  const today = toInputDate(currentTimestamp());
  const monthParam = searchParams.get("month") ?? searchParams.get("date")?.slice(0, 7);
  const month = monthParam && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const date = searchParams.has("date") ? normalizeCalendarDate(month, searchParams.get("date"), today) : null;
  const typeParam = searchParams.get("type");
  const categoryParam = searchParams.get("category");
  const selectedType = isProgramType(typeParam) ? typeParam : null;
  const selectedCategory = selectedType === "GATHERING" && isGatheringCategory(categoryParam)
    ? categoryParam
    : null;
  const categoryNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = categoryNav.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const item = active.getBoundingClientRect();
    const bounds = nav.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      nav.scrollLeft += item.left - bounds.left - (nav.clientWidth - item.width) / 2;
    }
  }, [selectedCategory, selectedType]);
  const contentKey: PageContentKey = selectedType ? selectedType.toLowerCase() as PageContentKey : "programs";
  const filters: BrowseFilters = {
    calendar, scope, type: selectedType, category: selectedCategory,
    month: calendar || monthParam ? month : undefined, date,
  };
  const href = (changes: BrowseFilters) => browseHref({ ...filters, ...changes });

  // Both views use the same snapshots. Changing a day or a category is a local filter.
  const query = useCallback(async (repository: OARepository) => {
    const now = currentTimestamp();
    const programs = scope === "MINE"
      ? await repository.listCalendarPrograms(undefined, undefined, now, scope, currentUserId)
      : await repository.listPrograms(undefined, now);
    return { programs, scope, viewerId: currentUserId };
  }, [scope, currentUserId]);
  const { data, error, reload } = useRepositoryQuery(query, [scope, currentUserId]);
  const { data: content } = useRepositoryQuery((repository) => repository.getPageContent(contentKey), [contentKey]);
  const pageContent = content?.key === contentKey ? content : null;
  const ready = !sessionLoading && !error && data?.scope === scope && data.viewerId === currentUserId;
  const programs = ready ? data.programs.filter(({ program }) => matchesFilter(program, {
    type: selectedType ?? undefined, category: selectedCategory ?? undefined,
  })) : [];
  const visible = calendar
    ? programs.filter(({ program }) => toInputDate(program.startAt).startsWith(month))
    : programs;
  const results = calendar && date
    ? visible.filter(({ program }) => toInputDate(program.startAt) === date)
    : visible;
  const systemLabel = selectedType ?? "PROGRAM";
  const displayTitle = pageContent?.title ?? (selectedType ?? "PROGRAMS");
  const headline = pageContent?.headline;

  return (
    <main className="oa-page oa-page--browsing oa-program-discovery">
      <header className="oa-page-head">
        <p className="oa-overline">OA / {systemLabel}</p>
        <h1 className="oa-page-title oa-page-title--system">{displayTitle}</h1>
        {!calendar && headline && headline.trim() !== displayTitle.trim() ? <p className="oa-page-headline">{headline}</p> : null}
        {!calendar && pageContent?.description ? <p className="oa-page-description">{pageContent.description}</p> : null}
      </header>

      <div className="oa-program-discovery__filters">
        <div className="oa-discovery-tools">
          <nav className="oa-view-switch" aria-label="탐색 보기">
            <Link href={href({ calendar: false })} scroll={false} aria-current={!calendar ? "page" : undefined}>목록</Link>
            <Link href={href({ calendar: true })} scroll={false} aria-current={calendar ? "page" : undefined}>캘린더</Link>
          </nav>
          {currentUserId ? (
            <nav className="oa-view-switch" aria-label="Calendar scope">
              <Link href={href({ scope: "ALL" })} scroll={false} aria-current={scope === "ALL" ? "page" : undefined}>전체</Link>
              <Link href={href({ scope: "MINE" })} scroll={false} aria-current={scope === "MINE" ? "page" : undefined}>내 일정</Link>
            </nav>
          ) : null}
        </div>
        <nav className="oa-filter-nav" aria-label="Program type filters">
          {TYPE_FILTERS.map((filter) => {
            return (
              <Link
                href={href({ type: filter.value, category: null })}
                key={filter.label}
                aria-current={selectedType === filter.value ? "page" : undefined}
                scroll={false}
              >
                {filter.label}
              </Link>
            );
          })}
        </nav>

        {selectedType === "GATHERING" ? (
          <nav className="oa-filter-nav oa-filter-nav--secondary" aria-label="Gathering category filters" ref={categoryNav}>
            {CATEGORY_FILTERS.map((filter) => {
              return (
                <Link
                  href={href({ category: filter.value })}
                  key={filter.label}
                  aria-current={selectedCategory === filter.value ? "page" : undefined}
                  scroll={false}
                >
                  {filter.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>

      <section className="oa-section oa-program-discovery__results" aria-label="Program results">
        <p className="oa-visually-hidden" role="status">
          {ready ? `프로그램 ${results.length}개` : ""}
        </p>
        {!ready && !error ? <QueryLoading /> : null}
        {error ? <QueryError message={error.message} onRetry={reload} /> : null}
        {ready && calendar ? (
          <div className="oa-discovery-calendar">
            <div className="oa-calendar-head">
              <Link href={href({ month: shiftMonth(month, -1), date: null })} scroll={false} aria-label="Previous month">←</Link>
              <h2>{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
                .format(new Date(`${month}-01T00:00:00Z`)).toUpperCase()}</h2>
              <Link href={href({ month: shiftMonth(month, 1), date: null })} scroll={false} aria-label="Next month">→</Link>
            </div>
            <MonthCalendar month={month} selectedDate={date} scope={scope} filters={filters} programs={visible} today={today} />
            <div className="oa-calendar-actions">
              <Link href={href({ date: null })} scroll={false} aria-current={!date ? "page" : undefined}>월 전체</Link>
              <Link href={href({ month: today.slice(0, 7), date: today })} scroll={false}>TODAY</Link>
            </div>
          </div>
        ) : null}
        {ready && calendar && date ? (
          <CalendarAgenda date={date} programs={results} />
        ) : results.length ? (
          <ProgramSchedule programs={results} />
        ) : ready ? (
          <QueryEmpty title={scope === "MINE" ? "내 일정이 없습니다." : pageContent?.emptyState ?? "프로그램이 없습니다."} description="선택한 조건에 해당하는 프로그램이 아직 없습니다." />
        ) : null}
      </section>
    </main>
  );
}

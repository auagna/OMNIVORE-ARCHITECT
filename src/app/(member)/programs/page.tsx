"use client";

import Link from "next/link";
import { useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { ProgramSchedule } from "@/features/programs/views/program-schedule";
import { QueryEmpty, QueryError, QueryLoading } from "@/features/programs/views/query-state";
import { currentTimestamp } from "@/lib/current-time";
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
  const typeParam = searchParams.get("type");
  const categoryParam = searchParams.get("category");
  const selectedType = isProgramType(typeParam) ? typeParam : null;
  const selectedCategory = selectedType === "GATHERING" && isGatheringCategory(categoryParam)
    ? categoryParam
    : null;
  const contentKey: PageContentKey = selectedType ? selectedType.toLowerCase() as PageContentKey : "programs";
  const filterKey = selectedCategory ? `${contentKey}/${selectedCategory}` : contentKey;

  const query = useCallback(
    async (repository: OARepository) => {
      try {
        const [programs, content] = await Promise.all([
          repository.listPrograms(
            selectedType
              ? { type: selectedType, ...(selectedCategory ? { category: selectedCategory } : {}) }
              : undefined,
            currentTimestamp(),
          ),
          repository.getPageContent(contentKey),
        ]);
        return { filterKey, programs, content, error: null };
      } catch (reason) {
        const error = reason instanceof Error ? reason : new Error("데이터를 불러오지 못했습니다.");
        return { filterKey, error };
      }
    },
    [selectedType, selectedCategory, contentKey, filterKey],
  );
  const { data: queryResult, reload } = useRepositoryQuery(query, [filterKey]);
  const result = queryResult?.filterKey === filterKey ? queryResult : null;
  const data = result?.error === null ? result : null;
  const systemLabel = selectedType ?? "PROGRAM";
  const displayTitle = data?.content?.title ?? (selectedType ?? "PROGRAMS");
  const headline = data?.content?.headline;

  return (
    <main className="oa-page oa-page--browsing oa-program-discovery">
      <header className="oa-page-head">
        <p className="oa-overline">OA / {systemLabel}</p>
        <h1 className="oa-page-title oa-page-title--system">{displayTitle}</h1>
        {headline && headline.trim() !== displayTitle.trim() ? <p className="oa-page-headline">{headline}</p> : null}
        {data?.content?.description ? <p className="oa-page-description">{data.content.description}</p> : null}
      </header>

      <div className="oa-program-discovery__filters">
        <nav className="oa-filter-nav" aria-label="Program type filters">
          {TYPE_FILTERS.map((filter) => {
            const href = filter.value ? `/programs?type=${filter.value}` : "/programs";
            return (
              <Link
                href={href}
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
          <nav className="oa-filter-nav oa-filter-nav--secondary" aria-label="Gathering category filters">
            {CATEGORY_FILTERS.map((filter) => {
              const href = filter.value
                ? `/programs?type=GATHERING&category=${filter.value}`
                : "/programs?type=GATHERING";
              return (
                <Link
                  href={href}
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
          {data?.programs.length ? `프로그램 ${data.programs.length}개` : ""}
        </p>
        {!result ? <QueryLoading /> : null}
        {result?.error ? <QueryError message={result.error.message} onRetry={reload} /> : null}
        {data?.programs.length ? <ProgramSchedule programs={data.programs} /> : null}
        {data && data.programs.length === 0 ? (
          <QueryEmpty title={data.content?.emptyState ?? "프로그램이 없습니다."} description="선택한 조건에 해당하는 프로그램이 아직 없습니다." />
        ) : null}
      </section>
    </main>
  );
}

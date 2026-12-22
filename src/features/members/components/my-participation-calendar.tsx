"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useId, useRef, useState, type FormEvent } from "react";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { PERSONAL_REVIEW_BODY_LIMIT } from "@/features/members/personal-program-review";
import { buildMonthGrid } from "@/features/programs/model/month-grid";
import { ProgramEditorialLink } from "@/features/programs/views/program-editorial-link";
import { QueryEmpty, QueryError, QueryLoading } from "@/features/programs/views/query-state";
import { currentTimestamp } from "@/lib/current-time";
import { shiftMonth, toInputDate } from "@/lib/format";
import type { OARepository } from "@/lib/repositories";
import type { MyParticipationCalendarEntry, PersonalProgramReview } from "@/types";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function ParticipationMonthGrid({ month, today, entries }: {
  month: string;
  today: string;
  entries: MyParticipationCalendarEntry[];
}) {
  const counts = new Map<string, number>();
  for (const { snapshot } of entries) {
    const date = toInputDate(snapshot.program.startAt);
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }

  const days = buildMonthGrid(month, today);
  return (
    <table className="oa-month-calendar oa-my-calendar__grid">
      <caption className="oa-visually-hidden">{month} 내 참여 일정 달력</caption>
      <thead>
        <tr>{WEEKDAYS.map((weekday) => <th scope="col" key={weekday}>{weekday}</th>)}</tr>
      </thead>
      <tbody>
        {Array.from({ length: 6 }, (_, week) => (
          <tr key={week}>
            {days.slice(week * 7, week * 7 + 7).map((day) => {
              const count = counts.get(day.date) ?? 0;
              return (
                <td key={day.date} data-outside={!day.inCurrentMonth || undefined}>
                  {day.inCurrentMonth ? (
                    <div className="oa-calendar-cell" data-today={day.isToday || undefined}>
                      <time className="oa-calendar-number" dateTime={day.date} aria-current={day.isToday ? "date" : undefined}>{day.day}</time>
                      {count ? <span className="oa-calendar-marks"><span className="oa-visually-hidden">참여 일정 {count}개</span><span aria-hidden="true">{count}</span></span> : null}
                    </div>
                  ) : (
                    <span className="oa-calendar-cell oa-calendar-cell--outside" aria-hidden="true">{day.day}</span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReviewEditor({ entry, review, isEditing, anotherEditorOpen, userId, onEdit, onClose, onSave }: {
  entry: MyParticipationCalendarEntry;
  review: PersonalProgramReview | null;
  isEditing: boolean;
  anotherEditorOpen: boolean;
  userId: string;
  onEdit: () => void;
  onClose: () => void;
  onSave: (review: PersonalProgramReview) => void;
}) {
  const { repository } = useAppState();
  const id = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: boolean } | null>(null);
  const { program } = entry.snapshot;

  function start() {
    setBody(review?.body ?? "");
    setError(null);
    onEdit();
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function close() {
    onClose();
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || !entry.canReview) return;
    const text = body.trim();
    if (!text || text.length > PERSONAL_REVIEW_BODY_LIMIT) {
      setError({ message: "후기를 1~1,000자 이내로 입력해 주세요.", field: true });
      inputRef.current?.focus();
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      onSave(await repository.savePersonalProgramReview(program.id, userId, text, currentTimestamp()));
      close();
    } catch {
      setError({ message: "후기를 저장하지 못했습니다. 다시 시도해 주세요." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="oa-my-calendar__review">
      {review && !isEditing ? <p className="oa-my-calendar__review-copy">{review.body}</p> : null}
      {isEditing && entry.canReview ? (
        <form className="oa-my-calendar__review-form" aria-label={`${program.title} 후기`} onSubmit={(event) => void submit(event)} noValidate>
          <div className="oa-field">
            <label htmlFor={`${id}-body`}>내 후기</label>
            <textarea
              id={`${id}-body`}
              aria-describedby={error?.field ? `${id}-help ${id}-error` : `${id}-help`}
              aria-invalid={error?.field ? true : undefined}
              maxLength={PERSONAL_REVIEW_BODY_LIMIT}
              onChange={(event) => { setBody(event.target.value); setError(null); }}
              readOnly={saving}
              ref={inputRef}
              required
              rows={3}
              value={body}
            />
            <p className="oa-field-help" id={`${id}-help`}>나만 볼 수 있습니다. 최대 1,000자</p>
            {error ? <p className="oa-field-error" id={`${id}-error`} role="alert">{error.message}</p> : null}
          </div>
          <div className="oa-form-actions">
            <button className="oa-secondary-button" type="button" disabled={saving} onClick={close}>취소</button>
            <button className="oa-primary-button" type="submit" disabled={saving}>{saving ? "저장 중…" : "후기 저장"}</button>
          </div>
        </form>
      ) : entry.canReview ? (
        <button
          className="oa-secondary-button"
          type="button"
          ref={triggerRef}
          aria-label={`${review ? "후기 수정" : "후기 작성"} · ${program.title}`}
          disabled={anotherEditorOpen}
          onClick={start}
        >
          {review ? "후기 수정" : "후기 작성"}
        </button>
      ) : null}
    </div>
  );
}

function ParticipationMonthContent({ month, today, userId }: { month: string; today: string; userId: string }) {
  const query = useCallback((repo: OARepository) => repo.listMyParticipationCalendar(userId, month, currentTimestamp()), [userId, month]);
  const { data, loading, error, reload } = useRepositoryQuery(query, [userId, month]);
  const [editing, setEditing] = useState<string | null>(null);
  const [savedReviews, setSavedReviews] = useState<Record<string, PersonalProgramReview>>({});
  const [feedback, setFeedback] = useState("");

  if (loading) return <QueryLoading label="내 참여 일정을 불러오는 중입니다." />;
  if (error) return <QueryError title="참여 일정을 불러오지 못했습니다." message="잠시 후 다시 시도해 주세요." onRetry={reload} />;
  if (!data) return null;

  const entries = data;
  return (
    <>
      <ParticipationMonthGrid month={month} today={today} entries={entries} />
      <p className="oa-field-help" role="status">{feedback}</p>
      {entries.length ? (
        <ol className="oa-my-calendar__entries oa-editorial-list">
          {entries.map((entry) => {
            const programId = entry.snapshot.program.id;
            const review = savedReviews[programId] ?? entry.review;
            return (
              <li className="oa-my-calendar__entry" key={programId}>
                <ProgramEditorialLink snapshot={entry.snapshot} headingLevel="h3" />
                {entry.canReview || review ? (
                  <ReviewEditor
                    entry={entry}
                    review={review}
                    isEditing={editing === programId}
                    anotherEditorOpen={editing !== null && editing !== programId}
                    userId={userId}
                    onEdit={() => { setFeedback(""); setEditing(programId); }}
                    onClose={() => setEditing((current) => current === programId ? null : current)}
                    onSave={(saved) => {
                      setSavedReviews((current) => ({ ...current, [programId]: saved }));
                      setFeedback("후기를 저장했습니다.");
                    }}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : <QueryEmpty title="이달의 참여 일정이 없습니다." description="확정된 참여 일정이 생기면 여기에 표시됩니다." />}
    </>
  );
}

export function MyParticipationCalendar({ userId }: { userId: string }) {
  const searchParams = useSearchParams();
  const today = toInputDate(currentTimestamp());
  const requestedMonth = searchParams.get("month");
  const month = requestedMonth && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requestedMonth)
    ? requestedMonth
    : today.slice(0, 7);
  const monthLabel = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

  function monthHref(offset: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", shiftMonth(month, offset));
    return `/my?${params.toString()}#my-calendar`;
  }

  return (
    <section className="oa-section oa-my-calendar" id="my-calendar" aria-labelledby="my-calendar-title">
      <div className="oa-section-heading oa-my-calendar__heading"><h2 id="my-calendar-title">내 참여 일정</h2></div>
      <div className="oa-calendar-head oa-my-calendar__controls">
        <Link href={monthHref(-1)} aria-label="이전 달" scroll={false}>←</Link>
        <time dateTime={month}>{monthLabel}</time>
        <Link href={monthHref(1)} aria-label="다음 달" scroll={false}>→</Link>
      </div>
      <ParticipationMonthContent key={`${userId}:${month}`} userId={userId} month={month} today={today} />
    </section>
  );
}

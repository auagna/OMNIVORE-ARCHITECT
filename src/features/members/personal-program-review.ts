import { toInputDate } from "@/lib/format";
import { RepositoryError } from "@/lib/repositories/contracts";
import type { MyParticipationCalendarEntry, Participation, PersonalProgramReview, ProgramSnapshot } from "@/types";

export const PERSONAL_REVIEW_BODY_LIMIT = 1000;

export function canSavePersonalProgramReview(snapshot: ProgramSnapshot, confirmed: boolean, now: string): boolean {
  const { program } = snapshot;
  if (!confirmed) return false;
  if (program.status === "COMPLETED") return true;
  return (program.status === "OPEN" || program.status === "CLOSED") &&
    program.endAt !== null && Date.parse(program.endAt) <= Date.parse(now);
}

export function normalizePersonalReview(body: string): string {
  const normalized = body.trim();
  if (!normalized || normalized.length > PERSONAL_REVIEW_BODY_LIMIT) {
    throw new RepositoryError("VALIDATION", "후기를 1~1,000자로 입력해 주세요.");
  }
  return normalized;
}

export function getMyParticipationCalendarEntries(
  snapshots: readonly ProgramSnapshot[],
  participations: readonly Participation[],
  reviews: readonly PersonalProgramReview[],
  userId: string,
  month: string,
  now: string,
): MyParticipationCalendarEntry[] {
  const confirmed = new Set(participations.flatMap((item) =>
    item.userId === userId && item.status === "CONFIRMED" ? [item.programId] : [],
  ));
  const ownReviews = new Map(reviews.filter((review) => review.userId === userId).map((review) => [review.programId, review]));

  return snapshots
    .filter(({ program }) => confirmed.has(program.id) && program.status !== "DRAFT" && program.status !== "CANCELLED" &&
      toInputDate(program.startAt).slice(0, 7) === month)
    .sort((left, right) => Date.parse(left.program.startAt) - Date.parse(right.program.startAt))
    .map((snapshot) => ({
      snapshot,
      review: ownReviews.get(snapshot.program.id) ?? null,
      canReview: canSavePersonalProgramReview(snapshot, true, now),
    }));
}

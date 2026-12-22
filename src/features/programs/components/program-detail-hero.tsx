import { formatLongDate, formatProgramKind, formatTimeRange } from "@/lib/format";
import type { ParticipationStatus, ProgramSnapshot } from "@/types";
import { ProgramCover } from "./program-cover";

export interface ProgramDetailHeroProps {
  snapshot: ProgramSnapshot;
  participationStatus?: ParticipationStatus | null;
  headingLevel?: "h1" | "h3";
  showCover?: boolean;
}

export function ProgramDetailHero({
  snapshot,
  participationStatus = null,
  headingLevel = "h1",
  showCover = false,
}: ProgramDetailHeroProps) {
  const { program } = snapshot;
  const Heading = headingLevel;
  const meetingPoint = program.type === "GATHERING" ? program.detail.meetingPoint : null;

  return (
    <header className="oa-program-hero">
      {showCover ? <ProgramCover program={program} variant="detail" /> : null}
      <div className="oa-detail-code">
        <span className="oa-overline">{formatProgramKind(program)}</span>
        <span className="oa-overline">{program.code}</span>
      </div>
      <Heading className="oa-page-title oa-page-title--detail oa-detail-title-reveal">
        {program.title}
      </Heading>
      <dl className="oa-detail-logistics">
        <div>
          <dt className="oa-overline">WHEN</dt>
          <dd className="oa-detail-date">
            <time dateTime={program.startAt}>{formatLongDate(program.startAt)}</time>
            <span>{formatTimeRange(program.startAt, program.endAt)}</span>
          </dd>
        </div>
        <div>
          <dt className="oa-overline">WHERE</dt>
          <dd>
            <span>{program.location}</span>
            {meetingPoint ? <span className="oa-detail-meet">MEET · <span>{meetingPoint}</span></span> : null}
            {program.mapUrl ? <a href={program.mapUrl} target="_blank" rel="noreferrer" className="oa-label">MAP ↗</a> : null}
          </dd>
        </div>
      </dl>
      <div className="oa-detail-status">
        <p className="oa-status">{snapshot.displayStatus.replaceAll("_", " ")}</p>
        {participationStatus ? <p className="oa-meta oa-muted">PARTICIPATION / {participationStatus}</p> : null}
      </div>
    </header>
  );
}

import Link from "next/link";
import { formatProgramKind, formatShortDate, formatTime } from "@/lib/format";
import type { ProgramSnapshot } from "@/types";

export function ProgramEditorialLink({
  snapshot,
  action,
  headingLevel = "h3",
  dateInGroupHeading = false,
}: {
  snapshot: ProgramSnapshot;
  action?: string;
  headingLevel?: "h2" | "h3";
  dateInGroupHeading?: boolean;
}) {
  const { program, participantCounts, displayStatus } = snapshot;
  const Heading = headingLevel;
  const resolvedAction = action ?? "VIEW →";

  return (
    <article className="oa-editorial-item">
      <Link className="oa-editorial-link" href={`/program/${program.id}`}>
        <div className="oa-item-main">
          <p className="oa-overline">{formatProgramKind(program, "short")}</p>
          <Heading className="oa-item-title">{program.title}</Heading>
          <p className="oa-meta oa-item-logistics">
            <time dateTime={program.startAt}>{formatTime(program.startAt)}</time>
            <span>{program.location}</span>
            {displayStatus !== "RECRUITING" && displayStatus !== "OPEN" ? (
              <span>{displayStatus.replaceAll("_", " ")}</span>
            ) : null}
          </p>
        </div>
        <div className="oa-item-side">
          <time className={dateInGroupHeading ? "oa-visually-hidden oa-item-date" : "oa-meta oa-mono oa-item-date"} dateTime={program.startAt}>
            {formatShortDate(program.startAt)}
          </time>
          {program.capacity !== null ? (
            <p className="oa-meta oa-muted oa-mono">
              {String(participantCounts.confirmed).padStart(2, "0")} / {String(program.capacity).padStart(2, "0")}
            </p>
          ) : null}
          <p className="oa-item-action">{resolvedAction}</p>
        </div>
      </Link>
    </article>
  );
}

export function ProgramEditorialList({
  programs,
  headingLevel = "h2",
  dateInGroupHeading = false,
}: {
  programs: ProgramSnapshot[];
  headingLevel?: "h2" | "h3";
  dateInGroupHeading?: boolean;
}) {
  return (
    <div className="oa-editorial-list">
      {programs.map((program) => (
        <ProgramEditorialLink key={program.program.id} snapshot={program} headingLevel={headingLevel} dateInGroupHeading={dateInGroupHeading} />
      ))}
    </div>
  );
}

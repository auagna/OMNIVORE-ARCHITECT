import Link from "next/link";
import { formatProgramKind, formatShortDate, formatTime } from "@/lib/format";
import type { HomeRecordItem, ProgramSnapshot } from "@/types";
import { ProgramCover } from "../components/program-cover";

export function ProgramEditorialLink({
  snapshot,
  action,
  headingLevel = "h3",
  dateInGroupHeading = false,
  layout = "list",
}: {
  snapshot: ProgramSnapshot;
  action?: string;
  headingLevel?: "h2" | "h3";
  dateInGroupHeading?: boolean;
  layout?: "list" | "feature" | "row";
}) {
  const { program, participantCounts, displayStatus } = snapshot;
  const Heading = headingLevel;
  const resolvedAction = action ?? "VIEW →";
  const date = formatShortDate(program.startAt);

  return (
    <article className="oa-editorial-item">
      <Link className="oa-editorial-link" data-layout={layout} href={`/program/${program.id}`}>
        {layout !== "list" ? <ProgramCover program={program} variant={layout} /> : null}
        <div className="oa-item-main">
          {layout === "list" ? <p className="oa-overline">{formatProgramKind(program, "short")}</p> : null}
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
            {date}
          </time>
          {program.capacity !== null ? (
            <p className="oa-meta oa-muted oa-mono">
              {String(participantCounts.confirmed).padStart(2, "0")} / {String(program.capacity).padStart(2, "0")}
            </p>
          ) : null}
          {layout !== "row" ? <p className="oa-item-action">{resolvedAction}</p> : null}
        </div>
      </Link>
    </article>
  );
}

export function RecordEditorialLink({ item, number }: { item: HomeRecordItem; number: number }) {
  const { program, record } = item;
  return (
    <article className="oa-editorial-item">
      <Link className="oa-editorial-link" data-layout="row" href={`/program/${program.id}?tab=record`}>
        <ProgramCover program={program} variant="row" label={`RECORD / ${String(number).padStart(3, "0")}`} />
        <div className="oa-item-main">
          <h3 className="oa-item-title">{record.what}</h3>
        </div>
        <div className="oa-item-side">
          <time className="oa-meta oa-mono oa-item-date" dateTime={record.createdAt}>{formatShortDate(record.createdAt)}</time>
          <span className="oa-item-action">READ →</span>
        </div>
      </Link>
    </article>
  );
}

export function ProgramEditorialList({
  programs,
  headingLevel = "h2",
  dateInGroupHeading = false,
  withCovers = false,
}: {
  programs: ProgramSnapshot[];
  headingLevel?: "h2" | "h3";
  dateInGroupHeading?: boolean;
  withCovers?: boolean;
}) {
  return (
    <div className="oa-editorial-list">
      {programs.map((program) => (
        <ProgramEditorialLink key={program.program.id} snapshot={program} headingLevel={headingLevel} dateInGroupHeading={dateInGroupHeading} layout={withCovers ? "row" : "list"} />
      ))}
    </div>
  );
}

import { useId } from "react";
import { formatLongDate, toInputDate } from "@/lib/format";
import type { ProgramSnapshot } from "@/types";
import { ProgramEditorialList } from "./program-editorial-link";

export function ProgramSchedule({ programs }: { programs: readonly ProgramSnapshot[] }) {
  const id = useId();
  const days = new Map<string, { label: string; programs: ProgramSnapshot[] }>();

  for (const snapshot of programs) {
    const startAt = snapshot.program.startAt;
    const date = toInputDate(startAt);
    const day = days.get(date);

    if (day) {
      day.programs.push(snapshot);
    } else {
      days.set(date, { label: formatLongDate(startAt), programs: [snapshot] });
    }
  }

  return (
    <div className="oa-program-schedule">
      {Array.from(days, ([date, day]) => {
        const headingId = `${id}-${date}`;

        return (
          <section className="oa-program-schedule__group" aria-labelledby={headingId} key={date}>
            <div className="oa-section-heading">
              <h2 className="oa-mono" id={headingId}><time dateTime={date}>{day.label}</time></h2>
            </div>
            <ProgramEditorialList programs={day.programs} headingLevel="h3" dateInGroupHeading withCovers />
          </section>
        );
      })}
    </div>
  );
}

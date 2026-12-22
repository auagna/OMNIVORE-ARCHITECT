import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CalendarAgenda } from "@/features/programs/components/calendar-agenda";
import { ProgramDetailHero } from "@/features/programs/components/program-detail-hero";
import { buildProgramSnapshot } from "@/features/programs/model";
import { ProgramEditorialLink, RecordEditorialLink } from "@/features/programs/views/program-editorial-link";
import { createMockRepositoryState, MOCK_PROGRAM_IDS } from "@/lib/repositories/mock-data";

function snapshotFor(id: string) {
  const { programs, users, participations, records } = createMockRepositoryState();
  const program = programs.find((item) => item.id === id);
  if (!program) throw new Error("Missing program fixture");
  return buildProgramSnapshot(program, users, participations, records, "2026-08-10T00:00:00Z");
}

describe("Program category labels", () => {
  it("keeps the NEXT category on its cover, not above the title", () => {
    const snapshot = snapshotFor(MOCK_PROGRAM_IDS.reading);
    render(<ProgramEditorialLink snapshot={snapshot} layout="feature" action="DETAIL →" />);
    expect(screen.getByText("READING")).toHaveClass("oa-cover-label");
    expect(screen.getByRole("heading").previousElementSibling).toBeNull();
    expect(screen.getByRole("heading").nextElementSibling).toHaveTextContent("19:30연남동 OA ROOM");
    expect(screen.getByRole("link")).toHaveAttribute("href", `/program/${snapshot.program.id}`);
  });

  it("links the numbered FROM OMNIVORE cover and text to the same record", () => {
    const { program } = snapshotFor(MOCK_PROGRAM_IDS.talk);
    const record = createMockRepositoryState().records.find((item) => item.programId === program.id);
    if (!record) throw new Error("Missing record fixture");
    render(<RecordEditorialLink item={{ program, record }} number={27} />);
    const link = screen.getByRole("link", { name: /READ →/ });
    expect(link).toHaveAttribute("href", `/program/${program.id}?tab=record`);
    expect(screen.getByText("RECORD / 027")).toHaveClass("oa-cover-label");
    expect(link.querySelector("img")).toHaveAttribute("alt", "");
    expect(screen.getByRole("heading", { name: record.what }).closest("a")).toBe(link);
    expect(link.querySelector("time")).toHaveAttribute("datetime", record.createdAt);
  });

  it("uses cover rows under the selected calendar date without repeating the date", () => {
    const snapshot = snapshotFor(MOCK_PROGRAM_IDS.exhibition);
    const { rerender } = render(<CalendarAgenda date="2026-08-22" programs={[snapshot]} />);
    expect(screen.getByRole("region", { name: "22 AUG" })).toBeVisible();
    expect(screen.getByText("EXHIBITION")).toHaveClass("oa-cover-label");
    const title = screen.getByRole("heading", { name: snapshot.program.title });
    expect(title.nextElementSibling).toHaveTextContent("14:00리움미술관");
    expect(screen.getByRole("link").querySelector(".oa-item-date")).toHaveClass("oa-visually-hidden");
    rerender(<CalendarAgenda date="2026-08-23" programs={[]} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/선택한 날짜에 예정된 Program이 없습니다/)).toBeVisible();
  });

  it.each([
    [MOCK_PROGRAM_IDS.exhibition, "EXHIBITION", "14:00", "리움미술관"],
    [MOCK_PROGRAM_IDS.workshop, "WORKSHOP", "13:00", "을지로 목공 작업실"],
  ])("puts the short category on the cover and logistics below the title for %s", (id, label, time, place) => {
    const snapshot = snapshotFor(id);
    const { rerender } = render(<ProgramEditorialLink snapshot={snapshot} layout="row" />);
    const link = screen.getByRole("link");
    const heading = screen.getByRole("heading", { name: snapshot.program.title });
    const coverLabel = screen.getByText(label);
    expect(coverLabel.closest("a")).toBe(link);
    expect(link).toHaveAttribute("href", `/program/${id}`);
    expect(coverLabel.parentElement?.querySelector("img")).toHaveAttribute("alt", "");
    expect(heading.previousElementSibling).toBeNull();
    expect(heading.nextElementSibling).toHaveTextContent(time);
    expect(heading.nextElementSibling).toHaveTextContent(place);
    expect(link).not.toHaveTextContent(/GATHERING|RECRUITING|VIEW/);

    rerender(<ProgramDetailHero snapshot={snapshot} showCover />);
    expect(screen.getByText(`GATHERING / ${label}`)).toBeVisible();
    expect(document.querySelector("header img")).toBeInTheDocument();
    rerender(<ProgramDetailHero snapshot={snapshot} />);
    expect(document.querySelector("header img")).not.toBeInTheDocument();
  });

  it.each([
    [MOCK_PROGRAM_IDS.exhibition, "EXHIBITION", "GATHERING / EXHIBITION"],
    [MOCK_PROGRAM_IDS.workshop, "WORKSHOP", "GATHERING / WORKSHOP"],
    [MOCK_PROGRAM_IDS.reading, "READING", "READING"],
    [MOCK_PROGRAM_IDS.talk, "TALK", "TALK"],
  ])("keeps the label above the list title short for %s", (id, label, fullLabel) => {
    const snapshot = snapshotFor(id);
    const { rerender } = render(<ProgramEditorialLink snapshot={snapshot} />);
    const title = screen.getByRole("heading", { name: snapshot.program.title });
    expect(title.previousElementSibling?.textContent).toBe(label);
    expect(screen.getByRole("link")).not.toHaveTextContent(/GATHERING|RECRUITING/);

    rerender(<ProgramDetailHero snapshot={snapshot} />);
    expect(screen.getByText(fullLabel)).toBeVisible();
    expect(screen.getByText(snapshot.displayStatus)).toBeVisible();
  });

  it("formats multi-word categories and keeps cancellation separate from the label", () => {
    const snapshot = snapshotFor(MOCK_PROGRAM_IDS.exhibition);
    if (snapshot.program.type !== "GATHERING") throw new Error("Expected a gathering");
    snapshot.program.detail.category = "FIELD_TRIP";
    snapshot.program.status = "CANCELLED";
    snapshot.displayStatus = "CANCELLED";
    const { rerender } = render(<ProgramEditorialLink snapshot={snapshot} />);
    expect(screen.getByRole("heading").previousElementSibling?.textContent).toBe("FIELD TRIP");
    expect(screen.getByText(/CANCELLED/)).toBeVisible();

    rerender(<ProgramDetailHero snapshot={snapshot} />);
    expect(screen.getByText("GATHERING / FIELD TRIP")).toBeVisible();
    expect(screen.getByText("CANCELLED")).toBeVisible();
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MonthCalendar } from "@/features/programs/components/month-calendar";

describe("MonthCalendar interaction", () => {
  it("links each day to the filtered Explore calendar without auto-selecting a day", () => {
    render(<MonthCalendar month="2026-08" selectedDate={null} scope="MINE" programs={[]}
      today="2026-08-08" filters={{ type: "GATHERING", category: "WORKSHOP" }} />);
    expect(screen.queryByRole("link", { current: "date" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /2026년 8월 29일/ })).toHaveAttribute(
      "href", "/programs?view=calendar&month=2026-08&scope=mine&date=2026-08-29&type=GATHERING&category=WORKSHOP",
    );
  });

  it("keeps the semantic table and an immediate selected state", () => {
    render(
      <MonthCalendar
        month="2026-08"
        selectedDate="2026-08-08"
        scope="ALL"
        programs={[]}
        today="2026-08-08"
      />,
    );

    expect(screen.getByRole("table")).toBeVisible();
    const dayLinks = screen.getAllByRole("link");
    expect(dayLinks[0]).not.toHaveAttribute("data-motion-cell");
    expect(screen.getByRole("link", { name: /2026년 8월 8일/ })).toHaveAttribute(
      "aria-current",
      "date",
    );
  });
});

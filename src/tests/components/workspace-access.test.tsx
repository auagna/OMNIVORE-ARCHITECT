import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceAccess } from "@/features/app-state/workspace-access";
import { browseDestination } from "@/lib/auth/browse-destination";

const state = { mode: "supabase", currentUserId: null as string | null, sessionLoading: false };
let path = "/";
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/features/app-state/app-state-provider", () => ({ useAppState: () => state }));
vi.mock("@/components/ui", () => ({ OAParticleWordmark: () => <h1>OMNIVORE ARCHITECT</h1> }));

const load = vi.fn();
function DataPage() {
  load();
  return <p>program data</p>;
}
const page = () => <WorkspaceAccess><DataPage /></WorkspaceAccess>;

beforeEach(() => {
  load.mockReset();
  path = "/";
  search = "";
  Object.assign(state, { mode: "supabase", currentUserId: null, sessionLoading: false });
});

describe("Hosted workspace sign-in", () => {
  it.each([
    ["/", ""], ["/calendar", "scope=mine&month=2026-12"],
    ["/programs", "type=GATHERING&category=STUDY"],
    ["/program/test-123", "tab=record"], ["/members", ""],
  ])("does not mount the data query before sign-in at %s", (route, query) => {
    path = route;
    search = query;
    state.sessionLoading = true;
    const view = render(page());
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    state.sessionLoading = false;
    view.rerender(page());
    expect(load).not.toHaveBeenCalled();
    const href = screen.getByRole("link", { name: "LOGIN →" }).getAttribute("href")!;
    const login = new URL(href, window.location.origin);
    expect(login.pathname).toBe("/login");
    expect(browseDestination(login.search)).toBe(query ? `${route}?${query}` : route);
    state.currentUserId = "signed-in";
    view.rerender(page());
    expect(screen.getByText("program data")).toBeVisible();
    state.currentUserId = null;
    view.rerender(page());
    expect(screen.queryByText("program data")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "LOGIN →" })).toBeVisible();
  });

  it.each(["//outside.test", "https://outside.test", "javascript:alert(1)", "/admin", "/program/../admin", "/login", "constructor"])(
    "rejects unknown return destinations: %s", (target) => {
      expect(browseDestination(new URLSearchParams({ next: target }).toString())).toBe("/");
    },
  );

  it("keeps About and the mock runtime accessible", () => {
    path = "/about";
    const view = render(page());
    expect(screen.getByText("program data")).toBeVisible();
    state.mode = "mock";
    path = "/programs";
    view.rerender(page());
    expect(screen.getByText("program data")).toBeVisible();
  });
});

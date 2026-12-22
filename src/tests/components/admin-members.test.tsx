import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminMembers } from "@/app/admin/admin-members";
import type { OARepository } from "@/lib/repositories";
import { createMockRepositoryState } from "@/lib/repositories/mock-data";

const useAppState = vi.fn();
const useRepositoryQuery = vi.fn();
const setMemberRole = vi.fn<OARepository["setMemberRole"]>();
const approvePendingMember = vi.fn();

vi.mock("@/features/app-state/app-state-provider", () => ({
  useAppState: () => useAppState(),
  useRepositoryQuery: (...arguments_: unknown[]) => useRepositoryQuery(...arguments_),
}));

async function openRoleDialog(filter: "MEMBER" | "ADMIN") {
  const user = userEvent.setup();
  render(<AdminMembers />);
  const dialog = screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement;
  // Older jsdom versions lack modal methods.
  dialog.showModal ??= () => { dialog.open = true; };
  dialog.close ??= () => { dialog.open = false; };
  await user.click(screen.getByRole("button", { name: filter }));
  const action = filter === "MEMBER" ? "권한 부여" : "권한 해제";
  const trigger = screen.getByRole("button", { name: new RegExp(`운영진 ${action}$`) });
  await user.click(trigger);
  expect(dialog.open).toBe(true);
  return {
    user, dialog, trigger,
    confirm: within(dialog).getByRole("button", { name: action }),
    cancel: within(dialog).getByRole("button", { name: "취소" }),
  };
}

describe("AdminMembers", () => {
  beforeEach(() => {
    const state = createMockRepositoryState();
    const pendingUser = state.users.find((user) => user.status === "PENDING");
    if (!pendingUser) throw new Error("Missing pending Member fixture");
    useAppState.mockReset();
    useRepositoryQuery.mockReset();
    setMemberRole.mockReset().mockResolvedValue(undefined);
    approvePendingMember.mockReset();
    useAppState.mockReturnValue({
      repository: { approvePendingMember, setMemberRole },
      currentUserId: "user-admin",
    });
    useRepositoryQuery.mockReturnValue({
      data: [
        pendingUser,
        { ...pendingUser, id: "member", name: "테스트회원", email: "member@example.com", status: "MEMBER" },
        { ...pendingUser, id: "other", name: "테스트운영진", email: "other@example.com", status: "ADMIN" },
        { ...pendingUser, id: "user-admin", name: "본인", email: "self@example.com", status: "ADMIN" },
      ].map((user) => ({ user, participatingSeasons: ["3기"] })),
      loading: false,
      error: null,
      reload: vi.fn(),
    });
  });

  it("includes the Member name in the approval button's accessible name", () => {
    render(<AdminMembers />);

    const pendingName = "서지안";
    expect(screen.getByText(pendingName)).toBeVisible();
    expect(
      screen.getByRole("button", { name: `${pendingName} APPROVE →` }),
    ).toHaveTextContent("APPROVE →");
  });

  it("only approves a pending account, without granting admin access", async () => {
    const user = userEvent.setup();
    render(<AdminMembers />);
    expect(screen.queryByRole("button", { name: /운영진 권한/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /APPROVE →/ }));
    expect(approvePendingMember).toHaveBeenCalledOnce();
    expect(setMemberRole).not.toHaveBeenCalled();
  });

  it("identifies the account and consequences before granting access and allows cancellation", async () => {
    const { user, dialog, cancel } = await openRoleDialog("MEMBER");
    expect(dialog).toHaveAccessibleDescription(/테스트회원.*member@example\.com.*모든 프로그램 대화/);
    expect(cancel).toHaveFocus();
    await user.click(cancel);
    expect(dialog.open).toBe(false);
    expect(setMemberRole).not.toHaveBeenCalled();
  });

  it("blocks repeated grants while waiting for the repository", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    setMemberRole.mockReturnValueOnce(pending);
    const { user, trigger, dialog, confirm, cancel } = await openRoleDialog("MEMBER");
    await user.click(confirm);
    expect(trigger).toBeDisabled();
    expect(confirm).toBeDisabled();
    expect(cancel).toBeDisabled();
    await user.click(confirm);
    expect(setMemberRole).toHaveBeenCalledOnce();
    expect(setMemberRole).toHaveBeenCalledWith("member", "ADMIN", "user-admin");
    await act(async () => { finish(); await pending; });
    expect(dialog.open).toBe(false);
    expect(screen.getByRole("status")).toHaveTextContent("운영진 권한을 부여했습니다");
  });

  it("only revokes another admin's access and keeps server errors inside the dialog", async () => {
    setMemberRole.mockRejectedValueOnce(new Error("운영진 권한이 필요합니다."));
    const { user, dialog, confirm } = await openRoleDialog("ADMIN");
    expect(screen.getByText("내 계정")).toBeVisible();
    expect(screen.queryByRole("button", { name: /본인 운영진 권한 해제/ })).not.toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(/테스트운영진.*other@example\.com.*일반 회원 자격/);
    await user.click(confirm);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("운영진 권한이 필요합니다.");
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(setMemberRole).toHaveBeenLastCalledWith("other", "MEMBER", "user-admin");
    expect(dialog.open).toBe(false);
    expect(screen.getByRole("status")).toHaveTextContent("운영진 권한을 해제했습니다");
  });
});

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignOutButton } from "@/components/layout/sign-out-button";

const signOut = vi.fn<() => Promise<void>>();
const replace = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/features/app-state/app-state-provider", () => ({
  useAppState: () => ({ signOut }),
}));

async function openConfirmation() {
  const user = userEvent.setup();
  render(<SignOutButton>로그아웃</SignOutButton>);
  const dialog = screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement;
  // Older jsdom versions omit the modal APIs. Keep the fallback local to this dialog.
  dialog.showModal ??= () => { dialog.open = true; };
  dialog.close ??= () => { dialog.open = false; };
  const trigger = screen.getByRole("button", { name: "로그아웃" });
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "로그아웃할까요?" })).toBe(dialog);
  return {
    user, trigger, dialog,
    cancel: within(dialog).getByRole("button", { name: "취소" }),
    confirm: within(dialog).getByRole("button", { name: "로그아웃" }),
  };
}

describe("SignOutButton", () => {
  beforeEach(() => {
    signOut.mockReset().mockResolvedValue(undefined);
    replace.mockClear();
  });

  it("keeps the session when the focused cancel button is activated", async () => {
    const { user, cancel, dialog } = await openConfirmation();
    expect(dialog).toHaveAccessibleDescription(/이 브라우저에서만 로그아웃/);
    expect(cancel).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(dialog.open).toBe(false);
    expect(signOut).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("blocks repeated submissions and replaces the route only after success", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    signOut.mockReturnValueOnce(pending);
    const { user, trigger, dialog, confirm, cancel } = await openConfirmation();
    await user.click(confirm);
    expect(trigger).toBeDisabled();
    expect(cancel).toBeDisabled();
    expect(confirm).toBeDisabled();
    await user.click(confirm);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();

    await act(async () => { finish(); await pending; });
    expect(dialog.open).toBe(false);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("keeps the dialog open after failure and allows a successful retry", async () => {
    signOut.mockRejectedValueOnce(new Error("network error"));
    const { user, dialog, confirm, cancel } = await openConfirmation();
    await user.click(confirm);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/로그아웃하지 못했습니다/);
    expect(dialog.open).toBe(true);
    expect(confirm).toBeEnabled();
    expect(cancel).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();

    await user.click(confirm);
    expect(signOut).toHaveBeenCalledTimes(2);
    expect(dialog.open).toBe(false);
    expect(replace).toHaveBeenCalledWith("/login");
  });
});

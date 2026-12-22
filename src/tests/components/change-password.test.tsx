import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ChangePassword } from "@/features/members/components/change-password";
import { PasswordChangeError } from "@/lib/auth/types";

const useAppState = vi.fn();
const changePassword = vi.fn();
vi.mock("@/features/app-state/app-state-provider", () => ({
  useAppState: () => useAppState(),
}));

const session = { mode: "supabase", currentUserId: "member", sessionLoading: false, changePassword };

async function openForm() {
  const user = userEvent.setup();
  render(<ChangePassword />);
  const toggle = screen.getByRole("button", { name: "비밀번호 변경" });
  await user.click(toggle);
  const current = screen.getByLabelText("현재 비밀번호");
  const next = screen.getByLabelText("새 비밀번호");
  const confirm = screen.getByLabelText("새 비밀번호 확인");
  const save = screen.getByRole("button", { name: "새 비밀번호 저장" });
  function fill(oldValue = "old value", newValue = "new value", confirmation = newValue) {
    fireEvent.change(current, { target: { value: oldValue } });
    fireEvent.change(next, { target: { value: newValue } });
    fireEvent.change(confirm, { target: { value: confirmation } });
  }
  return { user, toggle, current, next, confirm, save, fill };
}

describe("ChangePassword", () => {
  beforeEach(() => {
    changePassword.mockReset();
    useAppState.mockReturnValue(session);
  });

  it.each([{ mode: "mock" }, { currentUserId: null }, { sessionLoading: true }])(
    "hides password changes without a signed-in production session (case %#)",
    (overrides) => {
      useAppState.mockReturnValue({ ...session, ...overrides });
      const { container } = render(<ChangePassword />);
      expect(container).toBeEmptyDOMElement();
    },
  );

  it.each([
    ["", "new value", "new value", "현재 비밀번호", /현재 비밀번호를 입력/],
    ["old value", "short", "short", "새 비밀번호", /6자 이상.*최소 6자/],
    ["old value", "old value", "old value", "새 비밀번호", /현재 비밀번호와 다른/],
    ["old value", "new value", "different", "새 비밀번호 확인", /일치하지 않습니다/],
  ] as const)("focuses and describes invalid fields without submitting (case %#)", async (old, next, confirm, label, message) => {
    const form = await openForm();
    form.fill(old, next, confirm);
    await form.user.click(form.save);
    const invalid = screen.getByLabelText(label);
    expect(invalid).toHaveFocus();
    expect(invalid).toHaveAttribute("aria-invalid", "true");
    expect(invalid).toHaveAccessibleDescription(message);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("focuses a rejected current password and clears the error on edit", async () => {
    changePassword.mockRejectedValueOnce(new PasswordChangeError("INVALID_CURRENT_PASSWORD"));
    const form = await openForm();
    form.fill();
    await form.user.click(form.save);
    await waitFor(() => expect(form.current).toHaveFocus());
    expect(form.current).toHaveAccessibleDescription(/현재 비밀번호가 맞지 않습니다/);
    await form.user.clear(form.current);
    expect(form.current).not.toHaveAttribute("aria-invalid");
    expect(form.save).toBeEnabled();
  });

  it("reports a session change without showing a success message", async () => {
    changePassword.mockRejectedValueOnce(new PasswordChangeError("SESSION_CHANGED"));
    const form = await openForm();
    form.fill();
    await form.user.click(form.save);
    expect(await screen.findByRole("alert")).toHaveTextContent("다시 로그인해 주세요");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("sends only the two passwords once, then unmounts the inputs and restores focus", async () => {
    let resolve!: () => void;
    const pending = new Promise<void>((done) => { resolve = done; });
    changePassword.mockReturnValueOnce(pending);
    const form = await openForm();
    expect(form.current).toHaveAttribute("autocomplete", "current-password");
    expect(form.next).toHaveAccessibleDescription(/최소 6자/);
    expect(form.confirm).toHaveAttribute("autocomplete", "new-password");
    form.fill(" old value ", " new value ");
    await form.user.click(form.save);
    expect(form.save).toBeDisabled();
    expect(form.current).toHaveAttribute("readonly");
    expect(screen.getByRole("status")).toHaveTextContent("변경하고 있습니다");
    fireEvent.submit(screen.getByRole("form", { name: "비밀번호 변경" }));
    expect(changePassword).toHaveBeenCalledTimes(1);
    expect(changePassword).toHaveBeenCalledWith({ currentPassword: " old value ", newPassword: " new value " });

    await act(async () => { resolve(); await pending; });
    expect(form.toggle).toHaveFocus();
    expect(form.toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("status")).toHaveTextContent("비밀번호를 변경했습니다");
    expect(screen.queryByLabelText("현재 비밀번호")).not.toBeInTheDocument();
    await form.user.click(form.toggle);
    expect(screen.getByLabelText("현재 비밀번호")).toHaveValue("");
    expect(screen.getByLabelText("새 비밀번호")).toHaveValue("");
    expect(screen.getByLabelText("새 비밀번호 확인")).toHaveValue("");
  });
});

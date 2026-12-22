import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";

const client = { request: vi.fn(), save: vi.fn(), verify: vi.fn(), dispose: vi.fn() };
const state = { mode: "supabase", listAuthSeasons: vi.fn().mockResolvedValue([]) };
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/features/app-state/app-state-provider", () => ({ useAppState: () => state }));
vi.mock("@/lib/auth/password-recovery", () => ({
  createPasswordRecovery: () => client,
  RECOVERY_PATH: "/reset-password",
}));

describe("email password recovery", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/reset-password");
    client.verify.mockResolvedValue(true);
    state.mode = "supabase";
  });
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("exposes recovery from login, not signup or the mock identity picker", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<LoginPage />);
    expect(screen.getByRole("link", { name: "비밀번호 찾기" })).toHaveAttribute("href", "/reset-password");
    await user.click(screen.getByRole("button", { name: "JOIN" }));
    expect(screen.queryByText("비밀번호 찾기")).toBeNull();
    state.mode = "mock";
    rerender(<LoginPage />);
    expect(screen.queryByText("비밀번호 찾기")).toBeNull();
  });

  it("validates email, handles rate limits and gives a neutral response", async () => {
    const user = userEvent.setup();
    client.request.mockRejectedValueOnce({ status: 429 });
    render(<ResetPasswordPage />);
    const send = await screen.findByRole("button", { name: "재설정 링크 받기" });
    const email = screen.getByLabelText("이메일");
    await user.click(send);
    expect(email).toHaveFocus();
    expect(client.request).not.toHaveBeenCalled();
    await user.type(email, "member@oa.test");
    await user.click(send);
    expect(await screen.findByRole("alert")).toHaveTextContent("잠시 후");
    await user.click(send);
    expect(await screen.findByRole("status")).toHaveTextContent("가입한 이메일이라면");
    expect(client.request).toHaveBeenCalledWith("member@oa.test");
    expect(client.verify).not.toHaveBeenCalled();
    expect(client.save).not.toHaveBeenCalled();
  });

  it.each(["?error=access_denied#error_code=otp_expired", "?code=old"])("blocks an invalid callback %s", async (query) => {
    client.verify.mockResolvedValue(false);
    window.history.replaceState(null, "", "/reset-password" + query);
    const user = userEvent.setup();
    render(<ResetPasswordPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("만료");
    expect(window.location.search + window.location.hash).toBe("");
    expect(screen.queryByLabelText("새 비밀번호")).toBeNull();
    await user.click(screen.getByRole("button", { name: "링크 다시 요청하기" }));
    expect(screen.getByLabelText("이메일")).toBeVisible();
  });

  it("exchanges the one-time code once and validates both password fields", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/reset-password?code=single-use");
    render(<StrictMode><ResetPasswordPage /></StrictMode>);
    const password = await screen.findByLabelText("새 비밀번호");
    const save = screen.getByRole("button", { name: "비밀번호 저장" });
    expect(client.verify).toHaveBeenCalledOnce();
    expect(window.location.search).toBe("");
    await user.click(save);
    expect(password).toHaveFocus();
    await user.type(password, "new password");
    await user.click(save);
    expect(screen.getByLabelText("새 비밀번호 확인")).toHaveFocus();
    expect(client.save).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("새 비밀번호 확인"), "new password");
    await user.click(save);
    expect(client.save).toHaveBeenCalledWith("new password");
    expect(await screen.findByRole("link", { name: "로그인하기" })).toHaveAttribute("href", "/login");
    expect(screen.queryByLabelText("새 비밀번호")).toBeNull();
  });
});

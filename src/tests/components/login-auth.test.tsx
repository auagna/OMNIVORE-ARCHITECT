import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "@/app/(auth)/login/page";

const push = vi.fn();
const useAppState = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/features/app-state/app-state-provider", () => ({
  useAppState: () => useAppState(),
}));

const SEASON_ID = "11111111-1111-4111-8111-111111111111";

describe("LoginPage", () => {
  beforeEach(() => {
    push.mockReset();
    useAppState.mockReset();
  });

  it("retains the two mock identity controls", () => {
    useAppState.mockReturnValue({ mode: "mock", signInMock: vi.fn() });
    render(<LoginPage />);

    expect(screen.getByRole("button", { name: "CONTINUE AS MEMBER →" })).toBeVisible();
    expect(screen.getByRole("button", { name: "CONTINUE AS ADMIN →" })).toBeVisible();
  });

  it("focuses and describes the first invalid production signup field", async () => {
    const user = userEvent.setup();
    useAppState.mockReturnValue({
      mode: "supabase",
      listAuthSeasons: vi.fn().mockResolvedValue([
        { id: SEASON_ID, name: "3기", isCurrent: true },
      ]),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
    });
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "JOIN" }));
    await screen.findByRole("checkbox", { name: /3기/ });
    await user.click(screen.getByRole("button", { name: "JOIN →" }));

    const name = screen.getByRole("textbox", { name: "이름" });
    expect(name).toHaveFocus();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("오류 · 이름을 입력해 주세요.")).toHaveAttribute("id", "name-error");
  });

  it("explains and checks the minimum password length only for signup", async () => {
    const user = userEvent.setup();
    const signUp = vi.fn();
    const signInWithPassword = vi.fn();
    useAppState.mockReturnValue({
      mode: "supabase",
      listAuthSeasons: vi.fn().mockResolvedValue([{ id: SEASON_ID, name: "3기", isCurrent: true }]),
      signInWithPassword,
      signUp,
    });
    render(<LoginPage />);

    expect(screen.queryByText(/최소 6자/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "JOIN" }));
    const password = screen.getByLabelText("비밀번호");
    expect(password).toHaveAccessibleDescription(/최소 6자.*다른 사이트/);
    expect(password).toHaveAttribute("minlength", "6");
    await user.type(screen.getByLabelText("이름"), "김유진");
    await user.type(screen.getByLabelText("이메일"), "new@oa.test");
    await user.type(password, "short");
    await user.click(await screen.findByRole("checkbox", { name: /3기/ }));
    await user.click(screen.getByRole("button", { name: "JOIN →" }));

    expect(signUp).not.toHaveBeenCalled();
    expect(password).toHaveFocus();
    expect(password).toHaveAttribute("aria-invalid", "true");
    expect(password).toHaveAccessibleDescription(/오류 · 비밀번호를 6자 이상 입력해 주세요.*최소 6자/);
    await user.type(password, "1");
    expect(password).not.toHaveAttribute("aria-invalid");
    expect(password).toHaveAccessibleDescription(/^최소 6자/);

    await user.click(screen.getByRole("button", { name: "LOGIN" }));
    expect(screen.queryByText(/최소 6자/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("비밀번호")).not.toHaveAttribute("minlength");
    await user.clear(screen.getByLabelText("이메일"));
    await user.type(screen.getByLabelText("이메일"), "new@oa.test");
    await user.clear(screen.getByLabelText("비밀번호"));
    await user.type(screen.getByLabelText("비밀번호"), "short");
    await user.click(screen.getByRole("button", { name: "LOGIN →" }));
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "new@oa.test", password: "short" });
  });

  it("resumes the selected calendar after a hosted login", async () => {
    const user = userEvent.setup();
    useAppState.mockReturnValue({
      mode: "supabase",
      listAuthSeasons: vi.fn().mockResolvedValue([]),
      signInWithPassword: vi.fn().mockResolvedValue(undefined),
    });
    window.history.replaceState(null, "", "/login?next=%2Fcalendar%3Fscope%3Dmine");
    try {
      render(<LoginPage />);
      await user.type(screen.getByLabelText("이메일"), "member@oa.test");
      await user.type(screen.getByLabelText("비밀번호"), "example");
      await user.click(screen.getByRole("button", { name: "LOGIN →" }));
      expect(push).toHaveBeenCalledWith("/calendar?scope=mine");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("submits all selected seasons and keeps email-confirmation guidance on screen", async () => {
    const user = userEvent.setup();
    const signUp = vi.fn().mockResolvedValue({
      status: "EMAIL_CONFIRMATION_REQUIRED",
      userId: "new-user",
    });
    useAppState.mockReturnValue({
      mode: "supabase",
      listAuthSeasons: vi.fn().mockResolvedValue([
        { id: SEASON_ID, name: "3기", isCurrent: true },
      ]),
      signInWithPassword: vi.fn(),
      signUp,
    });
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "JOIN" }));
    await user.type(screen.getByRole("textbox", { name: "이름" }), "김유진");
    await user.type(screen.getByRole("textbox", { name: "이메일" }), "new@oa.test");
    await user.type(screen.getByLabelText("비밀번호"), "secret");
    await user.click(await screen.findByRole("checkbox", { name: /3기/ }));
    await user.click(screen.getByRole("button", { name: "JOIN →" }));

    expect(signUp).toHaveBeenCalledWith({
      name: "김유진",
      email: "new@oa.test",
      password: "secret",
      seasonIds: [SEASON_ID],
    });
    expect(await screen.findByRole("status")).toHaveTextContent("이메일의 확인 링크");
    expect(screen.getByRole("status")).toHaveTextContent("이미 가입하셨다면 기존 비밀번호로 로그인");
    expect(push).not.toHaveBeenCalled();
  });

  it("routes an immediately signed-in registration to the pending approval state", async () => {
    const user = userEvent.setup();
    useAppState.mockReturnValue({
      mode: "supabase",
      listAuthSeasons: vi.fn().mockResolvedValue([
        { id: SEASON_ID, name: "3기", isCurrent: true },
      ]),
      signInWithPassword: vi.fn(),
      signUp: vi.fn().mockResolvedValue({
        status: "SIGNED_IN",
        userId: "new-user",
      }),
    });
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "JOIN" }));
    await user.type(screen.getByRole("textbox", { name: "이름" }), "김유진");
    await user.type(screen.getByRole("textbox", { name: "이메일" }), "new@oa.test");
    await user.type(screen.getByLabelText("비밀번호"), "secret");
    await user.click(await screen.findByRole("checkbox", { name: /3기/ }));
    await user.click(screen.getByRole("button", { name: "JOIN →" }));

    expect(push).toHaveBeenCalledWith("/my?registered=1");
  });
});

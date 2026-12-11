import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
afterEach(cleanup);
import "../i18n";
import en from "../i18n/en.json";

const api = { signUpWithPassword: vi.fn(async () => {}), signInWithPassword: vi.fn(async () => {}), signInWithMagicLink: vi.fn(), signInWithGoogle: vi.fn() };
vi.mock("../state", () => ({ useApp: () => ({ api }) }));
const { default: AuthForm, authErrorKey } = await import("./AuthForm");

describe("authErrorKey", () => {
  it("explains known Supabase codes, else generic", () => {
    expect(authErrorKey({ code: "email_provider_disabled" })).toBe("auth.err.email_provider_disabled");
    expect(authErrorKey({ code: "invalid_credentials" })).toBe("auth.err.invalid_credentials");
    expect(authErrorKey(new Error("boom"))).toBe("auth.error");
  });
  it("has English text for every known code", () => {
    for (const c of ["invalid_credentials", "user_already_exists", "confirm_required", "email_provider_disabled", "weak_password", "email_not_confirmed", "offline"])
      expect((en.auth.err as Record<string, string>)[c]).toBeTruthy();
  });
});

describe("sign-up form", () => {
  it("asks to repeat the password, blocks a mismatch, and can unmask", async () => {
    render(<AuthForm initialMode="signup" />);
    fireEvent.change(screen.getByPlaceholderText(en.auth.email), { target: { value: "a@b.co" } });
    const pw = screen.getByPlaceholderText(en.auth.passwordNew);
    fireEvent.change(pw, { target: { value: "secret1" } });
    fireEvent.change(screen.getByPlaceholderText(en.auth.repeat), { target: { value: "secret2" } });
    expect(screen.getByText(en.auth.mismatch)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.auth.create })).toBeDisabled();

    expect(pw).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: en.auth.show }));
    expect(pw).toHaveAttribute("type", "text");

    fireEvent.change(screen.getByPlaceholderText(en.auth.repeat), { target: { value: "secret1" } });
    fireEvent.click(screen.getByRole("button", { name: en.auth.create }));
    expect(api.signUpWithPassword).toHaveBeenCalledWith("a@b.co", "secret1");
  });
  it("switches to sign-in without the repeat field", () => {
    render(<AuthForm initialMode="signup" />);
    fireEvent.click(screen.getByRole("button", { name: en.auth.haveAccount }));
    expect(screen.queryByPlaceholderText(en.auth.repeat)).toBeNull();
  });
});

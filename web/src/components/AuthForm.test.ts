import { describe, expect, it } from "vitest";
import { authErrorKey } from "./AuthForm";
import en from "../i18n/en.json";

describe("authErrorKey", () => {
  it("explains known Supabase codes", () => {
    expect(authErrorKey({ code: "email_provider_disabled" })).toBe("auth.err.email_provider_disabled");
    expect(authErrorKey({ code: "wrong_password" })).toBe("auth.err.wrong_password");
    expect(authErrorKey({ code: "confirm_required" })).toBe("auth.err.confirm_required");
  });
  it("falls back to the generic message", () => {
    expect(authErrorKey(new Error("boom"))).toBe("auth.error");
    expect(authErrorKey(null)).toBe("auth.error");
  });
  it("has English text for every known code", () => {
    for (const c of ["wrong_password", "confirm_required", "email_provider_disabled", "weak_password", "email_address_invalid", "over_request_rate_limit", "over_email_send_rate_limit", "email_address_not_authorized", "signup_disabled", "offline"])
      expect((en.auth.err as Record<string, string>)[c]).toBeTruthy();
  });
});

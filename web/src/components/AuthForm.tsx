import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApp } from "../state";

// Google sign-in shows only once the Google provider is enabled in Supabase Auth (set VITE_GOOGLE_AUTH=1).
const GOOGLE_ON = import.meta.env.VITE_GOOGLE_AUTH === "1";
// Email sign-in links need our own email sender (Supabase's default only reaches the team); until then
// VITE_MAGIC_LINK=0 makes the password required (Supabase "Confirm email" is off for the beta).
const MAGIC_ON = import.meta.env.VITE_MAGIC_LINK !== "0";

// Supabase error codes we explain; anything else gets the generic message.
const KNOWN = new Set(["confirm_required", "email_provider_disabled", "weak_password", "email_address_invalid", "over_request_rate_limit", "over_email_send_rate_limit", "email_address_not_authorized", "signup_disabled", "email_not_confirmed", "invalid_credentials", "user_already_exists"]);
export function authErrorKey(e: unknown) {
  const code = (e as { code?: string } | null)?.code;
  if (code && KNOWN.has(code)) return `auth.err.${code}`;
  if (typeof navigator !== "undefined" && !navigator.onLine) return "auth.err.offline";
  return "auth.error";
}

const FIELD = "w-full rounded-2xl bg-white px-4 py-3 ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-sea";

/** Google + email sign-in (accounts builds only). onBeforeSignIn runs first, e.g. to keep onboarding answers on the device. */
export default function AuthForm({ onBeforeSignIn, initialMode = "signin" }: { onBeforeSignIn?: () => void; initialMode?: "signin" | "signup" }) {
  const { t } = useTranslation();
  const { api } = useApp();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [show, setShow] = useState(false);
  const signup = mode === "signup";
  const mismatch = signup && repeat.length > 0 && repeat !== password;
  const [status, setStatus] = useState<"idle" | "busy" | "sent" | "error">(
    "idle",
  );
  const [errKey, setErrKey] = useState("auth.error");

  async function run(
    fn: () => Promise<unknown>,
    after: typeof status = "idle",
  ) {
    setStatus("busy");
    try {
      await fn();
      setStatus(after);
    } catch (e) {
      setErrKey(authErrorKey(e));
      setStatus("error");
    }
  }

  return (
    <>
      {GOOGLE_ON && (
        <button
          className="btn-ghost w-full"
          disabled={status === "busy"}
          onClick={() => run(() => (onBeforeSignIn?.(), api.signInWithGoogle()))}
        >
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
            <path
              fill="#FFC107"
              d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
            />
            <path
              fill="#FF3D00"
              d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
            />
            <path
              fill="#4CAF50"
              d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
            />
            <path
              fill="#1976D2"
              d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
            />
          </svg>
          {t("auth.google")}
        </button>
      )}
      {GOOGLE_ON && (
        <div className="flex items-center gap-3 text-sm text-ink/50">
          <span className="h-px flex-1 bg-ink/10" />
          {t("auth.or")}
          <span className="h-px flex-1 bg-ink/10" />
        </div>
      )}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (signup) {
            if (password !== repeat) return;
            void run(() => (onBeforeSignIn?.(), api.signUpWithPassword(email, password)));
          } else if (password)
            void run(() => (onBeforeSignIn?.(), api.signInWithPassword(email, password)));
          else void run(() => (onBeforeSignIn?.(), api.signInWithMagicLink(email)), "sent");
        }}
      >
        <input
          type="email"
          required
          autoComplete="email"
          placeholder={t("auth.email")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={FIELD}
        />
        <div className="relative">
          <input
            type={show ? "text" : "password"}
            required={signup || !MAGIC_ON}
            minLength={signup || !MAGIC_ON ? 6 : undefined}
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder={t(signup ? "auth.passwordNew" : MAGIC_ON ? "auth.password" : "auth.passwordPlain")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${FIELD} pe-20`}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-pressed={show}
            className="absolute inset-y-0 end-2 my-auto h-10 rounded-xl px-3 text-sm font-semibold text-sea"
          >
            {show ? t("auth.hide") : t("auth.show")}
          </button>
        </div>
        {signup && (
          <input
            type={show ? "text" : "password"}
            required
            autoComplete="new-password"
            placeholder={t("auth.repeat")}
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            aria-invalid={mismatch}
            className={`${FIELD} ${mismatch ? "ring-2 ring-pomegranate" : ""}`}
          />
        )}
        {mismatch && <p className="text-sm text-pomegranate">{t("auth.mismatch")}</p>}
        <button className="btn-primary w-full" disabled={status === "busy" || mismatch}>
          {signup ? t("auth.create") : !MAGIC_ON || password ? t("auth.signIn") : t("auth.magic")}
        </button>
        <button
          type="button"
          className="w-full text-sm text-ink/60 underline"
          onClick={() => {
            setMode(signup ? "signin" : "signup");
            setRepeat("");
            setStatus("idle");
          }}
        >
          {signup ? t("auth.haveAccount") : t("auth.newHere")}
        </button>
      </form>
      {status === "sent" && (
        <p className="rounded-2xl bg-sea/10 p-3 text-sea">
          {t("auth.sent")}
        </p>
      )}
      {status === "error" && (
        <p className="rounded-2xl bg-pomegranate/10 p-3 text-pomegranate">
          {t(errKey)}
        </p>
      )}
    </>
  );
}

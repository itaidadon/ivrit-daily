import { useTranslation } from "react-i18next";
import AuthForm from "../components/AuthForm";
import { useApp } from "../state";

export default function SignIn() {
  const { t } = useTranslation();
  const { api } = useApp();
  const accounts = api.kind === "supabase";

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 px-6 py-10">
      <div>
        <h1 className="text-3xl font-extrabold">{t("auth.title")}</h1>
        <p className="mt-2 text-ink/70">{t("auth.subtitle")}</p>
      </div>

      {accounts && <AuthForm />}

      <button
        className={
          accounts ? "py-2 text-ink/60 underline" : "btn-primary w-full"
        }
        onClick={() => void api.startDemo()}
      >
        {t("auth.demo")}
      </button>
      {!accounts && (
        <p className="text-center text-sm text-ink/60">{t("auth.demoNote")}</p>
      )}
    </div>
  );
}

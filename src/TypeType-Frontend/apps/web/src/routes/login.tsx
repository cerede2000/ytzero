import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AuthCard } from "../components/auth-card";
import { AuthErrorBanner } from "../components/auth-error-banner";
import { OidcSignInButton } from "../components/oidc-sign-in-button";
import { Toast } from "../components/toast";
import { useAuth } from "../hooks/use-auth";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { useOidcStatus } from "../hooks/use-oidc-status";
import { useRegisterStatus } from "../hooks/use-register-status";
import { isAccountSuspended } from "../lib/api-auth";
import { startOidc } from "../lib/api-oidc";
import { sanitizeRedirect } from "../lib/auth-routes";
import { loginSession } from "../lib/auth-session";
import { oidcCallbackUrl } from "../lib/oidc-redirect";
import { goto } from "../lib/route-redirect";
import { m } from "../paraglide/messages.js";

function LoginPage() {
  const { locale } = useInterfaceLocale();
  const { isAuthed, isGuest } = useAuth();
  const { redirect } = Route.useSearch();
  const target = sanitizeRedirect(redirect);
  const registerStatus = useRegisterStatus();
  const allowRegistration = Boolean(
    registerStatus.data?.allowRegistration || registerStatus.data?.bootstrapAvailable,
  );
  const { data: oidc } = useOidcStatus();
  const oidcEnabled = oidc?.enabled ?? false;
  const localEnabled = oidc?.localLoginEnabled ?? true;
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const autoStarted = useRef(false);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 1800);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (autoStarted.current || !oidc?.enabled || !oidc.autoRedirect) return;
    autoStarted.current = true;
    startOidc(oidcCallbackUrl(), redirect)
      .then((result) => window.location.assign(result.authorizationUrl))
      .catch(() => {
        autoStarted.current = false;
      });
  }, [oidc, redirect]);

  if (isAuthed && !isGuest) {
    goto(target);
    return null;
  }

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await loginSession({ identifier: identifier.trim(), password });
      setToast(m.login_signed_in({}, { locale }));
      goto(target);
    } catch (cause) {
      setError(
        isAccountSuspended(cause)
          ? m.login_account_suspended({}, { locale })
          : m.login_invalid_credentials({}, { locale }),
      );
    }
    setPending(false);
  }

  return (
    <div className="flex w-full items-center justify-center px-4">
      <Toast message={toast} />
      <AuthCard title={m.login_title({}, { locale })} subtitle={m.login_subtitle({}, { locale })}>
        <AuthErrorBanner message={error} />
        {oidcEnabled && (
          <div className="mb-4">
            <OidcSignInButton providerName={oidc?.providerName ?? null} returnTo={redirect} />
          </div>
        )}
        {oidcEnabled && localEnabled && (
          <div className="mb-4 flex items-center gap-3 text-[11px] uppercase tracking-wider text-fg-soft">
            <span className="h-px flex-1 bg-border" />
            {m.login_or({}, { locale })}
            <span className="h-px flex-1 bg-border" />
          </div>
        )}
        {localEnabled ? (
          <form className="flex flex-col gap-3" onSubmit={submitLogin}>
            <input
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={m.login_identifier_placeholder({}, { locale })}
              className="h-10 rounded-lg border border-border-strong bg-app px-3 text-sm text-fg"
              required
            />
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={m.login_password_placeholder({}, { locale })}
              className="h-10 rounded-lg border border-border-strong bg-app px-3 text-sm text-fg"
              required
            />
            <button
              type="submit"
              disabled={pending}
              className="h-10 rounded-lg bg-fg text-app text-sm font-medium disabled:opacity-60"
            >
              {pending ? m.login_pending({}, { locale }) : m.login_title({}, { locale })}
            </button>
          </form>
        ) : (
          !oidcEnabled && (
            <p className="text-sm text-fg-muted">{m.login_no_method({}, { locale })}</p>
          )
        )}
        {localEnabled && (
          <div className="mt-4 text-xs text-fg-soft flex items-center justify-between min-h-[1.25rem]">
            {registerStatus.isLoading ? (
              <span className="inline-block h-3 w-16" />
            ) : allowRegistration ? (
              <Link
                to="/register"
                search={{ redirect }}
                className="text-fg-muted hover:text-fg underline underline-offset-2"
              >
                {m.login_create_account({}, { locale })}
              </Link>
            ) : null}
            <Link
              to="/reset-password"
              className="text-fg-muted hover:text-fg underline underline-offset-2 ml-auto"
            >
              {m.login_reset_password({}, { locale })}
            </Link>
          </div>
        )}
      </AuthCard>
    </div>
  );
}

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  component: LoginPage,
});

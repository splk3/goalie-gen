import * as React from "react";
import Modal from "./Modal";
import { useAuth } from "../context/AuthContext";
import { getSupabaseClient } from "../utils/supabaseClient";
import { buildAuthCallbackUrl, peekReturnToPath } from "../utils/authRedirect";
import { trackEvent } from "../utils/analytics";
import type { AuthModalMode } from "../types/supabase";

const TERMS_CONSENT_LABEL =
  "I confirm I am at least 13 years old (parents or coaches may create an account on behalf of younger goalies) and agree to the Terms of Use.";

const MODE_TITLES: Record<AuthModalMode, string> = {
  sign_in: "Sign In",
  sign_up: "Create Account",
  otp: "Email Code / Magic Link",
  forgot_password: "Reset Password",
  update_password: "Set New Password",
};

const PRIMARY_TABS: Array<{ mode: AuthModalMode; label: string }> = [
  { mode: "sign_in", label: "Sign In" },
  { mode: "sign_up", label: "Sign Up" },
  { mode: "otp", label: "Email Code" },
];

const getReturnToPath = (): string => {
  if (typeof window === "undefined") {
    return "/";
  }
  const storedReturnTo = peekReturnToPath();
  if (storedReturnTo) {
    return storedReturnTo;
  }
  const currentPath = `${window.location.pathname}${window.location.search}`;
  return currentPath.startsWith("/auth/") ? "/" : currentPath || "/";
};

const inputClassName =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-usa-blue focus:outline-none focus:ring-2 focus:ring-usa-blue/30 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-400 dark:focus:border-blue-400 dark:focus:ring-blue-400/30";

const labelClassName = "mb-1 block text-sm font-medium text-gray-800 dark:text-gray-200";

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

/**
 * Authentication modal supporting password sign-in, account creation with 13+ / Terms
 * confirmation, Google OAuth, magic-link / 6-digit email OTP, password reset, and
 * password updates.
 */
export default function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    authModalReason,
    closeAuthModal,
    setAuthModalMode,
    updatePassword,
  } = useAuth();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");
  const [otpSent, setOtpSent] = React.useState(false);
  const [confirmedSignUpEmail, setConfirmedSignUpEmail] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Reset transient state when modal closes
  React.useEffect(() => {
    if (!authModalOpen) {
      setPassword("");
      setConfirmPassword("");
      setOtpCode("");
      setOtpSent(false);
      setConfirmedSignUpEmail(null);
      setErrorMessage(null);
      setStatusMessage(null);
      setIsSubmitting(false);
    }
  }, [authModalOpen]);

  // Clear mode-specific transient state when switching modes
  React.useEffect(() => {
    setPassword("");
    setConfirmPassword("");
    setOtpCode("");
    setOtpSent(false);
    setConfirmedSignUpEmail(null);
    setErrorMessage(null);
    setStatusMessage(null);
  }, [authModalMode]);

  // Close on Escape key
  React.useEffect(() => {
    if (!authModalOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAuthModal();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [authModalOpen, closeAuthModal]);

  const switchMode = (nextMode: AuthModalMode) => {
    setAuthModalMode(nextMode);
  };

  const handleGoogleAuth = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (authModalMode === "sign_up" && !acceptedTerms) {
      setErrorMessage(
        "Please confirm you are at least 13 years old and agree to the Terms of Use before signing up."
      );
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Authentication is not configured in this environment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: buildAuthCallbackUrl(getReturnToPath()),
        },
      });
      if (error) {
        setErrorMessage(error.message);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to start Google sign-in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignInSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Please enter your email address and password.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Authentication is not configured in this environment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      trackEvent("auth_login", { method: "password" });
      closeAuthModal();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    const trimmedDisplayName = displayName.trim();

    if (!trimmedEmail) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage(
        "You must confirm you are at least 13 years old and agree to the Terms of Use."
      );
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Authentication is not configured in this environment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: buildAuthCallbackUrl(getReturnToPath()),
          data: {
            display_name: trimmedDisplayName || null,
            accepted_terms_at: new Date().toISOString(),
          },
        },
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      if (!data.session) {
        setConfirmedSignUpEmail(trimmedEmail);
        return;
      }
      closeAuthModal();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to create account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Authentication is not configured in this environment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: buildAuthCallbackUrl(getReturnToPath()),
          shouldCreateUser: true,
        },
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setOtpSent(true);
      setStatusMessage(`We sent a sign-in link and 6-digit verification code to ${trimmedEmail}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to send email code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    const trimmedToken = otpCode.trim();
    if (!trimmedEmail || !trimmedToken) {
      setErrorMessage("Please enter the 6-digit verification code from your email.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Authentication is not configured in this environment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token: trimmedToken,
        type: "email",
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      closeAuthModal();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Invalid or expired code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Authentication is not configured in this environment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: buildAuthCallbackUrl("/profile?resetPassword=1"),
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setStatusMessage(
        `If an account exists for ${trimmedEmail}, check your email for a password reset link.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to send password reset email."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdatePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (password.length < 8) {
      setErrorMessage("New password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await updatePassword(password);
      if (error) {
        setErrorMessage(error);
        return;
      }
      closeAuthModal();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to update password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderGoogleOAuthSection = (isSignUp: boolean) => (
    <div>
      <button
        type="button"
        onClick={handleGoogleAuth}
        disabled={isSubmitting}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600"
      >
        <GoogleIcon />
        <span>{isSignUp ? "Sign up with Google" : "Continue with Google"}</span>
      </button>
      {isSignUp && (
        <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">
          By signing up with Google, you confirm you are at least 13 years old (or a parent/coach
          creating an account on behalf of a younger goalie) and agree to the Terms of Use below.
        </p>
      )}
    </div>
  );

  return (
    <Modal isOpen={authModalOpen} labelledBy="auth-modal-heading" className="w-full max-w-md">
      {/* Non-scrolling header */}
      <div className="flex-shrink-0 border-b border-gray-200 px-6 pt-5 pb-4 dark:border-gray-700">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="auth-modal-heading"
            className="text-2xl font-bold text-usa-blue dark:text-blue-400"
          >
            {MODE_TITLES[authModalMode]}
          </h2>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
            className="rounded-md p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-usa-blue dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>

        {authModalMode !== "update_password" && (
          <div
            role="tablist"
            aria-label="Authentication methods"
            className="mt-4 grid grid-cols-3 gap-1.5 rounded-lg bg-gray-100 p-1 dark:bg-gray-700"
          >
            {PRIMARY_TABS.map((tab) => {
              const isSelected = authModalMode === tab.mode;
              return (
                <button
                  key={tab.mode}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => switchMode(tab.mode)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    isSelected
                      ? "bg-usa-blue text-white shadow-sm dark:bg-blue-600"
                      : "text-gray-700 hover:bg-white/60 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-gray-600"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {authModalReason && (
          <div
            role="status"
            className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-usa-blue dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
          >
            {authModalReason}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-usa-red dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
          >
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {statusMessage}
          </div>
        )}

        {authModalMode === "sign_in" && (
          <div className="space-y-4">
            {renderGoogleOAuthSection(false)}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-gray-200 dark:border-gray-600" />
              <span className="mx-3 flex-shrink text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                or
              </span>
              <div className="flex-grow border-t border-gray-200 dark:border-gray-600" />
            </div>

            <form onSubmit={handleSignInSubmit} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="auth-signin-email" className={labelClassName}>
                  Email
                </label>
                <input
                  id="auth-signin-email"
                  type="email"
                  autoComplete="email"
                  aria-required="true"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClassName}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="auth-signin-password"
                    className="block text-sm font-medium text-gray-800 dark:text-gray-200"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode("forgot_password")}
                    className="text-xs font-medium text-usa-blue hover:underline dark:text-blue-400"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="auth-signin-password"
                  type="password"
                  autoComplete="current-password"
                  aria-required="true"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={inputClassName}
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-usa-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-gray-600 dark:text-gray-400">
              <button
                type="button"
                onClick={() => switchMode("otp")}
                className="font-medium text-usa-blue hover:underline dark:text-blue-400"
              >
                Sign in with email code
              </button>
              <button
                type="button"
                onClick={() => switchMode("sign_up")}
                className="font-medium text-usa-blue hover:underline dark:text-blue-400"
              >
                Don&apos;t have an account? Sign up
              </button>
            </div>
          </div>
        )}

        {authModalMode === "sign_up" && confirmedSignUpEmail && (
          <div className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
            <h3 className="text-base font-bold text-emerald-900 dark:text-emerald-200">
              Check your email to confirm your account before signing in
            </h3>
            <p className="text-sm text-emerald-800 dark:text-emerald-300">
              We sent a confirmation link to{" "}
              <span className="font-semibold">{confirmedSignUpEmail}</span>. Click the link in that
              email to activate your account.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => switchMode("sign_in")}
                className="rounded-lg bg-usa-blue px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                Back to Sign In
              </button>
              <button
                type="button"
                onClick={closeAuthModal}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {authModalMode === "sign_up" && !confirmedSignUpEmail && (
          <div className="space-y-4">
            {renderGoogleOAuthSection(true)}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-gray-200 dark:border-gray-600" />
              <span className="mx-3 flex-shrink text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                or
              </span>
              <div className="flex-grow border-t border-gray-200 dark:border-gray-600" />
            </div>

            <form onSubmit={handleSignUpSubmit} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="auth-signup-email" className={labelClassName}>
                  Email
                </label>
                <input
                  id="auth-signup-email"
                  type="email"
                  autoComplete="email"
                  aria-required="true"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor="auth-signup-password" className={labelClassName}>
                  Password (min 8 characters)
                </label>
                <input
                  id="auth-signup-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  aria-required="true"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor="auth-signup-display-name" className={labelClassName}>
                  Display Name (optional)
                </label>
                <input
                  id="auth-signup-display-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Coach Alex"
                  className={inputClassName}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-700/50 dark:text-gray-200">
                <input
                  id="auth-signup-terms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-usa-blue focus:ring-usa-blue"
                />
                <span>{TERMS_CONSENT_LABEL}</span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-usa-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {isSubmitting ? "Creating Account..." : "Create Account"}
              </button>
            </form>

            <div className="pt-1 text-center text-xs text-gray-600 dark:text-gray-400">
              <button
                type="button"
                onClick={() => switchMode("sign_in")}
                className="font-medium text-usa-blue hover:underline dark:text-blue-400"
              >
                Already have an account? Sign in
              </button>
            </div>
          </div>
        )}

        {authModalMode === "otp" && (
          <div className="space-y-4">
            {!otpSent ? (
              <form onSubmit={handleSendOtp} noValidate className="space-y-3.5">
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Enter your email to receive a one-time magic link and 6-digit verification code.
                </p>
                <div>
                  <label htmlFor="auth-otp-email" className={labelClassName}>
                    Email
                  </label>
                  <input
                    id="auth-otp-email"
                    type="email"
                    autoComplete="email"
                    aria-required="true"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClassName}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-lg bg-usa-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  {isSubmitting ? "Sending Code..." : "Send Magic Link / Code"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} noValidate className="space-y-3.5">
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Click the magic link in your email or enter the 6-digit code below.
                </p>
                <div>
                  <label htmlFor="auth-otp-code" className={labelClassName}>
                    6-Digit Verification Code
                  </label>
                  <input
                    id="auth-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    aria-required="true"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className={`${inputClassName} tracking-widest`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-lg bg-usa-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  {isSubmitting ? "Verifying..." : "Verify Code"}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode("");
                      setStatusMessage(null);
                      setErrorMessage(null);
                    }}
                    className="font-medium text-usa-blue hover:underline dark:text-blue-400"
                  >
                    Use a different email
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={(e) => {
                      void handleSendOtp(e);
                    }}
                    className="font-medium text-usa-blue hover:underline disabled:opacity-60 dark:text-blue-400"
                  >
                    Resend code
                  </button>
                </div>
              </form>
            )}

            <div className="pt-1 text-center text-xs text-gray-600 dark:text-gray-400">
              <button
                type="button"
                onClick={() => switchMode("sign_in")}
                className="font-medium text-usa-blue hover:underline dark:text-blue-400"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        )}

        {authModalMode === "forgot_password" && (
          <div className="space-y-4">
            <form onSubmit={handleForgotPassword} noValidate className="space-y-3.5">
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Enter your account email and we&apos;ll send you a link to reset your password.
              </p>
              <div>
                <label htmlFor="auth-forgot-email" className={labelClassName}>
                  Email
                </label>
                <input
                  id="auth-forgot-email"
                  type="email"
                  autoComplete="email"
                  aria-required="true"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClassName}
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-usa-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {isSubmitting ? "Sending Reset Link..." : "Send Reset Link"}
              </button>
            </form>

            <div className="pt-1 text-center text-xs text-gray-600 dark:text-gray-400">
              <button
                type="button"
                onClick={() => switchMode("sign_in")}
                className="font-medium text-usa-blue hover:underline dark:text-blue-400"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        )}

        {authModalMode === "update_password" && (
          <div className="space-y-4">
            <form onSubmit={handleUpdatePassword} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="auth-new-password" className={labelClassName}>
                  New Password (min 8 characters)
                </label>
                <input
                  id="auth-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  aria-required="true"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor="auth-confirm-password" className={labelClassName}>
                  Confirm New Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  aria-required="true"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className={inputClassName}
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-usa-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {isSubmitting ? "Updating Password..." : "Update Password"}
              </button>
            </form>

            <div className="pt-1 text-center text-xs text-gray-600 dark:text-gray-400">
              <button
                type="button"
                onClick={() => switchMode("sign_in")}
                className="font-medium text-usa-blue hover:underline dark:text-blue-400"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Non-scrolling footer */}
      <div className="flex flex-shrink-0 justify-end border-t border-gray-200 px-6 py-3.5 dark:border-gray-700">
        <button
          type="button"
          onClick={closeAuthModal}
          className="rounded-lg px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
        >
          Cancel
        </button>
      </div>
    </Modal>
  );
}

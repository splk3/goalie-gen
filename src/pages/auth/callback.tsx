import * as React from "react";
import { Link, navigate } from "gatsby";
import PageLayout from "../../components/PageLayout";
import Seo from "../../components/SEO";
import { useAuth } from "../../context/AuthContext";
import { consumeReturnToPath, sanitizeReturnTo } from "../../utils/authRedirect";
import { getSupabaseClient } from "../../utils/supabaseClient";

function getCallbackErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message || fallback;
  }
  return fallback;
}

/**
 * Client-side Supabase authentication callback page handling PKCE code exchange,
 * recovery redirects, and safe return-to navigation.
 */
export default function AuthCallbackPage() {
  const { openAuthModal } = useAuth();
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    let isMounted = true;

    const completeAuthCallback = async () => {
      const searchParams = new URLSearchParams(window.location.search);
      const rawHash = window.location.hash.startsWith("#")
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(rawHash);

      const errorCode = searchParams.get("error") || hashParams.get("error");
      const errorDescription =
        searchParams.get("error_description") || hashParams.get("error_description");
      const authType = searchParams.get("type") || hashParams.get("type");
      const code = searchParams.get("code");
      const returnToParam = searchParams.get("returnTo");

      if (errorCode || errorDescription) {
        consumeReturnToPath();
        if (isMounted) {
          setErrorMessage(
            errorDescription || errorCode || "Sign-in could not be completed. Please try again."
          );
        }
        return;
      }

      const supabase = getSupabaseClient();
      if (!supabase) {
        if (isMounted) {
          setErrorMessage("Authentication is not configured for this environment.");
        }
        return;
      }

      try {
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (!isMounted) {
            return;
          }

          if (exchangeError) {
            // detectSessionInUrl may have already exchanged the code on client init
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
            if (!isMounted) {
              return;
            }
            if (sessionError || !sessionData.session) {
              setErrorMessage(
                getCallbackErrorMessage(
                  exchangeError,
                  "Your sign-in link has expired or is invalid."
                )
              );
              return;
            }
          }
        } else {
          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (!isMounted) {
            return;
          }
          if (sessionError || !sessionData.session) {
            setErrorMessage(
              sessionError
                ? getCallbackErrorMessage(sessionError, "Unable to verify your sign-in session.")
                : "No active sign-in session was found. Please request a new link."
            );
            return;
          }
        }
      } catch (err) {
        if (isMounted) {
          setErrorMessage(getCallbackErrorMessage(err, "Unable to complete sign in."));
        }
        return;
      }

      if (!isMounted) {
        return;
      }

      const storedReturnTo = consumeReturnToPath();

      if (authType === "recovery") {
        void navigate("/profile?resetPassword=1", { replace: true });
        return;
      }

      const destination = sanitizeReturnTo(returnToParam || storedReturnTo);
      void navigate(destination, { replace: true });
    };

    void completeAuthCallback();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <PageLayout>
      <div className="max-w-lg mx-auto my-8">
        {errorMessage ? (
          <div
            role="alert"
            className="border-2 border-usa-red dark:border-red-400 rounded-lg bg-white dark:bg-gray-800 p-8 shadow-lg text-center"
          >
            <h1 className="text-2xl font-bold text-usa-red dark:text-red-400 mb-3">
              Sign-In Error
            </h1>
            <p className="text-gray-700 dark:text-gray-300 mb-6">{errorMessage}</p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openAuthModal({ mode: "sign_in", returnTo: "/" })}
                className="w-full sm:w-auto rounded-lg bg-usa-blue px-6 py-3 font-bold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 dark:focus:ring-offset-gray-800"
              >
                Open Sign In
              </button>
              <Link
                to="/"
                className="w-full sm:w-auto rounded-lg border-2 border-usa-blue dark:border-blue-400 px-6 py-3 font-bold text-usa-blue dark:text-blue-400 transition-colors hover:bg-blue-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 dark:focus:ring-offset-gray-800"
              >
                Return Home
              </Link>
            </div>
          </div>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="border-2 border-usa-blue dark:border-blue-400 rounded-lg bg-white dark:bg-gray-800 p-8 shadow-lg text-center"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-usa-blue border-t-transparent dark:border-blue-400 dark:border-t-transparent"
            />
            <h1 className="text-2xl font-bold text-usa-blue dark:text-blue-400 mb-2">
              Completing Sign In...
            </h1>
            <p className="text-gray-700 dark:text-gray-300">
              Please wait while we finish verifying your account and redirect you.
            </p>
          </div>
        )}
      </div>
    </PageLayout>
  );
}

export const Head = () => <Seo title="Signing In — Goalie Gen" noIndex />;

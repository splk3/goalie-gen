import * as React from "react";
import { Link } from "gatsby";
import { useAuth } from "../context/AuthContext";

const getDisplayLabel = (displayName?: string | null, email?: string | null): string => {
  const trimmedName = displayName?.trim();
  if (trimmedName) {
    return trimmedName;
  }
  if (email) {
    const prefix = email.split("@")[0]?.trim();
    return prefix || email;
  }
  return "Account";
};

const getInitials = (displayName?: string | null, email?: string | null): string => {
  const trimmedName = displayName?.trim();
  if (trimmedName) {
    const parts = trimmedName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return trimmedName.slice(0, 2).toUpperCase();
  }
  if (email) {
    const prefix = email.split("@")[0]?.trim() || email;
    return prefix.slice(0, 2).toUpperCase();
  }
  return "U";
};

/**
 * Header account status control that shows a Guest / Sign In button for anonymous visitors
 * or an authenticated account menu with links to Profile, Favorite Drills, and Sign Out.
 */
export default function UserStatusControl() {
  const { isConfigured, isLoading, user, profile, isAuthenticated, openAuthModal, signOut } =
    useAuth();

  const [menuOpen, setMenuOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  // Close menu if user signs out or auth state resets
  React.useEffect(() => {
    if (!isAuthenticated) {
      setMenuOpen(false);
    }
  }, [isAuthenticated]);

  // Close menu on Escape or click outside
  React.useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [menuOpen]);

  if (!isConfigured) {
    return null;
  }

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading account status"
        aria-busy="true"
        className="inline-flex h-10 w-24 animate-pulse items-center rounded-lg bg-usa-white/20 dark:bg-gray-700"
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <button
        type="button"
        onClick={() => openAuthModal({ mode: "sign_in" })}
        aria-label="Guest user — Sign in"
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-usa-white/20 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-usa-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-usa-blue dark:bg-gray-700 dark:hover:bg-gray-600 dark:focus-visible:ring-offset-gray-800"
      >
        <svg
          className="h-5 w-5 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span>
          <span className="hidden sm:inline">Guest · </span>
          <span>Sign In</span>
        </span>
      </button>
    );
  }

  const displayLabel = getDisplayLabel(profile?.display_name, user?.email);
  const initials = getInitials(profile?.display_name, user?.email);

  const handleSignOut = async () => {
    setMenuOpen(false);
    try {
      await signOut();
    } catch {
      // AuthContext manages sign-out errors; prevent unhandled rejections
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Account menu for ${displayLabel}`}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-usa-white/20 px-2.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-usa-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-usa-blue dark:bg-gray-700 dark:hover:bg-gray-600 dark:focus-visible:ring-offset-gray-800"
      >
        <span className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/25 text-xs font-bold text-white">
          {initials}
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-usa-blue bg-emerald-400 dark:border-gray-800"
          />
        </span>
        <span className="hidden max-w-[140px] truncate sm:inline">{displayLabel}</span>
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Account navigation"
          className="absolute right-0 z-50 mt-2 w-56 rounded-lg border border-gray-200 bg-white py-1 text-left text-gray-900 shadow-xl dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        >
          <div className="border-b border-gray-200 px-4 py-2.5 dark:border-gray-700">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Signed in
            </p>
            <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
              {displayLabel}
            </p>
            {user?.email && (
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">{user.email}</p>
            )}
          </div>

          <Link
            to="/profile"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            My Profile
          </Link>

          <Link
            to="/goalie-drills?favorites=1"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            Favorite Drills
          </Link>

          <div className="my-1 border-t border-gray-200 dark:border-gray-700" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void handleSignOut();
            }}
            className="block w-full px-4 py-2 text-left text-sm font-medium text-usa-red transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-gray-700"
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

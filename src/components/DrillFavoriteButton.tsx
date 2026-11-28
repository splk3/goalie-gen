import * as React from "react";
import { useAuth } from "../context/AuthContext";
import { useDrillEngagement } from "../context/DrillEngagementContext";

interface DrillFavoriteButtonProps {
  slug: string;
  drillName?: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Accessible favorite toggle button displaying a heart icon and public favorite count
 * for a drill. Returns null when Supabase is not configured.
 */
export default function DrillFavoriteButton({
  slug,
  drillName,
  size = "md",
  className = "",
}: DrillFavoriteButtonProps) {
  const { isConfigured, isAuthenticated } = useAuth();
  const { getStats, isFavorited, isPending, toggleFavorite } = useDrillEngagement();

  if (!isConfigured) {
    return null;
  }

  const stats = getStats(slug);
  const favorited = isFavorited(slug);
  const pending = isPending(slug);
  const count = stats?.favorite_count ?? 0;
  const labelName = drillName || "this drill";
  const countLabel = `${count} ${count === 1 ? "favorite" : "favorites"}`;

  let ariaLabel: string;
  if (!isAuthenticated) {
    ariaLabel = `Sign in to favorite ${labelName} (${countLabel})`;
  } else if (favorited) {
    ariaLabel = `Remove ${labelName} from favorites (${countLabel})`;
  } else {
    ariaLabel = `Save ${labelName} to favorites (${countLabel})`;
  }

  const sizeClasses = size === "sm" ? "px-2.5 py-1 text-xs gap-1.5" : "px-3 py-1.5 text-sm gap-2";
  const iconSizeClasses = size === "sm" ? "h-4 w-4" : "h-5 w-5";

  const stateClasses = favorited
    ? "border-red-300 bg-red-50 text-usa-red hover:bg-red-100 dark:border-red-700 dark:bg-red-950/50 dark:text-red-400 dark:hover:bg-red-900/60"
    : "border-gray-300 bg-white text-gray-700 hover:border-usa-red hover:text-usa-red dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-red-400 dark:hover:text-red-400";

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    void toggleFavorite(slug, drillName);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-pressed={favorited}
      aria-busy={pending || undefined}
      aria-label={ariaLabel}
      className={`print:hidden inline-flex items-center rounded-lg border font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-usa-red focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-red-400 dark:focus-visible:ring-offset-gray-900 ${sizeClasses} ${stateClasses} ${className}`.trim()}
    >
      <svg
        className={`${iconSizeClasses} shrink-0 ${
          favorited ? "text-usa-red dark:text-red-400" : ""
        }`}
        viewBox="0 0 24 24"
        fill={favorited ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
      <span>{count}</span>
    </button>
  );
}

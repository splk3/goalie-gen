import * as React from "react";
import { useAuth } from "../context/AuthContext";
import { useDrillEngagement } from "../context/DrillEngagementContext";

interface DrillStarRatingProps {
  slug: string;
  drillName?: string;
  mode?: "interactive" | "compact";
  className?: string;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

const STAR_PATH =
  "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";

function StarIcon({ filled, className = "h-5 w-5" }: { filled: boolean; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={STAR_PATH} />
    </svg>
  );
}

function FractionalStar({ fill, sizeClass = "h-4 w-4" }: { fill: number; sizeClass?: string }) {
  const clampedFill = Math.max(0, Math.min(1, fill));
  const widthPercent = `${Math.round(clampedFill * 100)}%`;

  return (
    <span className={`relative inline-block shrink-0 ${sizeClass}`} aria-hidden="true">
      <svg
        className={`${sizeClass} text-gray-300 dark:text-gray-600`}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d={STAR_PATH} />
      </svg>
      {clampedFill > 0 && (
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: widthPercent }}>
          <svg
            className={`${sizeClass} max-w-none text-amber-500 dark:text-amber-400`}
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d={STAR_PATH} />
          </svg>
        </span>
      )}
    </span>
  );
}

/**
 * Displays community drill star ratings and, in interactive mode, allows users to
 * rate a drill from 1 to 5 stars or clear their existing rating.
 * Returns null when Supabase is not configured.
 */
export default function DrillStarRating({
  slug,
  drillName,
  mode = "interactive",
  className = "",
}: DrillStarRatingProps) {
  const { isConfigured, isAuthenticated } = useAuth();
  const { getStats, getUserRating, isPending, setRating, clearRating } = useDrillEngagement();
  const [hoveredRating, setHoveredRating] = React.useState<number | null>(null);
  const userRatingId = React.useId();

  if (!isConfigured) {
    return null;
  }

  const stats = getStats(slug);
  const ratingCount = stats?.rating_count ?? 0;
  const averageRating = stats?.average_rating ?? null;
  const hasRatings = ratingCount > 0 && averageRating !== null;

  if (mode === "compact") {
    return (
      <div
        className={`print:hidden inline-flex items-center gap-1 text-xs font-medium ${
          hasRatings ? "text-gray-700 dark:text-gray-200" : "text-gray-500 dark:text-gray-400"
        } ${className}`.trim()}
      >
        <StarIcon
          filled={hasRatings}
          className={`h-4 w-4 shrink-0 ${
            hasRatings ? "text-amber-500 dark:text-amber-400" : "text-gray-400 dark:text-gray-500"
          }`}
        />
        {hasRatings ? (
          <span>
            <span className="font-semibold text-gray-900 dark:text-white">
              {averageRating.toFixed(1)}
            </span>{" "}
            <span className="text-gray-500 dark:text-gray-400">({ratingCount})</span>
          </span>
        ) : (
          <span>No ratings</span>
        )}
      </div>
    );
  }

  const userRating = getUserRating(slug);
  const pending = isPending(slug);
  const activeDisplayRating = hoveredRating ?? userRating ?? 0;
  const hasUserRating = isAuthenticated && userRating !== null && userRating > 0;

  const handleStarClick = (event: React.MouseEvent<HTMLButtonElement>, star: number) => {
    event.preventDefault();
    event.stopPropagation();
    if (isAuthenticated && userRating === star) {
      void clearRating(slug, drillName);
    } else {
      void setRating(slug, star, drillName);
    }
  };

  const handleClearClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    void clearRating(slug, drillName);
  };

  return (
    <div className={`print:hidden flex flex-col gap-2 ${className}`.trim()}>
      {/* Community aggregate summary */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex items-center gap-0.5" aria-hidden="true">
          {STAR_VALUES.map((star) => {
            const fill = hasRatings ? Math.max(0, Math.min(1, averageRating - (star - 1))) : 0;
            return <FractionalStar key={star} fill={fill} />;
          })}
        </div>
        {hasRatings ? (
          <span className="font-medium text-gray-800 dark:text-gray-200">
            <span>{averageRating.toFixed(1)}</span>{" "}
            <span className="text-gray-500 dark:text-gray-400">
              ({ratingCount} {ratingCount === 1 ? "rating" : "ratings"})
            </span>
          </span>
        ) : (
          <span className="text-gray-500 dark:text-gray-400">No ratings yet</span>
        )}
      </div>

      {/* Interactive 1-5 rating selector */}
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Rate drill"
          onMouseLeave={() => setHoveredRating(null)}
          className="inline-flex items-center gap-1"
        >
          {STAR_VALUES.map((star) => {
            const isFilled = star <= activeDisplayRating;
            const isSelected = isAuthenticated && userRating === star;
            const starLabel = `Rate ${star} ${star === 1 ? "star" : "stars"}`;

            return (
              <button
                key={star}
                type="button"
                disabled={pending}
                aria-label={starLabel}
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredRating(star)}
                onFocus={() => setHoveredRating(star)}
                onBlur={() => setHoveredRating(null)}
                onClick={(event) => handleStarClick(event, star)}
                className={`rounded p-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-usa-blue disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-blue-400 ${
                  isFilled
                    ? "text-amber-500 hover:text-amber-600 dark:text-amber-400 dark:hover:text-amber-300"
                    : "text-gray-300 hover:text-amber-400 dark:text-gray-600 dark:hover:text-amber-400"
                }`}
              >
                <StarIcon filled={isFilled} className="h-5 w-5" />
              </button>
            );
          })}
        </div>

        {hasUserRating && (
          <div className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
            <span id={userRatingId}>Your rating: {userRating}/5</span>
            <button
              type="button"
              disabled={pending}
              onClick={handleClearClick}
              aria-describedby={userRatingId}
              className="font-semibold text-usa-blue hover:underline disabled:cursor-not-allowed disabled:opacity-60 dark:text-blue-400"
            >
              Clear
            </button>
          </div>
        )}

        {!isAuthenticated && (
          <span className="text-xs text-gray-500 dark:text-gray-400">Sign in to rate</span>
        )}
      </div>
    </div>
  );
}

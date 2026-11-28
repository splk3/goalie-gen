import * as React from "react";
import type { DrillEngagementStats } from "../types/supabase";
import { getSupabaseClient, type AppSupabaseClient } from "../utils/supabaseClient";
import { consumePendingAuthAction } from "../utils/authRedirect";
import { trackEvent } from "../utils/analytics";
import { useAuth } from "./AuthContext";

interface RawDrillStatsRow {
  slug: string;
  favorite_count: number | string | null;
  rating_count: number | string | null;
  average_rating: number | string | null;
}

export interface DrillEngagementContextValue {
  statsBySlug: Record<string, DrillEngagementStats>;
  favoriteSlugs: Set<string>;
  userRatingsBySlug: Record<string, number>;
  isLoadingStats: boolean;
  isLoadingUserEngagement: boolean;
  errorMessage: string | null;
  getStats: (slug: string) => DrillEngagementStats;
  isFavorited: (slug: string) => boolean;
  getUserRating: (slug: string) => number | null;
  isPending: (slug: string) => boolean;
  toggleFavorite: (slug: string, drillName?: string) => Promise<void>;
  setRating: (slug: string, rating: number, drillName?: string) => Promise<void>;
  clearRating: (slug: string, drillName?: string) => Promise<void>;
  refreshEngagement: () => Promise<void>;
}

function emptyStatsForSlug(slug: string): DrillEngagementStats {
  return {
    slug,
    favorite_count: 0,
    rating_count: 0,
    average_rating: null,
  };
}

const DEFAULT_DRILL_ENGAGEMENT_CONTEXT: DrillEngagementContextValue = {
  statsBySlug: {},
  favoriteSlugs: new Set<string>(),
  userRatingsBySlug: {},
  isLoadingStats: false,
  isLoadingUserEngagement: false,
  errorMessage: null,
  getStats: emptyStatsForSlug,
  isFavorited: () => false,
  getUserRating: () => null,
  isPending: () => false,
  toggleFavorite: async () => {},
  setRating: async () => {},
  clearRating: async () => {},
  refreshEngagement: async () => {},
};

export const DrillEngagementContext = React.createContext<DrillEngagementContextValue>(
  DEFAULT_DRILL_ENGAGEMENT_CONTEXT
);

function parseStatsRow(row: RawDrillStatsRow): DrillEngagementStats {
  const favCount = Number(row.favorite_count ?? 0);
  const ratingCount = Number(row.rating_count ?? 0);
  let averageRating: number | null = null;

  if (
    row.average_rating !== null &&
    row.average_rating !== undefined &&
    row.average_rating !== ""
  ) {
    const parsed = Number(row.average_rating);
    averageRating = Number.isFinite(parsed) ? parsed : null;
  }

  return {
    slug: row.slug,
    favorite_count: Number.isFinite(favCount) ? favCount : 0,
    rating_count: Number.isFinite(ratingCount) ? ratingCount : 0,
    average_rating: averageRating,
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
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

async function fetchPublicStats(
  supabase: AppSupabaseClient
): Promise<{ statsMap: Record<string, DrillEngagementStats> | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from("drills")
      .select("slug, favorite_count, rating_count, average_rating")
      .eq("is_active", true);

    if (error) {
      return { statsMap: null, error: getErrorMessage(error, "Failed to load drill stats.") };
    }

    const statsMap: Record<string, DrillEngagementStats> = {};
    for (const row of data ?? []) {
      if (row && typeof row.slug === "string") {
        statsMap[row.slug] = parseStatsRow(row as RawDrillStatsRow);
      }
    }

    return { statsMap, error: null };
  } catch (err) {
    return { statsMap: null, error: getErrorMessage(err, "Failed to load drill stats.") };
  }
}

async function fetchUserEngagementData(
  supabase: AppSupabaseClient,
  userId: string
): Promise<{
  ok: boolean;
  favorites: Set<string>;
  ratings: Record<string, number>;
  errorMessage: string | null;
}> {
  try {
    const [favoritesRes, ratingsRes] = await Promise.all([
      supabase.from("drill_favorites").select("drill_slug").eq("user_id", userId),
      supabase.from("drill_ratings").select("drill_slug, rating").eq("user_id", userId),
    ]);

    if (favoritesRes.error || ratingsRes.error) {
      const error = favoritesRes.error || ratingsRes.error;
      return {
        ok: false,
        favorites: new Set<string>(),
        ratings: {},
        errorMessage: getErrorMessage(error, "Failed to load your saved drill activity."),
      };
    }

    const favorites = new Set<string>();
    for (const row of favoritesRes.data ?? []) {
      if (row && typeof row.drill_slug === "string") {
        favorites.add(row.drill_slug);
      }
    }

    const ratings: Record<string, number> = {};
    for (const row of ratingsRes.data ?? []) {
      if (row && typeof row.drill_slug === "string") {
        const numericRating = Number(row.rating);
        if (Number.isInteger(numericRating) && numericRating >= 1 && numericRating <= 5) {
          ratings[row.drill_slug] = numericRating;
        }
      }
    }

    return { ok: true, favorites, ratings, errorMessage: null };
  } catch (err) {
    return {
      ok: false,
      favorites: new Set<string>(),
      ratings: {},
      errorMessage: getErrorMessage(err, "Failed to load your saved drill activity."),
    };
  }
}

interface DrillEngagementProviderProps {
  children: React.ReactNode;
}

/**
 * Provides public drill engagement stats and authenticated user favorites/ratings
 * with optimistic updates, rollback on errors, and post-auth pending action replay.
 */
export function DrillEngagementProvider({ children }: DrillEngagementProviderProps) {
  const { isConfigured, user, openAuthModal } = useAuth();
  const userId = user?.id ?? null;

  const [statsBySlug, setStatsBySlug] = React.useState<Record<string, DrillEngagementStats>>({});
  const [favoriteSlugs, setFavoriteSlugs] = React.useState<Set<string>>(() => new Set());
  const [userRatingsBySlug, setUserRatingsBySlug] = React.useState<Record<string, number>>({});
  const [pendingSlugs, setPendingSlugs] = React.useState<Set<string>>(() => new Set());
  const [isLoadingStats, setIsLoadingStats] = React.useState<boolean>(false);
  const [isLoadingUserEngagement, setIsLoadingUserEngagement] = React.useState<boolean>(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const statsBySlugRef = React.useRef<Record<string, DrillEngagementStats>>(statsBySlug);
  const favoriteSlugsRef = React.useRef<Set<string>>(favoriteSlugs);
  const userRatingsBySlugRef = React.useRef<Record<string, number>>(userRatingsBySlug);
  const pendingSlugsRef = React.useRef<Set<string>>(pendingSlugs);
  const currentUserIdRef = React.useRef<string | null>(userId);
  currentUserIdRef.current = userId;

  const applyStatsBySlug = React.useCallback(
    (
      updater: (prev: Record<string, DrillEngagementStats>) => Record<string, DrillEngagementStats>
    ) => {
      const next = updater(statsBySlugRef.current);
      statsBySlugRef.current = next;
      setStatsBySlug(next);
    },
    []
  );

  const applyFavoriteSlugs = React.useCallback((updater: (prev: Set<string>) => Set<string>) => {
    const next = updater(favoriteSlugsRef.current);
    favoriteSlugsRef.current = next;
    setFavoriteSlugs(next);
  }, []);

  const applyUserRatings = React.useCallback(
    (updater: (prev: Record<string, number>) => Record<string, number>) => {
      const next = updater(userRatingsBySlugRef.current);
      userRatingsBySlugRef.current = next;
      setUserRatingsBySlug(next);
    },
    []
  );

  const applyPendingSlugs = React.useCallback((updater: (prev: Set<string>) => Set<string>) => {
    const next = updater(pendingSlugsRef.current);
    pendingSlugsRef.current = next;
    setPendingSlugs(next);
  }, []);

  const addPendingSlug = React.useCallback(
    (slug: string) => {
      applyPendingSlugs((prev) => {
        const next = new Set(prev);
        next.add(slug);
        return next;
      });
    },
    [applyPendingSlugs]
  );

  const removePendingSlug = React.useCallback(
    (slug: string) => {
      applyPendingSlugs((prev) => {
        if (!prev.has(slug)) {
          return prev;
        }
        const next = new Set(prev);
        next.delete(slug);
        return next;
      });
    },
    [applyPendingSlugs]
  );

  const refreshSingleDrillStats = React.useCallback(
    async (supabase: AppSupabaseClient, slug: string): Promise<void> => {
      try {
        const { data, error } = await supabase
          .from("drills")
          .select("slug, favorite_count, rating_count, average_rating")
          .eq("slug", slug)
          .maybeSingle();

        if (!error && data) {
          const parsed = parseStatsRow(data as RawDrillStatsRow);
          applyStatsBySlug((prev) => ({
            ...prev,
            [slug]: parsed,
          }));
        }
      } catch {
        // Keep optimistic stats if single-drill refresh fails
      }
    },
    [applyStatsBySlug]
  );

  const performToggleFavorite = React.useCallback(
    async (activeUserId: string, slug: string, drillName?: string): Promise<void> => {
      const supabase = getSupabaseClient();
      if (!supabase || pendingSlugsRef.current.has(slug)) {
        return;
      }

      const wasFavorited = favoriteSlugsRef.current.has(slug);
      const prevStats = statsBySlugRef.current[slug] ?? emptyStatsForSlug(slug);

      setErrorMessage(null);
      addPendingSlug(slug);

      applyFavoriteSlugs((prev) => {
        const next = new Set(prev);
        if (wasFavorited) {
          next.delete(slug);
        } else {
          next.add(slug);
        }
        return next;
      });

      applyStatsBySlug((prev) => ({
        ...prev,
        [slug]: {
          ...prevStats,
          favorite_count: Math.max(0, prevStats.favorite_count + (wasFavorited ? -1 : 1)),
        },
      }));

      try {
        const { error } = wasFavorited
          ? await supabase
              .from("drill_favorites")
              .delete()
              .eq("user_id", activeUserId)
              .eq("drill_slug", slug)
          : await supabase
              .from("drill_favorites")
              .insert({ user_id: activeUserId, drill_slug: slug });

        if (error) {
          throw error;
        }

        await refreshSingleDrillStats(supabase, slug);

        trackEvent("favorite_drill", {
          drill_slug: slug,
          ...(drillName ? { drill_name: drillName } : {}),
          action: wasFavorited ? "remove" : "add",
        });
      } catch (err) {
        applyFavoriteSlugs((prev) => {
          const rolledBack = new Set(prev);
          if (wasFavorited) {
            rolledBack.add(slug);
          } else {
            rolledBack.delete(slug);
          }
          return rolledBack;
        });
        applyStatsBySlug((prev) => ({
          ...prev,
          [slug]: prevStats,
        }));
        setErrorMessage(getErrorMessage(err, "Could not update favorite status."));
      } finally {
        removePendingSlug(slug);
      }
    },
    [
      addPendingSlug,
      applyFavoriteSlugs,
      applyStatsBySlug,
      refreshSingleDrillStats,
      removePendingSlug,
    ]
  );

  const performSetRating = React.useCallback(
    async (
      activeUserId: string,
      slug: string,
      rating: number,
      drillName?: string
    ): Promise<void> => {
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return;
      }

      const supabase = getSupabaseClient();
      if (!supabase || pendingSlugsRef.current.has(slug)) {
        return;
      }

      const prevRating = userRatingsBySlugRef.current[slug] ?? null;
      const prevStats = statsBySlugRef.current[slug] ?? emptyStatsForSlug(slug);

      const nextCount =
        prevRating === null ? prevStats.rating_count + 1 : Math.max(1, prevStats.rating_count);
      const prevSum =
        prevRating === null
          ? (prevStats.average_rating ?? 0) * prevStats.rating_count
          : (prevStats.average_rating ?? prevRating) * nextCount;
      const nextSum = prevRating === null ? prevSum + rating : prevSum - prevRating + rating;
      const nextAverage = Number((nextSum / nextCount).toFixed(2));

      setErrorMessage(null);
      addPendingSlug(slug);

      applyUserRatings((prev) => ({
        ...prev,
        [slug]: rating,
      }));

      applyStatsBySlug((prev) => ({
        ...prev,
        [slug]: {
          ...prevStats,
          rating_count: nextCount,
          average_rating: nextAverage,
        },
      }));

      try {
        const { error } = await supabase.from("drill_ratings").upsert(
          {
            user_id: activeUserId,
            drill_slug: slug,
            rating,
          },
          { onConflict: "user_id,drill_slug" }
        );

        if (error) {
          throw error;
        }

        await refreshSingleDrillStats(supabase, slug);

        trackEvent("rate_drill", {
          drill_slug: slug,
          ...(drillName ? { drill_name: drillName } : {}),
          rating,
          action: "set",
        });
      } catch (err) {
        applyUserRatings((prev) => {
          const rolledBack = { ...prev };
          if (prevRating === null) {
            delete rolledBack[slug];
          } else {
            rolledBack[slug] = prevRating;
          }
          return rolledBack;
        });
        applyStatsBySlug((prev) => ({
          ...prev,
          [slug]: prevStats,
        }));
        setErrorMessage(getErrorMessage(err, "Could not save your drill rating."));
      } finally {
        removePendingSlug(slug);
      }
    },
    [addPendingSlug, applyStatsBySlug, applyUserRatings, refreshSingleDrillStats, removePendingSlug]
  );

  const performClearRating = React.useCallback(
    async (activeUserId: string, slug: string, drillName?: string): Promise<void> => {
      const supabase = getSupabaseClient();
      if (!supabase || pendingSlugsRef.current.has(slug)) {
        return;
      }

      const prevRating = userRatingsBySlugRef.current[slug] ?? null;
      if (prevRating === null) {
        return;
      }

      const prevStats = statsBySlugRef.current[slug] ?? emptyStatsForSlug(slug);
      const nextCount = Math.max(0, prevStats.rating_count - 1);
      let nextAverage: number | null = null;
      if (nextCount > 0) {
        const prevSum = (prevStats.average_rating ?? prevRating) * prevStats.rating_count;
        nextAverage = Number(((prevSum - prevRating) / nextCount).toFixed(2));
      }

      setErrorMessage(null);
      addPendingSlug(slug);

      applyUserRatings((prev) => {
        const next = { ...prev };
        delete next[slug];
        return next;
      });

      applyStatsBySlug((prev) => ({
        ...prev,
        [slug]: {
          ...prevStats,
          rating_count: nextCount,
          average_rating: nextAverage,
        },
      }));

      try {
        const { error } = await supabase
          .from("drill_ratings")
          .delete()
          .eq("user_id", activeUserId)
          .eq("drill_slug", slug);

        if (error) {
          throw error;
        }

        await refreshSingleDrillStats(supabase, slug);

        trackEvent("rate_drill", {
          drill_slug: slug,
          ...(drillName ? { drill_name: drillName } : {}),
          action: "clear",
        });
      } catch (err) {
        applyUserRatings((prev) => ({
          ...prev,
          [slug]: prevRating,
        }));
        applyStatsBySlug((prev) => ({
          ...prev,
          [slug]: prevStats,
        }));
        setErrorMessage(getErrorMessage(err, "Could not clear your drill rating."));
      } finally {
        removePendingSlug(slug);
      }
    },
    [addPendingSlug, applyStatsBySlug, applyUserRatings, refreshSingleDrillStats, removePendingSlug]
  );

  React.useEffect(() => {
    if (typeof window === "undefined" || !isConfigured) {
      setIsLoadingStats(false);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setIsLoadingStats(false);
      return;
    }

    let isMounted = true;
    setIsLoadingStats(true);

    void (async () => {
      const { statsMap, error } = await fetchPublicStats(supabase);
      if (!isMounted) {
        return;
      }
      if (error) {
        setErrorMessage(error);
      } else if (statsMap) {
        applyStatsBySlug(() => statsMap);
      }
      setIsLoadingStats(false);
    })();

    return () => {
      isMounted = false;
    };
  }, [isConfigured, applyStatsBySlug]);

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!userId || !isConfigured) {
      applyFavoriteSlugs(() => new Set());
      applyUserRatings(() => ({}));
      applyPendingSlugs(() => new Set());
      setIsLoadingUserEngagement(false);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setIsLoadingUserEngagement(false);
      return;
    }

    let isMounted = true;
    setIsLoadingUserEngagement(true);
    setErrorMessage(null);

    void (async () => {
      const result = await fetchUserEngagementData(supabase, userId);
      if (!isMounted || currentUserIdRef.current !== userId) {
        return;
      }

      if (result.ok) {
        applyFavoriteSlugs(() => result.favorites);
        applyUserRatings(() => result.ratings);

        const pendingAction = consumePendingAuthAction();
        if (pendingAction) {
          if (
            pendingAction.type === "favorite_drill" &&
            !result.favorites.has(pendingAction.slug)
          ) {
            await performToggleFavorite(userId, pendingAction.slug, pendingAction.drillName);
          } else if (pendingAction.type === "rate_drill") {
            await performSetRating(
              userId,
              pendingAction.slug,
              pendingAction.rating,
              pendingAction.drillName
            );
          }
        }
      } else if (result.errorMessage) {
        setErrorMessage(result.errorMessage);
      }

      if (isMounted) {
        setIsLoadingUserEngagement(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [
    userId,
    isConfigured,
    applyFavoriteSlugs,
    applyUserRatings,
    applyPendingSlugs,
    performToggleFavorite,
    performSetRating,
  ]);

  const getStats = React.useCallback(
    (slug: string): DrillEngagementStats => statsBySlug[slug] ?? emptyStatsForSlug(slug),
    [statsBySlug]
  );

  const isFavorited = React.useCallback(
    (slug: string): boolean => favoriteSlugs.has(slug),
    [favoriteSlugs]
  );

  const getUserRating = React.useCallback(
    (slug: string): number | null => userRatingsBySlug[slug] ?? null,
    [userRatingsBySlug]
  );

  const isPending = React.useCallback(
    (slug: string): boolean => pendingSlugs.has(slug),
    [pendingSlugs]
  );

  const toggleFavorite = React.useCallback(
    async (slug: string, drillName?: string): Promise<void> => {
      if (!user) {
        openAuthModal({
          mode: "sign_in",
          reason: drillName
            ? `Sign in to save "${drillName}" to your favorites.`
            : "Sign in to save drills to your favorites.",
          pendingAction: {
            type: "favorite_drill",
            slug,
            ...(drillName ? { drillName } : {}),
          },
        });
        return;
      }

      await performToggleFavorite(user.id, slug, drillName);
    },
    [user, openAuthModal, performToggleFavorite]
  );

  const setRating = React.useCallback(
    async (slug: string, rating: number, drillName?: string): Promise<void> => {
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return;
      }

      if (!user) {
        openAuthModal({
          mode: "sign_in",
          reason: drillName ? `Sign in to rate "${drillName}".` : "Sign in to rate drills.",
          pendingAction: {
            type: "rate_drill",
            slug,
            rating,
            ...(drillName ? { drillName } : {}),
          },
        });
        return;
      }

      await performSetRating(user.id, slug, rating, drillName);
    },
    [user, openAuthModal, performSetRating]
  );

  const clearRating = React.useCallback(
    async (slug: string, drillName?: string): Promise<void> => {
      if (!user) {
        return;
      }

      await performClearRating(user.id, slug, drillName);
    },
    [user, performClearRating]
  );

  const refreshEngagement = React.useCallback(async (): Promise<void> => {
    if (!isConfigured || typeof window === "undefined") {
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return;
    }

    const activeUserId = currentUserIdRef.current;
    setIsLoadingStats(true);
    if (activeUserId) {
      setIsLoadingUserEngagement(true);
    }
    setErrorMessage(null);

    try {
      const [statsResult, userResult] = await Promise.all([
        fetchPublicStats(supabase),
        activeUserId ? fetchUserEngagementData(supabase, activeUserId) : Promise.resolve(null),
      ]);

      if (statsResult.error) {
        setErrorMessage(statsResult.error);
      } else if (statsResult.statsMap) {
        applyStatsBySlug(() => statsResult.statsMap as Record<string, DrillEngagementStats>);
      }

      if (userResult && currentUserIdRef.current === activeUserId) {
        if (userResult.ok) {
          applyFavoriteSlugs(() => userResult.favorites);
          applyUserRatings(() => userResult.ratings);
        } else if (userResult.errorMessage) {
          setErrorMessage(userResult.errorMessage);
        }
      }
    } finally {
      setIsLoadingStats(false);
      setIsLoadingUserEngagement(false);
    }
  }, [isConfigured, applyStatsBySlug, applyFavoriteSlugs, applyUserRatings]);

  const value = React.useMemo<DrillEngagementContextValue>(
    () => ({
      statsBySlug,
      favoriteSlugs,
      userRatingsBySlug,
      isLoadingStats,
      isLoadingUserEngagement,
      errorMessage,
      getStats,
      isFavorited,
      getUserRating,
      isPending,
      toggleFavorite,
      setRating,
      clearRating,
      refreshEngagement,
    }),
    [
      statsBySlug,
      favoriteSlugs,
      userRatingsBySlug,
      isLoadingStats,
      isLoadingUserEngagement,
      errorMessage,
      getStats,
      isFavorited,
      getUserRating,
      isPending,
      toggleFavorite,
      setRating,
      clearRating,
      refreshEngagement,
    ]
  );

  return (
    <DrillEngagementContext.Provider value={value}>{children}</DrillEngagementContext.Provider>
  );
}

/**
 * Returns the current drill engagement context value (safe defaults if unwrapped).
 */
export function useDrillEngagement(): DrillEngagementContextValue {
  return React.useContext(DrillEngagementContext);
}

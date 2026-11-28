import * as React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextValue } from "../AuthContext";
import { DrillEngagementProvider, useDrillEngagement } from "../DrillEngagementContext";
import { getSupabaseClient } from "../../utils/supabaseClient";
import { trackEvent } from "../../utils/analytics";
import { savePendingAuthAction } from "../../utils/authRedirect";

jest.mock("../../utils/supabaseClient", () => ({
  getSupabaseClient: jest.fn(),
  isSupabaseConfigured: jest.fn(() => true),
}));

jest.mock("../../utils/analytics", () => ({
  trackEvent: jest.fn(),
}));

const mockedGetSupabaseClient = jest.mocked(getSupabaseClient);
const mockedTrackEvent = jest.mocked(trackEvent);

const mockUser: User = {
  id: "user-abc",
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00.000Z",
};

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    isConfigured: true,
    isLoading: false,
    user: null,
    session: null,
    profile: null,
    isAuthenticated: false,
    authModalOpen: false,
    authModalMode: "sign_in",
    authModalReason: null,
    openAuthModal: jest.fn(),
    closeAuthModal: jest.fn(),
    setAuthModalMode: jest.fn(),
    refreshProfile: jest.fn().mockResolvedValue(null),
    updateProfile: jest.fn().mockResolvedValue({ error: null, profile: null }),
    updatePassword: jest.fn().mockResolvedValue({ error: null }),
    signOut: jest.fn().mockResolvedValue({ error: null }),
    deleteAccount: jest.fn().mockResolvedValue({ error: null }),
    ...overrides,
  };
}

interface MockSupabaseConfig {
  drillsList?: Array<Record<string, unknown>>;
  singleDrillStats?: Record<string, unknown> | null;
  favoritesList?: Array<{ drill_slug: string }>;
  ratingsList?: Array<{ drill_slug: string; rating: number }>;
  favoriteWriteError?: { message: string } | null;
  ratingWriteError?: { message: string } | null;
}

function createMockSupabase(config: MockSupabaseConfig = {}) {
  const drillsList = config.drillsList ?? [
    {
      slug: "butterfly-slides",
      favorite_count: 5,
      rating_count: 2,
      average_rating: "4.50",
    },
    {
      slug: "t-push-box",
      favorite_count: 0,
      rating_count: 0,
      average_rating: null,
    },
  ];

  const singleDrillStats = config.singleDrillStats ?? {
    slug: "butterfly-slides",
    favorite_count: 6,
    rating_count: 3,
    average_rating: 4.67,
  };

  const insertFavorite = jest.fn().mockResolvedValue({ error: config.favoriteWriteError ?? null });
  const deleteFavoriteEq2 = jest
    .fn()
    .mockResolvedValue({ error: config.favoriteWriteError ?? null });
  const deleteFavoriteEq1 = jest.fn().mockReturnValue({ eq: deleteFavoriteEq2 });
  const deleteFavorite = jest.fn().mockReturnValue({ eq: deleteFavoriteEq1 });

  const upsertRating = jest.fn().mockResolvedValue({ error: config.ratingWriteError ?? null });
  const deleteRatingEq2 = jest.fn().mockResolvedValue({ error: config.ratingWriteError ?? null });
  const deleteRatingEq1 = jest.fn().mockReturnValue({ eq: deleteRatingEq2 });
  const deleteRating = jest.fn().mockReturnValue({ eq: deleteRatingEq1 });

  const from = jest.fn((table: string) => {
    if (table === "drills") {
      return {
        select: jest.fn(() => ({
          eq: jest.fn((column: string) => {
            if (column === "is_active") {
              return Promise.resolve({ data: drillsList, error: null });
            }
            return {
              maybeSingle: jest.fn().mockResolvedValue({ data: singleDrillStats, error: null }),
            };
          }),
        })),
      };
    }

    if (table === "drill_favorites") {
      return {
        select: jest.fn(() => ({
          eq: jest.fn().mockResolvedValue({ data: config.favoritesList ?? [], error: null }),
        })),
        insert: insertFavorite,
        delete: deleteFavorite,
      };
    }

    if (table === "drill_ratings") {
      return {
        select: jest.fn(() => ({
          eq: jest.fn().mockResolvedValue({ data: config.ratingsList ?? [], error: null }),
        })),
        upsert: upsertRating,
        delete: deleteRating,
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  });

  return {
    client: { from },
    from,
    insertFavorite,
    deleteFavorite,
    upsertRating,
    deleteRating,
  };
}

function createEngagementWrapper(authValue: AuthContextValue) {
  return function EngagementWrapper({ children }: { children: React.ReactNode }) {
    return (
      <AuthContext.Provider value={authValue}>
        <DrillEngagementProvider>{children}</DrillEngagementProvider>
      </AuthContext.Provider>
    );
  };
}

describe("DrillEngagementContext", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    mockedGetSupabaseClient.mockReset();
    mockedTrackEvent.mockReset();
  });

  it("provides safe non-throwing defaults when used outside DrillEngagementProvider", async () => {
    const { result } = renderHook(() => useDrillEngagement());

    expect(result.current.statsBySlug).toEqual({});
    expect(result.current.favoriteSlugs.size).toBe(0);
    expect(result.current.userRatingsBySlug).toEqual({});
    expect(result.current.isLoadingStats).toBe(false);
    expect(result.current.isLoadingUserEngagement).toBe(false);
    expect(result.current.errorMessage).toBeNull();
    expect(result.current.getStats("butterfly-slides")).toEqual({
      slug: "butterfly-slides",
      favorite_count: 0,
      rating_count: 0,
      average_rating: null,
    });
    expect(result.current.isFavorited("butterfly-slides")).toBe(false);
    expect(result.current.getUserRating("butterfly-slides")).toBeNull();
    expect(result.current.isPending("butterfly-slides")).toBe(false);

    await expect(result.current.toggleFavorite("butterfly-slides")).resolves.toBeUndefined();
    await expect(result.current.setRating("butterfly-slides", 5)).resolves.toBeUndefined();
    await expect(result.current.clearRating("butterfly-slides")).resolves.toBeUndefined();
    await expect(result.current.refreshEngagement()).resolves.toBeUndefined();
  });

  it("loads public drill stats on mount and parses numeric strings", async () => {
    const mock = createMockSupabase();
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const wrapper = createEngagementWrapper(createAuthValue({ user: null }));
    const { result } = renderHook(() => useDrillEngagement(), { wrapper });

    await waitFor(() => {
      expect(result.current.isLoadingStats).toBe(false);
      expect(result.current.getStats("butterfly-slides").favorite_count).toBe(5);
    });

    expect(result.current.getStats("butterfly-slides")).toEqual({
      slug: "butterfly-slides",
      favorite_count: 5,
      rating_count: 2,
      average_rating: 4.5,
    });
    expect(result.current.getStats("t-push-box").average_rating).toBeNull();
  });

  it("opens sign-in auth modal with pendingAction when anonymous user toggles favorite or rates", async () => {
    const mock = createMockSupabase();
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const openAuthModal = jest.fn();
    const wrapper = createEngagementWrapper(createAuthValue({ user: null, openAuthModal }));
    const { result } = renderHook(() => useDrillEngagement(), { wrapper });

    await act(async () => {
      await result.current.toggleFavorite("butterfly-slides", "Butterfly Slides");
    });

    expect(openAuthModal).toHaveBeenCalledWith({
      mode: "sign_in",
      reason: 'Sign in to save "Butterfly Slides" to your favorites.',
      pendingAction: {
        type: "favorite_drill",
        slug: "butterfly-slides",
        drillName: "Butterfly Slides",
      },
    });

    await act(async () => {
      await result.current.setRating("t-push-box", 4, "T-Push Box");
    });

    expect(openAuthModal).toHaveBeenCalledWith({
      mode: "sign_in",
      reason: 'Sign in to rate "T-Push Box".',
      pendingAction: {
        type: "rate_drill",
        slug: "t-push-box",
        rating: 4,
        drillName: "T-Push Box",
      },
    });
    expect(mock.insertFavorite).not.toHaveBeenCalled();
    expect(mock.upsertRating).not.toHaveBeenCalled();
    expect(mockedTrackEvent).not.toHaveBeenCalled();
  });

  it("replays pending favorite action once on sign-in only if not already favorited", async () => {
    const mock = createMockSupabase({
      favoritesList: [],
      singleDrillStats: {
        slug: "butterfly-slides",
        favorite_count: 6,
        rating_count: 2,
        average_rating: 4.5,
      },
    });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    savePendingAuthAction({
      type: "favorite_drill",
      slug: "butterfly-slides",
      drillName: "Butterfly Slides",
    });

    const wrapper = createEngagementWrapper(
      createAuthValue({ user: mockUser, isAuthenticated: true })
    );
    const { result } = renderHook(() => useDrillEngagement(), { wrapper });

    await waitFor(() => {
      expect(result.current.isFavorited("butterfly-slides")).toBe(true);
    });

    expect(mock.insertFavorite).toHaveBeenCalledWith({
      user_id: mockUser.id,
      drill_slug: "butterfly-slides",
    });
    expect(mockedTrackEvent).toHaveBeenCalledWith("favorite_drill", {
      drill_slug: "butterfly-slides",
      drill_name: "Butterfly Slides",
      action: "add",
    });
  });

  it("does not unfavorite when replaying pending favorite action if drill is already favorited", async () => {
    const mock = createMockSupabase({
      favoritesList: [{ drill_slug: "butterfly-slides" }],
    });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    savePendingAuthAction({
      type: "favorite_drill",
      slug: "butterfly-slides",
      drillName: "Butterfly Slides",
    });

    const wrapper = createEngagementWrapper(
      createAuthValue({ user: mockUser, isAuthenticated: true })
    );
    const { result } = renderHook(() => useDrillEngagement(), { wrapper });

    await waitFor(() => {
      expect(result.current.isLoadingUserEngagement).toBe(false);
      expect(result.current.isFavorited("butterfly-slides")).toBe(true);
    });

    expect(mock.insertFavorite).not.toHaveBeenCalled();
    expect(mock.deleteFavorite).not.toHaveBeenCalled();
  });

  it("updates ratings, clears ratings, and emits PII-free analytics events", async () => {
    const mock = createMockSupabase({
      ratingsList: [],
      singleDrillStats: {
        slug: "butterfly-slides",
        favorite_count: 5,
        rating_count: 3,
        average_rating: 4.67,
      },
    });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const wrapper = createEngagementWrapper(
      createAuthValue({ user: mockUser, isAuthenticated: true })
    );
    const { result } = renderHook(() => useDrillEngagement(), { wrapper });

    await waitFor(() => {
      expect(result.current.isLoadingUserEngagement).toBe(false);
    });

    await act(async () => {
      await result.current.setRating("butterfly-slides", 5, "Butterfly Slides");
    });

    expect(mock.upsertRating).toHaveBeenCalledWith(
      {
        user_id: mockUser.id,
        drill_slug: "butterfly-slides",
        rating: 5,
      },
      { onConflict: "user_id,drill_slug" }
    );
    expect(result.current.getUserRating("butterfly-slides")).toBe(5);
    expect(result.current.getStats("butterfly-slides").average_rating).toBe(4.67);
    expect(mockedTrackEvent).toHaveBeenCalledWith("rate_drill", {
      drill_slug: "butterfly-slides",
      drill_name: "Butterfly Slides",
      rating: 5,
      action: "set",
    });

    await act(async () => {
      await result.current.clearRating("butterfly-slides", "Butterfly Slides");
    });

    expect(mock.deleteRating).toHaveBeenCalledTimes(1);
    expect(result.current.getUserRating("butterfly-slides")).toBeNull();
    expect(mockedTrackEvent).toHaveBeenCalledWith("rate_drill", {
      drill_slug: "butterfly-slides",
      drill_name: "Butterfly Slides",
      action: "clear",
    });
  });

  it("rolls back optimistic favorite and rating changes and sets errorMessage on write failure", async () => {
    const mock = createMockSupabase({
      favoriteWriteError: { message: "Favorite failed" },
      ratingWriteError: { message: "Rating failed" },
    });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const wrapper = createEngagementWrapper(
      createAuthValue({ user: mockUser, isAuthenticated: true })
    );
    const { result } = renderHook(() => useDrillEngagement(), { wrapper });

    await waitFor(() => {
      expect(result.current.isLoadingStats).toBe(false);
      expect(result.current.isLoadingUserEngagement).toBe(false);
    });

    await act(async () => {
      await result.current.toggleFavorite("butterfly-slides", "Butterfly Slides");
    });

    expect(result.current.isFavorited("butterfly-slides")).toBe(false);
    expect(result.current.getStats("butterfly-slides").favorite_count).toBe(5);
    expect(result.current.errorMessage).toBe("Favorite failed");
    expect(mockedTrackEvent).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.setRating("butterfly-slides", 5, "Butterfly Slides");
    });

    expect(result.current.getUserRating("butterfly-slides")).toBeNull();
    expect(result.current.getStats("butterfly-slides").rating_count).toBe(2);
    expect(result.current.getStats("butterfly-slides").average_rating).toBe(4.5);
    expect(result.current.errorMessage).toBe("Rating failed");
    expect(mockedTrackEvent).not.toHaveBeenCalled();
  });

  it("clears user favorites and ratings when user signs out", async () => {
    const mock = createMockSupabase({
      favoritesList: [{ drill_slug: "butterfly-slides" }],
      ratingsList: [{ drill_slug: "butterfly-slides", rating: 4 }],
    });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    let currentAuth = createAuthValue({ user: mockUser, isAuthenticated: true });
    function DynamicWrapper({ children }: { children: React.ReactNode }) {
      return (
        <AuthContext.Provider value={currentAuth}>
          <DrillEngagementProvider>{children}</DrillEngagementProvider>
        </AuthContext.Provider>
      );
    }

    const { result, rerender } = renderHook(() => useDrillEngagement(), {
      wrapper: DynamicWrapper,
    });

    await waitFor(() => {
      expect(result.current.isFavorited("butterfly-slides")).toBe(true);
      expect(result.current.getUserRating("butterfly-slides")).toBe(4);
    });

    currentAuth = createAuthValue({ user: null, isAuthenticated: false });
    rerender();

    await waitFor(() => {
      expect(result.current.isFavorited("butterfly-slides")).toBe(false);
      expect(result.current.getUserRating("butterfly-slides")).toBeNull();
    });
  });
});

import * as React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { AuthProvider, useAuth } from "../AuthContext";
import { getSupabaseClient, isSupabaseConfigured } from "../../utils/supabaseClient";
import { consumePendingAuthAction, consumeReturnToPath } from "../../utils/authRedirect";

jest.mock("../../utils/supabaseClient", () => ({
  getSupabaseClient: jest.fn(),
  isSupabaseConfigured: jest.fn(),
}));

const mockedGetSupabaseClient = jest.mocked(getSupabaseClient);
const mockedIsSupabaseConfigured = jest.mocked(isSupabaseConfigured);

const mockUser: User = {
  id: "user-123",
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00.000Z",
};

const mockSession: Session = {
  access_token: "access-token",
  refresh_token: "refresh-token",
  expires_in: 3600,
  token_type: "bearer",
  user: mockUser,
};

interface MockProfileOptions {
  profileData?: Record<string, unknown> | null;
  upsertResult?: { data: Record<string, unknown> | null; error: { message: string } | null };
  session?: Session | null;
  invokeResult?: { data: unknown; error: { message: string } | null };
  updateUserError?: { message: string } | null;
  signOutError?: { message: string } | null;
}

function createMockSupabase(options: MockProfileOptions = {}) {
  let authCallback: ((event: AuthChangeEvent, session: Session | null) => void) | null = null;
  const unsubscribe = jest.fn();

  const maybeSingle = jest.fn().mockResolvedValue({
    data:
      options.profileData !== undefined
        ? options.profileData
        : {
            id: mockUser.id,
            display_name: "Coach Pat",
            roles: ["coach", "goalie_coach", "invalid_role"],
            club_name: "Metro Hockey",
            team_name: "U12 Blue",
            accepted_terms_at: "2026-01-02T00:00:00.000Z",
            created_at: "2026-01-01T00:00:00.000Z",
            updated_at: "2026-01-02T00:00:00.000Z",
          },
    error: null,
  });

  const selectEq = jest.fn().mockReturnValue({ maybeSingle });
  const select = jest.fn().mockReturnValue({ eq: selectEq });

  const upsertSingle = jest.fn().mockResolvedValue(
    options.upsertResult ?? {
      data: {
        id: mockUser.id,
        display_name: "Updated Coach",
        roles: ["coach"],
        club_name: null,
        team_name: "U14 Red",
        accepted_terms_at: "2026-01-02T00:00:00.000Z",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-03T00:00:00.000Z",
      },
      error: null,
    }
  );
  const upsertSelect = jest.fn().mockReturnValue({ single: upsertSingle });
  const upsert = jest.fn().mockReturnValue({ select: upsertSelect });

  const from = jest.fn().mockReturnValue({
    select,
    upsert,
  });

  const getSession = jest.fn().mockResolvedValue({
    data: { session: options.session ?? null },
    error: null,
  });

  const onAuthStateChange = jest.fn(
    (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
      authCallback = callback;
      return {
        data: {
          subscription: {
            unsubscribe,
          },
        },
      };
    }
  );

  const updateUser = jest.fn().mockResolvedValue({
    data: { user: mockUser },
    error: options.updateUserError ?? null,
  });

  const signOut = jest.fn().mockResolvedValue({
    error: options.signOutError ?? null,
  });

  const invoke = jest.fn().mockResolvedValue(
    options.invokeResult ?? {
      data: { deleted: true },
      error: null,
    }
  );

  const client = {
    auth: {
      getSession,
      onAuthStateChange,
      updateUser,
      signOut,
    },
    from,
    functions: {
      invoke,
    },
  };

  return {
    client,
    from,
    upsert,
    getSession,
    updateUser,
    signOut,
    invoke,
    unsubscribe,
    triggerAuthStateChange: (event: AuthChangeEvent, session: Session | null) => {
      authCallback?.(event, session);
    },
  };
}

function AuthWrapper({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("AuthContext", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.pushState({}, "", "/");
    mockedIsSupabaseConfigured.mockReturnValue(true);
    mockedGetSupabaseClient.mockReset();
  });

  it("provides safe non-throwing anonymous defaults when used outside AuthProvider", async () => {
    const { result } = renderHook(() => useAuth());

    expect(result.current.isConfigured).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
    expect(result.current.session).toBeNull();
    expect(result.current.profile).toBeNull();
    expect(result.current.authModalOpen).toBe(false);
    expect(result.current.authModalMode).toBe("sign_in");
    expect(result.current.authModalReason).toBeNull();

    expect(() => result.current.openAuthModal({ mode: "sign_up" })).not.toThrow();
    expect(() => result.current.closeAuthModal()).not.toThrow();
    expect(() => result.current.setAuthModalMode("otp")).not.toThrow();
    await expect(result.current.refreshProfile()).resolves.toBeNull();
    await expect(result.current.updateProfile({ display_name: "Test" })).resolves.toEqual({
      error: null,
      profile: null,
    });
    await expect(result.current.updatePassword("Secret123!")).resolves.toEqual({ error: null });
    await expect(result.current.signOut()).resolves.toEqual({ error: null });
    await expect(result.current.deleteAccount()).resolves.toEqual({ error: null });
  });

  it("stays unconfigured and stops loading when Supabase client is null", async () => {
    mockedIsSupabaseConfigured.mockReturnValue(false);
    mockedGetSupabaseClient.mockReturnValue(null);

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.isConfigured).toBe(false);
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("loads session and sanitizes profile roles from public.profiles", async () => {
    const mock = createMockSupabase({ session: mockSession });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.profile).not.toBeNull();
    });

    expect(result.current.isConfigured).toBe(true);
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual(mockUser);
    expect(result.current.profile?.roles).toEqual(["coach", "goalie_coach"]);
    expect(result.current.profile?.display_name).toBe("Coach Pat");
  });

  it("opens auth modal in update_password mode on PASSWORD_RECOVERY event", async () => {
    const mock = createMockSupabase({ session: null });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      mock.triggerAuthStateChange("PASSWORD_RECOVERY", mockSession);
    });

    await waitFor(() => {
      expect(result.current.authModalOpen).toBe(true);
    });
    expect(result.current.authModalMode).toBe("update_password");
    expect(result.current.isAuthenticated).toBe(true);
  });

  it("saves pendingAction and returnTo path when opening and closing auth modal", async () => {
    const mock = createMockSupabase({ session: null });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    window.history.pushState({}, "", "/goalie-drills?team_drill=yes");

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    act(() => {
      result.current.openAuthModal({
        mode: "sign_up",
        reason: "Save your favorite drills",
        pendingAction: {
          type: "favorite_drill",
          slug: "butterfly-slides",
          drillName: "Butterfly Slides",
        },
      });
    });

    expect(result.current.authModalOpen).toBe(true);
    expect(result.current.authModalMode).toBe("sign_up");
    expect(result.current.authModalReason).toBe("Save your favorite drills");
    expect(consumeReturnToPath()).toBe("/goalie-drills?team_drill=yes");
    expect(consumePendingAuthAction()).toEqual({
      type: "favorite_drill",
      slug: "butterfly-slides",
      drillName: "Butterfly Slides",
    });

    act(() => {
      result.current.closeAuthModal();
    });

    expect(result.current.authModalOpen).toBe(false);
    expect(result.current.authModalReason).toBeNull();
  });

  it("normalizes empty strings to null and filters roles on updateProfile", async () => {
    const mock = createMockSupabase({ session: mockSession });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });

    let updateResponse: { error: string | null; profile: unknown } = {
      error: null,
      profile: null,
    };
    await act(async () => {
      updateResponse = await result.current.updateProfile({
        display_name: "  Updated Coach  ",
        club_name: "   ",
        team_name: " U14 Red ",
        roles: ["coach", "not_a_role" as unknown as "coach"],
      });
    });

    expect(mock.upsert).toHaveBeenCalledWith(
      {
        id: mockUser.id,
        display_name: "Updated Coach",
        club_name: null,
        team_name: "U14 Red",
        roles: ["coach"],
      },
      { onConflict: "id" }
    );
    expect(updateResponse.error).toBeNull();
    expect(result.current.profile?.display_name).toBe("Updated Coach");
  });

  it("updates password, signs out, and deletes account via edge function", async () => {
    const mock = createMockSupabase({ session: mockSession });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });

    await act(async () => {
      const pwRes = await result.current.updatePassword("NewPass123!");
      expect(pwRes).toEqual({ error: null });
    });
    expect(mock.updateUser).toHaveBeenCalledWith({ password: "NewPass123!" });

    await act(async () => {
      result.current.openAuthModal({
        pendingAction: { type: "favorite_drill", slug: "butterfly-slides" },
        returnTo: "/profile",
      });
    });

    await act(async () => {
      const delRes = await result.current.deleteAccount();
      expect(delRes).toEqual({ error: null });
    });

    expect(mock.invoke).toHaveBeenCalledWith("delete-account", { method: "POST" });
    expect(mock.signOut).toHaveBeenCalledTimes(1);
    expect(consumePendingAuthAction()).toBeNull();
    expect(consumeReturnToPath()).toBeNull();
    expect(result.current.user).toBeNull();
    expect(result.current.session).toBeNull();
    expect(result.current.profile).toBeNull();
  });

  it("returns error and preserves session when delete-account function fails", async () => {
    const mock = createMockSupabase({
      session: mockSession,
      invokeResult: { data: null, error: { message: "Delete failed" } },
    });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });

    await act(async () => {
      const delRes = await result.current.deleteAccount();
      expect(delRes).toEqual({ error: "Delete failed" });
    });

    expect(mock.signOut).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(true);
  });

  it("clears pending state and local session on signOut", async () => {
    const mock = createMockSupabase({ session: mockSession });
    mockedGetSupabaseClient.mockReturnValue(
      mock.client as unknown as ReturnType<typeof getSupabaseClient>
    );

    const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });

    await act(async () => {
      const signOutRes = await result.current.signOut();
      expect(signOutRes).toEqual({ error: null });
    });

    expect(mock.signOut).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
    expect(result.current.session).toBeNull();
    expect(result.current.profile).toBeNull();
  });
});

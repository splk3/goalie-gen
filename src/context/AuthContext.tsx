import * as React from "react";
import type { Session, User } from "@supabase/supabase-js";
import {
  USER_ROLES,
  type AuthModalMode,
  type OpenAuthModalOptions,
  type SupabaseDatabase,
  type UserProfile,
  type UserProfileUpdate,
  type UserRole,
} from "../types/supabase";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  type AppSupabaseClient,
} from "../utils/supabaseClient";
import {
  clearPendingAuthState,
  savePendingAuthAction,
  saveReturnToPath,
} from "../utils/authRedirect";

type ProfileRow = SupabaseDatabase["public"]["Tables"]["profiles"]["Row"];
type ProfileInsert = SupabaseDatabase["public"]["Tables"]["profiles"]["Insert"];

const PROFILE_SELECT_COLUMNS =
  "id, display_name, roles, club_name, team_name, accepted_terms_at, created_at, updated_at";

export interface AuthContextValue {
  isConfigured: boolean;
  isLoading: boolean;
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authModalReason: string | null;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  refreshProfile: () => Promise<UserProfile | null>;
  updateProfile: (
    updates: UserProfileUpdate
  ) => Promise<{ error: string | null; profile: UserProfile | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<{ error: string | null }>;
  deleteAccount: () => Promise<{ error: string | null }>;
}

const DEFAULT_AUTH_CONTEXT: AuthContextValue = {
  isConfigured: false,
  isLoading: false,
  user: null,
  session: null,
  profile: null,
  isAuthenticated: false,
  authModalOpen: false,
  authModalMode: "sign_in",
  authModalReason: null,
  openAuthModal: () => {},
  closeAuthModal: () => {},
  setAuthModalMode: () => {},
  refreshProfile: async () => null,
  updateProfile: async () => ({ error: null, profile: null }),
  updatePassword: async () => ({ error: null }),
  signOut: async () => ({ error: null }),
  deleteAccount: async () => ({ error: null }),
};

export const AuthContext = React.createContext<AuthContextValue>(DEFAULT_AUTH_CONTEXT);

function sanitizeRoles(roles: unknown): UserRole[] {
  if (!Array.isArray(roles)) {
    return [];
  }
  const allowedRoles: readonly string[] = USER_ROLES;
  return roles.filter(
    (role): role is UserRole => typeof role === "string" && allowedRoles.includes(role)
  );
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    display_name: row.display_name ?? null,
    roles: sanitizeRoles(row.roles),
    club_name: row.club_name ?? null,
    team_name: row.team_name ?? null,
    accepted_terms_at: row.accepted_terms_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function fetchUserProfile(
  supabase: AppSupabaseClient,
  userId: string
): Promise<UserProfile | null> {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("id", userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return mapProfileRow(data);
  } catch {
    return null;
  }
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

interface AuthProviderProps {
  children: React.ReactNode;
}

/**
 * Provides Supabase authentication state, user profile management, and global auth modal state.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const [isConfigured, setIsConfigured] = React.useState<boolean>(() => isSupabaseConfigured());
  const [isLoading, setIsLoading] = React.useState<boolean>(() => isSupabaseConfigured());
  const [session, setSession] = React.useState<Session | null>(null);
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = React.useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = React.useState<AuthModalMode>("sign_in");
  const [authModalReason, setAuthModalReason] = React.useState<string | null>(null);

  const profileFetchSeqRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setIsConfigured(false);
      setIsLoading(false);
      return;
    }

    setIsConfigured(true);
    setIsLoading(true);

    let isMounted = true;
    let receivedAuthEvent = false;

    const syncSession = async (nextSession: Session | null) => {
      if (!isMounted) {
        return;
      }

      const seq = ++profileFetchSeqRef.current;
      const nextUser = nextSession?.user ?? null;

      setSession(nextSession);
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        return;
      }

      const nextProfile = await fetchUserProfile(supabase, nextUser.id);
      if (isMounted && seq === profileFetchSeqRef.current) {
        setProfile(nextProfile);
      }
    };

    const initialize = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!isMounted) {
          return;
        }
        if (!receivedAuthEvent) {
          await syncSession(error ? null : (data.session ?? null));
        }
      } catch {
        if (isMounted && !receivedAuthEvent) {
          await syncSession(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void initialize();

    const { data: authSubscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) {
        return;
      }

      receivedAuthEvent = true;

      if (event === "PASSWORD_RECOVERY") {
        setAuthModalMode("update_password");
        setAuthModalReason("Enter a new password for your account.");
        setAuthModalOpen(true);
      }

      void (async () => {
        await syncSession(nextSession ?? null);
        if (isMounted) {
          setIsLoading(false);
        }
      })();
    });

    return () => {
      isMounted = false;
      authSubscription?.subscription?.unsubscribe();
    };
  }, []);

  const openAuthModal = React.useCallback((options?: OpenAuthModalOptions) => {
    if (options?.pendingAction) {
      savePendingAuthAction(options.pendingAction);
    }

    if (options?.returnTo) {
      saveReturnToPath(options.returnTo);
    } else if (typeof window !== "undefined") {
      saveReturnToPath(`${window.location.pathname}${window.location.search}`);
    }

    setAuthModalMode(options?.mode ?? "sign_in");
    setAuthModalReason(options?.reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = React.useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
  }, []);

  const refreshProfile = React.useCallback(async (): Promise<UserProfile | null> => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setProfile(null);
      return null;
    }

    const seq = ++profileFetchSeqRef.current;
    const nextProfile = await fetchUserProfile(supabase, user.id);
    if (seq === profileFetchSeqRef.current) {
      setProfile(nextProfile);
    }
    return nextProfile;
  }, [user]);

  const updateProfile = React.useCallback(
    async (
      updates: UserProfileUpdate
    ): Promise<{ error: string | null; profile: UserProfile | null }> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        return { error: "Authentication is not configured.", profile: null };
      }
      if (!user) {
        return { error: "You must be signed in to update your profile.", profile: null };
      }

      const payload: ProfileInsert = {
        id: user.id,
      };

      if (updates.display_name !== undefined) {
        payload.display_name = normalizeOptionalString(updates.display_name);
      }
      if (updates.club_name !== undefined) {
        payload.club_name = normalizeOptionalString(updates.club_name);
      }
      if (updates.team_name !== undefined) {
        payload.team_name = normalizeOptionalString(updates.team_name);
      }
      if (updates.roles !== undefined) {
        payload.roles = sanitizeRoles(updates.roles);
      }

      try {
        const { data, error } = await supabase
          .from("profiles")
          .upsert(payload, { onConflict: "id" })
          .select(PROFILE_SELECT_COLUMNS)
          .single();

        if (error || !data) {
          return {
            error: getErrorMessage(error, "Failed to update profile."),
            profile: null,
          };
        }

        const nextProfile = mapProfileRow(data);
        setProfile(nextProfile);
        return { error: null, profile: nextProfile };
      } catch (err) {
        return {
          error: getErrorMessage(err, "Failed to update profile."),
          profile: null,
        };
      }
    },
    [user]
  );

  const updatePassword = React.useCallback(
    async (newPassword: string): Promise<{ error: string | null }> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        return { error: "Authentication is not configured." };
      }

      try {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          return { error: getErrorMessage(error, "Failed to update password.") };
        }
        return { error: null };
      } catch (err) {
        return { error: getErrorMessage(err, "Failed to update password.") };
      }
    },
    []
  );

  const signOut = React.useCallback(async (): Promise<{ error: string | null }> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      clearPendingAuthState();
      setSession(null);
      setUser(null);
      setProfile(null);
      return { error: null };
    }

    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        return { error: getErrorMessage(error, "Failed to sign out.") };
      }
      clearPendingAuthState();
      setSession(null);
      setUser(null);
      setProfile(null);
      return { error: null };
    } catch (err) {
      return { error: getErrorMessage(err, "Failed to sign out.") };
    }
  }, []);

  const deleteAccount = React.useCallback(async (): Promise<{ error: string | null }> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { error: "Authentication is not configured." };
    }
    if (!user) {
      return { error: "You must be signed in to delete your account." };
    }

    try {
      const { error } = await supabase.functions.invoke("delete-account", {
        method: "POST",
      });

      if (error) {
        return { error: getErrorMessage(error, "Failed to delete account.") };
      }

      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore sign-out errors after the account has already been deleted server-side
      }

      clearPendingAuthState();
      setSession(null);
      setUser(null);
      setProfile(null);
      setAuthModalOpen(false);
      setAuthModalReason(null);
      return { error: null };
    } catch (err) {
      return { error: getErrorMessage(err, "Failed to delete account.") };
    }
  }, [user]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      isConfigured,
      isLoading,
      user,
      session,
      profile,
      isAuthenticated: Boolean(user),
      authModalOpen,
      authModalMode,
      authModalReason,
      openAuthModal,
      closeAuthModal,
      setAuthModalMode,
      refreshProfile,
      updateProfile,
      updatePassword,
      signOut,
      deleteAccount,
    }),
    [
      isConfigured,
      isLoading,
      user,
      session,
      profile,
      authModalOpen,
      authModalMode,
      authModalReason,
      openAuthModal,
      closeAuthModal,
      refreshProfile,
      updateProfile,
      updatePassword,
      signOut,
      deleteAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Returns the current authentication context value (safe anonymous defaults if unwrapped).
 */
export function useAuth(): AuthContextValue {
  return React.useContext(AuthContext);
}

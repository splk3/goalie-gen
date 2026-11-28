import * as React from "react";
import { Link, graphql, navigate } from "gatsby";
import type { User } from "@supabase/supabase-js";
import PageLayout from "../components/PageLayout";
import Seo from "../components/SEO";
import { useAuth } from "../context/AuthContext";
import { useDrillEngagement } from "../context/DrillEngagementContext";
import { USER_ROLES, USER_ROLE_LABELS, type UserRole } from "../types/supabase";
import { buildCacheBustedAssetPath } from "../utils/staticAsset";
import { formatDrillTagValue } from "../utils/drillTagLabels";

export interface ProfileDrillNode {
  slug: string;
  name: string;
  drill_image?: string | null;
  tags?: {
    skill_level?: string[] | null;
    team_drill?: string | null;
    age_level?: string[] | null;
  } | null;
}

export interface ProfilePageData {
  allDrill?: {
    nodes?: ProfileDrillNode[];
  };
}

export interface ProfilePageProps {
  data?: ProfilePageData;
  location?: {
    search?: string;
  };
}

interface FavoriteDrillItem {
  slug: string;
  name: string;
  drillImage: string | null;
  tags: ProfileDrillNode["tags"] | null;
}

const PROVIDER_LABELS: Record<string, string> = {
  email: "Email",
  google: "Google",
};

const inputClassName =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-usa-blue focus:outline-none focus:ring-2 focus:ring-usa-blue/30 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-400 dark:focus:border-blue-400 dark:focus:ring-blue-400/30";

const labelClassName = "mb-1 block text-sm font-medium text-gray-800 dark:text-gray-200";

function formatFallbackDrillName(slug: string): string {
  const formatted = slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return formatted || slug;
}

function formatProviderLabel(provider: string): string {
  const normalized = provider.trim().toLowerCase();
  if (!normalized) {
    return "";
  }
  return PROVIDER_LABELS[normalized] ?? normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function getSignInProviders(user: User | null): string[] {
  if (!user) {
    return [];
  }

  const rawProviders: string[] = [];

  if (Array.isArray(user.identities)) {
    for (const identity of user.identities) {
      if (identity && typeof identity.provider === "string") {
        rawProviders.push(identity.provider);
      }
    }
  }

  if (Array.isArray(user.app_metadata?.providers)) {
    for (const provider of user.app_metadata.providers) {
      if (typeof provider === "string") {
        rawProviders.push(provider);
      }
    }
  }

  if (typeof user.app_metadata?.provider === "string") {
    rawProviders.push(user.app_metadata.provider);
  }

  const seen = new Set<string>();
  const labels: string[] = [];
  for (const raw of rawProviders) {
    const label = formatProviderLabel(raw);
    const key = label.toLowerCase();
    if (label && !seen.has(key)) {
      seen.add(key);
      labels.push(label);
    }
  }

  return labels;
}

function formatDrillTagsSummary(tags: ProfileDrillNode["tags"] | null): string[] {
  if (!tags) {
    return [];
  }

  const badges: string[] = [];
  if (tags.team_drill === "yes") {
    badges.push("Team Drill");
  }
  if (Array.isArray(tags.skill_level)) {
    for (const level of tags.skill_level) {
      if (level) {
        badges.push(formatDrillTagValue(level));
      }
    }
  }
  if (Array.isArray(tags.age_level)) {
    for (const age of tags.age_level) {
      if (age) {
        badges.push(formatDrillTagValue(age));
      }
    }
  }

  return badges;
}

/**
 * Dedicated user profile page supporting profile metadata editing, favorite drills management,
 * password updates/recovery, sign-out, and account deletion.
 */
export default function ProfilePage({ data, location }: ProfilePageProps) {
  const {
    isConfigured,
    isLoading,
    user,
    profile,
    isAuthenticated,
    openAuthModal,
    updateProfile,
    updatePassword,
    signOut,
    deleteAccount,
  } = useAuth();

  const {
    favoriteSlugs,
    isLoadingUserEngagement,
    errorMessage: engagementError,
    isPending,
    toggleFavorite,
  } = useDrillEngagement();

  const isMountedRef = React.useRef(true);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Profile information form state
  const [displayName, setDisplayName] = React.useState<string>(profile?.display_name ?? "");
  const [selectedRoles, setSelectedRoles] = React.useState<UserRole[]>(profile?.roles ?? []);
  const [clubName, setClubName] = React.useState<string>(profile?.club_name ?? "");
  const [teamName, setTeamName] = React.useState<string>(profile?.team_name ?? "");
  const [isSavingProfile, setIsSavingProfile] = React.useState<boolean>(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = React.useState<string | null>(null);

  // Password update form state
  const [newPassword, setNewPassword] = React.useState<string>("");
  const [confirmNewPassword, setConfirmNewPassword] = React.useState<string>("");
  const [isUpdatingPassword, setIsUpdatingPassword] = React.useState<boolean>(false);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = React.useState<string | null>(null);

  // Session & account deletion state
  const [isSigningOut, setIsSigningOut] = React.useState<boolean>(false);
  const [signOutError, setSignOutError] = React.useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState<boolean>(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState<string>("");
  const [isDeletingAccount, setIsDeletingAccount] = React.useState<boolean>(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const newPasswordInputRef = React.useRef<HTMLInputElement>(null);
  const hasFocusedResetInputRef = React.useRef<boolean>(false);

  const search =
    location?.search !== undefined
      ? location.search
      : typeof window !== "undefined"
        ? window.location.search
        : "";

  const isResetPasswordFlow = React.useMemo(() => {
    if (!search) {
      return false;
    }
    return new URLSearchParams(search).get("resetPassword") === "1";
  }, [search]);

  // Sync profile fields whenever profile loads or updates
  React.useEffect(() => {
    setDisplayName(profile?.display_name ?? "");
    setSelectedRoles(profile?.roles ?? []);
    setClubName(profile?.club_name ?? "");
    setTeamName(profile?.team_name ?? "");
  }, [profile]);

  // Reset transient security/feedback states if active user changes
  React.useEffect(() => {
    setProfileError(null);
    setProfileSuccess(null);
    setPasswordError(null);
    setPasswordSuccess(null);
    setNewPassword("");
    setConfirmNewPassword("");
    setSignOutError(null);
    setShowDeleteConfirm(false);
    setDeleteConfirmText("");
    setDeleteError(null);
  }, [user?.id]);

  // Focus new password field when arriving from a password reset callback link
  React.useEffect(() => {
    if (!isResetPasswordFlow) {
      hasFocusedResetInputRef.current = false;
      return;
    }

    if (isConfigured && !isLoading && isAuthenticated && !hasFocusedResetInputRef.current) {
      hasFocusedResetInputRef.current = true;
      newPasswordInputRef.current?.focus();
    }
  }, [isResetPasswordFlow, isConfigured, isLoading, isAuthenticated]);

  const favoriteDrills = React.useMemo<FavoriteDrillItem[]>(() => {
    const nodes = data?.allDrill?.nodes ?? [];
    const bySlug = new Map<string, ProfileDrillNode>();
    for (const node of nodes) {
      if (node && typeof node.slug === "string") {
        bySlug.set(node.slug, node);
      }
    }

    const items: FavoriteDrillItem[] = [];
    for (const slug of favoriteSlugs) {
      const matched = bySlug.get(slug);
      items.push({
        slug,
        name: matched?.name || formatFallbackDrillName(slug),
        drillImage: matched?.drill_image ?? null,
        tags: matched?.tags ?? null,
      });
    }

    items.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    return items;
  }, [data?.allDrill?.nodes, favoriteSlugs]);

  const signInProviders = React.useMemo(() => getSignInProviders(user), [user]);

  const handleToggleRole = (role: UserRole) => {
    setProfileError(null);
    setProfileSuccess(null);
    setSelectedRoles((prev) => {
      const exists = prev.includes(role);
      const next = exists ? prev.filter((item) => item !== role) : [...prev, role];
      return USER_ROLES.filter((allowed) => next.includes(allowed));
    });
  };

  const handleProfileSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setIsSavingProfile(true);

    try {
      const result = await updateProfile({
        display_name: displayName.trim() || null,
        roles: selectedRoles,
        club_name: clubName.trim() || null,
        team_name: teamName.trim() || null,
      });

      if (!isMountedRef.current) {
        return;
      }

      if (result?.error) {
        setProfileError(result.error);
        return;
      }

      setProfileSuccess("Profile saved");
    } catch (err) {
      if (isMountedRef.current) {
        setProfileError(err instanceof Error ? err.message : "Failed to save profile.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsSavingProfile(false);
      }
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPassword) {
      setPasswordError("Please enter a new password.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const result = await updatePassword(newPassword);
      if (!isMountedRef.current) {
        return;
      }

      if (result?.error) {
        setPasswordError(result.error);
        return;
      }

      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordSuccess("Password updated successfully.");
    } catch (err) {
      if (isMountedRef.current) {
        setPasswordError(err instanceof Error ? err.message : "Failed to update password.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsUpdatingPassword(false);
      }
    }
  };

  const handleSignOut = async () => {
    setSignOutError(null);
    setIsSigningOut(true);

    try {
      const result = await signOut();
      if (!isMountedRef.current) {
        return;
      }

      if (result?.error) {
        setSignOutError(result.error);
        return;
      }

      void navigate("/");
    } catch (err) {
      if (isMountedRef.current) {
        setSignOutError(err instanceof Error ? err.message : "Failed to sign out.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsSigningOut(false);
      }
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== "DELETE" || isDeletingAccount) {
      return;
    }

    setDeleteError(null);
    setIsDeletingAccount(true);

    try {
      const result = await deleteAccount();
      if (!isMountedRef.current) {
        return;
      }

      if (result?.error) {
        setDeleteError(result.error);
        return;
      }

      void navigate("/");
    } catch (err) {
      if (isMountedRef.current) {
        setDeleteError(err instanceof Error ? err.message : "Failed to delete account.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsDeletingAccount(false);
      }
    }
  };

  const isDeleteConfirmed = deleteConfirmText.trim() === "DELETE";

  if (isLoading) {
    return (
      <PageLayout>
        <div className="mx-auto my-8 max-w-lg">
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border-2 border-usa-blue bg-white p-8 text-center shadow-lg dark:border-blue-400 dark:bg-gray-800"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-usa-blue border-t-transparent dark:border-blue-400 dark:border-t-transparent"
            />
            <h1 className="mb-2 text-2xl font-bold text-usa-blue dark:text-blue-400">
              Loading Your Profile...
            </h1>
            <p className="text-gray-700 dark:text-gray-300">
              Checking your account session and saved profile details.
            </p>
          </div>
        </div>
      </PageLayout>
    );
  }

  if (!isConfigured) {
    return (
      <PageLayout>
        <div className="mx-auto my-8 max-w-2xl">
          <section className="rounded-lg border-2 border-usa-blue bg-white p-8 text-center shadow-lg dark:border-blue-400 dark:bg-gray-800">
            <h1 className="mb-3 text-3xl font-bold text-usa-blue dark:text-blue-400">My Profile</h1>
            <p className="mb-6 text-gray-700 dark:text-gray-300">
              User accounts are not configured in this environment. You can still browse all goalie
              drills and generate development plans without signing in.
            </p>
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-lg bg-usa-blue px-6 py-3 font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-offset-gray-800"
            >
              Back to Home
            </Link>
          </section>
        </div>
      </PageLayout>
    );
  }

  if (!isAuthenticated) {
    return (
      <PageLayout>
        <div className="mx-auto my-8 max-w-2xl">
          <section className="rounded-lg border-2 border-usa-blue bg-white p-8 text-center shadow-lg dark:border-blue-400 dark:bg-gray-800">
            <h1 className="mb-3 text-3xl font-bold text-usa-blue dark:text-blue-400">My Profile</h1>
            <p className="mb-6 text-gray-700 dark:text-gray-300">
              Sign in or create an account to save your coaching or goalie profile, manage favorite
              drills, and customize your Goalie Gen preferences.
            </p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => openAuthModal({ mode: "sign_in", returnTo: "/profile" })}
                className="w-full rounded-lg bg-usa-blue px-6 py-3 font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-offset-gray-800 sm:w-auto"
              >
                Sign In / Create Account
              </button>
              <Link
                to="/goalie-drills"
                className="w-full rounded-lg border-2 border-usa-blue px-6 py-3 font-bold text-usa-blue transition-colors hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-gray-700 dark:focus:ring-offset-gray-800 sm:w-auto"
              >
                Browse Goalie Drills
              </Link>
            </div>
          </section>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-usa-blue dark:text-blue-400 sm:text-4xl">
              My Profile
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              Manage your Goalie Gen profile, favorite drills, and account security.
            </p>
          </div>
          <Link
            to="/goalie-drills"
            className="inline-flex items-center justify-center rounded-lg border border-usa-blue px-4 py-2 text-sm font-semibold text-usa-blue transition-colors hover:bg-blue-50 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-gray-800"
          >
            Browse Goalie Drills
          </Link>
        </div>

        {/* Card 1: Profile Information */}
        <section
          aria-labelledby="profile-info-heading"
          className="rounded-lg border-2 border-usa-blue bg-white p-6 shadow-md dark:border-blue-400 dark:bg-gray-800 sm:p-8"
        >
          <h2
            id="profile-info-heading"
            className="mb-4 text-2xl font-bold text-usa-blue dark:text-blue-400"
          >
            Profile Information
          </h2>

          {profileError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-usa-red dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
            >
              {profileError}
            </div>
          )}

          {profileSuccess && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              {profileSuccess}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} noValidate className="space-y-5">
            <div>
              <label htmlFor="profile-display-name" className={labelClassName}>
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                maxLength={120}
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setProfileSuccess(null);
                  setProfileError(null);
                }}
                placeholder="Coach Alex"
                className={inputClassName}
              />
            </div>

            <fieldset>
              <legend className={labelClassName}>Roles</legend>
              <div className="mt-1.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {USER_ROLES.map((role) => {
                  const checked = selectedRoles.includes(role);
                  return (
                    <label
                      key={role}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 transition-colors hover:border-usa-blue/50 dark:border-gray-600 dark:bg-gray-700/60 dark:text-gray-200 dark:hover:border-blue-400/60"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleRole(role)}
                        className="h-4 w-4 rounded border-gray-300 text-usa-blue focus:ring-usa-blue dark:border-gray-500"
                      />
                      <span>{USER_ROLE_LABELS[role]}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-club-name" className={labelClassName}>
                  Club / Organization Name
                </label>
                <input
                  id="profile-club-name"
                  type="text"
                  maxLength={160}
                  value={clubName}
                  onChange={(event) => {
                    setClubName(event.target.value);
                    setProfileSuccess(null);
                    setProfileError(null);
                  }}
                  placeholder="Metro Youth Hockey"
                  className={inputClassName}
                />
              </div>

              <div>
                <label htmlFor="profile-team-name" className={labelClassName}>
                  Team Name
                </label>
                <input
                  id="profile-team-name"
                  type="text"
                  maxLength={160}
                  value={teamName}
                  onChange={(event) => {
                    setTeamName(event.target.value);
                    setProfileSuccess(null);
                    setProfileError(null);
                  }}
                  placeholder="U12 Blue"
                  className={inputClassName}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="rounded-lg bg-usa-blue px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-offset-gray-800"
              >
                {isSavingProfile ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: My Favorite Drills */}
        <section
          aria-labelledby="favorite-drills-heading"
          className="rounded-lg border-2 border-usa-blue bg-white p-6 shadow-md dark:border-blue-400 dark:bg-gray-800 sm:p-8"
        >
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="favorite-drills-heading"
              className="text-2xl font-bold text-usa-blue dark:text-blue-400"
            >
              My Favorite Drills
            </h2>
            {favoriteSlugs.size > 0 && (
              <Link
                to="/goalie-drills?favorites=1"
                className="text-sm font-semibold text-usa-blue hover:underline dark:text-blue-400"
              >
                View in Drills Library
              </Link>
            )}
          </div>

          {engagementError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-usa-red dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
            >
              {engagementError}
            </div>
          )}

          {isLoadingUserEngagement && favoriteSlugs.size === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Loading your favorite drills...
            </p>
          ) : favoriteSlugs.size === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center dark:border-gray-600 dark:bg-gray-700/40">
              <p className="mb-4 text-sm text-gray-700 dark:text-gray-300">
                You haven&apos;t saved any favorite drills yet. Browse the drills library to
                bookmark drills for quick access before practices.
              </p>
              <Link
                to="/goalie-drills"
                className="inline-flex items-center justify-center rounded-lg bg-usa-blue px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-offset-gray-800"
              >
                Browse Goalie Drills
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-gray-200 dark:divide-gray-700">
              {favoriteDrills.map((drill) => {
                const tagBadges = formatDrillTagsSummary(drill.tags);
                const pending = isPending(drill.slug);
                const linkId = `favorite-drill-link-${drill.slug}`;

                return (
                  <li
                    key={drill.slug}
                    className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {drill.drillImage && (
                        <img
                          src={buildCacheBustedAssetPath(
                            `/drills/${drill.slug}/${drill.drillImage}`
                          )}
                          alt=""
                          aria-hidden="true"
                          className="h-12 w-16 shrink-0 rounded border border-gray-200 bg-gray-100 object-contain dark:border-gray-600 dark:bg-gray-700"
                          loading="lazy"
                          decoding="async"
                        />
                      )}
                      <div className="min-w-0">
                        <Link
                          id={linkId}
                          to={`/drills/${drill.slug}`}
                          className="block truncate text-base font-semibold text-usa-blue hover:underline dark:text-blue-400"
                        >
                          {drill.name}
                        </Link>
                        {tagBadges.length > 0 && (
                          <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                            {tagBadges.join(" • ")}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={pending}
                      aria-describedby={linkId}
                      onClick={() => void toggleFavorite(drill.slug, drill.name)}
                      className="shrink-0 self-start rounded-lg border border-gray-300 px-3.5 py-1.5 text-xs font-semibold text-usa-red transition-colors hover:border-usa-red hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-usa-red/40 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:text-red-400 dark:hover:border-red-400 dark:hover:bg-red-950/40 sm:self-center"
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Card 3: Account & Security */}
        <section
          aria-labelledby="account-security-heading"
          className="rounded-lg border-2 border-usa-red bg-white p-6 shadow-md dark:border-red-400 dark:bg-gray-800 sm:p-8"
        >
          <h2
            id="account-security-heading"
            className="mb-4 text-2xl font-bold text-usa-blue dark:text-blue-400"
          >
            Account &amp; Security
          </h2>

          <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-700/40">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Account Email
                </dt>
                <dd className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
                  {user?.email || "Not provided"}
                </dd>
              </div>
              {signInProviders.length > 0 && (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Sign-In Provider{signInProviders.length > 1 ? "s" : ""}
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
                    {signInProviders.join(", ")}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Update / Set Password */}
          <div
            className={`mb-6 rounded-lg border p-5 transition-colors ${
              isResetPasswordFlow
                ? "border-usa-blue bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30"
                : "border-gray-200 dark:border-gray-700"
            }`}
          >
            <h3 className="mb-3 text-lg font-bold text-gray-900 dark:text-gray-100">
              Update / Set Password
            </h3>

            {isResetPasswordFlow && (
              <div
                aria-live="polite"
                className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm font-medium text-usa-blue dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
              >
                Finish resetting your password below.
              </div>
            )}

            {passwordError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-usa-red dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
              >
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div
                role="status"
                className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                {passwordSuccess}
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-new-password" className={labelClassName}>
                    New Password
                  </label>
                  <input
                    ref={newPasswordInputRef}
                    id="profile-new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    aria-describedby="profile-password-hint"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setPasswordError(null);
                      setPasswordSuccess(null);
                    }}
                    placeholder="At least 8 characters"
                    className={inputClassName}
                  />
                  <p
                    id="profile-password-hint"
                    className="mt-1 text-xs text-gray-500 dark:text-gray-400"
                  >
                    Minimum 8 characters.
                  </p>
                </div>

                <div>
                  <label htmlFor="profile-confirm-password" className={labelClassName}>
                    Confirm New Password
                  </label>
                  <input
                    id="profile-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(event) => {
                      setConfirmNewPassword(event.target.value);
                      setPasswordError(null);
                      setPasswordSuccess(null);
                    }}
                    placeholder="Re-enter new password"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isUpdatingPassword}
                  className="rounded-lg bg-usa-blue px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-offset-gray-800"
                >
                  {isUpdatingPassword ? "Updating Password..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>

          {/* Sign Out */}
          <div className="mb-6 flex flex-col gap-3 border-b border-gray-200 pb-6 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">Session</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Sign out of Goalie Gen on this browser.
              </p>
              {signOutError && (
                <p role="alert" className="mt-2 text-sm text-usa-red dark:text-red-300">
                  {signOutError}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="shrink-0 self-start rounded-lg border-2 border-usa-blue px-5 py-2 text-sm font-bold text-usa-blue transition-colors hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-usa-blue focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-gray-700 dark:focus:ring-offset-gray-800 sm:self-center"
            >
              {isSigningOut ? "Signing Out..." : "Sign Out"}
            </button>
          </div>

          {/* Danger Zone: Delete Account */}
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-5 dark:border-red-800 dark:bg-red-950/30">
            <h3 className="text-lg font-bold text-usa-red dark:text-red-400">
              Danger Zone: Delete Account
            </h3>
            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
              Permanently delete your Goalie Gen account, saved profile, favorite drills, and
              ratings. This action cannot be undone.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-300 bg-white px-3.5 py-2.5 text-sm text-usa-red dark:border-red-700 dark:bg-gray-900/60 dark:text-red-300"
              >
                {deleteError}
              </div>
            )}

            {!showDeleteConfirm ? (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteConfirmText("");
                    setShowDeleteConfirm(true);
                  }}
                  className="rounded-lg bg-usa-red px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-red-800 focus:outline-none focus:ring-2 focus:ring-usa-red focus:ring-offset-2 dark:bg-red-700 dark:hover:bg-red-800 dark:focus:ring-offset-gray-800"
                >
                  Delete Account
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3 rounded-lg border border-red-200 bg-white p-4 dark:border-red-800 dark:bg-gray-800">
                <label htmlFor="profile-delete-confirm" className={labelClassName}>
                  Type <span className="font-mono font-bold">DELETE</span> to confirm
                </label>
                <input
                  id="profile-delete-confirm"
                  type="text"
                  autoComplete="off"
                  value={deleteConfirmText}
                  onChange={(event) => setDeleteConfirmText(event.target.value)}
                  placeholder="DELETE"
                  className={inputClassName}
                />
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={!isDeleteConfirmed || isDeletingAccount}
                    onClick={handleDeleteAccount}
                    className="rounded-lg bg-usa-red px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-red-800 focus:outline-none focus:ring-2 focus:ring-usa-red focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-red-700 dark:hover:bg-red-800 dark:focus:ring-offset-gray-800"
                  >
                    {isDeletingAccount ? "Deleting Account..." : "Permanently Delete Account"}
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingAccount}
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setDeleteConfirmText("");
                      setDeleteError(null);
                    }}
                    className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </PageLayout>
  );
}

export const Head = () => <Seo title="My Profile — Goalie Gen" noIndex />;

export const query = graphql`
  query ProfilePage {
    allDrill {
      nodes {
        slug
        name
        drill_image
        tags {
          skill_level
          team_drill
          age_level
        }
      }
    }
  }
`;

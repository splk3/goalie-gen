import * as React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { navigate } from "gatsby";
import type { User } from "@supabase/supabase-js";
import ProfilePage, { Head, type ProfilePageData } from "../profile";
import { AuthContext, type AuthContextValue } from "../../context/AuthContext";
import {
  DrillEngagementContext,
  type DrillEngagementContextValue,
} from "../../context/DrillEngagementContext";
import type { UserProfile } from "../../types/supabase";

jest.mock("gatsby", () => {
  const gatsbyMock = jest.requireActual<Record<string, unknown>>("../../../__mocks__/gatsby");
  return {
    ...gatsbyMock,
    navigate: jest.fn(),
  };
});

jest.mock("../../components/PageLayout", () => {
  return function MockPageLayout({ children }: { children: React.ReactNode }) {
    return <div>{children}</div>;
  };
});

jest.mock("../../components/SEO", () => {
  return function MockSeo({ title, noIndex }: { title?: string; noIndex?: boolean }) {
    return (
      <div data-testid="seo-mock" data-title={title} data-noindex={String(Boolean(noIndex))} />
    );
  };
});

const mockedNavigate = jest.mocked(navigate);

const mockUser: User = {
  id: "user-123",
  email: "coach@example.com",
  app_metadata: {
    provider: "email",
    providers: ["email", "google"],
  },
  user_metadata: {},
  identities: [
    {
      id: "id-1",
      user_id: "user-123",
      identity_id: "identity-1",
      provider: "email",
    },
    {
      id: "id-2",
      user_id: "user-123",
      identity_id: "identity-2",
      provider: "google",
    },
  ],
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00.000Z",
};

const mockProfile: UserProfile = {
  id: "user-123",
  display_name: "Coach Pat",
  roles: ["coach"],
  club_name: "Metro Youth Hockey",
  team_name: "U12 Blue",
  accepted_terms_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
};

const sampleDrillData: ProfilePageData = {
  allDrill: {
    nodes: [
      {
        slug: "t-push-box",
        name: "T-Push Box",
        drill_image: "t-push.png",
        tags: {
          skill_level: ["intermediate"],
          team_drill: "no",
          age_level: ["12U"],
        },
      },
      {
        slug: "butterfly-slides",
        name: "Butterfly Slides",
        drill_image: "butterfly.png",
        tags: {
          skill_level: ["beginner"],
          team_drill: "yes",
          age_level: ["10_and_under"],
        },
      },
    ],
  },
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
    updateProfile: jest.fn().mockResolvedValue({ error: null, profile: mockProfile }),
    updatePassword: jest.fn().mockResolvedValue({ error: null }),
    signOut: jest.fn().mockResolvedValue({ error: null }),
    deleteAccount: jest.fn().mockResolvedValue({ error: null }),
    ...overrides,
  };
}

function createEngagementValue(
  overrides: Partial<DrillEngagementContextValue> = {}
): DrillEngagementContextValue {
  return {
    statsBySlug: {},
    favoriteSlugs: new Set<string>(),
    userRatingsBySlug: {},
    isLoadingStats: false,
    isLoadingUserEngagement: false,
    errorMessage: null,
    getStats: (slug: string) => ({
      slug,
      favorite_count: 0,
      rating_count: 0,
      average_rating: null,
    }),
    isFavorited: () => false,
    getUserRating: () => null,
    isPending: () => false,
    toggleFavorite: jest.fn().mockResolvedValue(undefined),
    setRating: jest.fn().mockResolvedValue(undefined),
    clearRating: jest.fn().mockResolvedValue(undefined),
    refreshEngagement: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

interface RenderProfileOptions {
  auth?: Partial<AuthContextValue>;
  engagement?: Partial<DrillEngagementContextValue>;
  data?: ProfilePageData;
  location?: { search?: string };
}

function renderProfile(options: RenderProfileOptions = {}) {
  const authValue = createAuthValue(options.auth);
  const engagementValue = createEngagementValue(options.engagement);

  const utils = render(
    <AuthContext.Provider value={authValue}>
      <DrillEngagementContext.Provider value={engagementValue}>
        <ProfilePage data={options.data} location={options.location} />
      </DrillEngagementContext.Provider>
    </AuthContext.Provider>
  );

  const rerenderProfile = (nextOptions: RenderProfileOptions = {}) => {
    const nextAuth = nextOptions.auth
      ? createAuthValue({ ...authValue, ...nextOptions.auth })
      : authValue;
    const nextEngagement = nextOptions.engagement
      ? createEngagementValue({ ...engagementValue, ...nextOptions.engagement })
      : engagementValue;

    utils.rerender(
      <AuthContext.Provider value={nextAuth}>
        <DrillEngagementContext.Provider value={nextEngagement}>
          <ProfilePage
            data={nextOptions.data !== undefined ? nextOptions.data : options.data}
            location={nextOptions.location !== undefined ? nextOptions.location : options.location}
          />
        </DrillEngagementContext.Provider>
      </AuthContext.Provider>
    );
  };

  return { ...utils, authValue, engagementValue, rerenderProfile };
}

describe("ProfilePage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.history.replaceState(null, "", "/profile");
  });

  it("exports Head with noIndex SEO metadata", () => {
    render(<Head />);
    const seo = screen.getByTestId("seo-mock");
    expect(seo).toHaveAttribute("data-title", "My Profile — Goalie Gen");
    expect(seo).toHaveAttribute("data-noindex", "true");
  });

  it("shows unconfigured notice and home link when Supabase is not configured", () => {
    renderProfile({ auth: { isConfigured: false, isLoading: false } });

    expect(screen.getByRole("heading", { name: "My Profile" })).toBeInTheDocument();
    expect(
      screen.getByText(/user accounts are not configured in this environment/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/");
  });

  it("shows an accessible loading status while checking session state", () => {
    renderProfile({ auth: { isConfigured: true, isLoading: true } });

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/loading your profile/i);
  });

  it("prompts unauthenticated visitors to sign in and links to goalie drills", async () => {
    const user = userEvent.setup();
    const { authValue } = renderProfile({
      auth: { isConfigured: true, isLoading: false, isAuthenticated: false, user: null },
    });

    const signInButton = screen.getByRole("button", { name: "Sign In / Create Account" });
    await user.click(signInButton);

    expect(authValue.openAuthModal).toHaveBeenCalledWith({
      mode: "sign_in",
      returnTo: "/profile",
    });
    expect(screen.getByRole("link", { name: "Browse Goalie Drills" })).toHaveAttribute(
      "href",
      "/goalie-drills"
    );
  });

  it("syncs fields from profile, updates all profile inputs, and saves changes", async () => {
    const user = userEvent.setup();
    const { authValue, rerenderProfile } = renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: null,
      },
      data: sampleDrillData,
    });

    expect(screen.getByLabelText("Display Name")).toHaveValue("");

    rerenderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
      },
    });

    expect(screen.getByLabelText("Display Name")).toHaveValue("Coach Pat");
    expect(screen.getByRole("checkbox", { name: "Coach" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Goalie Coach" })).not.toBeChecked();
    expect(screen.getByLabelText("Club / Organization Name")).toHaveValue("Metro Youth Hockey");
    expect(screen.getByLabelText("Team Name")).toHaveValue("U12 Blue");

    const displayNameInput = screen.getByLabelText("Display Name");
    const clubInput = screen.getByLabelText("Club / Organization Name");
    const teamInput = screen.getByLabelText("Team Name");

    await user.clear(displayNameInput);
    await user.type(displayNameInput, "Coach Jordan");
    await user.click(screen.getByRole("checkbox", { name: "Goalie Coach" }));
    await user.clear(clubInput);
    await user.type(clubInput, "North Stars");
    await user.clear(teamInput);
    await user.type(teamInput, "U14 Gold");

    await user.click(screen.getByRole("button", { name: "Save Profile" }));

    await waitFor(() => {
      expect(authValue.updateProfile).toHaveBeenCalledWith({
        display_name: "Coach Jordan",
        roles: ["coach", "goalie_coach"],
        club_name: "North Stars",
        team_name: "U14 Gold",
      });
    });

    expect(screen.getByRole("status")).toHaveTextContent("Profile saved");
  });

  it("displays an error alert if saving the profile fails", async () => {
    const user = userEvent.setup();
    const updateProfile = jest.fn().mockResolvedValue({
      error: "Could not save profile changes.",
      profile: null,
    });

    renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
        updateProfile,
      },
    });

    await user.click(screen.getByRole("button", { name: "Save Profile" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save profile changes.");
  });

  it("displays sorted favorite drills with library link and removes favorites on click", async () => {
    const user = userEvent.setup();
    const { engagementValue } = renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
      },
      engagement: {
        favoriteSlugs: new Set(["t-push-box", "butterfly-slides", "custom-drill-slug"]),
        isPending: (slug: string) => slug === "t-push-box",
      },
      data: sampleDrillData,
    });

    expect(screen.getByRole("link", { name: "View in Drills Library" })).toHaveAttribute(
      "href",
      "/goalie-drills?favorites=1"
    );

    const favoritesSection = screen.getByRole("region", { name: "My Favorite Drills" });
    const listItems = within(favoritesSection).getAllByRole("listitem");
    expect(listItems).toHaveLength(3);

    expect(within(listItems[0]).getByRole("link", { name: "Butterfly Slides" })).toHaveAttribute(
      "href",
      "/drills/butterfly-slides"
    );
    expect(within(listItems[1]).getByRole("link", { name: "Custom Drill Slug" })).toHaveAttribute(
      "href",
      "/drills/custom-drill-slug"
    );
    expect(within(listItems[2]).getByRole("link", { name: "T-Push Box" })).toHaveAttribute(
      "href",
      "/drills/t-push-box"
    );

    expect(within(listItems[2]).getByRole("button", { name: "Remove" })).toBeDisabled();

    await user.click(within(listItems[0]).getByRole("button", { name: "Remove" }));
    expect(engagementValue.toggleFavorite).toHaveBeenCalledWith(
      "butterfly-slides",
      "Butterfly Slides"
    );
  });

  it("shows empty favorites state with link to browse goalie drills when no favorites exist", () => {
    renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
      },
      engagement: {
        favoriteSlugs: new Set(),
      },
      data: sampleDrillData,
    });

    expect(screen.queryByRole("link", { name: "View in Drills Library" })).not.toBeInTheDocument();
    expect(screen.getByText(/you haven't saved any favorite drills yet/i)).toBeInTheDocument();

    const favoritesSection = screen.getByRole("region", { name: "My Favorite Drills" });
    expect(
      within(favoritesSection).getByRole("link", { name: "Browse Goalie Drills" })
    ).toHaveAttribute("href", "/goalie-drills");
  });

  it("displays account email, providers, and signs out to home", async () => {
    const user = userEvent.setup();
    const { authValue } = renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
      },
    });

    expect(screen.getByText("coach@example.com")).toBeInTheDocument();
    expect(screen.getByText("Email, Google")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sign Out" }));

    await waitFor(() => {
      expect(authValue.signOut).toHaveBeenCalledTimes(1);
      expect(mockedNavigate).toHaveBeenCalledWith("/");
    });
  });

  it("validates password requirements and updates password on valid submission", async () => {
    const user = userEvent.setup();
    const { authValue } = renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
      },
    });

    const newPasswordInput = screen.getByLabelText("New Password");
    const confirmPasswordInput = screen.getByLabelText("Confirm New Password");
    const submitButton = screen.getByRole("button", { name: "Update Password" });

    // Empty password
    await user.click(submitButton);
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter a new password.");
    expect(authValue.updatePassword).not.toHaveBeenCalled();

    // Too short (< 8 chars)
    await user.type(newPasswordInput, "short7");
    await user.type(confirmPasswordInput, "short7");
    await user.click(submitButton);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "New password must be at least 8 characters long."
    );
    expect(authValue.updatePassword).not.toHaveBeenCalled();

    // Mismatch
    await user.clear(newPasswordInput);
    await user.clear(confirmPasswordInput);
    await user.type(newPasswordInput, "GoaliePass123!");
    await user.type(confirmPasswordInput, "DifferentPass123!");
    await user.click(submitButton);
    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match.");
    expect(authValue.updatePassword).not.toHaveBeenCalled();

    // Valid match
    await user.clear(confirmPasswordInput);
    await user.type(confirmPasswordInput, "GoaliePass123!");
    await user.click(submitButton);

    await waitFor(() => {
      expect(authValue.updatePassword).toHaveBeenCalledWith("GoaliePass123!");
    });

    expect(screen.getByRole("status")).toHaveTextContent("Password updated successfully.");
    expect(newPasswordInput).toHaveValue("");
    expect(confirmPasswordInput).toHaveValue("");
  });

  it("shows password reset notice and focuses New Password input when resetPassword=1", () => {
    renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
      },
      location: { search: "?resetPassword=1" },
    });

    expect(screen.getByText("Finish resetting your password below.")).toBeInTheDocument();
    expect(screen.getByLabelText("New Password")).toHaveFocus();
  });

  it("requires typing DELETE before invoking deleteAccount and navigating home", async () => {
    const user = userEvent.setup();
    let resolveDelete!: (value: { error: string | null }) => void;
    const deleteAccount = jest.fn(
      () =>
        new Promise<{ error: string | null }>((resolve) => {
          resolveDelete = resolve;
        })
    );

    renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
        deleteAccount,
      },
    });

    await user.click(screen.getByRole("button", { name: "Delete Account" }));

    const confirmButton = screen.getByRole("button", { name: "Permanently Delete Account" });
    const confirmInput = screen.getByLabelText(/type DELETE to confirm/i);

    expect(confirmButton).toBeDisabled();

    await user.type(confirmInput, "delete");
    expect(confirmButton).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, "DELETE");
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Deleting Account..." })).toBeDisabled();

    await act(async () => {
      resolveDelete({ error: null });
    });

    await waitFor(() => {
      expect(mockedNavigate).toHaveBeenCalledWith("/");
    });
  });

  it("displays an error alert and stays on page when deleteAccount fails", async () => {
    const user = userEvent.setup();
    const deleteAccount = jest.fn().mockResolvedValue({
      error: "Unable to delete account right now.",
    });

    renderProfile({
      auth: {
        isAuthenticated: true,
        user: mockUser,
        profile: mockProfile,
        deleteAccount,
      },
    });

    await user.click(screen.getByRole("button", { name: "Delete Account" }));
    await user.type(screen.getByLabelText(/type DELETE to confirm/i), "DELETE");
    await user.click(screen.getByRole("button", { name: "Permanently Delete Account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to delete account right now."
    );
    expect(mockedNavigate).not.toHaveBeenCalled();
  });
});

import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { navigate, useStaticQuery } from "gatsby";
import INeedADrillButton from "../INeedADrillButton";
import { AuthContext, type AuthContextValue } from "../../context/AuthContext";
import {
  DrillEngagementContext,
  type DrillEngagementContextValue,
} from "../../context/DrillEngagementContext";
import { trackEvent } from "../../utils/analytics";

jest.mock("gatsby", () => ({
  graphql: jest.fn(),
  useStaticQuery: jest.fn(),
  navigate: jest.fn(),
  withPrefix: jest.fn((path: string) => path),
}));

jest.mock("../../utils/analytics", () => ({
  trackEvent: jest.fn(),
}));

const mockDrills = [
  {
    slug: "crease-movement",
    name: "Crease Movement",
    tags: {
      team_drill: "no",
      age_level: ["12U"],
      fundamental_skill: ["positioning"],
      skating_skill: ["t_push"],
      equipment: [],
      space_required: ["crease_only"],
    },
  },
  {
    slug: "rebound-control",
    name: "Rebound Control",
    tags: {
      team_drill: "no",
      age_level: ["14U"],
      fundamental_skill: ["rebound_control"],
      skating_skill: ["shuffle"],
      equipment: ["none"],
      space_required: ["half_zone"],
    },
  },
  {
    slug: "team-passing",
    name: "Team Passing",
    tags: {
      team_drill: "yes",
      age_level: ["12U"],
      fundamental_skill: ["tracking"],
      skating_skill: ["c_cuts"],
      equipment: ["cones"],
      space_required: ["full_ice"],
    },
  },
];

const createAuthValue = (overrides: Partial<AuthContextValue> = {}): AuthContextValue => ({
  isConfigured: false,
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
});

const createEngagementValue = (
  favoriteSlugs: Set<string> = new Set()
): DrillEngagementContextValue => ({
  statsBySlug: {},
  favoriteSlugs,
  userRatingsBySlug: {},
  isLoadingStats: false,
  isLoadingUserEngagement: false,
  errorMessage: null,
  getStats: (slug) => ({
    slug,
    favorite_count: 0,
    rating_count: 0,
    average_rating: null,
  }),
  isFavorited: (slug) => favoriteSlugs.has(slug),
  getUserRating: () => null,
  isPending: () => false,
  toggleFavorite: jest.fn().mockResolvedValue(undefined),
  setRating: jest.fn().mockResolvedValue(undefined),
  clearRating: jest.fn().mockResolvedValue(undefined),
  refreshEngagement: jest.fn().mockResolvedValue(undefined),
});

describe("INeedADrillButton", () => {
  const originalAlert = window.alert;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useStaticQuery).mockReturnValue({
      allDrill: {
        nodes: mockDrills,
      },
    });
    window.alert = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.alert = originalAlert;
  });

  it("opens the modal, shows default filter counts, resets filters, and navigates to a picked drill", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);

    render(<INeedADrillButton />);

    fireEvent.click(screen.getByRole("button", { name: "I Need a Drill!" }));

    const dialog = screen.getByRole("dialog", { name: "Find a Drill" });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("2 drills match your filters")).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("checkbox", { name: "My Favorites only" })
    ).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: /Age Level/i }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "12U" }));
    expect(within(dialog).getByText("1 drill matches your filters")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Reset Filters" }));
    expect(within(dialog).getByText("2 drills match your filters")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Get Drill" }));

    expect(navigate).toHaveBeenCalledWith("/drills/crease-movement");
    expect(trackEvent).toHaveBeenCalledWith(
      "download_drill",
      expect.objectContaining({
        drill_slug: "crease-movement",
        source_page: "i_need_a_drill",
      })
    );
  });

  it("disables My Favorites only with helper text when signed in with no favorites", () => {
    const authValue = createAuthValue({
      isConfigured: true,
      isAuthenticated: true,
      user: { id: "user-1", email: "goalie@example.com" } as AuthContextValue["user"],
    });
    const engagementValue = createEngagementValue(new Set());

    render(
      <AuthContext.Provider value={authValue}>
        <DrillEngagementContext.Provider value={engagementValue}>
          <INeedADrillButton />
        </DrillEngagementContext.Provider>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "I Need a Drill!" }));

    const checkbox = screen.getByRole("checkbox", { name: "My Favorites only" });
    expect(checkbox).toBeDisabled();
    expect(screen.getByText("Save favorite drills first")).toBeInTheDocument();
  });

  it("filters count and restricts random pick to favorited drills, then resets on Reset Filters or sign-out", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);

    const authValue = createAuthValue({
      isConfigured: true,
      isAuthenticated: true,
      user: { id: "user-1", email: "goalie@example.com" } as AuthContextValue["user"],
    });
    const engagementValue = createEngagementValue(new Set(["rebound-control"]));

    const { rerender } = render(
      <AuthContext.Provider value={authValue}>
        <DrillEngagementContext.Provider value={engagementValue}>
          <INeedADrillButton />
        </DrillEngagementContext.Provider>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "I Need a Drill!" }));

    const favoritesCheckbox = screen.getByRole("checkbox", { name: "My Favorites only" });
    expect(favoritesCheckbox).not.toBeDisabled();
    expect(favoritesCheckbox).not.toBeChecked();
    expect(screen.getByText("2 drills match your filters")).toBeInTheDocument();

    fireEvent.click(favoritesCheckbox);
    expect(favoritesCheckbox).toBeChecked();
    expect(screen.getByText("1 drill matches your filters")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Get Drill" }));
    expect(navigate).toHaveBeenCalledWith("/drills/rebound-control");

    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));
    expect(favoritesCheckbox).not.toBeChecked();
    expect(screen.getByText("2 drills match your filters")).toBeInTheDocument();

    // Check again and verify sign-out resets favoritesOnly state
    fireEvent.click(favoritesCheckbox);
    expect(favoritesCheckbox).toBeChecked();

    const signedOutAuthValue = createAuthValue({
      isConfigured: true,
      isAuthenticated: false,
      user: null,
    });

    rerender(
      <AuthContext.Provider value={signedOutAuthValue}>
        <DrillEngagementContext.Provider value={createEngagementValue(new Set())}>
          <INeedADrillButton />
        </DrillEngagementContext.Provider>
      </AuthContext.Provider>
    );

    expect(screen.queryByRole("checkbox", { name: "My Favorites only" })).not.toBeInTheDocument();
    expect(screen.getByText("2 drills match your filters")).toBeInTheDocument();
  });

  it("alerts when no drills match favorites filter and resets favoritesOnly when closing modal", () => {
    const authValue = createAuthValue({
      isConfigured: true,
      isAuthenticated: true,
      user: { id: "user-1", email: "goalie@example.com" } as AuthContextValue["user"],
    });
    const engagementValue = createEngagementValue(new Set(["team-passing"]));

    render(
      <AuthContext.Provider value={authValue}>
        <DrillEngagementContext.Provider value={engagementValue}>
          <INeedADrillButton />
        </DrillEngagementContext.Provider>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: "I Need a Drill!" }));
    const favoritesCheckbox = screen.getByRole("checkbox", { name: "My Favorites only" });

    fireEvent.click(favoritesCheckbox);
    expect(screen.getByText("0 drills match your filters")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Get Drill" }));
    expect(window.alert).toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    // Close modal and re-open to verify favoritesOnly was reset
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "I Need a Drill!" }));

    const reopenedCheckbox = screen.getByRole("checkbox", { name: "My Favorites only" });
    expect(reopenedCheckbox).not.toBeChecked();
    expect(screen.getByText("2 drills match your filters")).toBeInTheDocument();
  });
});

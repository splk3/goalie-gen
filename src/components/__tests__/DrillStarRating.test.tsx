import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DrillStarRating from "../DrillStarRating";
import { useAuth } from "../../context/AuthContext";
import { useDrillEngagement } from "../../context/DrillEngagementContext";
import type { DrillEngagementStats } from "../../types/supabase";

jest.mock("../../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("../../context/DrillEngagementContext", () => ({
  useDrillEngagement: jest.fn(),
}));

interface MockAuthState {
  isConfigured: boolean;
  isAuthenticated: boolean;
}

interface MockEngagementState {
  statsBySlug: Record<string, DrillEngagementStats>;
  favoriteSlugs: Set<string>;
  userRatingsBySlug: Record<string, number>;
  isLoadingStats: boolean;
  isLoadingUserEngagement: boolean;
  errorMessage: string | null;
  getStats: jest.Mock;
  isFavorited: jest.Mock;
  getUserRating: jest.Mock;
  isPending: jest.Mock;
  toggleFavorite: jest.Mock;
  setRating: jest.Mock;
  clearRating: jest.Mock;
  refreshEngagement: jest.Mock;
}

const mockUseAuth = useAuth as jest.Mock;
const mockUseDrillEngagement = useDrillEngagement as jest.Mock;

describe("DrillStarRating", () => {
  let authState: MockAuthState;
  let engagementState: MockEngagementState;

  beforeEach(() => {
    jest.clearAllMocks();

    authState = {
      isConfigured: true,
      isAuthenticated: false,
    };

    engagementState = {
      statsBySlug: {},
      favoriteSlugs: new Set(),
      userRatingsBySlug: {},
      isLoadingStats: false,
      isLoadingUserEngagement: false,
      errorMessage: null,
      getStats: jest.fn().mockReturnValue({
        slug: "butterfly-slides",
        favorite_count: 5,
        rating_count: 12,
        average_rating: 4.6,
      }),
      isFavorited: jest.fn().mockReturnValue(false),
      getUserRating: jest.fn().mockReturnValue(null),
      isPending: jest.fn().mockReturnValue(false),
      toggleFavorite: jest.fn(),
      setRating: jest.fn().mockResolvedValue(undefined),
      clearRating: jest.fn().mockResolvedValue(undefined),
      refreshEngagement: jest.fn(),
    };

    mockUseAuth.mockImplementation(() => authState);
    mockUseDrillEngagement.mockImplementation(() => engagementState);
  });

  it("returns null when Supabase is not configured", () => {
    authState.isConfigured = false;
    const { container } = render(
      <DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders read-only aggregate badge in compact mode", () => {
    render(<DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" mode="compact" />);

    expect(screen.getByText("4.6")).toBeInTheDocument();
    expect(screen.getByText("(12)")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Rate drill" })).not.toBeInTheDocument();
  });

  it("renders 'No ratings' in compact mode when rating count is zero", () => {
    engagementState.getStats.mockReturnValue({
      slug: "butterfly-slides",
      favorite_count: 0,
      rating_count: 0,
      average_rating: null,
    });

    render(<DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" mode="compact" />);

    expect(screen.getByText("No ratings")).toBeInTheDocument();
  });

  it("shows sign-in hint in interactive mode when anonymous and forwards star click", async () => {
    const user = userEvent.setup();
    render(<DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" />);

    expect(screen.getByText("4.6")).toBeInTheDocument();
    expect(screen.getByText("(12 ratings)")).toBeInTheDocument();
    expect(screen.getByText("Sign in to rate")).toBeInTheDocument();

    const rateGroup = screen.getByRole("group", { name: "Rate drill" });
    expect(rateGroup).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Rate 4 stars" }));

    expect(engagementState.setRating).toHaveBeenCalledWith(
      "butterfly-slides",
      4,
      "Butterfly Slides"
    );
  });

  it("lets authenticated users set and clear their rating", async () => {
    const user = userEvent.setup();
    authState.isAuthenticated = true;

    const { rerender } = render(
      <DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" />
    );

    expect(screen.queryByText("Sign in to rate")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Rate 5 stars" }));
    expect(engagementState.setRating).toHaveBeenCalledWith(
      "butterfly-slides",
      5,
      "Butterfly Slides"
    );

    // Simulate user rating now stored as 4
    engagementState.getUserRating.mockReturnValue(4);
    rerender(<DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" />);

    expect(screen.getByText("Your rating: 4/5")).toBeInTheDocument();
    const fourStarBtn = screen.getByRole("button", { name: "Rate 4 stars" });
    expect(fourStarBtn).toHaveAttribute("aria-pressed", "true");

    // Clicking already-selected star clears the rating
    await user.click(fourStarBtn);
    expect(engagementState.clearRating).toHaveBeenCalledWith(
      "butterfly-slides",
      "Butterfly Slides"
    );

    // Clicking Clear button also clears the rating
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(engagementState.clearRating).toHaveBeenCalledTimes(2);
  });

  it("disables rating controls while a mutation is pending", () => {
    authState.isAuthenticated = true;
    engagementState.getUserRating.mockReturnValue(3);
    engagementState.isPending.mockReturnValue(true);

    render(<DrillStarRating slug="butterfly-slides" drillName="Butterfly Slides" />);

    expect(screen.getByRole("button", { name: "Rate 1 star" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Rate 5 stars" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
  });
});

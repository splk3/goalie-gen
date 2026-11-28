import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DrillFavoriteButton from "../DrillFavoriteButton";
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

describe("DrillFavoriteButton", () => {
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
        favorite_count: 7,
        rating_count: 3,
        average_rating: 4.5,
      }),
      isFavorited: jest.fn().mockReturnValue(false),
      getUserRating: jest.fn().mockReturnValue(null),
      isPending: jest.fn().mockReturnValue(false),
      toggleFavorite: jest.fn().mockResolvedValue(undefined),
      setRating: jest.fn(),
      clearRating: jest.fn(),
      refreshEngagement: jest.fn(),
    };

    mockUseAuth.mockImplementation(() => authState);
    mockUseDrillEngagement.mockImplementation(() => engagementState);
  });

  it("returns null when Supabase is not configured", () => {
    authState.isConfigured = false;
    const { container } = render(
      <DrillFavoriteButton slug="butterfly-slides" drillName="Butterfly Slides" />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders public favorite count and sign-in aria-label when anonymous", () => {
    render(<DrillFavoriteButton slug="butterfly-slides" drillName="Butterfly Slides" />);

    const button = screen.getByRole("button", {
      name: "Sign in to favorite Butterfly Slides (7 favorites)",
    });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button).toHaveClass("print:hidden");
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("renders saved state when authenticated and favorited", () => {
    authState.isAuthenticated = true;
    engagementState.isFavorited.mockReturnValue(true);
    engagementState.getStats.mockReturnValue({
      slug: "butterfly-slides",
      favorite_count: 1,
      rating_count: 0,
      average_rating: null,
    });

    render(<DrillFavoriteButton slug="butterfly-slides" drillName="Butterfly Slides" size="sm" />);

    const button = screen.getByRole("button", {
      name: "Remove Butterfly Slides from favorites (1 favorite)",
    });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("calls toggleFavorite and stops click propagation", async () => {
    const user = userEvent.setup();
    const parentOnClick = jest.fn();
    authState.isAuthenticated = true;

    render(
      <div onClick={parentOnClick}>
        <DrillFavoriteButton slug="butterfly-slides" drillName="Butterfly Slides" />
      </div>
    );

    const button = screen.getByRole("button", {
      name: "Save Butterfly Slides to favorites (7 favorites)",
    });
    await user.click(button);

    expect(engagementState.toggleFavorite).toHaveBeenCalledWith(
      "butterfly-slides",
      "Butterfly Slides"
    );
    expect(parentOnClick).not.toHaveBeenCalled();
  });

  it("disables the button while the favorite mutation is pending", () => {
    authState.isAuthenticated = true;
    engagementState.isPending.mockReturnValue(true);

    render(<DrillFavoriteButton slug="butterfly-slides" drillName="Butterfly Slides" />);

    const button = screen.getByRole("button", {
      name: "Save Butterfly Slides to favorites (7 favorites)",
    });
    expect(button).toBeDisabled();
  });
});

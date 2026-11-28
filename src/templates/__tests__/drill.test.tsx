import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import DrillTemplate from "../drill";
import { shouldPlaceProgressionsOnSecondPage } from "../../utils/estimateDrillPdfPages";
import { getEmbedUrl } from "../../utils/videoUtils";
import { trackEvent } from "../../utils/analytics";
import { cleanupPdfPrint, shouldUseInPagePdfPrint } from "../../utils/printSupport";
import { printPdfBlob } from "../../utils/printPdfBlob";
import { AuthContext, type AuthContextValue } from "../../context/AuthContext";
import {
  DrillEngagementContext,
  type DrillEngagementContextValue,
} from "../../context/DrillEngagementContext";

jest.mock("../../utils/generateDrillPdf", () => ({
  generateDrillPdf: jest.fn(),
  generateDrillPdfBlob: jest.fn(),
}));
jest.mock("../../utils/printPdfBlob", () => ({
  printPdfBlob: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../utils/analytics", () => ({
  trackEvent: jest.fn(),
}));
jest.mock("../../utils/videoUtils", () => ({
  getEmbedUrl: jest.fn((url: string) => {
    try {
      const { hostname } = new URL(url);
      const normalizedHost = hostname.toLowerCase();
      const allowedVimeoHosts = ["vimeo.com", "www.vimeo.com"];
      return allowedVimeoHosts.includes(normalizedHost)
        ? "https://player.vimeo.com/video/123456"
        : "https://www.youtube.com/embed/video-id";
    } catch {
      return "https://www.youtube.com/embed/video-id";
    }
  }),
  getVideoThumbnail: jest.fn(() => ""),
}));
jest.mock("../../utils/printSupport", () => ({
  shouldUseInPagePdfPrint: jest.fn(() => false),
  cleanupPdfPrint: jest.fn(),
}));
jest.mock("../../components/SEO", () => () => null);
jest.mock("../../utils/estimateDrillPdfPages", () => ({
  shouldPlaceProgressionsOnSecondPage: jest.fn(() => false),
}));
jest.mock(
  "../../components/Logo",
  () =>
    function MockLogo() {
      return <div>Logo</div>;
    }
);
jest.mock(
  "../../components/DarkModeToggle",
  () =>
    function MockDarkModeToggle() {
      return <button>Dark Mode</button>;
    }
);
jest.mock(
  "../../components/HamburgerMenu",
  () =>
    function MockHamburgerMenu() {
      return <button aria-label="Open navigation menu">Menu</button>;
    }
);
jest.mock(
  "../../components/DownloadDrillPdfButton",
  () =>
    function MockDownloadDrillPdfButton() {
      return <button>Download PDF</button>;
    }
);
jest.mock(
  "../../components/UsaHockeyGoldBanner",
  () =>
    function MockUsaHockeyGoldBanner() {
      return <div>Gold Banner</div>;
    }
);

const basePageContext = {
  slug: "test-drill",
  drillFolder: "test-drill",
  drillData: {
    name: "Test Drill",
    description: "Description text",
    drill_steps: [] as string[],
    coaching_focus_points: ["Focus point 1"],
    drill_image: "test-drill-image.png",
    drill_creation_date: "2026-01-01",
    tags: {
      team_drill: "no",
      space_required: ["flexible"],
    },
  },
};

describe("DrillTemplate", () => {
  const originalOpen = window.open;
  const originalPrint = window.print;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;

  beforeEach(() => {
    jest.mocked(shouldPlaceProgressionsOnSecondPage).mockReturnValue(false);
    jest.mocked(getEmbedUrl).mockClear();
    jest.mocked(trackEvent).mockClear();
    jest.mocked(shouldUseInPagePdfPrint).mockReturnValue(false);
    jest.mocked(printPdfBlob).mockClear();
    window.open = jest.fn();
    window.print = jest.fn();
    URL.createObjectURL = jest.fn(() => "blob:test");
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    window.open = originalOpen;
    window.print = originalPrint;
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it("renders the Drill Information heading and drill_steps as an ordered list", () => {
    const { container } = render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            drill_steps: ["Step one", "Step two"],
          },
        }}
      />
    );

    expect(screen.getByText("Drill Information")).toBeInTheDocument();
    expect(screen.getByText("Description text")).toBeInTheDocument();
    expect(screen.getByText("Step one")).toBeInTheDocument();
    expect(screen.getByText("Step two")).toBeInTheDocument();

    const orderedLists = container.querySelectorAll("ol");
    expect(orderedLists).toHaveLength(1);
  });

  it("does not render description paragraph when description is absent", () => {
    const { container } = render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            description: undefined,
            drill_steps: ["Step one"],
          },
        }}
      />
    );

    expect(screen.getByText("Drill Information")).toBeInTheDocument();
    expect(screen.queryByText("Description text")).not.toBeInTheDocument();
    expect(screen.getByText("Step one")).toBeInTheDocument();
    const paragraphs = container.querySelectorAll("p");
    const descParagraph = Array.from(paragraphs).find((p) =>
      p.textContent?.includes("Description text")
    );
    expect(descParagraph).toBeUndefined();
  });

  it("does not render a list when drill_steps is empty", () => {
    const { container } = render(<DrillTemplate pageContext={basePageContext} />);
    const orderedLists = container.querySelectorAll("ol");
    expect(orderedLists).toHaveLength(0);
  });

  it("renders the page without a main drill image when drill_image is absent", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            drill_image: undefined,
          },
        }}
      />
    );

    expect(screen.getByText("Drill Information")).toBeInTheDocument();
    expect(screen.queryByAltText("Drill diagram")).not.toBeInTheDocument();
  });

  it("renders a Back to Drills link defaulting to /goalie-drills", () => {
    render(<DrillTemplate pageContext={basePageContext} />);
    const links = screen.getAllByRole("link", { name: /back to drills/i });
    expect(links.length).toBeGreaterThanOrEqual(1);
    expect(links[0]).toHaveAttribute("href", "/goalie-drills");
  });

  it("stacks the top drill actions for mobile layouts", () => {
    render(<DrillTemplate pageContext={basePageContext} />);

    const links = screen.getAllByRole("link", { name: /back to drills/i });
    expect(links[0]).toHaveClass("w-full", "sm:w-auto");
  });

  it("renders the hamburger menu in the screen header", () => {
    render(<DrillTemplate pageContext={basePageContext} />);
    expect(screen.getByRole("button", { name: /open navigation menu/i })).toBeInTheDocument();
  });

  it("renders Share buttons on the drill page", () => {
    render(<DrillTemplate pageContext={basePageContext} />);
    const shareButtons = screen.getAllByRole("button", { name: /share/i });
    expect(shareButtons.length).toBeGreaterThanOrEqual(2);
  });

  it("tracks view_drill analytics on mount", () => {
    render(<DrillTemplate pageContext={basePageContext} />);

    expect(trackEvent).toHaveBeenCalledWith("view_drill", {
      drill_name: "Test Drill",
      drill_slug: "test-drill",
      source_page: "drill_page",
    });
  });

  it("tracks share_drill analytics when sharing completes", async () => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });

    render(<DrillTemplate pageContext={basePageContext} />);
    const shareButtons = screen.getAllByRole("button", { name: /share drill/i });
    fireEvent.click(shareButtons[shareButtons.length - 1]);

    await waitFor(() => {
      expect(trackEvent).toHaveBeenCalledWith("share_drill", {
        drill_name: "Test Drill",
        drill_slug: "test-drill",
        source_page: "drill_page",
        share_method: "web_share",
      });
    });
  });

  it("renders the main video before drill progressions for screen and browser print", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            video: "https://youtu.be/video-id",
            drill_progressions: [
              {
                progression_name: "Progression 1",
                progression_description: "Progression details",
              },
            ],
          },
        }}
      />
    );

    const videoHeading = screen.getByText("Video Demonstration");
    const progressionHeading = screen.getByText("Drill Progressions");
    expect(
      videoHeading.compareDocumentPosition(progressionHeading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("renders progression name, description, and optional image", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            drill_progressions: Array.from({ length: 8 }, (_, index) => ({
              progression_name: `Progression ${index + 1}`,
              progression_description: `Progression details ${index + 1}`,
              ...(index === 1 ? { progression_image: "progression-2.png" } : {}),
            })),
          },
        }}
      />
    );

    expect(screen.getByText("Drill Progressions")).toBeInTheDocument();
    expect(screen.getByText("Progression 1")).toBeInTheDocument();
    expect(screen.getByText("Progression details 1")).toBeInTheDocument();
    expect(screen.getByText("Progression 8")).toBeInTheDocument();
    expect(screen.getByText("Progression details 8")).toBeInTheDocument();
    expect(screen.getByAltText("Progression 2 diagram")).toBeInTheDocument();
  });

  it("uses the progression media column for a video-only progression", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            drill_progressions: [
              {
                progression_name: "Video Only",
                progression_description: "Video details",
                progression_video: "https://youtu.be/video-id",
              },
            ],
          },
        }}
      />
    );

    const iframe = screen.getByTitle("Video Only progression video 1");
    expect(iframe).toHaveAttribute("src", "https://www.youtube.com/embed/video-id");
    expect(iframe.parentElement).toHaveClass("print:hidden");
    expect(screen.getByText("Video details").closest(".grid")).toHaveClass(
      "grid",
      "md:grid-cols-2",
      "print:grid-cols-1"
    );
  });

  it("renders a progression image before its video with a unique accessible title", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            drill_progressions: [
              {
                progression_name: "Both Media",
                progression_description: "Both details",
                progression_image: "progression.png",
                progression_video: "https://vimeo.com/123456",
              },
            ],
          },
        }}
      />
    );

    const image = screen.getByAltText("Both Media diagram");
    const iframe = screen.getByTitle("Both Media progression video 1");
    expect(screen.getByText("Both details").closest(".grid")).toHaveClass("print:grid-cols-2");
    expect(image.compareDocumentPosition(iframe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(iframe).toHaveAttribute("allow", expect.stringContaining("picture-in-picture"));
    expect(iframe).toHaveAttribute("sandbox", expect.stringContaining("allow-presentation"));
  });

  it("adds a print page break class to progressions when placement helper requires page two", () => {
    jest.mocked(shouldPlaceProgressionsOnSecondPage).mockReturnValue(true);

    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            drill_progressions: [
              {
                progression_name: "Progression 1",
                progression_description: "Progression details here",
              },
            ],
          },
        }}
      />
    );

    const progressionHeading = screen.getByText("Drill Progressions");
    expect(progressionHeading.closest("div")).toHaveClass("print-break-before-page");
  });

  it("renders sectioned coaching focus points with nested bullets", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            coaching_focus_points: [
              {
                "Movement Quality:": ["Explode on the first push", "Arrive set at each point"],
              },
              "Track puck into body",
            ],
          },
        }}
      />
    );

    expect(screen.getByText("Movement Quality:")).toBeInTheDocument();
    expect(screen.getByText("Explode on the first push")).toBeInTheDocument();
    expect(screen.getByText("Arrive set at each point")).toBeInTheDocument();
    expect(screen.getByText("Track puck into body")).toBeInTheDocument();
  });

  it("renders Space Required after Equipment Needed and hides it from print", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            tags: {
              team_drill: "no",
              equipment: ["cones"],
              space_required: ["full_ice", "crease_only"],
            },
          },
        }}
      />
    );

    const spaceLabel = screen.getByText("Space Required:");
    expect(spaceLabel).toBeInTheDocument();
    expect(screen.getByText("Full Ice, Crease Only")).toBeInTheDocument();

    // The Space Required block must be hidden in print/PDF output.
    const spaceContainer = spaceLabel.closest("div");
    expect(spaceContainer).not.toBeNull();
    expect(spaceContainer).toHaveClass("print:hidden");
  });

  it("does not render Space Required when the tag is absent", () => {
    render(
      <DrillTemplate
        pageContext={{
          ...basePageContext,
          drillData: {
            ...basePageContext.drillData,
            tags: {
              team_drill: "no",
              space_required: [],
            },
          },
        }}
      />
    );

    expect(screen.queryByText("Space Required:")).not.toBeInTheDocument();
  });

  it("tracks print actions as download_drill analytics events", async () => {
    const { generateDrillPdf } = await import("../../utils/generateDrillPdf");
    jest.mocked(generateDrillPdf).mockResolvedValue({
      autoPrint: jest.fn(),
      output: jest.fn(() => new Blob(["pdf"], { type: "application/pdf" })),
    } as unknown as Awaited<ReturnType<typeof generateDrillPdf>>);

    render(<DrillTemplate pageContext={basePageContext} />);
    fireEvent.click(screen.getByRole("button", { name: /print drill/i }));

    await waitFor(() => {
      expect(trackEvent).toHaveBeenCalledWith("download_drill", {
        drill_name: "Test Drill",
        drill_slug: "test-drill",
        age_group: "",
        skill_level: "",
        source_page: "drill_page_print",
      });
    });
  });

  it("opens the PDF with auto-print in a new tab on desktop browsers", async () => {
    const { generateDrillPdf } = await import("../../utils/generateDrillPdf");
    const autoPrint = jest.fn();
    jest.mocked(generateDrillPdf).mockResolvedValue({
      autoPrint,
      output: jest.fn(() => new Blob(["pdf"], { type: "application/pdf" })),
    } as unknown as Awaited<ReturnType<typeof generateDrillPdf>>);

    render(<DrillTemplate pageContext={basePageContext} />);
    fireEvent.click(screen.getByRole("button", { name: /print drill/i }));

    await waitFor(() => {
      expect(window.open).toHaveBeenCalledWith("blob:test", "_blank");
    });
    expect(autoPrint).toHaveBeenCalled();
    expect(window.print).not.toHaveBeenCalled();
  });

  it("prints the generated drill PDF in-page on mobile browsers and PWAs", async () => {
    const { generateDrillPdf, generateDrillPdfBlob } = await import("../../utils/generateDrillPdf");
    const pdfBlob = new Blob(["pdf"], { type: "application/pdf" });
    jest.mocked(generateDrillPdf).mockClear();
    jest.mocked(generateDrillPdfBlob).mockReset().mockResolvedValue(pdfBlob);
    jest.mocked(shouldUseInPagePdfPrint).mockReturnValue(true);

    render(<DrillTemplate pageContext={basePageContext} />);
    fireEvent.click(screen.getByRole("button", { name: /print drill/i }));

    await waitFor(() => {
      expect(printPdfBlob).toHaveBeenCalledWith(pdfBlob);
    });
    expect(generateDrillPdfBlob).toHaveBeenCalledWith(basePageContext.drillData, "test-drill");
    expect(generateDrillPdf).not.toHaveBeenCalled();
    expect(window.open).not.toHaveBeenCalled();
    expect(window.print).not.toHaveBeenCalled();
    expect(trackEvent).toHaveBeenCalledWith(
      "download_drill",
      expect.objectContaining({ source_page: "drill_page_print" })
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /print drill/i })).not.toBeDisabled();
    });
  });

  it("cleans up in-page PDF print content when the drill page unmounts", () => {
    const { unmount } = render(<DrillTemplate pageContext={basePageContext} />);
    jest.mocked(cleanupPdfPrint).mockClear();
    unmount();
    expect(cleanupPdfPrint).toHaveBeenCalledTimes(1);
  });

  it("omits engagement controls and user status control when Supabase is not configured", () => {
    render(<DrillTemplate pageContext={basePageContext} />);

    expect(screen.queryByRole("group", { name: "Rate drill" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /favorite/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Guest user/i })).not.toBeInTheDocument();
  });

  it("renders DrillStarRating, DrillFavoriteButton, and UserStatusControl inside print:hidden wrappers when configured", () => {
    const toggleFavorite = jest.fn().mockResolvedValue(undefined);
    const setRating = jest.fn().mockResolvedValue(undefined);

    const authValue: AuthContextValue = {
      isConfigured: true,
      isLoading: false,
      user: { id: "user-1", email: "goalie@example.com" } as AuthContextValue["user"],
      session: null,
      profile: {
        id: "user-1",
        display_name: "Alex Netminder",
        roles: ["goalie"],
        club_name: null,
        team_name: null,
        accepted_terms_at: "2026-01-01T00:00:00Z",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      isAuthenticated: true,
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
    };

    const engagementValue: DrillEngagementContextValue = {
      statsBySlug: {
        "test-drill": {
          slug: "test-drill",
          favorite_count: 5,
          rating_count: 8,
          average_rating: 4.7,
        },
      },
      favoriteSlugs: new Set(["test-drill"]),
      userRatingsBySlug: { "test-drill": 4 },
      isLoadingStats: false,
      isLoadingUserEngagement: false,
      errorMessage: null,
      getStats: (slug) =>
        engagementValue.statsBySlug[slug] ?? {
          slug,
          favorite_count: 0,
          rating_count: 0,
          average_rating: null,
        },
      isFavorited: (slug) => engagementValue.favoriteSlugs.has(slug),
      getUserRating: (slug) => engagementValue.userRatingsBySlug[slug] ?? null,
      isPending: () => false,
      toggleFavorite,
      setRating,
      clearRating: jest.fn().mockResolvedValue(undefined),
      refreshEngagement: jest.fn().mockResolvedValue(undefined),
    };

    render(
      <AuthContext.Provider value={authValue}>
        <DrillEngagementContext.Provider value={engagementValue}>
          <DrillTemplate pageContext={basePageContext} />
        </DrillEngagementContext.Provider>
      </AuthContext.Provider>
    );

    const accountButton = screen.getByRole("button", { name: "Account menu for Alex Netminder" });
    expect(accountButton.closest("header")).toHaveClass("print:hidden");

    const ratingGroup = screen.getByRole("group", { name: "Rate drill" });
    const favoriteButton = screen.getByRole("button", {
      name: "Remove Test Drill from favorites (5 favorites)",
    });

    const engagementRow = favoriteButton.parentElement;
    expect(engagementRow).not.toBeNull();
    expect(engagementRow).toHaveClass("print:hidden");
    expect(engagementRow).toContainElement(ratingGroup);

    const heading = screen.getByRole("heading", { name: "Test Drill", level: 1 });
    const lastUpdated = screen.getByText("Last Updated:");
    expect(
      heading.compareDocumentPosition(engagementRow as Node) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      (engagementRow as Node).compareDocumentPosition(lastUpdated) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(screen.getByText("4.7")).toBeInTheDocument();
    expect(screen.getByText("(8 ratings)")).toBeInTheDocument();
    expect(screen.getByText("Your rating: 4/5")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rate 5 stars" }));
    expect(setRating).toHaveBeenCalledWith("test-drill", 5, "Test Drill");

    fireEvent.click(favoriteButton);
    expect(toggleFavorite).toHaveBeenCalledWith("test-drill", "Test Drill");
  });
});

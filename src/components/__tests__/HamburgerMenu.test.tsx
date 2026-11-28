import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import HamburgerMenu from "../HamburgerMenu";
import { AuthContext, type AuthContextValue } from "../../context/AuthContext";
import type { UserProfile } from "../../types/supabase";

const mockUser: User = {
  id: "user-123",
  email: "coach.pat@example.com",
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00.000Z",
};

const mockProfile: UserProfile = {
  id: "user-123",
  display_name: "Coach Pat",
  roles: ["coach"],
  club_name: "Metro Hockey",
  team_name: "U12 Blue",
  accepted_terms_at: "2026-01-02T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
};

function createAuthContextValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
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

describe("HamburgerMenu", () => {
  it("renders the hamburger button", () => {
    render(<HamburgerMenu />);
    expect(screen.getByRole("button", { name: /open navigation menu/i })).toBeInTheDocument();
  });

  it("menu is closed by default", () => {
    render(<HamburgerMenu />);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("opens the menu when the hamburger button is clicked", () => {
    render(<HamburgerMenu />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
  });

  it("sets aria-expanded to true when open", () => {
    render(<HamburgerMenu />);
    const button = screen.getByRole("button", { name: /open navigation menu/i });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  it("shows all navigation links when open", () => {
    render(<HamburgerMenu />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Club Plan Generator" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Team Plan Generator" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Goalie Journal Generator" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All Goalie Drills" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Goalie Drills with Team" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Goalie Drills without Team" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Club Resources" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Coach Resources" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Goalie Resources" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Equipment Fitting" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Patrick Boyle's Project" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Katie Jablynski's Project" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "James Kujawski's Project" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "About Goalie Gen" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Goalie Evaluations" })).not.toBeInTheDocument();
  });

  it("closes the menu when the close button is clicked", () => {
    render(<HamburgerMenu />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("closes the menu when Escape is pressed", () => {
    render(<HamburgerMenu />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("traps keyboard focus within the open drawer", () => {
    render(<HamburgerMenu />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));

    const closeButton = screen.getByRole("button", { name: /close navigation menu/i });
    const lastLink = screen.getByRole("link", { name: "About Goalie Gen" });

    closeButton.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(lastLink).toHaveFocus();

    lastLink.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(closeButton).toHaveFocus();
  });

  it("closes the menu when a nav link is clicked", () => {
    render(<HamburgerMenu />);
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("hides the account section when Supabase is not configured", () => {
    const authValue = createAuthContextValue({ isConfigured: false });
    render(
      <AuthContext.Provider value={authValue}>
        <HamburgerMenu />
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.queryByText("Browsing as Guest")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign In / Create Account" })
    ).not.toBeInTheDocument();
  });

  it("shows guest account controls and opens sign-in modal when anonymous", () => {
    const openAuthModal = jest.fn();
    const authValue = createAuthContextValue({
      isConfigured: true,
      isAuthenticated: false,
      openAuthModal,
    });

    render(
      <AuthContext.Provider value={authValue}>
        <HamburgerMenu />
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByText("Browsing as Guest")).toBeInTheDocument();

    const signInButton = screen.getByRole("button", { name: "Sign In / Create Account" });
    fireEvent.click(signInButton);

    expect(openAuthModal).toHaveBeenCalledTimes(1);
    expect(openAuthModal).toHaveBeenCalledWith({ mode: "sign_in" });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("shows authenticated profile links and signs out when Sign Out is clicked", () => {
    const signOut = jest.fn().mockResolvedValue({ error: null });
    const authValue = createAuthContextValue({
      isConfigured: true,
      isAuthenticated: true,
      user: mockUser,
      profile: mockProfile,
      signOut,
    });

    render(
      <AuthContext.Provider value={authValue}>
        <HamburgerMenu />
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByText("Coach Pat")).toBeInTheDocument();
    expect(screen.queryByText("Browsing as Guest")).not.toBeInTheDocument();

    const profileLink = screen.getByRole("link", { name: "My Profile" });
    expect(profileLink).toHaveAttribute("href", "/profile");

    const favoritesLink = screen.getByRole("link", { name: "Favorite Drills" });
    expect(favoritesLink).toHaveAttribute("href", "/goalie-drills?favorites=1");

    fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("falls back to email or Signed in text when display_name is absent", () => {
    const emailOnlyAuth = createAuthContextValue({
      isConfigured: true,
      isAuthenticated: true,
      user: mockUser,
      profile: null,
    });

    const { rerender } = render(
      <AuthContext.Provider value={emailOnlyAuth}>
        <HamburgerMenu />
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByText("coach.pat@example.com")).toBeInTheDocument();

    const fallbackAuth = createAuthContextValue({
      isConfigured: true,
      isAuthenticated: true,
      user: { ...mockUser, email: undefined },
      profile: null,
    });

    rerender(
      <AuthContext.Provider value={fallbackAuth}>
        <HamburgerMenu />
      </AuthContext.Provider>
    );

    expect(screen.getByText("Signed in")).toBeInTheDocument();
  });

  it("keeps focus trapped between close button and About Goalie Gen with account controls", () => {
    const authValue = createAuthContextValue({
      isConfigured: true,
      isAuthenticated: true,
      user: mockUser,
      profile: mockProfile,
    });

    render(
      <AuthContext.Provider value={authValue}>
        <HamburgerMenu />
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));

    const closeButton = screen.getByRole("button", { name: /close navigation menu/i });
    const lastLink = screen.getByRole("link", { name: "About Goalie Gen" });

    closeButton.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(lastLink).toHaveFocus();

    lastLink.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(closeButton).toHaveFocus();
  });
});

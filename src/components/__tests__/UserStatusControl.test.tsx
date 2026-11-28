import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserStatusControl from "../UserStatusControl";
import { useAuth } from "../../context/AuthContext";
import type { UserProfile } from "../../types/supabase";

jest.mock("../../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

interface MockAuthState {
  isConfigured: boolean;
  isLoading: boolean;
  user: { id: string; email?: string } | null;
  session: unknown;
  profile: UserProfile | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalMode: string;
  authModalReason: string | null;
  openAuthModal: jest.Mock;
  closeAuthModal: jest.Mock;
  setAuthModalMode: jest.Mock;
  refreshProfile: jest.Mock;
  updateProfile: jest.Mock;
  updatePassword: jest.Mock;
  signOut: jest.Mock;
  deleteAccount: jest.Mock;
}

const mockUseAuth = useAuth as jest.Mock;

describe("UserStatusControl", () => {
  let authState: MockAuthState;

  beforeEach(() => {
    jest.clearAllMocks();

    authState = {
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
      refreshProfile: jest.fn(),
      updateProfile: jest.fn(),
      updatePassword: jest.fn(),
      signOut: jest.fn().mockResolvedValue({ error: null }),
      deleteAccount: jest.fn(),
    };

    mockUseAuth.mockImplementation(() => authState);
  });

  it("returns null when Supabase is not configured", () => {
    authState.isConfigured = false;
    const { container } = render(<UserStatusControl />);
    expect(container.firstChild).toBeNull();
  });

  it("renders a loading placeholder while auth state is loading", () => {
    authState.isLoading = true;
    render(<UserStatusControl />);
    const placeholder = screen.getByRole("status", { name: "Loading account status" });
    expect(placeholder).toHaveAttribute("aria-busy", "true");
  });

  it("renders Guest Sign In button when anonymous and opens AuthModal on click", async () => {
    const user = userEvent.setup();
    render(<UserStatusControl />);

    const signInButton = screen.getByRole("button", { name: "Guest user — Sign in" });
    expect(signInButton).toBeInTheDocument();
    expect(signInButton).toHaveTextContent("Guest · Sign In");

    await user.click(signInButton);
    expect(authState.openAuthModal).toHaveBeenCalledWith({ mode: "sign_in" });
  });

  it("renders authenticated account menu with profile, favorites, and sign out actions", async () => {
    const user = userEvent.setup();
    authState.isAuthenticated = true;
    authState.user = { id: "user-1", email: "alex@example.com" };
    authState.profile = {
      id: "user-1",
      display_name: "Coach Alex",
      roles: ["coach"],
      club_name: "North Stars",
      team_name: "U12AA",
      accepted_terms_at: "2026-11-27T00:00:00Z",
      created_at: "2026-11-27T00:00:00Z",
      updated_at: "2026-11-27T00:00:00Z",
    };

    render(<UserStatusControl />);

    const trigger = screen.getByRole("button", { name: "Account menu for Coach Alex" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("CA")).toBeInTheDocument();
    expect(screen.getByText("Coach Alex")).toBeInTheDocument();

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu");
    expect(menu).toBeInTheDocument();
    expect(screen.getByText("Signed in")).toBeInTheDocument();
    expect(screen.getByText("alex@example.com")).toBeInTheDocument();

    const profileItem = screen.getByRole("menuitem", { name: "My Profile" });
    expect(profileItem).toHaveAttribute("href", "/profile");

    const favoritesItem = screen.getByRole("menuitem", { name: "Favorite Drills" });
    expect(favoritesItem).toHaveAttribute("href", "/goalie-drills?favorites=1");

    const signOutItem = screen.getByRole("menuitem", { name: "Sign Out" });
    await user.click(signOutItem);

    expect(authState.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("falls back to email prefix and closes menu on Escape or outside click", async () => {
    const user = userEvent.setup();
    authState.isAuthenticated = true;
    authState.user = { id: "user-2", email: "netminder@example.com" };
    authState.profile = null;

    render(
      <div>
        <UserStatusControl />
        <button type="button">Outside</button>
      </div>
    );

    const trigger = screen.getByRole("button", { name: "Account menu for netminder" });
    expect(screen.getByText("NE")).toBeInTheDocument();
    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

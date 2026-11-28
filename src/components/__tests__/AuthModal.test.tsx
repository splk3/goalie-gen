import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AuthModal from "../AuthModal";
import { useAuth } from "../../context/AuthContext";
import { getSupabaseClient } from "../../utils/supabaseClient";
import { trackEvent } from "../../utils/analytics";
import type { AuthModalMode } from "../../types/supabase";

jest.mock("../../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("../../utils/supabaseClient", () => ({
  getSupabaseClient: jest.fn(),
}));

jest.mock("../../utils/analytics", () => ({
  trackEvent: jest.fn(),
}));

interface MockAuthState {
  isConfigured: boolean;
  isLoading: boolean;
  user: null;
  session: null;
  profile: null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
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

interface MockSupabaseAuth {
  signInWithOAuth: jest.Mock;
  signInWithPassword: jest.Mock;
  signUp: jest.Mock;
  signInWithOtp: jest.Mock;
  verifyOtp: jest.Mock;
  resetPasswordForEmail: jest.Mock;
}

const mockUseAuth = useAuth as jest.Mock;
const mockGetSupabaseClient = getSupabaseClient as jest.Mock;
const mockTrackEvent = trackEvent as unknown as jest.Mock;

describe("AuthModal", () => {
  let authState: MockAuthState;
  let supabaseAuth: MockSupabaseAuth;

  beforeEach(() => {
    jest.clearAllMocks();

    authState = {
      isConfigured: true,
      isLoading: false,
      user: null,
      session: null,
      profile: null,
      isAuthenticated: false,
      authModalOpen: true,
      authModalMode: "sign_in",
      authModalReason: null,
      openAuthModal: jest.fn(),
      closeAuthModal: jest.fn(),
      setAuthModalMode: jest.fn(),
      refreshProfile: jest.fn(),
      updateProfile: jest.fn(),
      updatePassword: jest.fn().mockResolvedValue({ error: null }),
      signOut: jest.fn(),
      deleteAccount: jest.fn(),
    };

    supabaseAuth = {
      signInWithOAuth: jest.fn().mockResolvedValue({ data: { url: "https://oauth" }, error: null }),
      signInWithPassword: jest.fn().mockResolvedValue({ data: { session: {} }, error: null }),
      signUp: jest.fn().mockResolvedValue({ data: { session: null, user: {} }, error: null }),
      signInWithOtp: jest.fn().mockResolvedValue({ data: {}, error: null }),
      verifyOtp: jest.fn().mockResolvedValue({ data: { session: {} }, error: null }),
      resetPasswordForEmail: jest.fn().mockResolvedValue({ data: {}, error: null }),
    };

    mockUseAuth.mockImplementation(() => authState);
    mockGetSupabaseClient.mockReturnValue({ auth: supabaseAuth });
  });

  it("renders nothing when authModalOpen is false", () => {
    authState.authModalOpen = false;
    render(<AuthModal />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("displays authModalReason banner and closes on Escape key", () => {
    authState.authModalReason = "Sign in to save favorite drills.";
    render(<AuthModal />);

    expect(screen.getByText("Sign in to save favorite drills.")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(authState.closeAuthModal).toHaveBeenCalledTimes(1);
  });

  it("switches modes via tabs and links", async () => {
    const user = userEvent.setup();
    render(<AuthModal />);

    await user.click(screen.getByRole("tab", { name: "Sign Up" }));
    expect(authState.setAuthModalMode).toHaveBeenCalledWith("sign_up");

    await user.click(screen.getByRole("tab", { name: "Email Code" }));
    expect(authState.setAuthModalMode).toHaveBeenCalledWith("otp");

    await user.click(screen.getByRole("button", { name: /forgot password\?/i }));
    expect(authState.setAuthModalMode).toHaveBeenCalledWith("forgot_password");
  });

  it("signs in with email and password, tracks auth_login, and closes the modal", async () => {
    const user = userEvent.setup();
    render(<AuthModal />);

    await user.type(screen.getByLabelText("Email"), "coach@example.com");
    await user.type(screen.getByLabelText("Password"), "securepass123");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(supabaseAuth.signInWithPassword).toHaveBeenCalledWith({
        email: "coach@example.com",
        password: "securepass123",
      });
    });

    expect(mockTrackEvent).toHaveBeenCalledWith("auth_login", { method: "password" });
    expect(authState.closeAuthModal).toHaveBeenCalledTimes(1);
  });

  it("shows an error alert when password sign-in fails", async () => {
    const user = userEvent.setup();
    supabaseAuth.signInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "Invalid login credentials" },
    });

    render(<AuthModal />);

    await user.type(screen.getByLabelText("Email"), "coach@example.com");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid login credentials");
    expect(authState.closeAuthModal).not.toHaveBeenCalled();
  });

  it("starts Google OAuth from sign in", async () => {
    const user = userEvent.setup();
    render(<AuthModal />);

    await user.click(screen.getByRole("button", { name: /continue with google/i }));

    await waitFor(() => {
      expect(supabaseAuth.signInWithOAuth).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo: expect.stringContaining("/auth/callback"),
        },
      });
    });
  });

  it("requires 13+ and Terms checkbox before Sign Up and shows email confirmation screen", async () => {
    const user = userEvent.setup();
    authState.authModalMode = "sign_up";
    render(<AuthModal />);

    expect(
      screen.getByText(/by signing up with google, you confirm you are at least 13/i)
    ).toBeInTheDocument();

    // Attempting Google sign-up without checking 13+/Terms should block OAuth
    await user.click(screen.getByRole("button", { name: /sign up with google/i }));
    expect(supabaseAuth.signInWithOAuth).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 13 years old/i);

    await user.type(screen.getByLabelText("Email"), "goalie@example.com");
    await user.type(screen.getByLabelText("Password (min 8 characters)"), "goaliepass9");
    await user.type(screen.getByLabelText("Display Name (optional)"), "Netminder 30");

    // Submitting email sign-up without checkbox checked should fail validation
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(supabaseAuth.signUp).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 13 years old/i);

    // Check required 13+ & Terms checkbox
    await user.click(
      screen.getByRole("checkbox", {
        name: /I confirm I am at least 13 years old/i,
      })
    );
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(supabaseAuth.signUp).toHaveBeenCalledWith({
        email: "goalie@example.com",
        password: "goaliepass9",
        options: {
          emailRedirectTo: expect.stringContaining("/auth/callback"),
          data: {
            display_name: "Netminder 30",
            accepted_terms_at: expect.any(String),
          },
        },
      });
    });

    expect(
      await screen.findByText("Check your email to confirm your account before signing in")
    ).toBeInTheDocument();
    expect(authState.closeAuthModal).not.toHaveBeenCalled();
  });

  it("closes modal immediately on sign up when session is returned", async () => {
    const user = userEvent.setup();
    authState.authModalMode = "sign_up";
    supabaseAuth.signUp.mockResolvedValueOnce({
      data: { session: { access_token: "token" }, user: {} },
      error: null,
    });

    render(<AuthModal />);

    await user.type(screen.getByLabelText("Email"), "goalie@example.com");
    await user.type(screen.getByLabelText("Password (min 8 characters)"), "goaliepass9");
    await user.click(
      screen.getByRole("checkbox", { name: /I confirm I am at least 13 years old/i })
    );
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(authState.closeAuthModal).toHaveBeenCalledTimes(1);
    });
  });

  it("supports two-step OTP email send and 6-digit verification code entry", async () => {
    const user = userEvent.setup();
    authState.authModalMode = "otp";
    render(<AuthModal />);

    await user.type(screen.getByLabelText("Email"), "otp@example.com");
    await user.click(screen.getByRole("button", { name: "Send Magic Link / Code" }));

    await waitFor(() => {
      expect(supabaseAuth.signInWithOtp).toHaveBeenCalledWith({
        email: "otp@example.com",
        options: {
          emailRedirectTo: expect.stringContaining("/auth/callback"),
          shouldCreateUser: true,
        },
      });
    });

    const codeInput = await screen.findByLabelText("6-Digit Verification Code");
    await user.type(codeInput, "123456");
    await user.click(screen.getByRole("button", { name: "Verify Code" }));

    await waitFor(() => {
      expect(supabaseAuth.verifyOtp).toHaveBeenCalledWith({
        email: "otp@example.com",
        token: "123456",
        type: "email",
      });
    });

    expect(authState.closeAuthModal).toHaveBeenCalledTimes(1);
  });

  it("sends forgot password reset email targeting /profile?resetPassword=1", async () => {
    const user = userEvent.setup();
    authState.authModalMode = "forgot_password";
    render(<AuthModal />);

    await user.type(screen.getByLabelText("Email"), "reset@example.com");
    await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

    await waitFor(() => {
      expect(supabaseAuth.resetPasswordForEmail).toHaveBeenCalledWith("reset@example.com", {
        redirectTo: expect.stringContaining(
          "/auth/callback?returnTo=%2Fprofile%3FresetPassword%3D1"
        ),
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(/reset@example.com/i);
  });

  it("validates and calls updatePassword in update_password mode", async () => {
    const user = userEvent.setup();
    authState.authModalMode = "update_password";
    render(<AuthModal />);

    await user.type(screen.getByLabelText("New Password (min 8 characters)"), "newpass123");
    await user.type(screen.getByLabelText("Confirm New Password"), "mismatch123");
    await user.click(screen.getByRole("button", { name: "Update Password" }));

    expect(authState.updatePassword).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match.");

    await user.clear(screen.getByLabelText("Confirm New Password"));
    await user.type(screen.getByLabelText("Confirm New Password"), "newpass123");
    await user.click(screen.getByRole("button", { name: "Update Password" }));

    await waitFor(() => {
      expect(authState.updatePassword).toHaveBeenCalledWith("newpass123");
    });

    expect(authState.closeAuthModal).toHaveBeenCalledTimes(1);
  });
});

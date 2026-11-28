import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TermsPopup from "../TermsPopup";

describe("TermsPopup", () => {
  it("keeps the terms modal closed initially and opens when clicked", async () => {
    const user = userEvent.setup();
    render(<TermsPopup />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Terms of Use" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByText("Effective Date: November 27, 2026")).toBeInTheDocument();
  });

  it("displays the updated Privacy Policy distinguishing anonymous analytics and Supabase accounts", async () => {
    const user = userEvent.setup();
    render(<TermsPopup />);

    await user.click(screen.getByRole("button", { name: "Terms of Use" }));

    expect(screen.getByText("9. Privacy Policy")).toBeInTheDocument();
    expect(screen.getByText("Anonymous Site Analytics")).toBeInTheDocument();
    expect(screen.getByText("Optional User Accounts (Powered by Supabase)")).toBeInTheDocument();

    expect(
      screen.getByText(/no individual player or goalie names, contact details, or other direct/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/email address, optional display name, selected role\(s\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/at least 13 years old/i)).toBeInTheDocument();
    expect(
      screen.getByText(/parents or coaches may create and manage an account/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/aggregate drill ratings and favorite counts displayed on drill pages/i)
    ).toBeInTheDocument();

    const profileLink = screen.getByRole("link", { name: "/profile" });
    expect(profileLink).toHaveAttribute("href", "/profile");
  });

  it("closes when the Close button or Escape key is pressed", async () => {
    const user = userEvent.setup();
    render(<TermsPopup />);

    await user.click(screen.getByRole("button", { name: "Terms of Use" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Terms of Use" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

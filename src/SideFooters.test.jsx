// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountCard, HelpButtons } from "./SideFooters";

afterEach(cleanup);

describe("HelpButtons", () => {
  it("opens the User Guide and the keybinds, and shows the key for the keybinds", () => {
    const onOpenGuide = vi.fn();
    const onOpenKeybinds = vi.fn();
    render(<HelpButtons onOpenGuide={onOpenGuide} onOpenKeybinds={onOpenKeybinds} keybindsKey="?" />);
    const help = screen.getByRole("group", { name: "Help" });
    fireEvent.click(within(help).getByRole("button", { name: "User Guide" }));
    expect(onOpenGuide).toHaveBeenCalledTimes(1);
    const keybinds = within(help).getByRole("button", { name: /^Keybinds/ });
    expect(keybinds.textContent).toContain("?");
    fireEvent.click(keybinds);
    expect(onOpenKeybinds).toHaveBeenCalledTimes(1);
  });
});

describe("AccountCard", () => {
  const props = { email: "sam@example.edu", syncStatus: "Synced at 9:05 PM", signingOut: false };

  it("shows who's signed in and how the sync is going, and opens Privacy and your data", () => {
    const onOpenPrivacy = vi.fn();
    render(<AccountCard {...props} onSignOut={vi.fn()} onOpenPrivacy={onOpenPrivacy} />);
    const account = screen.getByRole("region", { name: "Account" });
    expect(within(account).getByText("sam@example.edu")).toBeTruthy();
    expect(within(account).getByText("Synced at 9:05 PM")).toBeTruthy();
    fireEvent.click(within(account).getByRole("button", { name: "Privacy and your data" }));
    expect(onOpenPrivacy).toHaveBeenCalledTimes(1);
  });

  it("signs out, and says so while it saves first", () => {
    const onSignOut = vi.fn();
    const { rerender } = render(<AccountCard {...props} onSignOut={onSignOut} onOpenPrivacy={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    rerender(<AccountCard {...props} signingOut onSignOut={onSignOut} onOpenPrivacy={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Signing out…" }).getAttribute("aria-disabled")).toBe("true");
  });
});

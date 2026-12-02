// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrivacyDialog from "./PrivacyDialog";

afterEach(cleanup);

const open = (props = {}) => render(<PrivacyDialog open email="sam@example.com" canDelete onDeleteAccount={async () => null} onClose={() => {}} {...props} />);

describe("Privacy and your data", () => {
  it("downloads everything in the account", () => {
    const onDownload = vi.fn();
    open({ onDownload });
    fireEvent.click(screen.getByRole("button", { name: "Download your data" }));
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it("says plainly who can see the data, without promising more than is true", () => {
    open();
    expect(screen.getByText(/In the app, only you/)).toBeTruthy();
    expect(screen.getByText(/The person who runs sequenta can reach the database/)).toBeTruthy();
    expect(screen.getByText(/descriptions, locations/)).toBeTruthy();
  });

  it("links the full policies in new tabs, and the contact address", () => {
    open();
    expect(screen.getByRole("link", { name: "Privacy Policy (opens in a new tab)" }).getAttribute("href")).toBe("/privacy/");
    expect(screen.getByRole("link", { name: "Terms of Service (opens in a new tab)" }).getAttribute("href")).toBe("/terms/");
    expect(screen.getByRole("link", { name: "Cookie Policy (opens in a new tab)" }).getAttribute("href")).toBe("/cookies/");
    expect(screen.getByRole("link", { name: "rahul.rani9218@gmail.com" }).getAttribute("href")).toBe("mailto:rahul.rani9218@gmail.com");
  });
});

// Supabase keeps bcrypt hashes, which read only the first 72 bytes of a password, so longer ones
// are turned away: in bytes, which is what bcrypt reads, not characters.
import { describe, expect, it } from "vitest";
import { MAX_PASSWORD_BYTES, TOO_LONG_TEXT, passwordTooLong } from "./passwordRules";

describe("passwordTooLong", () => {
  it.each([
    ["72 letters", "a".repeat(72), false],
    ["73 letters", "a".repeat(73), true],
    ["36 accented letters (2 bytes each)", "é".repeat(36), false],
    ["37 accented letters", "é".repeat(37), true],
    ["18 emoji (4 bytes each)", "🔒".repeat(18), false],
    ["19 emoji", "🔒".repeat(19), true],
    ["71 letters and an accented one", `${"a".repeat(71)}é`, true],
    ["an empty password", "", false],
  ])("%s → too long: %s", (_name, password, tooLong) => {
    expect(passwordTooLong(password)).toBe(tooLong);
  });

  it("says the limit it checks", () => {
    expect(MAX_PASSWORD_BYTES).toBe(72);
    expect(TOO_LONG_TEXT).toContain("72");
  });
});

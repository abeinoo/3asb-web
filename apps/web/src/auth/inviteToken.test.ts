import { describe, expect, it } from "vitest";
import { readInviteToken } from "./inviteToken";

describe("readInviteToken", () => {
  it("reads the token from a full invite link", () => {
    expect(readInviteToken("https://work.example.test/join?registration_token=abc123")).toBe("abc123");
    expect(readInviteToken("  /join?foo=1&registration_token=abc%2B1#top ")).toBe("abc+1");
  });

  it("accepts a bare token", () => {
    expect(readInviteToken(" abc123 ")).toBe("abc123");
  });

  it("returns null for empty input, a link without a token, or text with spaces", () => {
    expect(readInviteToken("   ")).toBeNull();
    expect(readInviteToken("https://work.example.test/join?x=1")).toBeNull();
    expect(readInviteToken("not a token")).toBeNull();
  });
});

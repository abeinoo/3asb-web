import { describe, expect, it } from "vitest";
import { parseSignInSearch, safeRedirect } from "./redirect";

describe("post-sign-in redirect", () => {
  it.each(["/", "/branches", "/payroll?x=1"])("accepts the in-app path %s", (path) => {
    expect(safeRedirect(path)).toBe(path);
  });

  it.each(["//evil.example", "https://evil.example", "evil", "/\\evil.example", "/sign-in", "/sign-in?redirect=/x", 42, null])(
    "rejects %s",
    (value) => {
      expect(safeRedirect(value)).toBeUndefined();
    },
  );

  it("keeps only known reasons", () => {
    expect(parseSignInSearch({ reason: "expired", redirect: "/x" })).toEqual({ reason: "expired", redirect: "/x" });
    expect(parseSignInSearch({ reason: "<script>", redirect: "//x" })).toEqual({});
  });
});

import { describe, expect, it } from "vitest";
import tokensJson from "../tokens.json";
import { color, fontFamily, motion, role, tokensStatus, typography } from "./index";

describe("@3asb/tokens", () => {
  it("is marked draft in both the source and the generated module", () => {
    expect(tokensStatus).toBe("draft");
    expect(tokensJson.$status).toBe("draft");
  });

  it("exposes resolved values, not references", () => {
    expect(role.background).toEqual({ light: color.paper, dark: color.asphalt });
    expect(role.text).toEqual({ light: color.ink, dark: color.fog });
    expect(typography.h1.fontFamily).toBe(fontFamily.brand);
    expect(typography.figureLg.fontFamily).toBe(fontFamily.figures);
  });

  it("keeps the colours colors.md marks as signature and status", () => {
    expect(color.saffron).toBe("#FFAD14");
    expect(color.ledgerGreen).toBe("#1E7A50");
    expect(color.brick).toBe("#B9402A");
  });

  it("keeps the motion tokens from motion.md", () => {
    expect(motion.durationStamp).toBe("420ms");
    expect(motion.easeStandard).toBe("cubic-bezier(0.2, 0, 0, 1)");
  });

  it("has no blue anywhere (colors.md: no blue, by design)", () => {
    const hexes = Object.values(color);
    for (const hex of hexes) {
      const r = Number.parseInt(hex.slice(1, 3), 16);
      const g = Number.parseInt(hex.slice(3, 5), 16);
      const b = Number.parseInt(hex.slice(5, 7), 16);
      expect(b > r && b > g, hex).toBe(false);
    }
  });
});

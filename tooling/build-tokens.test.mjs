// Token traceability (FD-11): every value must be found in a brand identity
// document and be marked draft. Mutations happen on in-memory copies only.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED_SOURCES, allowedSourcesFor, CANDIDATE_SOURCES, REPO_ROOT, buildCss, buildTs, cssName, listTokens, loadTokens, normalize, traceTokens } from "./build-tokens.mjs";

const clone = (value) => JSON.parse(JSON.stringify(value));
const tokens = loadTokens();

describe("token traceability", () => {
  it("every token in tokens.json traces to a brand document", () => {
    expect(traceTokens(tokens)).toEqual([]);
  });

  it("every token and the file itself are marked draft", () => {
    expect(tokens.$status).toBe("draft");
    for (const [path, token] of listTokens(tokens)) expect(token.$status, path.join(".")).toBe("draft");
  });

  it("every brand token cites only the three brand identity documents; candidates only the ideation document", () => {
    for (const [path, token] of listTokens(tokens)) {
      const sources = Array.isArray(token.$source) ? token.$source : [token.$source];
      const allowed = path[0] === "candidate" ? CANDIDATE_SOURCES : ALLOWED_SOURCES;
      for (const source of sources) expect(allowed, path.join(".")).toContain(source.file);
    }
    expect(allowedSourcesFor(["color", "saffron"])).toBe(ALLOWED_SOURCES);
  });

  it("keeps candidates and the identity apart", () => {
    const changed = clone(tokens);
    changed.color.saffron.$source.file = "docs/brand/brand-ideation.md";
    expect(traceTokens(changed).join("\n")).toMatch(/color\.saffron: .*not a brand identity document/);
    const candidate = clone(tokens);
    candidate.candidate.nuqta.marigold.$source.file = "docs/brand/identity/colors.md";
    expect(traceTokens(candidate).join("\n")).toMatch(/candidate\.nuqta\.marigold: a candidate token must cite/);
  });

  it("carries the Concept 3 (Nuqta) candidate palette exactly as brand-ideation.md lists it", () => {
    const nuqta = Object.fromEntries(Object.entries(tokens.candidate.nuqta).filter(([k]) => !k.startsWith("$")).map(([k, t]) => [k, t.$value]));
    expect(nuqta).toEqual({
      marigold: "#FF9E1B",
      "date-ink": "#261D16",
      sand: "#F3E7D3",
      paper: "#FFFFFF",
      pomegranate: "#C42D55",
      teal: "#0E7F76",
      mist: "#E9F2F0",
      "marigold-deep": "#8F4E00",
    });
  });

  it("covers the full palette, type scale and motion tables", () => {
    const groups = Object.groupBy(listTokens(tokens), ([path]) => path[0]);
    expect(groups.color).toHaveLength(26);
    expect(groups.role).toHaveLength(7);
    expect(groups.typography).toHaveLength(60); // 10 styles × 6 properties
    expect(groups.motion).toHaveLength(7);
  });

  it("defines no spacing, radius, elevation or breakpoints (not in the brand docs)", () => {
    expect(Object.keys(tokens).filter((k) => !k.startsWith("$")).sort()).toEqual(
      ["candidate", "color", "fontFamily", "fontWeight", "motion", "role", "typography"],
    );
  });

  it("fails when a value is not in its cited document", () => {
    const changed = clone(tokens);
    changed.color.saffron.$value = "#FFAD15";
    expect(traceTokens(changed)).toEqual([expect.stringMatching(/^color\.saffron: no line/)]);
  });

  it("fails when a value is invented with a plausible source", () => {
    const changed = clone(tokens);
    changed.color["sky-blue"] = { $value: "#3B82F6", $type: "color", $status: "draft", $source: { file: "docs/brand/identity/colors.md", row: "`sky-blue`" } };
    expect(traceTokens(changed).join("\n")).toMatch(/color\.sky-blue/);
  });

  it("fails when a token loses its draft status", () => {
    const changed = clone(tokens);
    changed.motion["duration-fast"].$status = "approved";
    expect(traceTokens(changed)).toContain('motion.duration-fast: $status must be "draft"');
    const top = clone(tokens);
    top.$status = "approved";
    expect(traceTokens(top).length).toBeGreaterThan(0);
  });

  it("fails when a token cites a non-brand source", () => {
    const changed = clone(tokens);
    changed.motion["duration-base"].$source.file = "docs/architecture/frontend-architecture.md";
    expect(traceTokens(changed).join("\n")).toMatch(/not a brand identity document/);
  });

  it("fails when a role mapping's evidence is not in the document", () => {
    const changed = clone(tokens);
    changed.role.background.$source[1].evidence = "Card background";
    expect(traceTokens(changed).join("\n")).toMatch(/role\.background/);
  });

  it("fails when someone adds spacing", () => {
    const changed = clone(tokens);
    changed.spacing = {};
    expect(traceTokens(changed).join("\n")).toMatch(/spacing/);
  });

  it("normalizes only whitespace, case and the typographic minus", () => {
    expect(normalize("\u22120.02em")).toBe("-0.02em");
    expect(normalize("| 120 ms |")).toBe("|120ms|");
  });
});

describe("token build", () => {
  const dist = (file) => readFileSync(join(REPO_ROOT, "packages/tokens/dist", file), "utf8");

  it("is deterministic and matches the committed dist", () => {
    expect(buildCss(tokens)).toBe(buildCss(clone(tokens)));
    expect(buildTs(tokens)).toBe(buildTs(clone(tokens)));
    expect(dist("tokens.css")).toBe(buildCss(tokens));
    expect(dist("tokens.ts")).toBe(buildTs(tokens));
  });

  it("labels the output as draft", () => {
    const css = buildCss(tokens);
    expect(css).toContain("DRAFT brand values");
    expect(css).toContain('--3asb-tokens-status: "draft";');
    expect(buildTs(tokens)).toContain('export const tokensStatus = "draft" as const;');
  });

  it("every var() reference in the CSS points at a defined custom property", () => {
    const css = buildCss(tokens);
    const defined = new Set([...css.matchAll(/^\s*(--3asb-[a-z0-9-]+):/gm)].map((m) => m[1]));
    const used = [...css.matchAll(/var\((--3asb-[a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !defined.has(name))).toEqual([]);
  });

  it("uses one naming rule for definitions and references", () => {
    expect(cssName(["fontFamily", "brand"])).toBe("--3asb-font-brand");
    expect(cssName(["typography", "body-sm", "lineHeight"])).toBe("--3asb-type-body-sm-line-height");
  });

  it("gives Arabic its own line heights and removes letter-spacing (typography.md)", () => {
    const css = buildCss(tokens);
    const arabic = css.slice(css.indexOf(":root:lang(ar)"), css.indexOf("@media"));
    expect(arabic).toContain("--3asb-type-body-line-height: 1.75;");
    expect(arabic).toContain("--3asb-type-display-1-letter-spacing: 0;");
  });

  it("switches only the roles colors.md defines for dark mode", () => {
    const css = buildCss(tokens);
    const dark = css.slice(css.indexOf("@media (prefers-color-scheme: dark)"));
    expect(dark).toContain("--3asb-role-background: var(--3asb-color-asphalt);");
    expect(dark).toContain("--3asb-role-success: var(--3asb-color-ledger-green-dark);");
    expect(dark.match(/--3asb-role-/g)).toHaveLength(7);
  });
});

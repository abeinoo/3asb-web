// Checks on the web app's static assets that need the file system:
// - bundled fonts are byte-identical to SOURCE.json and ship with their OFL licence;
// - stylesheets use logical properties only and take every colour from the draft tokens.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = new URL("..", import.meta.url).pathname;
const WEB_SRC = join(ROOT, "apps/web/src");
const FONTS = join(WEB_SRC, "fonts");

function walk(dir, predicate) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path, predicate);
    return predicate(path) ? [path] : [];
  });
}

describe("bundled fonts", () => {
  const source = JSON.parse(readFileSync(join(FONTS, "SOURCE.json"), "utf8"));

  it("cover exactly Readex Pro and IBM Plex Sans Arabic (typography.md)", () => {
    expect(Object.keys(source.families).sort()).toEqual(["ibm-plex-sans-arabic", "readex-pro"]);
  });

  it.each(Object.keys(source.families))("%s: every file matches its recorded size and sha256", (family) => {
    const { files, commit, repository } = source.families[family];
    expect(repository).toBe("https://github.com/google/fonts");
    expect(commit).toMatch(/^[0-9a-f]{40}$/);
    const onDisk = readdirSync(join(FONTS, family)).sort();
    expect(onDisk).toEqual(Object.keys(files).sort());
    for (const [name, meta] of Object.entries(files)) {
      const bytes = readFileSync(join(FONTS, family, name));
      expect(bytes.length, name).toBe(meta.bytes);
      expect(createHash("sha256").update(bytes).digest("hex"), name).toBe(meta.sha256);
    }
  });

  it.each(Object.keys(source.families))("%s: ships the SIL Open Font License text", (family) => {
    const licence = readFileSync(join(FONTS, family, "OFL.txt"), "utf8");
    expect(licence).toContain("SIL Open Font License, Version 1.1");
  });

  it("the stylesheet loads only these files", () => {
    const css = readFileSync(join(WEB_SRC, "styles/fonts.css"), "utf8");
    const urls = [...css.matchAll(/url\("\.\.\/fonts\/([^"]+)"\)/g)].map((m) => m[1]).sort();
    expect(urls).toEqual([
      "ibm-plex-sans-arabic/IBMPlexSansArabic-Regular.ttf",
      "ibm-plex-sans-arabic/IBMPlexSansArabic-SemiBold.ttf",
      "readex-pro/ReadexPro-Variable.ttf",
    ]);
  });
});

describe("web stylesheets", () => {
  const sheets = walk(WEB_SRC, (path) => path.endsWith(".css"));
  const PHYSICAL =
    /(?:^|[\s;{])(?:(?:margin|padding|border)-(?:left|right)(?:-\w+)?|left|right|float|clear)\s*:|text-align\s*:\s*(?:left|right)|border-(?:top|bottom)-(?:left|right)-radius/m;
  const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/i;

  it("were found", () => {
    expect(sheets.length).toBeGreaterThan(10);
  });

  it.each(sheets.map((path) => relative(ROOT, path)))("%s uses logical properties only (CLAUDE.md, §7)", (path) => {
    const css = readFileSync(join(ROOT, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(PHYSICAL);
  });

  it.each(sheets.map((path) => relative(ROOT, path)))("%s hard-codes no colour: colours come from the draft tokens", (path) => {
    const css = readFileSync(join(ROOT, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(COLOUR_LITERAL);
  });

  it("the provisional layout values are labelled as not brand tokens", () => {
    const layout = readFileSync(join(WEB_SRC, "styles/layout.css"), "utf8");
    expect(layout).toContain("PROVISIONAL LAYOUT VALUES. THESE ARE NOT BRAND TOKENS.");
    expect(layout).not.toMatch(/--3asb-/);
  });
});

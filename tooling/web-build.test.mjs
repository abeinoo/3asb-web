// The production build, as deploy-3asb.sh makes it, must not publish source maps (FD-42):
// no .map files, and no sourceMappingURL comments pointing at them. This runs a real Vite
// production build with the app's own config into a temporary folder.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = new URL("..", import.meta.url).pathname;
const WEB = join(ROOT, "apps/web");
const outDir = mkdtempSync(join(tmpdir(), "web-build-test-"));
afterAll(() => rmSync(outDir, { recursive: true, force: true }));

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe("production build", () => {
  it("publishes no source maps", { timeout: 120_000 }, async () => {
    // Vitest sets NODE_ENV=test, which Vite would treat as a development build; npm run web:build does not.
    const nodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await build({
        root: WEB,
        configFile: join(WEB, "vite.config.ts"),
        mode: "production",
        logLevel: "silent",
        build: { outDir, emptyOutDir: true },
      });
    } finally {
      process.env.NODE_ENV = nodeEnv;
    }
    const output = files(outDir).map((path) => relative(outDir, path));
    expect(output).toContain("index.html");
    expect(output.some((path) => path.endsWith(".js"))).toBe(true);
    expect(output.filter((path) => path.endsWith(".map"))).toEqual([]);
    const linked = output.filter(
      (path) => /\.(js|css)$/.test(path) && readFileSync(join(outDir, path), "utf8").includes("sourceMappingURL"),
    );
    expect(linked).toEqual([]);
  });
});

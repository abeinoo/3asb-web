// API client hash integrity (FD-04). Every mutation happens in a temporary COPY;
// the real packages/api files are hashed before and after to prove they were not touched.
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PACKAGE_DIR, VENDORED_FILES, checkApiClient, sha256 } from "./sync-api-client.mjs";

const SCRIPT = new URL("./sync-api-client.mjs", import.meta.url).pathname;

function realHashes() {
  return VENDORED_FILES.map(({ target }) => sha256(readFileSync(join(DEFAULT_PACKAGE_DIR, target))));
}

function flipOneByte(file, offset) {
  const bytes = readFileSync(file);
  bytes[offset] = bytes[offset] ^ 0x01;
  writeFileSync(file, bytes);
}

let copy;
let before;

beforeEach(() => {
  before = realHashes();
  copy = mkdtempSync(join(tmpdir(), "3asb-api-integrity-"));
  cpSync(join(DEFAULT_PACKAGE_DIR, "SOURCE.json"), join(copy, "SOURCE.json"));
  cpSync(join(DEFAULT_PACKAGE_DIR, "src"), join(copy, "src"), { recursive: true });
});

afterEach(() => {
  rmSync(copy, { recursive: true, force: true });
  // The real vendored client must be byte-identical after every test.
  expect(realHashes()).toEqual(before);
});

describe("vendored API client integrity", () => {
  it("the real vendored copy matches SOURCE.json", () => {
    expect(checkApiClient()).toEqual({ ok: true, problems: [] });
  });

  it("SOURCE.json pins a full Work Pulse commit and both files", () => {
    const source = JSON.parse(readFileSync(join(DEFAULT_PACKAGE_DIR, "SOURCE.json"), "utf8"));
    expect(source.upstream.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(source.files.map((f) => f.target).sort()).toEqual(["src/schema.d.ts", "src/web-client.ts"]);
  });

  it("an untouched temporary copy passes", () => {
    expect(checkApiClient(copy).ok).toBe(true);
  });

  it("a one-byte mutation in the temporary schema.d.ts fails", () => {
    const file = join(copy, "src/schema.d.ts");
    const size = readFileSync(file).length;
    flipOneByte(file, Math.floor(size / 2));
    expect(readFileSync(file).length).toBe(size); // same size: only the hash can catch it

    const result = checkApiClient(copy);
    expect(result.ok).toBe(false);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/^src\/schema\.d\.ts: sha256 /);
  });

  it("a one-byte mutation in the temporary web-client.ts fails", () => {
    flipOneByte(join(copy, "src/web-client.ts"), 0);
    const result = checkApiClient(copy);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatch(/^src\/web-client\.ts: sha256 /);
  });

  it("an appended byte fails on size and hash", () => {
    const file = join(copy, "src/schema.d.ts");
    writeFileSync(file, Buffer.concat([readFileSync(file), Buffer.from("\n")]));
    const result = checkApiClient(copy);
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toMatch(/size/);
  });

  it("a missing vendored file fails", () => {
    unlinkSync(join(copy, "src/web-client.ts"));
    expect(checkApiClient(copy).problems).toContain("src/web-client.ts: missing");
  });

  it("editing SOURCE.json to re-point a file fails", () => {
    const sourcePath = join(copy, "SOURCE.json");
    const source = JSON.parse(readFileSync(sourcePath, "utf8"));
    source.files[0].source = "somewhere/else.d.ts";
    writeFileSync(sourcePath, JSON.stringify(source));
    expect(checkApiClient(copy).ok).toBe(false);
  });

  it("the CLI exits non-zero on the mutated copy and zero on a clean one", () => {
    execFileSync(process.execPath, [SCRIPT, "--check", "--root", copy], { stdio: "pipe" });

    flipOneByte(join(copy, "src/schema.d.ts"), 100);
    let status = 0;
    try {
      execFileSync(process.execPath, [SCRIPT, "--check", "--root", copy], { stdio: "pipe" });
    } catch (error) {
      status = error.status;
    }
    expect(status).toBe(1);
  });
});

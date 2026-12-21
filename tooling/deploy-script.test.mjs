// Checks on deploy-3asb.sh without running it: each check is cut out of the script between its
// "# BEGIN <name>" and "# END <name>" markers and run in bash against fixtures. Nothing here
// reaches the production server, GitHub or Google: git remotes are local bare repositories,
// and "the live site" is an HTTP server on 127.0.0.1.
import { execFile } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = new URL("..", import.meta.url).pathname;
const SCRIPT_PATH = join(ROOT, "deploy-3asb.sh");
const SCRIPT = readFileSync(SCRIPT_PATH, "utf8");
const PROD_ID = "914158317178-hv85hs1q0mu4qkng9o7vsocree2u0fe3.apps.googleusercontent.com";
const DEV_ID = "914158317178-rabvup69j1jcubc2a81l8v23iracf4hg.apps.googleusercontent.com";
const run = promisify(execFile);

function block(name) {
  const match = SCRIPT.match(new RegExp(`^# BEGIN ${name}\\n[\\s\\S]*?^# END ${name}$`, "m"));
  if (!match) throw new Error(`deploy-3asb.sh has no "${name}" block`);
  return match[0];
}

/** A minimal environment: no VITE_* variables, and git without the developer's own configuration. */
function cleanEnv(extra = {}) {
  return {
    PATH: process.env.PATH,
    HOME: tmpdir(),
    LANG: "C",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "test",
    GIT_AUTHOR_EMAIL: "test@example.invalid",
    GIT_COMMITTER_NAME: "test",
    GIT_COMMITTER_EMAIL: "test@example.invalid",
    ...extra,
  };
}

/** Runs `body` under the script's own shell options with the named blocks defined. */
async function bash(blocks, body, { env = cleanEnv(), cwd = ROOT } = {}) {
  const source = ["set -Eeuo pipefail", ...blocks.map(block), body].join("\n");
  try {
    const { stdout, stderr } = await run("bash", ["-c", source], { env, cwd });
    return { code: 0, output: stdout + stderr };
  } catch (error) {
    return { code: error.code, output: `${error.stdout ?? ""}${error.stderr ?? ""}` };
  }
}

const scratch = mkdtempSync(join(tmpdir(), "deploy-script-test-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function dist(name, files) {
  const dir = join(scratch, name);
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "index.html"), '<script src="/assets/index-a.js"></script>');
  for (const [path, body] of Object.entries(files)) writeFileSync(join(dir, path), body);
  return dir;
}

describe("deploy-3asb.sh", () => {
  it("is valid bash", async () => {
    await expect(run("bash", ["-n", SCRIPT_PATH])).resolves.toBeDefined();
  });

  it("checks the source before the build, the build before any upload, and the live site before keeping a release", () => {
    const at = (text) => {
      const index = SCRIPT.indexOf(text);
      expect(index, text).toBeGreaterThan(-1);
      return index;
    };
    const sourceCheck = at('verify_deploy_source "$APP_DIR" || {');
    const build = at("npm run web:build");
    const guard = at('verify_google_client_id "$LOCAL_DIST" || {');
    const firstRemote = at('ssh "$SERVER"');
    const upload = at('rsync -av --delete "${LOCAL_DIST}/"');
    const liveCheck = at('if verify_live_release "$SITE_URL" "$LOCAL_DIST"; then');
    const rollback = at("<<'ROLLBACK_SCRIPT'");
    expect(sourceCheck).toBeLessThan(build);
    expect(build).toBeLessThan(guard);
    expect(guard).toBeLessThan(firstRemote);
    expect(firstRemote).toBeLessThan(upload);
    expect(upload).toBeLessThan(liveCheck);
    expect(liveCheck).toBeLessThan(rollback);
    // A failed check stops the script.
    for (const call of ['verify_deploy_source "$APP_DIR" || {', 'verify_google_client_id "$LOCAL_DIST" || {']) {
      expect(SCRIPT.slice(at(call), at(call) + 200)).toMatch(/\n\s+exit 1\n\}/);
    }
    expect(SCRIPT).not.toContain("WARNING: Local changes will be included");
  });
});

describe("deploy-3asb.sh: Google client ID guard", () => {
  const guard = (dir) => bash(["google-client-id-guard"], `verify_google_client_id "${dir}"`);

  it("passes a build with the production client ID only, in any chunk", async () => {
    const dir = dist("prod-only", { "assets/index-a.js": `x="${PROD_ID}"`, "assets/Lazy-b.js": "y=1" });
    const result = await guard(dir);
    expect(result).toMatchObject({ code: 0 });
    expect(result.output).toContain("Google client ID check passed");
  });

  it.each([
    ["the production client ID is missing", { "assets/index-a.js": "x=1" }, "is not in the build"],
    ["only the development client ID is present", { "assets/index-a.js": `x="${DEV_ID}"` }, "is not in the build"],
    ["both IDs are present", { "assets/index-a.js": `x="${PROD_ID}"`, "assets/Lazy-c.js": `z="${DEV_ID}"` }, "development client ID"],
    ["the development ID is in index.html", { "assets/index-a.js": `x="${PROD_ID}"`, "index.html": `<meta content="${DEV_ID}">` }, "development client ID"],
    ["another client ID replaced the production one", { "assets/index-a.js": 'x="999999999999-abc.apps.googleusercontent.com"' }, "is not in the build"],
  ])("fails when %s", async (_case, files, message) => {
    const result = await guard(dist(`guard-${Object.keys(files).length}-${message.length}-${Math.random()}`, files));
    expect(result.code).toBe(1);
    expect(result.output).toContain(message);
  });

  it("fails when the assets directory is missing or empty", async () => {
    const empty = dist("guard-empty", {});
    expect((await guard(empty)).code).toBe(1);
    rmSync(join(empty, "assets"), { recursive: true });
    expect((await guard(empty)).code).toBe(1);
  });

  it.skipIf(process.getuid?.() === 0)("fails when a file cannot be read", async () => {
    const dir = dist("guard-unreadable", { "assets/index-a.js": `x="${PROD_ID}"`, "assets/Lazy-c.js": "z=1" });
    chmodSync(join(dir, "assets/Lazy-c.js"), 0o000);
    try {
      const result = await guard(dir);
      expect(result.code).toBe(1);
      expect(result.output).toContain("could not read");
    } finally {
      chmodSync(join(dir, "assets/Lazy-c.js"), 0o644);
    }
  });
});

describe("deploy-3asb.sh: deploy source check", () => {
  const git = (cwd, ...args) => run("git", args, { cwd, env: cleanEnv() });
  let count = 0;

  /** A bare "origin" with one commit on main, and a clean clone of it. */
  async function repository() {
    const base = join(scratch, `repo-${++count}`);
    mkdirSync(base);
    await git(base, "init", "--quiet", "--bare", "-b", "main", "origin.git");
    await git(base, "clone", "--quiet", "origin.git", "work");
    const work = join(base, "work");
    mkdirSync(join(work, "apps/web"), { recursive: true });
    writeFileSync(join(work, ".gitignore"), "*.local\n");
    writeFileSync(join(work, "apps/web/app.js"), "1\n");
    await git(work, "add", ".");
    await git(work, "commit", "--quiet", "-m", "first");
    await git(work, "push", "--quiet", "origin", "main");
    return { base, work };
  }
  const check = (work, env) => bash(["deploy-source-check"], `verify_deploy_source "${work}"`, { env });

  it("passes a clean checkout of origin/main, on the branch or detached", async () => {
    const { work } = await repository();
    const result = await check(work);
    expect(result.code).toBe(0);
    expect(result.output).toContain("Deploy source check passed");
    await git(work, "checkout", "--quiet", "--detach");
    expect((await check(work)).code).toBe(0);
  });

  it("fails on a commit that is not on origin/main", async () => {
    const { work } = await repository();
    writeFileSync(join(work, "apps/web/app.js"), "2\n");
    await git(work, "commit", "--quiet", "-am", "local only");
    const result = await check(work);
    expect(result.code).toBe(1);
    expect(result.output).toContain("is not origin/main");
  });

  it("fails when origin/main has moved on", async () => {
    const { base, work } = await repository();
    await git(base, "clone", "--quiet", "origin.git", "other");
    writeFileSync(join(base, "other/apps/web/app.js"), "3\n");
    await git(join(base, "other"), "commit", "--quiet", "-am", "merged elsewhere");
    await git(join(base, "other"), "push", "--quiet", "origin", "main");
    expect((await check(work)).output).toContain("is not origin/main");
  });

  it.each([
    ["a modified tracked file", (work) => writeFileSync(join(work, "apps/web/app.js"), "changed\n")],
    ["an untracked file", (work) => writeFileSync(join(work, "apps/web/new.js"), "new\n")],
    ["a staged change", async (work) => {
      writeFileSync(join(work, "apps/web/app.js"), "staged\n");
      await git(work, "add", "apps/web/app.js");
    }],
  ])("fails on %s", async (_case, change) => {
    const { work } = await repository();
    await change(work);
    const result = await check(work);
    expect(result.code).toBe(1);
    expect(result.output).toContain("has local changes");
  });

  it("fails when apps/web/.env.production.local would override the production settings", async () => {
    const { work } = await repository();
    writeFileSync(join(work, "apps/web/.env.production.local"), "VITE_GOOGLE_CLIENT_ID=x\n");
    const result = await check(work);
    expect(result.code).toBe(1);
    expect(result.output).toContain(".env.production.local");
  });

  it("fails when VITE_ variables are exported, naming them without their values", async () => {
    const { work } = await repository();
    const result = await check(work, cleanEnv({ VITE_GOOGLE_CLIENT_ID: "value-that-must-not-print" }));
    expect(result.code).toBe(1);
    expect(result.output).toContain("VITE_GOOGLE_CLIENT_ID");
    expect(result.output).not.toContain("value-that-must-not-print");
  });

  it("fails when origin cannot be fetched", async () => {
    const { work } = await repository();
    await git(work, "remote", "set-url", "origin", join(scratch, "no-such-origin.git"));
    const result = await check(work);
    expect(result.code).toBe(1);
    expect(result.output).toContain("could not fetch origin/main");
  });
});

describe("deploy-3asb.sh: live release check", () => {
  const site = join(scratch, "site");
  let server;
  let origin;

  beforeAll(async () => {
    server = createServer((request, response) => {
      const path = new URL(request.url, "http://localhost").pathname;
      try {
        const body = readFileSync(join(site, path === "/" ? "index.html" : path));
        response.writeHead(200);
        response.end(body);
      } catch {
        response.writeHead(404);
        response.end("not found");
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  /** This build, and a live site serving it exactly. */
  function publish() {
    const build = dist(`live-${Math.random()}`, { "assets/index-a.js": `x="${PROD_ID}"`, "assets/Lazy-b.js": "y=1" });
    rmSync(site, { recursive: true, force: true });
    mkdirSync(join(site, "assets"), { recursive: true });
    for (const path of ["index.html", "assets/index-a.js", "assets/Lazy-b.js"]) {
      writeFileSync(join(site, path), readFileSync(join(build, path)));
    }
    writeFileSync(join(site, "sign-in"), readFileSync(join(build, "index.html")));
    return build;
  }
  const check = (url, build) => bash(["live-release-check"], `verify_live_release "${url}" "${build}"`);

  it("passes when the live site serves this build byte for byte", async () => {
    const build = publish();
    const result = await check(origin, build);
    expect(result.code).toBe(0);
    expect(result.output).toContain("index.html and 2 assets");
  });

  it.each([
    ["serves another release's index.html", () => writeFileSync(join(site, "index.html"), "<p>previous release</p>")],
    ["is missing an asset of this build", () => rmSync(join(site, "assets/Lazy-b.js"))],
    ["serves a different asset under the same name", () => writeFileSync(join(site, "assets/index-a.js"), `x="${DEV_ID}"`)],
    ["does not load /sign-in", () => rmSync(join(site, "sign-in"))],
  ])("fails when the live site %s", async (_case, change) => {
    const build = publish();
    change();
    const result = await check(origin, build);
    expect(result.code).toBe(1);
    expect(result.output).toContain("Live check:");
  });

  it("fails when this build has no assets to compare", async () => {
    const build = publish();
    rmSync(join(build, "assets"), { recursive: true });
    mkdirSync(join(build, "assets"));
    expect((await check(origin, build)).code).toBe(1);
  });

  it("fails when nothing answers", async () => {
    const build = publish();
    const closed = createServer();
    await new Promise((resolve) => closed.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${closed.address().port}`;
    await new Promise((resolve) => closed.close(resolve));
    const result = await check(url, build);
    expect(result.code).toBe(1);
    expect(result.output).toContain("HTTP 000");
  });
});

describe("deploy-3asb.sh: asset check on the server, before current is switched", () => {
  const INDEX = [
    '<link rel="icon" type="image/svg+xml" href="/assets/favicon-ar-D-aA__u9.svg" />',
    '<script type="module" crossorigin src="/assets/index-CNfPo27r.js"></script>',
    '<link rel="stylesheet" crossorigin href="/assets/index-DfDSyfgI.css">',
  ].join("\n");
  const ASSETS = ["favicon-ar-D-aA__u9.svg", "index-CNfPo27r.js", "index-DfDSyfgI.css"];

  /** A release directory as the server holds it after the copy from incoming/. */
  function release(change = () => {}) {
    const dir = join(scratch, `release-${Math.random()}`);
    mkdirSync(join(dir, "assets"), { recursive: true });
    writeFileSync(join(dir, "index.html"), INDEX);
    for (const name of ASSETS) writeFileSync(join(dir, "assets", name), `/* ${name} */`);
    change(dir);
    return dir;
  }
  const check = (dir) => bash([], `release="${dir}"\n${block("remote-asset-check")}\necho "ASSET_CHECK_PASSED"`);

  it("passes a release whose index.html references only assets that exist (src and href, quoted)", async () => {
    const result = await check(release());
    expect(result.code).toBe(0);
    expect(result.output).toContain("ASSET_CHECK_PASSED");
    expect(result.output).not.toContain("ERROR");
  });

  it.each([
    ["a referenced asset is missing", (dir) => rmSync(join(dir, "assets/index-CNfPo27r.js")), "/assets/index-CNfPo27r.js"],
    ["a referenced asset is empty", (dir) => writeFileSync(join(dir, "assets/index-DfDSyfgI.css"), ""), "/assets/index-DfDSyfgI.css"],
  ])("stops when %s, naming it without quotes", async (_case, change, asset) => {
    const result = await check(release(change));
    expect(result.code).toBe(1);
    expect(result.output).toContain(`ERROR: Missing referenced asset: ${asset}\n`);
    expect(result.output).not.toContain("ASSET_CHECK_PASSED");
  });

  it("stops when index.html is missing", async () => {
    const result = await check(release((dir) => rmSync(join(dir, "index.html"))));
    expect(result.code).not.toBe(0);
    expect(result.output).not.toContain("ASSET_CHECK_PASSED");
  });
});

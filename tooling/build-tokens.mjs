#!/usr/bin/env node
// Builds packages/tokens/dist/{tokens.css,tokens.ts} from packages/tokens/tokens.json
// and verifies that every token traces back to a brand document (FD-11).
//
//   Build:  node tooling/build-tokens.mjs
//   Check:  node tooling/build-tokens.mjs --check   (traceability + dist is up to date; writes nothing)
//
// Every value is DRAFT: the brand identity documents are "draft v0.1, for owner
// approval". This script never invents a value. Node built-ins only.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TOKENS_DIR = join(REPO_ROOT, "packages", "tokens");
const TOKENS_FILE = join(TOKENS_DIR, "tokens.json");
const DIST_DIR = join(TOKENS_DIR, "dist");

/** Brand documents a token may cite. Nothing else is an allowed source. */
export const ALLOWED_SOURCES = [
  "docs/brand/identity/colors.md",
  "docs/brand/identity/typography.md",
  "docs/brand/identity/motion.md",
];

/**
 * Candidate palettes under exploration, not the identity: the `candidate` group may
 * cite only the ideation document, and no other group may cite it. A candidate is
 * a draft option for review (for example Concept 3, Nuqta, on the auth screens),
 * never an approved brand value.
 */
export const CANDIDATE_SOURCES = ["docs/brand/brand-ideation.md"];

/** The sources a token at this path may cite. */
export function allowedSourcesFor(path) {
  return path[0] === "candidate" ? CANDIDATE_SOURCES : ALLOWED_SOURCES;
}

const PREFIX = "--3asb";

/** Comparison form: case-insensitive, no whitespace, typographic minus → hyphen. */
export function normalize(text) {
  return String(text).toLowerCase().replace(/\u2212/g, "-").replace(/\s+/g, "");
}

function isToken(node) {
  return node !== null && typeof node === "object" && "$value" in node;
}

/** Depth-first list of [path, token] for every token in the tree. */
export function listTokens(tree, path = []) {
  const out = [];
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith("$")) continue;
    if (isToken(node)) out.push([[...path, key], node]);
    else if (node && typeof node === "object") out.push(...listTokens(node, [...path, key]));
  }
  return out;
}

function isReference(value) {
  return typeof value === "string" && /^\{[a-zA-Z0-9.-]+\}$/.test(value);
}

/**
 * Traceability: each source must be an allowed brand document, and some line of
 * it must contain both the cited row anchor and the evidence (the value itself,
 * unless the token gives explicit evidence text, as role mappings do).
 */
export function traceTokens(tree, readSource = (file) => readFileSync(join(REPO_ROOT, file), "utf8")) {
  const problems = [];
  if (tree.$status !== "draft") problems.push(`tokens.json: top-level $status must be "draft"`);

  const cache = new Map();
  const linesOf = (file) => {
    if (!cache.has(file)) cache.set(file, readSource(file).split("\n").map((line) => [line, normalize(line)]));
    return cache.get(file);
  };

  const tokens = listTokens(tree);
  if (tokens.length === 0) problems.push("tokens.json: no tokens");

  for (const [path, token] of tokens) {
    const name = path.join(".");
    if (token.$status !== "draft") problems.push(`${name}: $status must be "draft"`);
    const sources = Array.isArray(token.$source) ? token.$source : [token.$source];
    if (sources.length === 0 || sources.some((s) => !s || typeof s !== "object")) {
      problems.push(`${name}: missing $source`);
      continue;
    }
    for (const source of sources) {
      if (!allowedSourcesFor(path).includes(source.file)) {
        problems.push(
          path[0] === "candidate"
            ? `${name}: a candidate token must cite ${CANDIDATE_SOURCES.join(", ")}, not ${JSON.stringify(source.file)}`
            : `${name}: source ${JSON.stringify(source.file)} is not a brand identity document`,
        );
        continue;
      }
      const isRef = typeof token.$value === "object" || isReference(token.$value);
      const evidence = source.evidence ?? (isRef ? undefined : token.$value);
      if (typeof source.row !== "string" || typeof evidence !== "string") {
        problems.push(`${name}: source needs "row" and, for references, "evidence"`);
        continue;
      }
      let lines;
      try {
        lines = linesOf(source.file);
      } catch {
        problems.push(`${name}: cannot read ${source.file}`);
        continue;
      }
      const anchor = normalize(source.row);
      const wanted = normalize(evidence);
      const found = lines.some(([, line]) => line.includes(anchor) && line.includes(wanted));
      if (!found) {
        problems.push(`${name}: no line in ${source.file} contains both ${JSON.stringify(source.row)} and ${JSON.stringify(evidence)}`);
      }
    }
  }

  for (const forbidden of ["spacing", "space", "radius", "elevation", "shadow", "breakpoint"]) {
    if (forbidden in tree) problems.push(`tokens.json: "${forbidden}" is not defined by the brand documents`);
  }
  return problems;
}

function lookup(tree, ref) {
  const path = ref.slice(1, -1).split(".");
  let node = tree;
  for (const key of path) node = node?.[key];
  if (!isToken(node)) throw new Error(`Unresolved reference ${ref}`);
  return node;
}

function resolveValue(tree, value) {
  return isReference(value) ? resolveValue(tree, lookup(tree, value).$value) : value;
}

const GROUP_CSS_NAMES = { fontFamily: "font", fontWeight: "font-weight", typography: "type" };

function kebab(text) {
  return text.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** One naming rule for both definitions and references: ["fontFamily","brand"] → --3asb-font-brand. */
export function cssName(path) {
  const [group, ...rest] = path;
  return [PREFIX, GROUP_CSS_NAMES[group] ?? kebab(group), ...rest.map(kebab)].join("-");
}

function cssRef(ref) {
  return `var(${cssName(ref.slice(1, -1).split("."))})`;
}

function cssValue(value) {
  return isReference(value) ? cssRef(value) : value;
}

const BANNER = [
  "GENERATED by tooling/build-tokens.mjs from packages/tokens/tokens.json. Do not edit.",
  "DRAFT brand values from docs/brand/identity/*.md (draft v0.1, for owner approval).",
  "Not approved. Change values only in tokens.json, after the brand documents change.",
];

export function buildCss(tree) {
  const root = [`  ${PREFIX}-tokens-status: "draft";`];
  const arabic = [];
  const dark = [];

  for (const [path, token] of listTokens(tree)) {
    const [group, name, field] = path;
    if (group === "role") {
      root.push(`  ${cssName(path)}: ${cssRef(token.$value.light)};`);
      dark.push(`    ${cssName(path)}: ${cssRef(token.$value.dark)};`);
    } else if (group === "typography" && field === "lineHeightArabic") {
      arabic.push(`  ${cssName([group, name, "lineHeight"])}: ${token.$value};`);
    } else {
      root.push(`  ${cssName(path)}: ${cssValue(token.$value)};`);
      // typography.md: never letter-space Arabic.
      if (group === "typography" && field === "letterSpacing" && token.$value !== "0") {
        arabic.push(`  ${cssName(path)}: 0;`);
      }
    }
  }

  return [
    `/*\n${BANNER.map((l) => ` * ${l}`).join("\n")}\n */`,
    `:root {\n${root.join("\n")}\n}`,
    `/* Arabic: more line height, no letter-spacing (typography.md). */\n:root:lang(ar) {\n${arabic.join("\n")}\n}`,
    `/* Dark mode roles (colors.md, "Dark mode"). */\n@media (prefers-color-scheme: dark) {\n  :root {\n${dark.join("\n")}\n  }\n}`,
    "",
  ].join("\n\n");
}

function camel(text) {
  return text.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

export function buildTs(tree) {
  const out = {};
  for (const [path, token] of listTokens(tree)) {
    let node = out;
    const keys = path.map(camel);
    for (const key of keys.slice(0, -1)) node = node[key] ??= {};
    const last = keys[keys.length - 1];
    node[last] =
      typeof token.$value === "object"
        ? { light: resolveValue(tree, token.$value.light), dark: resolveValue(tree, token.$value.dark) }
        : resolveValue(tree, token.$value);
  }
  const lines = [`/*\n${BANNER.map((l) => ` * ${l}`).join("\n")}\n */`, "", `export const tokensStatus = "draft" as const;`, ""];
  for (const [key, value] of Object.entries(out)) {
    lines.push(`export const ${key} = ${JSON.stringify(value, null, 2)} as const;`, "");
  }
  return lines.join("\n");
}

export function loadTokens(file = TOKENS_FILE) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function main() {
  const check = process.argv.includes("--check");
  const tree = loadTokens();
  const problems = traceTokens(tree);
  if (problems.length > 0) {
    console.error("Token traceability FAILED:");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }

  const outputs = { "tokens.css": buildCss(tree), "tokens.ts": buildTs(tree) };
  if (check) {
    const stale = Object.entries(outputs).filter(([file, content]) => {
      try {
        return readFileSync(join(DIST_DIR, file), "utf8") !== content;
      } catch {
        return true;
      }
    });
    if (stale.length > 0) {
      console.error(`Token output is out of date: ${stale.map(([f]) => f).join(", ")}. Run: npm run tokens:build`);
      process.exitCode = 1;
      return;
    }
    console.log(`Tokens check passed: ${listTokens(tree).length} draft tokens, all traced to brand documents; dist is current.`);
    return;
  }

  mkdirSync(DIST_DIR, { recursive: true });
  for (const [file, content] of Object.entries(outputs)) writeFileSync(join(DIST_DIR, file), content);
  console.log(`Built ${Object.keys(outputs).join(", ")} from ${listTokens(tree).length} draft tokens.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

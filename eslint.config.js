// @ts-check
import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

const NODE_GLOBALS = {
  process: "readonly",
  console: "readonly",
  Buffer: "readonly",
  URL: "readonly",
};

export default defineConfig(
  {
    ignores: [
      "**/node_modules/**",
      // Vendored upstream skills (CLAUDE.md: never edited in place) and documentation.
      ".claude/**",
      "docs/**",
      // Vendored byte copies from Work Pulse (FD-04): verified by hash, never edited or linted.
      "packages/api/src/schema.d.ts",
      "packages/api/src/web-client.ts",
      // Build and test output.
      "apps/web/dist/**",
      "apps/web/test-results/**",
      "apps/web/playwright-report/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // React web app: hooks rules and accessibility lint (architecture §9.2).
    files: ["apps/web/**/*.tsx"],
    ...reactHooks.configs.flat["recommended-latest"],
  },
  {
    files: ["apps/web/**/*.tsx"],
    ...jsxA11y.flatConfigs.recommended,
  },
  {
    // Sharing boundary (FD-23): shared packages stay platform-neutral.
    files: ["packages/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["react", "react-dom", "react-dom/*", "react-native", "react-native/*"], message: "Shared packages must not depend on a UI platform (FD-23)." },
            { group: ["@3asb/web", "@3asb/web/*"], message: "Shared packages must not import the web app." },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.mjs", "eslint.config.js"],
    languageOptions: { globals: NODE_GLOBALS },
  },
  {
    // Money stays a decimal string end to end (architecture §5.4).
    files: ["packages/core/src/money.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "parseFloat", message: "Money stays a decimal string. Format it with Intl.NumberFormat string input." },
        { name: "Number", message: "Money stays a decimal string. Do not convert amounts to numbers." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Number", property: "parseFloat", message: "Money stays a decimal string." },
        { object: "Number", property: "parseInt", message: "Money stays a decimal string." },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "UnaryExpression[operator='+']", message: "Unary + converts to a float. Money stays a decimal string." },
      ],
    },
  },
);

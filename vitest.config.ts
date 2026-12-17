import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "shared",
          environment: "node",
          include: ["packages/**/*.test.ts", "tooling/**/*.test.mjs"],
        },
      },
      "apps/web/vitest.config.ts",
    ],
  },
});

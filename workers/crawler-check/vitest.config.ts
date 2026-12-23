import { defineConfig } from "vitest/config";

// Unit tests cover SSRF, robots, probe classification, and HTML/schema parsing.
// Full Worker integration tests need real KV namespace ids after REPLACE_WITH_KV_ID is filled.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});

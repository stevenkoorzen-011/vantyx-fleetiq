import { defineConfig } from "vitest/config";

// Unit tests cover pure logic only, so they skip the app's Vite plugins.
export default defineConfig({
  test: { include: ["src/**/*.test.js"], fileParallelism: false, environment: "node" },
});

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    root: "./",
    include: ["src/**/*.spec.ts", "test/**/*.spec.ts"],
    // The database tests share one database, so they run one file at a time.
    fileParallelism: false,
  },
});

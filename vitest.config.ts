import { defineConfig } from "vitest/config";
// tests/live reach the real upstreams; they run nightly (vitest.live.config.ts), not on every push
export default defineConfig({ test: { include: ["tests/**/*.test.ts"], exclude: ["tests/live/**", "node_modules/**"], environment: "node" } });

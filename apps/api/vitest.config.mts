import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// NestJS relies on TypeScript decorator metadata for dependency injection. Vite's default
// esbuild transform drops it, so tests are transformed with SWC (the setup recommended by the
// NestJS docs for Vitest).
export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: "es6" },
      jsc: {
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
        target: "es2022",
      },
    }),
  ],
  test: {
    include: ["src/**/*.test.ts"],
    // Seeded DB checks: pnpm test:integration (requires RUN_TOOL_INTEGRATION=1).
    exclude: ["src/**/*.integration.test.ts"],
    environment: "node",
    globals: false,
  },
});

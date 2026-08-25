import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vitest does not read tsconfig paths, so `@/...` imports reaching in from
  // src/ (the integration suite pulls in the real services) resolve here.
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/e2e/**"],
    coverage: { reporter: ["text", "html"], include: ["src/lib/**", "src/server/**"] },
  },
});

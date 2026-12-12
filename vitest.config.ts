import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    env: { TZ: "UTC" }, // testele nu depind de fusul orar al laptopului
  },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});

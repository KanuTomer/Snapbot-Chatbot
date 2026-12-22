import path from "path";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Conversation evals call the real answer pipeline (Gemini + Supabase reads),
// so they are kept out of `npm test` and CI. Run with `npm run eval:chat`.
export default defineConfig({
  test: {
    environment: "node",
    include: ["evals/**/*.eval.ts"],
    exclude: ["**/node_modules/**", "**/.git/**"],
    env: loadEnv("development", process.cwd(), ""),
    testTimeout: 10 * 60 * 1000,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});

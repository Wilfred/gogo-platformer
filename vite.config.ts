import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths, so the build can be hosted from any directory.
  base: "./",
  build: { chunkSizeWarningLimit: 6000 },
});

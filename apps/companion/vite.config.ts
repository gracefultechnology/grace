import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import vibelang from "vibelang-vite";
import { defineConfig } from "vite";

const CHUNK_RULES: readonly (readonly [string, readonly string[]])[] = [
  ["react", ["/node_modules/react/", "/node_modules/react-dom/", "/node_modules/scheduler/"]],
  ["effect", ["/node_modules/effect/"]],
  ["ui", ["/packages/ui/", "/node_modules/@radix-ui/", "/node_modules/lucide-react/"]],
];

function splitVendorChunk(moduleId: string): string | undefined {
  for (const [chunkName, patterns] of CHUNK_RULES) {
    if (patterns.some((segment) => moduleId.includes(segment))) return chunkName;
  }
  return undefined;
}

export default defineConfig({
  plugins: [vibelang(), react(), tailwindcss()],
  resolve: {
    dedupe: ["effect", "vibelang-runtime", "react", "react-dom"],
  },
  build: {
    rollupOptions: {
      output: { manualChunks: splitVendorChunk },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 4174,
    strictPort: true,
  },
});

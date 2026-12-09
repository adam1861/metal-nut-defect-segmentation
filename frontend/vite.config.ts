import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    extensions: [".js", ".jsx", ".ts", ".tsx", ".json"],
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  build: {
    target: "esnext",
    outDir: "build",
  },
  server: {
    port: 3000,
    proxy: {
      "/predict": "http://localhost:8000",
      "/health": "http://localhost:8000",
      "/examples": "http://localhost:8000",
    },
  },
});

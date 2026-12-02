import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Wie nginx auf dem Pi: /api/… geht ohne Präfix an die API (apps/api, Port 3060).
const proxy = {
  "/api": {
    target: "http://127.0.0.1:3060",
    rewrite: (path: string) => path.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    dedupe: ["react", "react-dom", "react-router-dom"],
  },
  build: {
    chunkSizeWarningLimit: 2500,
  },
  server: { port: 5293, strictPort: true, host: true, proxy },
  preview: { port: 4293, strictPort: true, proxy },
});

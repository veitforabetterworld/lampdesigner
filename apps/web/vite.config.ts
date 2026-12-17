import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { veitThemeBoot } from "@veit/react-theme/vite";
import { veitLinkPreview } from "@veit/link-preview/vite";
import { defineConfig } from "vite";
import { buildLinkPreviewManifest, LINK_PREVIEW_ORIGIN } from "./src/i18n/linkPreview";

// Linkvorschau beim Teilen: link-preview.json im Build und die Vorschau der Galerie in index.html; die API setzt die
// Tags je URL ein (apps/api/src/linkPreview.ts). Origin wie PUBLIC_URL auf dem Pi.
const linkPreviewManifest = buildLinkPreviewManifest(process.env.PUBLIC_URL || LINK_PREVIEW_ORIGIN);

// Wie nginx auf dem Pi: /api/… geht ohne Präfix an die API (apps/api, Port 3060).
const proxy = {
  "/api": {
    target: "http://127.0.0.1:3060",
    rewrite: (path: string) => path.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    veitLinkPreview({ manifest: linkPreviewManifest }),
    // Hell/Dunkel vor React setzen (Boot-Skript aus @veit/react-theme), theme-color wie src/brand.css; der alte Key
    // des eigenen Theme-Codes wird einmal übernommen.
    veitThemeBoot({ themeColors: { light: "#fbf8f3", dark: "#16121c" }, legacyStorageKeys: ["lampdesigner-theme"] }),
  ],
  resolve: {
    dedupe: ["react", "react-dom", "react-router-dom"],
  },
  build: {
    // three.js allein ist gut 500 kB; das ist erwartet und liegt im eigenen Chunk der 3D-Ansicht.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      treeshake: {
        // Die Framework-Pakete haben kein "sideEffects" in der package.json; ihre Module tun beim Laden aber nichts
        // (nur Komponenten, Hooks, Texte). Ohne diese Regel zieht schon api.ts über die Barrels von react-auth und
        // react-account den ganzen Konto-, Dialog- und Einstellungscode in die Startseite.
        moduleSideEffects: [{ test: /[\\/]veit-framework[\\/]packages[\\/][^\\/]+[\\/](src|dist)[\\/].+\.(tsx?|js)$/, sideEffects: false }],
      },
      output: {
        // Vite 8 baut mit Rolldown: codeSplitting statt manualChunks. Bibliotheken liegen in eigenen Chunks, die sich
        // nur mit einem Update der Bibliothek ändern und damit über App-Releases hinweg im Cache bleiben.
        codeSplitting: {
          groups: [
            // React und der Router genau einmal (check-react-singleton prüft den Router-Kontext).
            { name: "react", test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)[\\/]/, priority: 30 },
            // three.js nur für die 3D-Ansicht (Lampen-Detail, Editor); die Galerie kommt ohne aus.
            { name: "three", test: /[\\/]node_modules[\\/]three[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  server: { port: 5293, strictPort: true, host: true, proxy },
  preview: { port: 4293, strictPort: true, proxy },
});

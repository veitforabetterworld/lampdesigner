import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { applyTheme, readThemeChoice, resolveTheme } from "./theme";
import "./tailwind.css";

// Theme vor dem ersten Rendern setzen, damit nichts aufblitzt (kein Inline-Skript wegen der CSP).
applyTheme(resolveTheme(readThemeChoice()));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

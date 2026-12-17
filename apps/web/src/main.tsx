import "./styles/global.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, createApp } from "./App";
import { applyDocumentLocale, initialLocale, storedLocale } from "./i18n/documentLocale";

// Direction and language are set before React renders anything (architecture §7).
const stored = storedLocale();
const locale = stored ?? initialLocale();
applyDocumentLocale(locale);

const container = document.getElementById("root");
if (!container) throw new Error("index.html is missing #root");

createRoot(container).render(
  <StrictMode>
    <App app={createApp()} initialLocale={locale} initialIsChoice={stored !== null} />
  </StrictMode>,
);

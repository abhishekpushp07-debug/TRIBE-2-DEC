import React from "react";
import ReactDOM from "react-dom/client";

import "@/generated/tokens.css";
import "@/index.css";
import App from "@/App";
import { palette } from "@/generated/tokens.js";
import { language } from "@/i18n";

// Language from the browser, theme from the OS (the same switches as Expo). theme-color follows each scheme.
document.documentElement.lang = language;
for (const scheme of ["light", "dark"]) {
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.media = `(prefers-color-scheme: ${scheme})`;
  meta.content = palette[scheme].ground;
  document.head.appendChild(meta);
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

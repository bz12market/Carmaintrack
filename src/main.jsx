import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import { applyTheme, DEFAULT_THEME } from "./lib/theme.js";
import { useLanguage } from "./lib/i18n.js";

applyTheme(DEFAULT_THEME);

// Ao mudar de língua, toda a app volta a ser desenhada (sem perder o estado).
function Root() {
  const lang = useLanguage();
  return <App lang={lang} />;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

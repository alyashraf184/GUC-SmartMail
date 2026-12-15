import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "../../ui/App";
import { createExtensionEnv } from "../../ui/extensionEnv";
import "../../ui/panel.css";

const env = createExtensionEnv();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App env={env} />
  </React.StrictMode>
);

import React from "react";
import { createRoot } from "react-dom/client";
import { DOCK_MESSAGE, type DockMessage } from "../../dock/protocol";
import { OWA_ORIGIN } from "../../mail/owaProtocol";
import { App } from "../../ui/App";
import { createExtensionEnv } from "../../ui/extensionEnv";
import "../../ui/panel.css";
import { applyTheme } from "../../ui/theme";

applyTheme();

const env = createExtensionEnv();

// Inside GUC mail the panel lives in the dock's iframe; its close button asks the dock to hide.
const docked = new URLSearchParams(location.search).has("dock") && window.parent !== window;
const close = docked ? () => window.parent.postMessage({ type: DOCK_MESSAGE, command: "close" } satisfies DockMessage, OWA_ORIGIN) : undefined;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App env={env} onClose={close} />
  </React.StrictMode>
);

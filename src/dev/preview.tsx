import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../ui/App";
import "../ui/panel.css";
import { applyTheme } from "../ui/theme";
import { createPreviewEnv, type PreviewScenario } from "./previewEnv";

const preview = createPreviewEnv({ lastVisitHoursAgo: 10 });

const scenarios: Array<{ id: PreviewScenario; label: string }> = [
  { id: "connected", label: "Signed in" },
  { id: "signedOut", label: "Signed out" },
  { id: "missing", label: "No mail tab" },
  { id: "sessionExpired", label: "Session expires on scan" }
];

const barStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 10px",
  borderBottom: "1px dashed var(--line-strong)",
  background: "var(--surface)",
  color: "var(--muted)",
  fontSize: 13
};

/** Dev-only page: the real side panel UI, backed by sample mail instead of OWA. */
function Preview() {
  const [scenario, setScenario] = useState<PreviewScenario>("connected");

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", width: 400, maxWidth: "100%", margin: "0 auto", borderInline: "1px solid var(--line)" }}>
      <div style={barStyle}>
        <strong>Preview</strong>
        <select
          aria-label="Preview scenario"
          value={scenario}
          onChange={(event) => {
            const next = event.target.value as PreviewScenario;
            setScenario(next);
            preview.setScenario(next);
          }}
        >
          {scenarios.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <span>sample mail, nothing leaves this page</span>
      </div>
      <div style={{ flex: "1 1 auto", minHeight: 0 }}>
        <App env={preview.env} />
      </div>
    </div>
  );
}

applyTheme();

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Preview />
  </React.StrictMode>
);

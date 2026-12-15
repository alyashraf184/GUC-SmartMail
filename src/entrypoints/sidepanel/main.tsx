import React from "react";
import { createRoot } from "react-dom/client";

function SidePanel() {
  return (
    <main style={{ font: "14px Segoe UI, sans-serif", padding: 16 }}>
      <h1 style={{ fontSize: 18 }}>GUC SmartMail</h1>
      <p>Side panel scaffold.</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);

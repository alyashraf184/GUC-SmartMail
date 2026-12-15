import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "GUC SmartMail",
    description: "Triage, real deadlines and AI briefs for GUC webmail, in the browser side panel.",
    permissions: ["sidePanel", "storage", "scripting"],
    host_permissions: ["https://mail.guc.edu.eg/*"],
    optional_host_permissions: [
      "https://api.groq.com/*",
      "https://openrouter.ai/*",
      "https://generativelanguage.googleapis.com/*",
      "http://localhost:11434/*",
      "http://127.0.0.1:11434/*"
    ],
    action: {
      default_title: "Open GUC SmartMail"
    }
  },
  webExt: {
    disabled: true
  }
});

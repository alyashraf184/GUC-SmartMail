import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: ({ browser }) => ({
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
    },
    // Opera and Opera GX show extensions in their own sidebar through this key.
    ...(browser === "opera"
      ? {
          sidebar_action: {
            default_panel: "sidepanel.html",
            default_title: "GUC SmartMail",
            default_icon: "icon/32.png"
          }
        }
      : {})
  }),
  webExt: {
    disabled: true
  }
});

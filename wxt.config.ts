import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "GUC SmartMail",
    description: "Triage, real deadlines and AI briefs for GUC webmail, in a sidebar beside your mail.",
    permissions: ["storage", "scripting"],
    host_permissions: ["https://mail.guc.edu.eg/*"],
    optional_host_permissions: [
      "https://api.groq.com/*",
      "https://openrouter.ai/*",
      "https://generativelanguage.googleapis.com/*",
      "http://localhost:11434/*",
      "http://127.0.0.1:11434/*"
    ],
    action: {
      default_title: "Show or hide SmartMail"
    },
    commands: {
      _execute_action: { suggested_key: { default: "Alt+Shift+M" }, description: "Show or hide SmartMail" }
    },
    // The dock inside GUC mail loads the panel page in an iframe.
    web_accessible_resources: [{ resources: ["panel.html"], matches: ["https://mail.guc.edu.eg/*"] }]
  },
  webExt: {
    disabled: true
  }
});

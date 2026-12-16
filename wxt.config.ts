import { defineConfig } from "wxt";

/** One shortcut everywhere: Alt+Shift+M opens SmartMail. */
const SHORTCUT = { default: "Alt+Shift+M" };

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
    ...(browser === "opera"
      ? {
          // Opera and Opera GX show extensions in their own sidebar through this key. No script can
          // open that sidebar, so the toolbar button opens a popup (entrypoints/popup, Opera only)
          // that points to the sidebar icon and to the shortcut below.
          sidebar_action: {
            default_panel: "sidepanel.html",
            default_title: "GUC SmartMail",
            default_icon: "icon/32.png",
            default_panel_width: 400,
            minimum_panel_width: 340,
            maximum_panel_width: 640
          },
          commands: {
            _execute_sidebar_action: { suggested_key: SHORTCUT, description: "Open SmartMail in the sidebar" }
          }
        }
      : {
          // Chrome and Edge: the toolbar button and this shortcut both open the side panel.
          commands: {
            _execute_action: { suggested_key: SHORTCUT, description: "Open SmartMail in the side panel" }
          }
        })
  }),
  webExt: {
    disabled: true
  }
});

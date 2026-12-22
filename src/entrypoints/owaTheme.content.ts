import { defineContentScript } from "wxt/utils/define-content-script";
import { storage } from "wxt/utils/storage";
import { createPageTheme } from "../dock/pageTheme";
import { PAGE_THEME_KEY, type Theme } from "../themePreference";

/**
 * Light or dark for the GUC mail page, chosen with the pill in the SmartMail header.
 * Separate from the dock because it has to run before the page is first painted: otherwise every
 * reload would flash white.
 */
export default defineContentScript({
  matches: ["https://mail.guc.edu.eg/owa/*"],
  excludeMatches: ["https://mail.guc.edu.eg/owa/auth/*"],
  runAt: "document_start",
  async main(ctx) {
    const pageTheme = createPageTheme();
    const refresh = async () => pageTheme.set(await storage.getItem<Theme>(PAGE_THEME_KEY));

    // The pill was used, in this tab or another one.
    const unwatch = storage.watch<Theme>(PAGE_THEME_KEY, () => void refresh());
    ctx.onInvalidated(() => {
      pageTheme.remove();
      unwatch();
    });

    await refresh();
  }
});

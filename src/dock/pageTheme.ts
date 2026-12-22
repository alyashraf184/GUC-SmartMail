import { resolveTheme, systemThemeQuery, type Theme } from "../themePreference";
import { DOCK_TAB_ID } from "./layout";
import { watchTopBar, type TopBar } from "./topBar";

/**
 * Dark mode for the GUC mail page itself.
 *
 * One see-through layer covers the page and flips light and dark for everything behind it, then
 * pictures are flipped back. OWA's top bar is dark already, so the layer starts below it. Nothing here
 * depends on OWA's class names or runs on scroll, so it stays quick and survives Exchange updates. (The first version of SmartMail
 * recoloured elements one by one, which made mail slow; see REVAMP_PLAN.md.)
 */
const THEME_ATTR = "data-guc-smartmail-theme";
const STYLE_ID = "guc-smartmail-theme-style";
/** On <html> while a dark top bar shows, with its height in BAR_VAR. */
const BAR_ATTR = "data-guc-smartmail-bar";
const BAR_VAR = "--guc-smartmail-bar";
/** On pictures inside the bar (the profile photo), which isn't flipped and so needs no flipping back. */
const BAR_PICTURE_ATTR = "data-guc-smartmail-bar-picture";

const dark = `html[${THEME_ATTR}="dark"]`;

/** Pictures: flipped back so they look natural. Very vivid colours come back a little softer. */
const pictures = [
  // OWA draws its own icons as <img class="csimg"> over a transparent gif; those must flip with the text.
  'img:not(.csimg):not(.owaimg):not([src*="clear1x1" i])',
  "video",
  "canvas",
  "svg image",
  'input[type="image" i]',
  '[style*="background" i][style*="url(" i]',
  '[background]:not([background=""])'
].join(", ");

/** A picture used as a background, which can hold other pictures. */
const backdrops = '[style*="background" i][style*="url(" i], [background]:not([background=""])';

export const pageThemeCss = `
@media screen {
  /* Shows wherever the page paints nothing; white so it flips to the same dark as the rest. */
  ${dark} {
    background-color: #fff !important;
  }

  /* Keeps every OWA pop-up under the layer without moving anything. */
  ${dark} body {
    isolation: isolate !important;
  }

  /* White becomes the panel's slate (#0e1218) and black its ink: flip, restore the hues, tint. */
  ${dark}::after {
    content: "" !important;
    position: fixed !important;
    inset: var(${BAR_VAR}, 0px) 0 0 !important;
    z-index: 2147483645 !important;
    display: block !important;
    pointer-events: none !important;
    background: rgb(33 100 200 / 0.06) !important;
    -webkit-backdrop-filter: invert(0.95) hue-rotate(180deg) !important;
    backdrop-filter: invert(0.95) hue-rotate(180deg) !important;
  }

  /* The top bar keeps its own dark look; a thin veil turns its black into the panel's slate. */
  ${dark}[${BAR_ATTR}]::before {
    content: "" !important;
    position: fixed !important;
    inset: 0 0 auto !important;
    z-index: 2147483645 !important;
    display: block !important;
    height: var(${BAR_VAR}) !important;
    pointer-events: none !important;
    background: rgb(140 180 240 / 0.1) !important;
  }

  /* Beside the bar, where the page shows for a moment while the dock slides. */
  ${dark}[${BAR_ATTR}] body {
    background-image: linear-gradient(#000, #000) !important;
    background-repeat: no-repeat !important;
    background-size: 100% var(${BAR_VAR}) !important;
  }

  ${dark} body :is(${pictures}) {
    filter: invert(1) hue-rotate(180deg) !important;
  }

  /* Already flipped back together with the background they sit on. */
  ${dark} body :is(${backdrops}) :is(${pictures}) {
    filter: none !important;
  }

  ${dark} body :is(${pictures})[${BAR_PICTURE_ATTR}] {
    filter: none !important;
  }

  /* The reopen tab sits on a dark page now, so it needs an edge of its own. */
  ${dark} #${DOCK_TAB_ID} {
    background: #262e3a;
    box-shadow: 0 0 0 1px rgb(226 232 240 / 0.16), 0 8px 24px rgb(0 0 0 / 0.45);
  }

  ${dark} #${DOCK_TAB_ID}:hover {
    background: #323c4b;
  }
}
`;

/** Paints the current page light or dark, following the system until the user has chosen. */
export function createPageTheme() {
  const html = document.documentElement;
  const media = systemThemeQuery();
  let choice: Theme | null = null;
  let stopWatchingBar: (() => void) | null = null;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = pageThemeCss;
  html.append(style);

  const showBar = (bar: TopBar | null) => {
    if (bar) {
      html.style.setProperty(BAR_VAR, `${bar.height}px`);
    } else {
      html.style.removeProperty(BAR_VAR);
    }
    html.toggleAttribute(BAR_ATTR, bar !== null);
    const inBar = new Set(bar ? [...bar.element.querySelectorAll(pictures)].filter((picture) => picture.getBoundingClientRect().bottom <= bar.height + 2) : []);
    document.querySelectorAll(`[${BAR_PICTURE_ATTR}]`).forEach((picture) => inBar.has(picture) || picture.removeAttribute(BAR_PICTURE_ATTR));
    inBar.forEach((picture) => picture.setAttribute(BAR_PICTURE_ATTR, ""));
  };

  const apply = () => {
    const theme = resolveTheme(choice);
    html.setAttribute(THEME_ATTR, theme);
    if (theme === "dark") {
      stopWatchingBar ??= watchTopBar(showBar);
    } else {
      stopWatchingBar?.();
      stopWatchingBar = null;
      showBar(null);
    }
  };
  media?.addEventListener("change", apply);

  return {
    set(next: Theme | null) {
      choice = next;
      apply();
    },
    remove() {
      media?.removeEventListener("change", apply);
      stopWatchingBar?.();
      style.remove();
      // After an extension update the new copy may already be running; leave its state alone.
      if (!document.getElementById(STYLE_ID)) {
        html.removeAttribute(THEME_ATTR);
        showBar(null);
      }
    }
  };
}

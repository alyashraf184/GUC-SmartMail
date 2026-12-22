/**
 * Finds OWA's top bar. The bar is already dark (black, or a school's brand colour) while the rest of
 * the page is light, so dark mode has to leave it out instead of flipping it to white.
 *
 * It is found by what it looks like, a thin dark strip across the top, not by OWA's class names.
 */
const MAX_HEIGHT = 90;
/** Where to look, as fractions of the page's width. Two of the three must agree. */
const SAMPLES = [0.3, 0.5, 0.7];
/** How long to wait for OWA to draw the bar. Message pop-out windows never have one. */
const SEARCH_MS = 60_000;

export type TopBar = { height: number; element: Element };

/** Reads a computed colour such as "rgb(0, 114, 198)"; null when it can't. */
export function parseRgb(color: string) {
  const parts = /^rgba?\(([^)]+)\)$/.exec(color)?.[1]?.split(/[\s,/]+/).filter(Boolean).map(Number);
  if (!parts || parts.length < 3 || parts.some(Number.isNaN)) {
    return null;
  }
  const [r, g, b, alpha = 1] = parts as [number, number, number, number?];
  return { r, g, b, alpha };
}

export function isDarkColor({ r, g, b }: { r: number; g: number; b: number }) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** The dark strip painted at this spot, or null when something else is there. */
function stripAt(x: number): TopBar | null {
  for (const element of document.elementsFromPoint(x, 4)) {
    const color = parseRgb(getComputedStyle(element).backgroundColor);
    if (!color || color.alpha < 0.9) {
      continue;
    }
    const { top, bottom, height } = element.getBoundingClientRect();
    return isDarkColor(color) && Math.abs(top) <= 2 && height >= 20 && height <= MAX_HEIGHT ? { height: bottom, element } : null;
  }
  return null;
}

export function findTopBar(): TopBar | null {
  const width = document.body?.firstElementChild ? pageWidth() : 0;
  const found = SAMPLES.map((at) => stripAt(width * at)).filter((strip) => strip !== null);
  const strip = found.find((one) => found.filter((other) => Math.abs(other.height - one.height) <= 2).length >= 2);
  if (!strip) {
    return null;
  }
  // The widest wrapper of the same height holds the whole bar, whichever part was painted.
  let element = strip.element;
  while (element.parentElement && element.parentElement !== document.body && element.parentElement.getBoundingClientRect().height <= strip.height + 2) {
    element = element.parentElement;
  }
  return { height: strip.height, element };
}

/** The page without the room the dock takes. */
function pageWidth() {
  return document.body.clientWidth - (Number.parseFloat(getComputedStyle(document.body).paddingRight) || 0);
}

/** Reports the bar when it appears, changes or gets covered. Never runs on scroll. Returns a stop function. */
export function watchTopBar(onChange: (bar: TopBar | null) => void) {
  let frame = 0;
  let current: TopBar | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const check = () => {
    frame = 0;
    const bar = findTopBar();
    if (bar) {
      searching.disconnect();
    } else if (current && !current.element.isConnected) {
      // OWA threw its bar away: wait for the next one.
      search();
    }
    if (bar?.element !== current?.element) {
      sizes.disconnect();
      insides.disconnect();
      if (bar) {
        sizes.observe(bar.element);
        insides.observe(bar.element, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "style"] });
      }
    }
    current = bar;
    onChange(bar);
  };
  const schedule = () => {
    frame ||= requestAnimationFrame(check);
  };

  // While OWA loads, look again whenever it draws something; stop once the bar is there.
  const searching = new MutationObserver(schedule);
  let giveUp: ReturnType<typeof setTimeout> | undefined;
  const search = () => {
    clearTimeout(giveUp);
    searching.observe(document.documentElement, { childList: true, subtree: true });
    giveUp = setTimeout(() => searching.disconnect(), SEARCH_MS);
  };

  // The bar itself: resized or removed, or its profile photo arrived.
  const sizes = new ResizeObserver(schedule);
  const insides = new MutationObserver(schedule);

  // A click or key press can open something over the bar, such as the attachment viewer.
  const later = () => {
    timers.forEach(clearTimeout);
    timers.clear();
    [150, 800].forEach((ms) => timers.add(setTimeout(schedule, ms)));
  };
  const events = ["click", "keyup", "resize"] as const;
  events.forEach((name) => window.addEventListener(name, later, true));
  search();
  schedule();

  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(giveUp);
    timers.forEach(clearTimeout);
    searching.disconnect();
    sizes.disconnect();
    insides.disconnect();
    events.forEach((name) => window.removeEventListener(name, later, true));
  };
}

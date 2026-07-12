const MAIL_ORIGIN = "https://mail.guc.edu.eg";

export function trustedParentOrigin(referrer: string, currentOrigin: string) {
  try {
    const origin = new URL(referrer).origin;
    return origin === MAIL_ORIGIN || origin === currentOrigin ? origin : null;
  } catch {
    return currentOrigin.startsWith("chrome-extension://") ? MAIL_ORIGIN : currentOrigin;
  }
}

export function isTrustedParentMessage(event: MessageEvent, parentWindow: Window, expectedOrigin: string | null) {
  return expectedOrigin !== null && event.source === parentWindow && event.origin === expectedOrigin;
}

export function clampScanLimit(value: unknown) {
  const numeric = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(numeric) ? Math.max(1, Math.min(100, Math.trunc(numeric))) : 25;
}

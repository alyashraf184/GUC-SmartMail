import { browser } from "wxt/browser";
import { OwaServiceError } from "./owaProtocol";

export type OwaRawResponse = {
  status: number;
  ok: boolean;
  /** OWA answered with its login flow instead of data. */
  loginRequired: boolean;
  /** Whether the X-OWA-CANARY cookie was present in the tab. */
  hasCanary: boolean;
  text: string;
};

/** Sends one service.svc action and returns the raw response. */
export type OwaTransport = (action: string, payloadJson: string) => Promise<OwaRawResponse>;

/**
 * Runs inside the OWA tab, where it makes the same same-origin request the OWA web app makes.
 * It is serialized by chrome.scripting, so it must not reference anything outside its own body.
 */
export async function owaFetchInPage(action: string, payloadJson: string): Promise<OwaRawResponse> {
  const match = /(?:^|;\s*)X-OWA-CANARY=([^;]*)/i.exec(document.cookie);
  const canary = match && match[1] ? decodeURIComponent(match[1]) : "";

  try {
    const response = await fetch("/owa/service.svc?action=" + encodeURIComponent(action), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Action: action,
        "Content-Type": "application/json; charset=utf-8",
        "X-OWA-CANARY": canary,
        "X-Requested-With": "XMLHttpRequest"
      },
      body: payloadJson
    });
    const text = await response.text();
    const loginRequired =
      response.status === 440 ||
      response.status === 401 ||
      (response.redirected && /\/auth\//i.test(response.url)) ||
      /logon\.aspx/i.test(text.slice(0, 4000));

    return { status: response.status, ok: response.ok, loginRequired, hasCanary: canary.length > 0, text };
  } catch (error) {
    return { status: 0, ok: false, loginRequired: false, hasCanary: canary.length > 0, text: String(error) };
  }
}

export function createTabTransport(tabId: number): OwaTransport {
  return async (action, payloadJson) => {
    let results;
    try {
      results = await browser.scripting.executeScript({
        target: { tabId },
        func: owaFetchInPage,
        args: [action, payloadJson]
      });
    } catch (error) {
      throw new OwaServiceError(
        `Could not reach the GUC mail tab (${error instanceof Error ? error.message : "unknown error"})`,
        "TabUnavailable"
      );
    }

    const result = results[0]?.result as OwaRawResponse | undefined;
    if (!result) {
      throw new OwaServiceError("The GUC mail tab did not answer", "TabUnavailable");
    }
    return result;
  };
}

/** Calls an action and returns parsed JSON, translating transport failures into typed errors. */
export async function callOwa(transport: OwaTransport, action: string, payload: unknown): Promise<unknown> {
  const raw = await transport(action, JSON.stringify(payload));

  if (raw.loginRequired) {
    throw new OwaServiceError("Your GUC mail session has expired. Sign in to OWA again, then retry.", "SessionExpired");
  }
  if (!raw.ok) {
    const hint = raw.hasCanary ? "" : " (no OWA security token found; reload the mail tab)";
    throw new OwaServiceError(`OWA returned HTTP ${raw.status}${hint}`, raw.status === 0 ? "NetworkError" : `Http${raw.status}`);
  }

  try {
    return JSON.parse(raw.text) as unknown;
  } catch {
    throw new OwaServiceError("OWA returned a response that is not JSON", "UnexpectedShape");
  }
}

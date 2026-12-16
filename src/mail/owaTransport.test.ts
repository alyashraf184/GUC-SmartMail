import { describe, expect, it } from "vitest";
import { callOwa, type OwaRawResponse, type OwaTransport } from "./owaTransport";

function transportReturning(response: Partial<OwaRawResponse>): OwaTransport {
  return async () => ({ status: 200, ok: true, loginRequired: false, hasCanary: true, text: "{}", ...response });
}

describe("callOwa", () => {
  it("sends the payload as JSON and parses the reply", async () => {
    let sent = "";
    const transport: OwaTransport = async (_action, payloadJson) => {
      sent = payloadJson;
      return { status: 200, ok: true, loginRequired: false, hasCanary: true, text: '{"ok":true}' };
    };

    await expect(callOwa(transport, "FindItem", { a: 1 })).resolves.toEqual({ ok: true });
    expect(sent).toBe('{"a":1}');
  });

  it("reports an expired OWA session", async () => {
    await expect(callOwa(transportReturning({ status: 440, ok: false, loginRequired: true }), "FindItem", {})).rejects.toMatchObject({
      code: "SessionExpired"
    });
  });

  it("explains a missing security token", async () => {
    await expect(callOwa(transportReturning({ status: 449, ok: false, hasCanary: false }), "FindItem", {})).rejects.toThrowError(
      "no OWA security token"
    );
  });

  it("rejects non-JSON replies", async () => {
    await expect(callOwa(transportReturning({ text: "<html>" }), "FindItem", {})).rejects.toMatchObject({ code: "UnexpectedShape" });
  });
});

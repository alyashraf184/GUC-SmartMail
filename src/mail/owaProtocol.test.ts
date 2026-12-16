import { describe, expect, it } from "vitest";
import findItemFixture from "./__fixtures__/findItem.json";
import getItemFixture from "./__fixtures__/getItem.json";
import {
  buildFindItemRequest,
  buildGetItemRequest,
  buildReadUrl,
  OwaServiceError,
  parseFindItemResponse,
  parseGetItemResponse,
  toMailMessage
} from "./owaProtocol";

describe("OWA request builders", () => {
  it("pages the inbox newest first and caps the page size", () => {
    const request = buildFindItemRequest({ offset: 50, limit: 500 });
    expect(request.Body.Paging).toMatchObject({ Offset: 50, MaxEntriesReturned: 100, BasePoint: "Beginning" });
    expect(request.Body.ParentFolderIds[0]?.Id).toBe("inbox");
    expect(request.Body.SortOrder[0]?.Order).toBe("Descending");
  });

  it("asks for the fields the Default shape leaves out", () => {
    const fields = (shape: { AdditionalProperties: Array<{ FieldURI: string }> }) => shape.AdditionalProperties.map((property) => property.FieldURI);
    const find = buildFindItemRequest({ offset: 0, limit: 10 }).Body.ItemShape;
    expect(find.BaseShape).toBe("IdOnly");
    expect(fields(find)).toEqual(expect.arrayContaining(["DateTimeReceived", "Preview", "Importance", "ItemClass", "Sender", "WebClientReadFormQueryString"]));
    expect(fields(buildGetItemRequest(["a"]).Body.ItemShape)).toContain("DateTimeReceived");
  });

  it("asks Exchange for plain-text bodies in one batch", () => {
    const request = buildGetItemRequest(["a", "b"]);
    expect(request.Body.ItemShape.BodyType).toBe("Text");
    expect(request.Body.ItemIds.map((item) => item.Id)).toEqual(["a", "b"]);
  });
});

describe("parseFindItemResponse", () => {
  it("returns valid items and skips malformed ones", () => {
    const page = parseFindItemResponse(findItemFixture);
    expect(page.items.map((item) => item.ItemId.Id)).toEqual(["AAMkAD-item-1", "AAMkAD-item-2", "AAMkAD-item-3"]);
    expect(page.totalInView).toBe(412);
    expect(page.includesLast).toBe(false);
  });

  it("raises Exchange errors with their code", () => {
    const failure = {
      Body: { ResponseMessages: { Items: [{ ResponseClass: "Error", ResponseCode: "ErrorAccessDenied", MessageText: "Access is denied." }] } }
    };
    expect(() => parseFindItemResponse(failure)).toThrowError(OwaServiceError);
    expect(() => parseFindItemResponse(failure)).toThrowError("Access is denied.");
  });

  it("rejects an unexpected payload such as a login page", () => {
    expect(() => parseFindItemResponse({ html: "<form>" })).toThrowError("unexpected response shape");
  });
});

describe("toMailMessage", () => {
  it("keeps the real received time, read state and sender", () => {
    const [item] = parseFindItemResponse(findItemFixture).items;
    const message = toMailMessage(item!);
    expect(message).toMatchObject({
      id: "AAMkAD-item-1",
      changeKey: "CQAAABYAAAA1",
      conversationId: "conv-1",
      subject: "CSEN 704 Quiz 2 postponed",
      sender: "Dr. Nadia Farouk",
      senderAddress: "nadia.farouk@guc.edu.eg",
      receivedAt: "2026-12-14T06:10:00.000Z",
      isRead: false,
      hasAttachments: true,
      importance: "High",
      isMeeting: false
    });
  });

  it("flags meeting requests and falls back to the sender address", () => {
    const [, meeting, newsletter] = parseFindItemResponse(findItemFixture).items;
    expect(toMailMessage(meeting!).isMeeting).toBe(true);
    const message = toMailMessage(newsletter!);
    expect(message.sender).toBe("events@guc.edu.eg");
    expect(message.subject).toBe("Campus newsletter");
  });

  it("uses the text body without quoted history and derives a preview", () => {
    const [first] = parseGetItemResponse(getItemFixture);
    const message = toMailMessage(first!);
    expect(message.body).toBe("Dear students,\n\nQuiz 2 is postponed to Sunday.\nPlease submit the revised lab report by Saturday 11:59 PM.");
    expect(message.preview).toBe("Dear students, Quiz 2 is postponed to Sunday. Please submit the revised lab report by Saturday 11:59 PM.");
  });
});

describe("forwarded mail", () => {
  it("keeps the forwarded message, which is usually the point of a forward", () => {
    const forward = parseGetItemResponse(getItemFixture).find((item) => item.ItemId.Id === "AAMkAD-item-4")!;
    const message = toMailMessage(forward);
    expect(message.body).toContain("Registration closes on 20/12/2026.");
    expect(message.webLink).toBe("https://mail.guc.edu.eg/owa/?ItemID=AAMkAD-item-4&exvsurl=1&viewmodel=ReadMessageItem");
  });
});

describe("parseGetItemResponse", () => {
  it("skips ids that failed individually", () => {
    expect(parseGetItemResponse(getItemFixture).map((item) => item.ItemId.Id)).toEqual(["AAMkAD-item-1", "AAMkAD-item-3", "AAMkAD-item-4"]);
  });
});

describe("buildReadUrl", () => {
  it("builds an OWA deep link from the item id", () => {
    expect(buildReadUrl({ ItemId: { Id: "A+B/C=" } })).toBe(
      "https://mail.guc.edu.eg/owa/?ItemID=A%2BB%2FC%3D&exvsurl=1&viewmodel=ReadMessageItem"
    );
  });

  it("ignores read links that point off GUC's OWA", () => {
    expect(buildReadUrl({ ItemId: { Id: "x" }, WebClientReadFormQueryString: "https://evil.example/owa/?ItemID=x" })).toBe(
      "https://mail.guc.edu.eg/owa/?ItemID=x&exvsurl=1&viewmodel=ReadMessageItem"
    );
  });

  it("prefers the server-provided read form query string", () => {
    expect(buildReadUrl({ ItemId: { Id: "x" }, WebClientReadFormQueryString: "?ItemID=x&exvsurl=1&viewmodel=ReadMessageItem" })).toBe(
      "https://mail.guc.edu.eg/owa/?ItemID=x&exvsurl=1&viewmodel=ReadMessageItem"
    );
  });
});

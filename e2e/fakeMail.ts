import type { HTTPRequest, Page } from "puppeteer-core";
import { createSampleMail } from "../src/dev/sampleMail";
import type { MailMessage } from "../src/types";

export const MAIL_URL = "https://mail.guc.edu.eg/owa/";
const CANARY = "test-canary";

/** Two made-up mailboxes. Exchange writes the mailbox into every email's id, which is how SmartMail tells people apart. */
export const students = { first: "ef013138-6fae-47d4-a06b-558f996abf88", second: "0b1c9a52-1111-47d4-a06b-558f996abf88" };

/**
 * Plays the part of GUC's mail server. The browser never sends these requests to the internet:
 * the test catches them on the way out and answers itself.
 */
export class FakeMail {
  student = students.first;
  mail: MailMessage[];
  /** Every request SmartMail made to the mail service, in order. */
  calls: string[] = [];

  constructor(mail = createSampleMail()) {
    this.mail = mail;
  }

  get listings() {
    return this.calls.filter((call) => call === "FindItem").length;
  }

  async signIn(page: Page) {
    await page.browser().setCookie({ name: "X-OWA-CANARY", value: CANARY, domain: "mail.guc.edu.eg", path: "/", secure: true });
  }

  answer(request: HTTPRequest) {
    const url = new URL(request.url());
    if (url.pathname !== "/owa/service.svc") {
      return html(`<title>Mail</title><body style="margin:0;font:14px Segoe UI"><div style="height:48px;background:#000;color:#fff">Mail</div><div role="main"><h2>Fake GUC mail</h2></div>`);
    }
    const action = url.searchParams.get("action") ?? "";
    this.calls.push(action);
    if (request.headers()["x-owa-canary"] !== CANARY) {
      return { status: 403, body: "bad canary" };
    }
    const { Body } = JSON.parse(request.postData() ?? "{}");
    if (action === "FindItem") {
      const { Offset, MaxEntriesReturned } = Body.Paging;
      const page = this.mail.slice(Offset, Offset + MaxEntriesReturned);
      const end = Offset + page.length;
      return reply([{ ...ok, RootFolder: { Items: page.map((mail) => this.toItem(mail, false)), IndexedPagingOffset: end, TotalItemsInView: this.mail.length, IncludesLastItemInRange: end >= this.mail.length } }]);
    }
    return reply(
      Body.ItemIds.map(({ Id }: { Id: string }) => {
        const found = this.mail.find((mail) => this.exchangeId(mail) === Id);
        return found ? { ...ok, Items: [this.toItem(found, true)] } : { ResponseClass: "Error", ResponseCode: "ErrorItemNotFound" };
      })
    );
  }

  private exchangeId({ id }: MailMessage) {
    return Buffer.from([0, 3, 36, 0, ...Buffer.from(this.student), 0, 70, 0, 0, 0, 0, 0, ...Buffer.from(id)]).toString("base64");
  }

  private toItem(mail: MailMessage, withBody: boolean) {
    return {
      ItemId: { Id: this.exchangeId(mail), ChangeKey: `ck-${mail.id}` },
      ItemClass: "IPM.Note",
      Subject: mail.subject,
      Importance: mail.importance ?? "Normal",
      DateTimeReceived: mail.receivedAt,
      IsDraft: false,
      HasAttachments: mail.hasAttachments === true,
      IsRead: mail.isRead ?? true,
      ConversationId: { Id: mail.conversationId ?? `conv-${mail.id}` },
      Preview: mail.preview,
      From: { Mailbox: { Name: mail.sender, EmailAddress: mail.senderAddress } },
      ...(withBody ? { Body: { BodyType: "Text", Value: mail.body } } : {})
    };
  }
}

const ok = { ResponseClass: "Success", ResponseCode: "NoError" };
const html = (body: string) => ({ status: 200, contentType: "text/html", body: `<!doctype html>${body}` });
const reply = (items: unknown[]) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ Body: { ResponseMessages: { Items: items } } }) });

/** A plain email, for tests that need a full inbox or one special message. */
export function testMail(id: string, subject: string, body: string, { hoursAgo = 1, ...extra }: Partial<MailMessage> & { hoursAgo?: number } = {}): MailMessage {
  return { id, subject, body, preview: body.slice(0, 100), sender: "Dr. Mona Hamdy", senderAddress: "mona.hamdy@example.guc.edu.eg", receivedAt: new Date(Date.now() - hoursAgo * 36e5).toISOString(), isRead: false, ...extra };
}

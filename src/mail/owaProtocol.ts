import { z } from "zod";
import type { MailImportance, MailMessage } from "../types";
import { stripQuotedReply } from "./quotedText";

/**
 * Builders and parsers for OWA's internal JSON service (`/owa/service.svc?action=...`).
 *
 * The service is the JSON form of Exchange Web Services that the OWA web app itself uses.
 * Everything here is pure so it can be unit tested against saved responses.
 */

export const OWA_ORIGIN = "https://mail.guc.edu.eg";

/** Exchange caps a single FindItem page; keep requests modest to avoid throttling. */
export const FIND_PAGE_SIZE = 100;
/** Bodies per GetItem request. */
export const GET_ITEM_BATCH_SIZE = 20;

const requestHeader = {
  __type: "JsonRequestHeaders:#Exchange",
  RequestServerVersion: "Exchange2013"
} as const;

/**
 * Item fields SmartMail reads. Checked against GUC's server (Exchange 15.1): the "Default"
 * shape leaves out DateTimeReceived, Preview, Importance, ItemClass, Sender, ConversationId
 * and WebClientReadFormQueryString, so they are requested explicitly.
 */
export const ITEM_FIELDS = [
  "Subject",
  "From",
  "Sender",
  "DateTimeReceived",
  "DateTimeSent",
  "IsRead",
  "IsDraft",
  "HasAttachments",
  "Importance",
  "ItemClass",
  "Preview",
  "ConversationId",
  "WebClientReadFormQueryString"
] as const;

const additionalProperties = ITEM_FIELDS.map((field) => ({ __type: "PropertyUri:#Exchange", FieldURI: field }));

export type FindItemOptions = {
  folder?: "inbox";
  offset: number;
  limit: number;
};

export function buildFindItemRequest({ folder = "inbox", offset, limit }: FindItemOptions) {
  return {
    __type: "FindItemJsonRequest:#Exchange",
    Header: requestHeader,
    Body: {
      __type: "FindItemRequest:#Exchange",
      ItemShape: { __type: "ItemResponseShape:#Exchange", BaseShape: "IdOnly", AdditionalProperties: additionalProperties },
      ParentFolderIds: [{ __type: "DistinguishedFolderId:#Exchange", Id: folder }],
      Traversal: "Shallow",
      Paging: {
        __type: "IndexedPageView:#Exchange",
        BasePoint: "Beginning",
        Offset: offset,
        MaxEntriesReturned: Math.max(1, Math.min(FIND_PAGE_SIZE, limit))
      },
      SortOrder: [
        {
          __type: "SortResults:#Exchange",
          Order: "Descending",
          Path: { __type: "PropertyUri:#Exchange", FieldURI: "DateTimeReceived" }
        }
      ]
    }
  };
}

export function buildGetItemRequest(ids: string[]) {
  return {
    __type: "GetItemJsonRequest:#Exchange",
    Header: requestHeader,
    Body: {
      __type: "GetItemRequest:#Exchange",
      ItemShape: { __type: "ItemResponseShape:#Exchange", BaseShape: "Default", BodyType: "Text", AdditionalProperties: additionalProperties },
      ItemIds: ids.map((id) => ({ __type: "ItemId:#Exchange", Id: id }))
    }
  };
}

const mailboxSchema = z.object({
  Name: z.string().optional(),
  EmailAddress: z.string().optional()
});

const bodySchema = z.object({
  BodyType: z.string().optional(),
  Value: z.string().optional()
});

const itemSchema = z.object({
  ItemId: z.object({ Id: z.string(), ChangeKey: z.string().optional() }),
  ItemClass: z.string().optional(),
  Subject: z.string().optional(),
  From: z.object({ Mailbox: mailboxSchema.optional() }).optional(),
  Sender: z.object({ Mailbox: mailboxSchema.optional() }).optional(),
  DateTimeReceived: z.string().optional(),
  DateTimeSent: z.string().optional(),
  IsRead: z.boolean().optional(),
  IsDraft: z.boolean().optional(),
  HasAttachments: z.boolean().optional(),
  Importance: z.string().optional(),
  Preview: z.string().optional(),
  ConversationId: z.object({ Id: z.string() }).optional(),
  Body: bodySchema.optional(),
  WebClientReadFormQueryString: z.string().optional()
});

export type OwaItem = z.infer<typeof itemSchema>;

const responseMessageSchema = z.object({
  ResponseClass: z.string().optional(),
  ResponseCode: z.string().optional(),
  MessageText: z.string().optional(),
  RootFolder: z
    .object({
      Items: z.array(z.unknown()).optional(),
      TotalItemsInView: z.number().optional(),
      IncludesLastItemInRange: z.boolean().optional(),
      IndexedPagingOffset: z.number().optional()
    })
    .optional(),
  Items: z.array(z.unknown()).optional()
});

const envelopeSchema = z.object({
  Body: z.object({
    ResponseMessages: z.object({
      Items: z.array(responseMessageSchema)
    })
  })
});

export class OwaServiceError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
    this.name = "OwaServiceError";
  }
}

export type FindItemPage = {
  items: OwaItem[];
  /** Items the server returned, including any that failed validation. */
  rawCount: number;
  /** Offset for the next page, when the server reports it. */
  nextOffset?: number;
  totalInView?: number;
  includesLast: boolean;
};

export function parseFindItemResponse(json: unknown): FindItemPage {
  const [message] = parseEnvelope(json);
  if (!message) {
    throw new OwaServiceError("FindItem returned no response message", "EmptyResponse");
  }
  assertSuccess(message);
  const rawItems = message.RootFolder?.Items ?? [];
  const items = rawItems.map(parseItem).filter((item): item is OwaItem => item !== null);
  return {
    items,
    rawCount: rawItems.length,
    nextOffset: message.RootFolder?.IndexedPagingOffset,
    totalInView: message.RootFolder?.TotalItemsInView,
    includesLast: message.RootFolder?.IncludesLastItemInRange ?? rawItems.length === 0
  };
}

/** Returns the items that came back; ids that failed individually are skipped. */
export function parseGetItemResponse(json: unknown): OwaItem[] {
  return parseEnvelope(json).flatMap((message) => {
    if (message.ResponseClass && message.ResponseClass !== "Success") {
      return [];
    }
    return (message.Items ?? []).map(parseItem).filter((item): item is OwaItem => item !== null);
  });
}

function parseEnvelope(json: unknown) {
  const parsed = envelopeSchema.safeParse(json);
  if (!parsed.success) {
    throw new OwaServiceError("OWA returned an unexpected response shape", "UnexpectedShape");
  }
  return parsed.data.Body.ResponseMessages.Items;
}

function assertSuccess(message: z.infer<typeof responseMessageSchema>) {
  if (message.ResponseClass && message.ResponseClass !== "Success") {
    throw new OwaServiceError(message.MessageText || `OWA request failed (${message.ResponseCode ?? "unknown"})`, message.ResponseCode ?? "Error");
  }
}

function parseItem(value: unknown): OwaItem | null {
  const parsed = itemSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function toMailMessage(item: OwaItem, origin = OWA_ORIGIN): MailMessage {
  const mailbox = item.From?.Mailbox ?? item.Sender?.Mailbox;
  const subject = cleanWhitespace(item.Subject ?? "");
  const isForward = /^(?:fwd?|fw)\s*:/i.test(subject);
  const body = item.Body?.Value ? normalizeBodyText(item.Body.Value, !isForward) : undefined;
  const preview = cleanWhitespace(item.Preview ?? "") || (body ? cleanWhitespace(body).slice(0, 240) : "");

  return {
    id: item.ItemId.Id,
    changeKey: item.ItemId.ChangeKey,
    conversationId: item.ConversationId?.Id,
    subject: subject || "(no subject)",
    sender: cleanWhitespace(mailbox?.Name ?? "") || mailbox?.EmailAddress || "Unknown sender",
    senderAddress: mailbox?.EmailAddress,
    receivedAt: toIsoDate(item.DateTimeReceived ?? item.DateTimeSent),
    preview,
    body,
    isRead: item.IsRead ?? true,
    hasAttachments: item.HasAttachments ?? false,
    importance: toImportance(item.Importance),
    isMeeting: /^IPM\.Schedule\.Meeting/i.test(item.ItemClass ?? ""),
    webLink: buildReadUrl(item, origin)
  };
}

export function isDraftItem(item: OwaItem) {
  return item.IsDraft === true;
}

/** A deep link that opens the message in OWA (standalone read view). */
export function buildReadUrl(item: Pick<OwaItem, "ItemId" | "WebClientReadFormQueryString">, origin = OWA_ORIGIN) {
  const queryString = item.WebClientReadFormQueryString;
  if (queryString) {
    if (/^https?:/i.test(queryString)) {
      if (queryString.startsWith(`${origin}/`)) {
        return queryString;
      }
    } else {
      return `${origin}/owa/${queryString.replace(/^\/?(owa\/)?/i, "")}`;
    }
  }
  return `${origin}/owa/?ItemID=${encodeURIComponent(item.ItemId.Id)}&exvsurl=1&viewmodel=ReadMessageItem`;
}

function normalizeBodyText(value: string, stripQuotes: boolean) {
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[​‌‍﻿]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return stripQuotes ? stripQuotedReply(text) : text;
}

function cleanWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function toIsoDate(value: string | undefined) {
  const time = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time) ? new Date(0).toISOString() : new Date(time).toISOString();
}

function toImportance(value: string | undefined): MailImportance {
  return value === "High" || value === "Low" ? value : "Normal";
}

import type { MailMessage } from "../types";
import type { BodyOptions, ListOptions, MailSource } from "./mailSource";
import {
  buildFindItemRequest,
  buildGetItemRequest,
  GET_ITEM_BATCH_SIZE,
  isDraftItem,
  OWA_ORIGIN,
  parseFindItemResponse,
  parseGetItemResponse,
  toMailMessage
} from "./owaProtocol";
import { callOwa, type OwaTransport } from "./owaTransport";

/** Hard ceiling so a typo can't page through an entire mailbox. */
export const MAX_LIST_LIMIT = 1000;

export class OwaMailSource implements MailSource {
  constructor(
    private readonly transport: OwaTransport,
    private readonly origin = OWA_ORIGIN
  ) {}

  async listRecent({ limit, signal }: ListOptions): Promise<MailMessage[]> {
    const target = Math.max(1, Math.min(MAX_LIST_LIMIT, Math.trunc(limit)));
    const byId = new Map<string, MailMessage>();
    let offset = 0;

    while (byId.size < target) {
      signal?.throwIfAborted();
      const json = await callOwa(this.transport, "FindItem", buildFindItemRequest({ offset, limit: target - byId.size }));
      const page = parseFindItemResponse(json);

      for (const item of page.items) {
        if (!isDraftItem(item) && !byId.has(item.ItemId.Id)) {
          byId.set(item.ItemId.Id, toMailMessage(item, this.origin));
        }
      }

      const nextOffset = page.nextOffset && page.nextOffset > offset ? page.nextOffset : offset + page.rawCount;
      if (page.includesLast || page.rawCount === 0 || nextOffset <= offset) {
        break;
      }
      offset = nextOffset;
    }

    return sortNewestFirst([...byId.values()]).slice(0, target);
  }

  async getBodies(ids: string[], { signal, onBatch }: BodyOptions = {}): Promise<Map<string, MailMessage>> {
    const unique = [...new Set(ids)];
    const result = new Map<string, MailMessage>();
    let done = 0;

    for (let start = 0; start < unique.length; start += GET_ITEM_BATCH_SIZE) {
      signal?.throwIfAborted();
      const batch = unique.slice(start, start + GET_ITEM_BATCH_SIZE);
      const json = await callOwa(this.transport, "GetItem", buildGetItemRequest(batch));
      for (const item of parseGetItemResponse(json)) {
        result.set(item.ItemId.Id, toMailMessage(item, this.origin));
      }
      done += batch.length;
      onBatch?.(done, unique.length);
    }

    return result;
  }
}

function sortNewestFirst(messages: MailMessage[]) {
  return messages.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
}

import type { MailMessage } from "../types";
import type { MailCache } from "../store/mailCache";
import type { MailSource } from "./mailSource";

export type SyncProgress =
  | { phase: "listing" }
  | { phase: "bodies"; done: number; total: number }
  | { phase: "done"; fetched: number; fromCache: number };

export type SyncOptions = {
  limit: number;
  signal?: AbortSignal;
  onProgress?: (progress: SyncProgress) => void;
  /** Runs once the newest mail is listed, before any saved mail is used. */
  onListed?: (headers: MailMessage[]) => Promise<void>;
};

/**
 * Lists the newest `limit` messages and fills in bodies, fetching only the ones the cache
 * has never seen. Header fields that can change (read state, change key) always come
 * from the fresh listing.
 */
export async function syncRecentMail(source: MailSource, cache: MailCache, { limit, signal, onProgress, onListed }: SyncOptions): Promise<MailMessage[]> {
  onProgress?.({ phase: "listing" });
  const headers = await source.listRecent({ limit, signal });
  await onListed?.(headers);
  signal?.throwIfAborted();
  const cached = await cache.getMany(headers.map((header) => header.id));
  const missing = headers.filter((header) => cached.get(header.id)?.body === undefined).map((header) => header.id);

  let fetched = new Map<string, MailMessage>();
  if (missing.length > 0) {
    onProgress?.({ phase: "bodies", done: 0, total: missing.length });
    fetched = await source.getBodies(missing, {
      signal,
      onBatch: (done, total) => onProgress?.({ phase: "bodies", done, total })
    });
  }

  const merged = headers.map((header) => {
    const full = fetched.get(header.id) ?? cached.get(header.id);
    if (!full) {
      return header;
    }
    const fresh = Object.fromEntries(Object.entries(header).filter(([, value]) => value !== undefined)) as typeof header;
    return { ...full, ...fresh, body: full.body, preview: header.preview || full.preview };
  });

  await cache.putMany(merged.filter((message) => message.body !== undefined));
  if (headers.length > 0) {
    // Fewer than asked for means the whole inbox was listed, so anything else saved is gone from it.
    const oldest = headers.length < limit ? "" : headers.reduce((first, { receivedAt }) => (receivedAt < first ? receivedAt : first), headers[0]!.receivedAt);
    await cache.prune({ listed: headers.map((header) => header.id), since: oldest });
  }
  onProgress?.({ phase: "done", fetched: fetched.size, fromCache: headers.length - missing.length });
  return merged;
}

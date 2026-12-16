/**
 * Removes quoted reply/forward history from a plain-text email body so summaries and
 * deadline extraction only see what this message actually says.
 */
const quoteMarkers: RegExp[] = [
  /^-{2,}\s*Original Message\s*-{2,}\s*$/im,
  /^_{10,}\s*$/m,
  /^From:\s.+\n(?:.*\n){0,3}?(?:Sent|Date):\s.+$/im,
  /^On .{6,120}wrote:\s*$/im
];

export function stripQuotedReply(text: string): string {
  let cut = text.length;
  for (const marker of quoteMarkers) {
    const match = marker.exec(text);
    if (match && match.index < cut) {
      cut = match.index;
    }
  }

  const kept = text.slice(0, cut).trim();
  // A forwarded mail with no comment of its own is all quote: keep the original then.
  return kept.length >= 20 ? kept : text.trim();
}

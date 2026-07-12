export function cleanMailText(value: string) {
  return value
    .replace(/\b(Collapse messages|Expanded Message Contents|Message Contents|Expanded|Show trimmed content)\b/gi, " ")
    .replace(/\breply all\b(?:\s*\|\s*)?/gi, " ")
    .replace(/\bdo not reply\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

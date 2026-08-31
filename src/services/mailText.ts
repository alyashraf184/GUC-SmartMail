export function cleanMailText(value: string) {
  return value
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/\b(Collapse messages|Expanded Message Contents|Message Contents|Expanded|Show trimmed content)\b/gi, " ")
    .replace(/\b(Reply all|Forward|Archive|Delete|More actions|Open in new window)\b\s*\|\s*/gi, " ")
    .replace(/\bdo not reply\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

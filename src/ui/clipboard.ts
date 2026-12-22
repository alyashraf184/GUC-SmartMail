/** Copies text; true when it worked. Inside GUC mail's page the modern way can be blocked, so the old one is the fallback. */
export async function copyText(text: string, field: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    field?.focus();
    field?.select();
    return field !== null && document.execCommand("copy");
  }
}

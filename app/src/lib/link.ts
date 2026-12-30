/** What somebody pasted or typed as an address, ready to be saved; null when it cannot lead to a page. */
export function webAddress(text: string): string | null {
  const address = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (/[\s@]/.test(text) || !URL.canParse(address)) return null;
  return /^[^.]+(\.[^.]+)+$/.test(new URL(address).hostname) ? address : null;
}

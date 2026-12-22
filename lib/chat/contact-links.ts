/**
 * wa.me link for a WhatsApp number. A bare 10-digit Indian mobile gets the
 * 91 country code; anything else keeps its own digits. Mirrored in
 * public/widget.js.
 */
export function whatsappHref(number: string): string {
  let digits = number.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10 && /^[6-9]/.test(digits)) digits = `91${digits}`;
  return `https://wa.me/${digits}`;
}

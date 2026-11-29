/** Keeps wa.me links well under the length browsers and WhatsApp accept. */
export const MAX_MESSAGE_LENGTH = 1000;

/**
 * Turns "+91 98765 43210", "098765-43210" or "9876543210" into the
 * international digits wa.me expects ("919876543210"). Returns null for
 * anything that is not a valid Indian mobile number.
 */
export function normalizeIndianMobile(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && /^91[6-9]/.test(digits)) return digits;
  return null;
}

export function clampMessage(text: string): string {
  const chars = Array.from(text.trim());
  return chars.length <= MAX_MESSAGE_LENGTH
    ? chars.join('')
    : `${chars.slice(0, MAX_MESSAGE_LENGTH - 1).join('')}…`;
}

/**
 * Builds a click-to-chat link. With a number it opens that chat; without one
 * WhatsApp lets the owner pick a contact, group or status.
 */
export function whatsappLink(text: string, mobile?: string): string {
  const to = mobile ? (normalizeIndianMobile(mobile) ?? '') : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(clampMessage(text))}`;
}

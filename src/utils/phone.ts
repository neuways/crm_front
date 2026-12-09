/**
 * Phone number validation and privacy masking utilities for client-side forms.
 * Synchronized with server/src/utils/normalization.ts.
 */

const INDIAN_10_DIGIT_REGEX = /^[6-9]\d{9}$/;
const INDIAN_WITH_ZERO_REGEX = /^0[6-9]\d{9}$/;
const INDIAN_WITH_91_REGEX = /^(?:\+91|91)[6-9]\d{9}$/;
const GENERAL_E164_REGEX = /^\+[1-9]\d{6,14}$/;

/**
 * Validates mobile phone number syntax against Indian and E.164 formats.
 */
export const isValidMobileNumber = (mobile: string): boolean => {
  if (!mobile || typeof mobile !== 'string') return false;

  const trimmed = mobile.trim();
  const digitsOnly = trimmed.replace(/\D/g, '');

  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return false;
  }

  // Indian numbers
  if (INDIAN_10_DIGIT_REGEX.test(digitsOnly)) return true;
  if (INDIAN_WITH_ZERO_REGEX.test(digitsOnly)) return true;
  if (INDIAN_WITH_91_REGEX.test(digitsOnly)) return true;
  if (trimmed.startsWith('+91') && INDIAN_10_DIGIT_REGEX.test(digitsOnly.slice(2))) return true;

  // International format with '+' prefix
  if (trimmed.startsWith('+')) {
    const internationalNormalized = `+${digitsOnly}`;
    return GENERAL_E164_REGEX.test(internationalNormalized);
  }

  return false;
};

/**
 * Masks customer phone number to protect privacy in the UI (e.g. "+91 98765•••••").
 */
export const maskPhoneNumber = (mobile: string): string => {
  if (!mobile) return '';
  const clean = mobile.trim();
  if (clean.length <= 4) return clean;
  const visiblePrefix = clean.slice(0, Math.max(3, clean.length - 4));
  return `${visiblePrefix}••••`;
};

export interface LeadContactLinks {
  isValid: boolean;
  e164: string | null;
  whatsappDigits: string | null;
  telHref: string | null;
  whatsappHref: string | null;
}

/**
 * Normalizes a lead's contact mobile number for device `tel:` dialing and official
 * `https://wa.me/` WhatsApp click-to-chat URLs without duplicating existing country codes.
 * Strips spaces, brackets, hyphens, and non-digit formatting characters.
 * Gracefully rejects masked (`•`), missing, or malformed phone strings.
 */
export const resolveLeadContactLinks = (
  ...candidates: Array<string | null | undefined>
): LeadContactLinks => {
  const invalidResult: LeadContactLinks = {
    isValid: false,
    e164: null,
    whatsappDigits: null,
    telHref: null,
    whatsappHref: null,
  };

  for (const rawCandidate of candidates) {
    if (!rawCandidate || typeof rawCandidate !== 'string') continue;
    const trimmed = rawCandidate.trim();
    if (!trimmed || /[•*]/.test(trimmed)) continue;

    // Strip spaces, hyphens, parentheses, dots while keeping any leading '+' or '00' indicator
    let digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 17) continue;

    let normalizedE164: string | null = null;

    const hasExplicitPlus = /^\(?\s*\+/.test(trimmed);

    if (hasExplicitPlus) {
      // Normalize accidental trunk 0 after +91 (e.g. "+91 09876543210") without duplicating +91
      const normalizedDigits = /^910[6-9]\d{9}$/.test(digitsOnly)
        ? `91${digitsOnly.slice(3)}`
        : digitsOnly;
      // Explicit international E.164 input (e.g. "+1 (415) 555-2671", "(+91) 98765-43210")
      if (GENERAL_E164_REGEX.test(`+${normalizedDigits}`)) {
        normalizedE164 = `+${normalizedDigits}`;
      }
    } else if (trimmed.startsWith('00')) {
      // Explicit '00' international dialing prefix (e.g. "00919876543210", "00442071838750")
      let stripped = digitsOnly.slice(2);
      if (/^910[6-9]\d{9}$/.test(stripped)) {
        stripped = `91${stripped.slice(3)}`;
      }
      if (GENERAL_E164_REGEX.test(`+${stripped}`)) {
        normalizedE164 = `+${stripped}`;
      }
    } else if (INDIAN_10_DIGIT_REGEX.test(digitsOnly)) {
      // Standard 10-digit domestic Indian mobile number -> prepend +91
      normalizedE164 = `+91${digitsOnly}`;
    } else if (INDIAN_WITH_ZERO_REGEX.test(digitsOnly)) {
      // 11-digit Indian mobile with leading 0 -> normalize to +91
      normalizedE164 = `+91${digitsOnly.slice(1)}`;
    } else if (digitsOnly.length === 12 && INDIAN_WITH_91_REGEX.test(digitsOnly)) {
      // Already includes 91 country code without '+' -> keep 91 without duplicating it
      normalizedE164 = `+${digitsOnly}`;
    } else if (digitsOnly.length >= 11 && digitsOnly.length <= 15 && !digitsOnly.startsWith('0')) {
      // Number already includes an international country code without '+' (e.g. 14155552671, 442071838750)
      if (GENERAL_E164_REGEX.test(`+${digitsOnly}`)) {
        normalizedE164 = `+${digitsOnly}`;
      }
    }

    if (normalizedE164) {
      const whatsappDigits = normalizedE164.slice(1);
      return {
        isValid: true,
        e164: normalizedE164,
        whatsappDigits,
        telHref: `tel:${normalizedE164}`,
        whatsappHref: `https://wa.me/${whatsappDigits}`,
      };
    }
  }

  return invalidResult;
};

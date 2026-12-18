export type BudgetUnit = 'LAKH' | 'CRORE' | 'RUPEES';

export const BUDGET_UNIT_MULTIPLIERS: Record<BudgetUnit, number> = {
  LAKH: 100_000,
  CRORE: 10_000_000,
  RUPEES: 1,
};

export const BUDGET_UNIT_OPTIONS: ReadonlyArray<{
  value: BudgetUnit;
  label: string;
  placeholder: string;
}> = [
  { value: 'LAKH', label: 'Lakh', placeholder: 'e.g. 50' },
  { value: 'CRORE', label: 'Crore', placeholder: 'e.g. 1.5' },
  { value: 'RUPEES', label: 'Rupees', placeholder: 'e.g. 5000000' },
];

export const MAX_SAFE_BUDGET_RUPEES = 1_000_000_000_000; // ₹1,00,000 Crore
export const BUDGET_RANGE_ERROR_MESSAGE =
  'Maximum budget must be greater than or equal to minimum budget.';

const UNIT_EXPONENT: Record<BudgetUnit, number> = {
  LAKH: 5,
  CRORE: 7,
  RUPEES: 0,
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
});

const SUFFIX_TO_UNIT: Record<string, BudgetUnit> = {
  l: 'LAKH',
  lac: 'LAKH',
  lacs: 'LAKH',
  lakh: 'LAKH',
  lakhs: 'LAKH',
  cr: 'CRORE',
  crs: 'CRORE',
  crore: 'CRORE',
  crores: 'CRORE',
  r: 'RUPEES',
  rs: 'RUPEES',
  inr: 'RUPEES',
  rupee: 'RUPEES',
  rupees: 'RUPEES',
};

const INCOMPLETE_SUFFIX_PREFIXES = new Set([
  'c',
  'cro',
  'cror',
  'la',
  'lak',
  'i',
  'in',
  'ru',
  'rup',
  'rupe',
  'rupee',
]);

export interface ParsedBudgetResult {
  isEmpty: boolean;
  isValid: boolean;
  isIntermediateDecimal: boolean;
  isIncompleteSuffix: boolean;
  rupees: number | null;
  detectedUnit: BudgetUnit | null;
  normalizedAmountText: string;
  error?: string;
}

/**
 * Scales a clean unsigned decimal string (e.g. "1.5" or "75.5") by 10^exp
 * using decimal digit shifting so float multiplication artifacts never happen.
 */
function scaleDecimalString(cleanNumStr: string, exponent: number): number | null {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleanNumStr)) {
    return null;
  }
  const [rawInt = '0', rawFrac = ''] = cleanNumStr.split('.');
  const intPart = rawInt.replace(/^0+(?=\d)/, '') || '0';
  const fracPart = rawFrac;

  if (exponent === 0) {
    const val = Number(`${intPart}${fracPart ? `.${fracPart}` : ''}`);
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
  }

  let scaledInt: string;
  let scaledFrac = '';
  if (fracPart.length <= exponent) {
    scaledInt = `${intPart}${fracPart.padEnd(exponent, '0')}`;
  } else {
    scaledInt = `${intPart}${fracPart.slice(0, exponent)}`;
    scaledFrac = fracPart.slice(exponent);
  }

  const combined = Number(
    `${scaledInt}${scaledFrac ? `.${scaledFrac}` : ''}`,
  );
  if (!Number.isFinite(combined)) return null;
  return Math.round(combined);
}

/**
 * Converts a finite numeric amount (or numeric string) + BudgetUnit into exact numeric Rupees.
 */
export function convertBudgetToRupees(
  amount: number | string,
  unit: BudgetUnit,
): number | null {
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount) || amount < 0) return null;
    const str = amount.toString();
    if (/e/i.test(str)) {
      const approx = Math.round(amount * BUDGET_UNIT_MULTIPLIERS[unit]);
      return Number.isFinite(approx) && approx <= MAX_SAFE_BUDGET_RUPEES
        ? approx
        : null;
    }
    const rupees = scaleDecimalString(str, UNIT_EXPONENT[unit]);
    if (rupees === null || !Number.isFinite(rupees) || rupees > MAX_SAFE_BUDGET_RUPEES) {
      return null;
    }
    return rupees;
  }

  const cleaned = amount.replace(/,/g, '').trim();
  if (!cleaned || cleaned.startsWith('-')) return null;
  const normalized = cleaned.endsWith('.') ? cleaned.slice(0, -1) : cleaned;
  if (!normalized || normalized === '.') return null;

  const rupees = scaleDecimalString(normalized, UNIT_EXPONENT[unit]);
  if (rupees === null || !Number.isFinite(rupees) || rupees > MAX_SAFE_BUDGET_RUPEES) {
    return null;
  }
  return rupees;
}

/**
 * Selects the most readable Indian real-estate unit for an existing rupee amount.
 * Empty / unset fields default cleanly to Lakh.
 */
export function getBestBudgetUnit(rupees?: number | null): BudgetUnit {
  if (
    rupees === undefined ||
    rupees === null ||
    !Number.isFinite(rupees) ||
    rupees < 0
  ) {
    return 'LAKH';
  }
  if (rupees >= BUDGET_UNIT_MULTIPLIERS.CRORE) {
    return 'CRORE';
  }
  if (rupees >= BUDGET_UNIT_MULTIPLIERS.LAKH) {
    return 'LAKH';
  }
  return 'RUPEES';
}

/**
 * Converts canonical Rupees into an exact display amount for the target BudgetUnit,
 * stripping IEEE-754 float noise without losing integer rupee accuracy.
 */
export function rupeesToDisplayAmount(
  rupees: number | null | undefined,
  unit: BudgetUnit,
): string {
  if (
    rupees === undefined ||
    rupees === null ||
    !Number.isFinite(rupees) ||
    rupees < 0
  ) {
    return '';
  }
  if (unit === 'RUPEES') {
    return String(rupees);
  }
  const exp = UNIT_EXPONENT[unit];
  const raw = (rupees / BUDGET_UNIT_MULTIPLIERS[unit]).toFixed(exp);
  return raw.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

/**
 * Parses direct user budget input supporting shortcuts (1L, 75.5L, 1.5Cr),
 * explicit INR currency/comma pastes (₹50,00,000), large plain rupee values (5000000),
 * and unit-scoped plain numbers.
 */
export function parseBudgetInput(
  rawInput: string,
  activeUnit: BudgetUnit = 'LAKH',
): ParsedBudgetResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      isEmpty: true,
      isValid: true,
      isIntermediateDecimal: false,
      isIncompleteSuffix: false,
      rupees: null,
      detectedUnit: null,
      normalizedAmountText: '',
    };
  }

  if (trimmed.includes('-')) {
    return {
      isEmpty: false,
      isValid: false,
      isIntermediateDecimal: false,
      isIncompleteSuffix: false,
      rupees: null,
      detectedUnit: null,
      normalizedAmountText: '',
      error: 'Budget cannot be negative.',
    };
  }

  const hasCurrencyPrefix = /^(?:₹|rs\.?|inr)\s*/i.test(trimmed);
  let body = trimmed.replace(/^(?:₹|rs\.?|inr)\s*/i, '').trim();
  const hasCommas = body.includes(',');
  body = body.replace(/\s+/g, ' ');

  const match = body.match(/^([0-9][0-9,]*\.?[0-9]*|\.[0-9]+)\s*([a-zA-Z]*)$/);
  if (!match) {
    return {
      isEmpty: false,
      isValid: false,
      isIntermediateDecimal: false,
      isIncompleteSuffix: false,
      rupees: null,
      detectedUnit: null,
      normalizedAmountText: '',
      error: 'Enter a valid budget (e.g. 50, 50L, 1.5Cr, or 5000000).',
    };
  }

  const rawNumToken = match[1];
  const rawSuffix = (match[2] || '').toLowerCase();

  // Validate comma format doesn't contain double/malformed dot
  const noCommas = rawNumToken.replace(/,/g, '');
  if ((noCommas.match(/\./g) || []).length > 1 || noCommas === '.') {
    return {
      isEmpty: false,
      isValid: false,
      isIntermediateDecimal: false,
      isIncompleteSuffix: false,
      rupees: null,
      detectedUnit: null,
      normalizedAmountText: '',
      error: 'Enter a valid decimal budget value.',
    };
  }

  const isIntermediateDecimal = noCommas.endsWith('.');
  const cleanNumberForCalc = isIntermediateDecimal ? noCommas.slice(0, -1) : noCommas;
  const plainNumber = Number(cleanNumberForCalc);
  if (!Number.isFinite(plainNumber) || plainNumber < 0) {
    return {
      isEmpty: false,
      isValid: false,
      isIntermediateDecimal: false,
      isIncompleteSuffix: false,
      rupees: null,
      detectedUnit: null,
      normalizedAmountText: '',
      error: 'Enter a valid non-negative budget.',
    };
  }

  let effectiveUnit: BudgetUnit = activeUnit;
  let detectedUnit: BudgetUnit | null = null;

  if (rawSuffix) {
    const mapped = SUFFIX_TO_UNIT[rawSuffix];
    if (!mapped) {
      const isIncomplete = INCOMPLETE_SUFFIX_PREFIXES.has(rawSuffix);
      return {
        isEmpty: false,
        isValid: false,
        isIntermediateDecimal,
        isIncompleteSuffix: isIncomplete,
        rupees: null,
        detectedUnit: null,
        normalizedAmountText: noCommas,
        error: isIncomplete
          ? 'Finish entering unit suffix (L, Lakh, Cr, or Crore).'
          : `Unsupported suffix "${match[2]}". Use L/Lakh, Cr/Crore, or Rupees.`,
      };
    }
    effectiveUnit = mapped;
    detectedUnit = mapped;
  } else if (hasCurrencyPrefix || hasCommas) {
    effectiveUnit = 'RUPEES';
    detectedUnit = 'RUPEES';
  } else if (activeUnit !== 'RUPEES' && plainNumber >= 100_000) {
    // Plain pasted rupee value such as 5000000 -> auto-switch to Rupees to avoid 10^5 double scaling
    effectiveUnit = 'RUPEES';
    detectedUnit = 'RUPEES';
  }

  const rupees = convertBudgetToRupees(cleanNumberForCalc, effectiveUnit);
  if (rupees === null) {
    return {
      isEmpty: false,
      isValid: false,
      isIntermediateDecimal,
      isIncompleteSuffix: false,
      rupees: null,
      detectedUnit: null,
      normalizedAmountText: noCommas,
      error: 'Budget exceeds maximum supported limit (₹1,00,000 Crore).',
    };
  }

  return {
    isEmpty: false,
    isValid: true,
    isIntermediateDecimal,
    isIncompleteSuffix: false,
    rupees,
    detectedUnit,
    normalizedAmountText: noCommas,
  };
}

/**
 * Formats a Rupee amount using full Indian numbering separators (e.g. ₹50,00,000).
 */
export function formatBudgetINR(rupees?: number | null): string {
  if (
    rupees === undefined ||
    rupees === null ||
    !Number.isFinite(rupees) ||
    rupees < 0
  ) {
    return '';
  }
  return `₹${inrFormatter.format(rupees)}`;
}

/**
 * Formats a Rupee amount in concise Indian real-estate units (e.g. ₹50 Lakh, ₹1.5 Crore).
 */
export function formatBudgetShort(rupees?: number | null): string {
  if (
    rupees === undefined ||
    rupees === null ||
    !Number.isFinite(rupees) ||
    rupees < 0
  ) {
    return '';
  }
  if (rupees >= BUDGET_UNIT_MULTIPLIERS.CRORE) {
    return `₹${rupeesToDisplayAmount(rupees, 'CRORE')} Crore`;
  }
  if (rupees >= BUDGET_UNIT_MULTIPLIERS.LAKH) {
    return `₹${rupeesToDisplayAmount(rupees, 'LAKH')} Lakh`;
  }
  return formatBudgetINR(rupees);
}

/**
 * Formats a budget range in en-IN Rupee formatting for lead cards and details.
 */
export function formatBudgetRangeINR(
  min?: number | null,
  max?: number | null,
  fallback = 'Not provided',
): string {
  const hasMin = min !== undefined && min !== null && Number.isFinite(min) && min >= 0;
  const hasMax = max !== undefined && max !== null && Number.isFinite(max) && max >= 0;
  if (hasMin && hasMax) {
    if (min === max) return formatBudgetINR(min);
    return `${formatBudgetINR(min)} - ${formatBudgetINR(max)}`;
  }
  if (hasMin) return `From ${formatBudgetINR(min)}`;
  if (hasMax) return `Up to ${formatBudgetINR(max)}`;
  return fallback;
}

/**
 * Validates that budgetMax >= budgetMin strictly using canonical Rupee values.
 */
export function validateBudgetRange(
  budgetMin?: number | null,
  budgetMax?: number | null,
): string | null {
  if (
    typeof budgetMin === 'number' &&
    Number.isFinite(budgetMin) &&
    typeof budgetMax === 'number' &&
    Number.isFinite(budgetMax) &&
    budgetMax < budgetMin
  ) {
    return BUDGET_RANGE_ERROR_MESSAGE;
  }
  return null;
}

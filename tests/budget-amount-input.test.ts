/**
 * Neuways CRM - Budget Formatter & BudgetAmountInput Integration Test Suite
 *
 * Covers all 15 acceptance criteria for Indian real-estate Lakhs/Crores budget entry,
 * numeric Rupee API/DB compatibility, validation, and mobile-responsive integration.
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BUDGET_RANGE_ERROR_MESSAGE,
  BUDGET_UNIT_OPTIONS,
  MAX_SAFE_BUDGET_RUPEES,
  convertBudgetToRupees,
  formatBudgetINR,
  formatBudgetRangeINR,
  formatBudgetShort,
  getBestBudgetUnit,
  parseBudgetInput,
  rupeesToDisplayAmount,
  validateBudgetRange,
} from '../src/utils/budgetFormatter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcRoot = path.resolve(__dirname, '../src');

test('1. Lakh conversion converts unit-scoped amounts and shortcuts accurately', () => {
  assert.strictEqual(convertBudgetToRupees(50, 'LAKH'), 5_000_000);
  assert.strictEqual(convertBudgetToRupees('85', 'LAKH'), 8_500_000);

  const p1 = parseBudgetInput('1L', 'LAKH');
  assert.strictEqual(p1.isValid, true);
  assert.strictEqual(p1.rupees, 100_000);
  assert.strictEqual(p1.detectedUnit, 'LAKH');

  const p2 = parseBudgetInput('50', 'LAKH');
  assert.strictEqual(p2.isValid, true);
  assert.strictEqual(p2.rupees, 5_000_000);

  const p3 = parseBudgetInput('75.5L', 'CRORE');
  assert.strictEqual(p3.isValid, true);
  assert.strictEqual(p3.rupees, 7_550_000);
  assert.strictEqual(p3.detectedUnit, 'LAKH');
  assert.strictEqual(p3.normalizedAmountText, '75.5');
});

test('2. Crore conversion converts unit-scoped amounts and shortcuts accurately', () => {
  assert.strictEqual(convertBudgetToRupees(2, 'CRORE'), 20_000_000);
  assert.strictEqual(convertBudgetToRupees('1.5', 'CRORE'), 15_000_000);

  const p1 = parseBudgetInput('1Cr', 'LAKH');
  assert.strictEqual(p1.isValid, true);
  assert.strictEqual(p1.rupees, 10_000_000);
  assert.strictEqual(p1.detectedUnit, 'CRORE');

  const p2 = parseBudgetInput('2.25Cr', 'LAKH');
  assert.strictEqual(p2.isValid, true);
  assert.strictEqual(p2.rupees, 22_500_000);
  assert.strictEqual(p2.detectedUnit, 'CRORE');
});

test('3. Decimal conversion prevents IEEE-754 float precision drift and preserves intermediate decimals', () => {
  // Known binary float pitfall values: 1.15 * 100000, 1.99 * 10000000, 75.5 * 100000
  assert.strictEqual(convertBudgetToRupees(1.15, 'LAKH'), 115_000);
  assert.strictEqual(convertBudgetToRupees('1.99', 'CRORE'), 19_900_000);
  assert.strictEqual(convertBudgetToRupees('1.255', 'CRORE'), 12_550_000);

  const intermediate = parseBudgetInput('1.', 'CRORE');
  assert.strictEqual(intermediate.isValid, true);
  assert.strictEqual(intermediate.isIntermediateDecimal, true);
  assert.strictEqual(intermediate.rupees, 10_000_000);
});

test('4. Uppercase and lowercase suffixes work consistently', () => {
  const cases: Array<[string, number, string]> = [
    ['1L', 100_000, 'LAKH'],
    ['1l', 100_000, 'LAKH'],
    ['1 lac', 100_000, 'LAKH'],
    ['1 LAC', 100_000, 'LAKH'],
    ['50 lakh', 5_000_000, 'LAKH'],
    ['50 LAKHS', 5_000_000, 'LAKH'],
    ['1Cr', 10_000_000, 'CRORE'],
    ['1 CR', 10_000_000, 'CRORE'],
    ['1.5cr', 15_000_000, 'CRORE'],
    ['2.25 Cr', 22_500_000, 'CRORE'],
    ['1 crore', 10_000_000, 'CRORE'],
  ];
  for (const [raw, expectedRupees, expectedUnit] of cases) {
    const parsed = parseBudgetInput(raw, 'LAKH');
    assert.strictEqual(parsed.isValid, true, `Failed parsing ${raw}`);
    assert.strictEqual(parsed.rupees, expectedRupees, `Wrong rupees for ${raw}`);
    assert.strictEqual(parsed.detectedUnit, expectedUnit, `Wrong unit for ${raw}`);
  }
});

test('5. Spaces and formatted INR paste resolve accurately to numeric Rupees', () => {
  const withSymbol = parseBudgetInput('₹50,00,000', 'LAKH');
  assert.strictEqual(withSymbol.isValid, true);
  assert.strictEqual(withSymbol.rupees, 5_000_000);
  assert.strictEqual(withSymbol.detectedUnit, 'RUPEES');
  assert.strictEqual(withSymbol.normalizedAmountText, '5000000');

  const spaced = parseBudgetInput('  1   L  ', 'CRORE');
  assert.strictEqual(spaced.isValid, true);
  assert.strictEqual(spaced.rupees, 100_000);
  assert.strictEqual(spaced.detectedUnit, 'LAKH');

  const plainLarge = parseBudgetInput('5000000', 'LAKH');
  assert.strictEqual(plainLarge.isValid, true);
  assert.strictEqual(plainLarge.rupees, 5_000_000);
  assert.strictEqual(plainLarge.detectedUnit, 'RUPEES');
});

test('6. Existing numeric database values convert into readable units cleanly', () => {
  assert.strictEqual(getBestBudgetUnit(5_000_000), 'LAKH');
  assert.strictEqual(rupeesToDisplayAmount(5_000_000, 'LAKH'), '50');

  assert.strictEqual(getBestBudgetUnit(8_500_000), 'LAKH');
  assert.strictEqual(rupeesToDisplayAmount(8_500_000, 'LAKH'), '85');

  assert.strictEqual(getBestBudgetUnit(10_000_000), 'CRORE');
  assert.strictEqual(rupeesToDisplayAmount(10_000_000, 'CRORE'), '1');

  assert.strictEqual(getBestBudgetUnit(12_500_000), 'CRORE');
  assert.strictEqual(rupeesToDisplayAmount(12_500_000, 'CRORE'), '1.25');

  assert.strictEqual(getBestBudgetUnit(undefined), 'LAKH', 'Empty fields default to Lakh');
  assert.strictEqual(getBestBudgetUnit(null), 'LAKH');
});

test('7. Independent Min and Max unit selection is supported across CRM budget components', () => {
  const inputSrc = fs.readFileSync(path.join(srcRoot, 'components/ui/BudgetAmountInput.tsx'), 'utf8');
  assert.ok(inputSrc.includes('useState<BudgetUnit>'), 'Each BudgetAmountInput maintains independent unit state');
  assert.deepStrictEqual(
    BUDGET_UNIT_OPTIONS.map((o) => o.label),
    ['Lakh', 'Crore', 'Rupees'],
  );

  const minRes = parseBudgetInput('80', 'LAKH');
  const maxRes = parseBudgetInput('1', 'CRORE');
  assert.strictEqual(minRes.rupees, 8_000_000);
  assert.strictEqual(maxRes.rupees, 10_000_000);
  assert.strictEqual(validateBudgetRange(minRes.rupees, maxRes.rupees), null);
});

test('8. Invalid budget ranges, negative values, unsupported suffixes, NaN/Infinity and overflow are rejected', () => {
  // Cross-unit validation: 80 Lakh <= 1 Crore (valid); 2 Crore > 90 Lakh (invalid)
  assert.strictEqual(validateBudgetRange(8_000_000, 10_000_000), null);
  assert.strictEqual(validateBudgetRange(20_000_000, 9_000_000), BUDGET_RANGE_ERROR_MESSAGE);

  assert.strictEqual(parseBudgetInput('-50', 'LAKH').isValid, false);
  assert.strictEqual(parseBudgetInput('50xyz', 'LAKH').isValid, false);
  assert.strictEqual(parseBudgetInput('50k', 'LAKH').isValid, false);
  assert.strictEqual(parseBudgetInput('1.2.3', 'LAKH').isValid, false);
  assert.strictEqual(convertBudgetToRupees(Number.NaN, 'LAKH'), null);
  assert.strictEqual(convertBudgetToRupees(Number.POSITIVE_INFINITY, 'CRORE'), null);
  assert.strictEqual(convertBudgetToRupees(MAX_SAFE_BUDGET_RUPEES + 1, 'RUPEES'), null);
});

test('9. Empty optional fields return null and never convert to zero', () => {
  const emptyRes = parseBudgetInput('', 'LAKH');
  assert.strictEqual(emptyRes.isEmpty, true);
  assert.strictEqual(emptyRes.isValid, true);
  assert.strictEqual(emptyRes.rupees, null);
  assert.strictEqual(rupeesToDisplayAmount(null, 'LAKH'), '');
  assert.strictEqual(formatBudgetINR(null), '');
  assert.strictEqual(validateBudgetRange(null, 5_000_000), null);
});

test('10. Existing lead edit and save without modification preserves exact Rupee amount', () => {
  const exactExistingValues = [5_000_000, 8_500_000, 10_000_000, 12_500_000, 5_000_500, 75_000];
  for (const orig of exactExistingValues) {
    const unit = getBestBudgetUnit(orig);
    const display = rupeesToDisplayAmount(orig, unit);
    const roundTrip = convertBudgetToRupees(display, unit);
    assert.strictEqual(roundTrip, orig, `Exact round-trip failed for ${orig} via unit ${unit}`);
  }
});

test('11. Unit switching preserves monetary value without silent budget changes', () => {
  // 100 Lakh <-> 1 Crore
  const rupees100L = convertBudgetToRupees('100', 'LAKH');
  assert.strictEqual(rupees100L, 10_000_000);
  assert.strictEqual(rupeesToDisplayAmount(rupees100L, 'CRORE'), '1');

  // 1.5 Crore <-> 150 Lakh
  const rupees15Cr = convertBudgetToRupees('1.5', 'CRORE');
  assert.strictEqual(rupees15Cr, 15_000_000);
  assert.strictEqual(rupeesToDisplayAmount(rupees15Cr, 'LAKH'), '150');
});

test('12. No double conversion occurs for pasted full Rupees or formatted INR amounts', () => {
  const pastedPlain = parseBudgetInput('5000000', 'LAKH');
  assert.strictEqual(pastedPlain.rupees, 5_000_000);
  assert.strictEqual(pastedPlain.detectedUnit, 'RUPEES');

  const pastedInr = parseBudgetInput('₹1,50,00,000', 'CRORE');
  assert.strictEqual(pastedInr.rupees, 15_000_000);
  assert.strictEqual(pastedInr.detectedUnit, 'RUPEES');
});

test('13. Indian locale currency & short formatting stay consistent across displays', () => {
  assert.strictEqual(formatBudgetINR(5_000_000), '₹50,00,000');
  assert.strictEqual(formatBudgetINR(15_000_000), '₹1,50,00,000');
  assert.strictEqual(formatBudgetShort(5_000_000), '₹50 Lakh');
  assert.strictEqual(formatBudgetShort(12_500_000), '₹1.25 Crore');
  assert.strictEqual(formatBudgetRangeINR(5_000_000, 15_000_000), '₹50,00,000 - ₹1,50,00,000');
});

test('14. API payload compatibility & all manual entry forms integrate BudgetAmountInput', () => {
  const newModalSrc = fs.readFileSync(
    path.join(srcRoot, 'features/sales-dashboard/components/NewEnquiryModal.tsx'),
    'utf8',
  );
  const followUpSrc = fs.readFileSync(
    path.join(srcRoot, 'features/sales-dashboard/components/FollowUpModal.tsx'),
    'utf8',
  );
  const workflowSrc = fs.readFileSync(
    path.join(srcRoot, 'features/sales-dashboard/LeadWorkflowPage.tsx'),
    'utf8',
  );

  for (const [name, src] of [
    ['NewEnquiryModal.tsx', newModalSrc],
    ['FollowUpModal.tsx', followUpSrc],
    ['LeadWorkflowPage.tsx', workflowSrc],
  ]) {
    assert.ok(src.includes('BudgetAmountInput'), `${name} integrates BudgetAmountInput`);
    assert.ok(src.includes('budgetMin'), `${name} preserves budgetMin field`);
    assert.ok(src.includes('budgetMax'), `${name} preserves budgetMax field`);
    assert.ok(src.includes('validateBudgetRange'), `${name} validates canonical Rupee range`);
  }
});

test('15. Mobile-responsive layout uses inputMode="decimal", no spinner arrows, and responsive grid stacking', () => {
  const inputSrc = fs.readFileSync(path.join(srcRoot, 'components/ui/BudgetAmountInput.tsx'), 'utf8');
  assert.ok(inputSrc.includes('inputMode="decimal"'), 'Uses decimal soft keyboard for mobile');
  assert.ok(inputSrc.includes('type="text"'), 'Avoids numeric spinner arrows via text input');
  assert.ok(inputSrc.includes('min-w-0'), 'Prevents flex overflow on narrow viewports');

  const followUpSrc = fs.readFileSync(
    path.join(srcRoot, 'features/sales-dashboard/components/FollowUpModal.tsx'),
    'utf8',
  );
  const workflowSrc = fs.readFileSync(
    path.join(srcRoot, 'features/sales-dashboard/LeadWorkflowPage.tsx'),
    'utf8',
  );
  assert.ok(followUpSrc.includes('grid-cols-1 sm:grid-cols-2'), 'FollowUpModal stacks budget inputs on mobile');
  assert.ok(workflowSrc.includes('grid-cols-1 sm:grid-cols-2'), 'LeadWorkflowPage stacks budget inputs on mobile');
});

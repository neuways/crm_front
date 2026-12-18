import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IndianRupee } from 'lucide-react';
import {
  BUDGET_UNIT_OPTIONS,
  BudgetUnit,
  formatBudgetINR,
  getBestBudgetUnit,
  parseBudgetInput,
  rupeesToDisplayAmount,
} from '../../utils/budgetFormatter.js';

export interface BudgetAmountInputMeta {
  isEmpty: boolean;
  isValid: boolean;
  error?: string;
  unit: BudgetUnit;
}

export interface BudgetAmountInputProps {
  id?: string;
  label?: string;
  value: number | null | undefined;
  onChange: (rupees: number | null, meta: BudgetAmountInputMeta) => void;
  onBlur?: () => void;
  error?: string;
  defaultUnit?: BudgetUnit;
  disabled?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
  unitAriaLabel?: string;
  resetKey?: string | number | boolean;
}

export const BudgetAmountInput: React.FC<BudgetAmountInputProps> = ({
  id,
  label,
  value,
  onChange,
  onBlur,
  error,
  defaultUnit = 'LAKH',
  disabled = false,
  autoFocus = false,
  compact = false,
  unitAriaLabel,
  resetKey,
}) => {
  const initialCanonical =
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const initialUnit: BudgetUnit =
    initialCanonical !== null ? getBestBudgetUnit(initialCanonical) : defaultUnit;

  const [unit, setUnit] = useState<BudgetUnit>(initialUnit);
  const [rawText, setRawText] = useState<string>(() =>
    initialCanonical !== null ? rupeesToDisplayAmount(initialCanonical, initialUnit) : '',
  );
  const [internalError, setInternalError] = useState<string | null>(null);
  const [isDirtyInvalid, setIsDirtyInvalid] = useState<boolean>(false);
  const lastEmittedRef = useRef<number | null>(initialCanonical);
  const lastResetKeyRef = useRef<string | number | boolean | undefined>(resetKey);

  // Re-sync when parent resets form or loads a different existing lead
  useEffect(() => {
    const resetChanged = resetKey !== lastResetKeyRef.current;
    if (resetChanged) {
      lastResetKeyRef.current = resetKey;
    }
    const incoming =
      typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
    if (!resetChanged && incoming === lastEmittedRef.current && !isDirtyInvalid) {
      return;
    }
    if (!resetChanged && incoming === null && isDirtyInvalid) {
      return;
    }
    lastEmittedRef.current = incoming;
    if (incoming === null) {
      setUnit(defaultUnit);
      setRawText('');
      setInternalError(null);
      setIsDirtyInvalid(false);
    } else {
      const nextUnit = getBestBudgetUnit(incoming);
      setUnit(nextUnit);
      setRawText(rupeesToDisplayAmount(incoming, nextUnit));
      setInternalError(null);
      setIsDirtyInvalid(false);
    }
  }, [value, defaultUnit, isDirtyInvalid, resetKey]);

  const currentUnitOption = useMemo(
    () => BUDGET_UNIT_OPTIONS.find((opt) => opt.value === unit) || BUDGET_UNIT_OPTIONS[0],
    [unit],
  );

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value;
    const parsed = parseBudgetInput(typed, unit);

    if (parsed.isEmpty) {
      setRawText('');
      setInternalError(null);
      setIsDirtyInvalid(false);
      lastEmittedRef.current = null;
      onChange(null, { isEmpty: true, isValid: true, unit });
      return;
    }

    if (parsed.isValid) {
      const targetUnit = parsed.detectedUnit ?? unit;
      if (parsed.detectedUnit && parsed.detectedUnit !== unit) {
        setUnit(parsed.detectedUnit);
      }
      // Keep user's exact typed text for plain/decimal editing; normalize only when auto-switching unit
      setRawText(parsed.detectedUnit ? parsed.normalizedAmountText : typed);
      setInternalError(null);
      setIsDirtyInvalid(false);
      lastEmittedRef.current = parsed.rupees;
      onChange(parsed.rupees, { isEmpty: false, isValid: true, unit: targetUnit });
      return;
    }

    setRawText(typed);
    const errMsg = parsed.error || 'Invalid budget value.';
    if (parsed.isIncompleteSuffix) {
      // Allow user to finish typing multi-letter suffix (e.g. "1.5cr") without noisy inline error
      setInternalError(null);
    } else {
      setInternalError(errMsg);
    }
    setIsDirtyInvalid(true);
    lastEmittedRef.current = null;
    onChange(null, { isEmpty: false, isValid: false, error: errMsg, unit });
  };

  const handleUnitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextUnit = e.target.value as BudgetUnit;
    if (nextUnit === unit) return;

    const currentParsed = parseBudgetInput(rawText, unit);
    setUnit(nextUnit);

    if (currentParsed.isEmpty) {
      setInternalError(null);
      setIsDirtyInvalid(false);
      return;
    }

    if (currentParsed.isValid && currentParsed.rupees !== null) {
      // Preserve actual monetary value when switching unit (e.g. 100 Lakh <-> 1 Crore)
      const convertedDisplay = rupeesToDisplayAmount(currentParsed.rupees, nextUnit);
      setRawText(convertedDisplay);
      setInternalError(null);
      setIsDirtyInvalid(false);
      lastEmittedRef.current = currentParsed.rupees;
      onChange(currentParsed.rupees, {
        isEmpty: false,
        isValid: true,
        unit: nextUnit,
      });
    }
  };

  const handleInputBlur = () => {
    if (rawText.trim()) {
      const parsed = parseBudgetInput(rawText, unit);
      if (!parsed.isValid) {
        const errMsg = parsed.error || 'Invalid budget value.';
        setInternalError(errMsg);
        setIsDirtyInvalid(true);
        onChange(null, { isEmpty: false, isValid: false, error: errMsg, unit });
      } else if (parsed.normalizedAmountText !== rawText && !parsed.isIntermediateDecimal) {
        setRawText(parsed.normalizedAmountText);
      } else if (parsed.isIntermediateDecimal && parsed.rupees !== null) {
        setRawText(parsed.normalizedAmountText.replace(/\.$/, ''));
      }
    }
    onBlur?.();
  };

  const previewRupees = useMemo(() => {
    const parsed = parseBudgetInput(rawText, unit);
    return parsed.isValid && parsed.rupees !== null ? parsed.rupees : null;
  }, [rawText, unit]);

  const displayError = error || internalError || null;
  const formattedPreview = previewRupees !== null ? formatBudgetINR(previewRupees) : '';

  return (
    <div className="min-w-0">
      {label && (
        <label
          htmlFor={id}
          className={`block font-semibold mb-1 ${
            compact
              ? 'text-[11px] text-content-secondary'
              : 'text-xs text-content-primary'
          }`}
        >
          {label}
        </label>
      )}
      <div
        className={`flex items-stretch w-full min-w-0 bg-surface-card border rounded-lg overflow-hidden transition-colors ${
          displayError
            ? 'border-status-danger ring-1 ring-status-danger'
            : 'border-edge focus-within:border-brand-primary focus-within:ring-1 focus-within:ring-brand-primary'
        } ${disabled ? 'opacity-60 bg-slate-50' : ''}`}
      >
        <div className="pl-2.5 pr-1 flex items-center pointer-events-none text-content-subtle shrink-0">
          <IndianRupee className="h-3.5 w-3.5" />
        </div>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          value={rawText}
          onChange={handleTextChange}
          onBlur={handleInputBlur}
          placeholder={currentUnitOption.placeholder}
          aria-invalid={Boolean(displayError)}
          className={`flex-1 min-w-0 w-full bg-transparent text-content-primary placeholder:text-content-muted focus:outline-none ${
            compact ? 'py-1.5 pr-1.5 text-xs' : 'py-2 pr-2 text-xs'
          }`}
        />
        <select
          aria-label={unitAriaLabel || `${label || 'Budget'} unit`}
          disabled={disabled}
          value={unit}
          onChange={handleUnitChange}
          className={`shrink-0 border-l border-edge bg-slate-50/90 text-content-primary font-semibold focus:outline-none cursor-pointer ${
            compact ? 'px-2 py-1.5 text-[11px]' : 'px-2.5 py-2 text-xs'
          }`}
        >
          {BUDGET_UNIT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      {formattedPreview && (
        <p className="text-[11px] font-medium text-emerald-700 mt-1 tabular-nums">
          {formattedPreview}
        </p>
      )}
      {displayError && (
        <p className="text-[11px] text-status-danger mt-1">{displayError}</p>
      )}
    </div>
  );
};

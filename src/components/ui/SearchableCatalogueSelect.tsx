import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

export interface CatalogueOption {
  id: string;
  label: string;
  isDefault?: boolean;
}

export interface SearchableCatalogueSelectProps {
  id: string;
  label: string;
  placeholder: string;
  searchPlaceholder?: string;
  value: string;
  onChange: (value: string) => void;
  options: CatalogueOption[];
  isLoading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  onCreateCustom?: (rawValue: string) => Promise<{
    success: boolean;
    value?: string;
    message?: string;
  }>;
  addActionLabel: string;
  customInputLabel: string;
  customInputPlaceholder: string;
  saveButtonLabel: string;
  emptyText?: string;
  disabled?: boolean;
  dataTestId?: string;
}

const normalizeKey = (raw: string) =>
  raw.trim().replace(/\s+/g, " ").toLowerCase();

export const SearchableCatalogueSelect: React.FC<SearchableCatalogueSelectProps> = ({
  id,
  label,
  placeholder,
  searchPlaceholder = "Type to search...",
  value,
  onChange,
  options,
  isLoading = false,
  loadError = null,
  onRetryLoad,
  onCreateCustom,
  addActionLabel,
  customInputLabel,
  customInputPlaceholder,
  saveButtonLabel,
  emptyText = "No matching options found",
  disabled = false,
  dataTestId,
}) => {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customDraft, setCustomDraft] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const [isSavingCustom, setIsSavingCustom] = useState(false);

  const normalizedQuery = normalizeKey(query);

  const filteredOptions = useMemo(() => {
    if (!normalizedQuery) return options;
    return options.filter((o) => normalizeKey(o.label).includes(normalizedQuery));
  }, [options, normalizedQuery]);

  const exactMatchExists = useMemo(() => {
    if (!normalizedQuery) return true;
    return options.some((o) => normalizeKey(o.label) === normalizedQuery);
  }, [options, normalizedQuery]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setShowCustomForm(false);
        setCustomError(null);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !showCustomForm) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
    if (isOpen && showCustomForm) {
      setTimeout(() => customInputRef.current?.focus(), 0);
    }
  }, [isOpen, showCustomForm]);

  useEffect(() => {
    setHighlightIdx(filteredOptions.length > 0 ? 0 : -1);
  }, [query, isOpen, filteredOptions.length]);

  const handleSelectOption = (selectedLabel: string) => {
    onChange(selectedLabel);
    setQuery("");
    setShowCustomForm(false);
    setCustomDraft("");
    setCustomError(null);
    setIsOpen(false);
  };

  const handleOpenCustomForm = (prefill = "") => {
    setCustomDraft(prefill.trim().replace(/\s+/g, " "));
    setCustomError(null);
    setShowCustomForm(true);
  };

  const handleCancelCustom = () => {
    setShowCustomForm(false);
    setCustomDraft("");
    setCustomError(null);
  };

  const handleSaveCustom = async () => {
    if (!onCreateCustom || isSavingCustom) return;
    const cleaned = customDraft.trim().replace(/\s+/g, " ");
    if (!cleaned) {
      setCustomError(`${customInputLabel} cannot be empty.`);
      return;
    }
    if (cleaned.length > 120) {
      setCustomError(`${customInputLabel} cannot exceed 120 characters.`);
      return;
    }
    if (/[\x00-\x1F\x7F<>]/.test(cleaned)) {
      setCustomError(`${customInputLabel} contains invalid characters.`);
      return;
    }

    // Immediate case-insensitive match against loaded options
    const localExisting = options.find(
      (o) => normalizeKey(o.label) === cleaned.toLowerCase(),
    );
    if (localExisting) {
      handleSelectOption(localExisting.label);
      return;
    }

    setIsSavingCustom(true);
    setCustomError(null);
    try {
      const res = await onCreateCustom(cleaned);
      if (!res.success || !res.value) {
        setCustomError(res.message || `Failed to save ${customInputLabel.toLowerCase()}.`);
        return;
      }
      handleSelectOption(res.value);
    } catch (err: unknown) {
      setCustomError(
        err instanceof Error
          ? err.message
          : `Failed to save ${customInputLabel.toLowerCase()}.`,
      );
    } finally {
      setIsSavingCustom(false);
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setIsOpen(true);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length,
      );
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((prev) =>
        filteredOptions.length === 0
          ? -1
          : prev <= 0
            ? filteredOptions.length - 1
            : prev - 1,
      );
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (highlightIdx >= 0 && highlightIdx < filteredOptions.length) {
        handleSelectOption(filteredOptions[highlightIdx].label);
      } else if (onCreateCustom && query.trim() && !exactMatchExists) {
        handleOpenCustomForm(query);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative" data-testid={dataTestId}>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-content-primary mb-1"
      >
        {label}
      </label>

      <div className="relative">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          onClick={() => !disabled && setIsOpen((o) => !o)}
          onKeyDown={handleTriggerKeyDown}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs bg-surface-card border rounded-lg text-left transition-colors focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary ${
            disabled
              ? "opacity-60 cursor-not-allowed border-edge"
              : "cursor-pointer border-edge hover:border-slate-300"
          }`}
        >
          <span
            className={`truncate ${
              value ? "text-content-primary font-medium" : "text-content-muted"
            }`}
          >
            {value || placeholder}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {value && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label={`Clear ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange("");
                  }
                }}
                className="p-0.5 rounded hover:bg-slate-100 text-content-muted hover:text-content-primary"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 text-content-subtle transition-transform ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          </span>
        </button>

        {isOpen && (
          <div
            className="absolute left-0 right-0 mt-1 z-[120] bg-white border border-edge rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {!showCustomForm ? (
              <>
                {/* Search input */}
                <div className="p-2 border-b border-edge-subtle bg-slate-50/70">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={handleSearchKeyDown}
                      placeholder={searchPlaceholder}
                      aria-label={`Search ${label}`}
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                    />
                    {query && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => setQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Options list */}
                <div
                  id={listboxId}
                  role="listbox"
                  aria-label={label}
                  className="max-h-52 overflow-y-auto py-1"
                >
                  {isLoading ? (
                    <div className="px-3 py-4 text-xs text-content-muted flex items-center justify-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-primary" />
                      <span>Loading options...</span>
                    </div>
                  ) : loadError ? (
                    <div className="px-3 py-3 text-xs text-rose-700 space-y-2 text-center">
                      <p>{loadError}</p>
                      {onRetryLoad && (
                        <button
                          type="button"
                          onClick={onRetryLoad}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100 cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  ) : filteredOptions.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-content-muted text-center">
                      {emptyText}
                    </div>
                  ) : (
                    filteredOptions.map((opt, idx) => {
                      const isSelected =
                        normalizeKey(value) === normalizeKey(opt.label);
                      const isHighlighted = idx === highlightIdx;
                      return (
                        <button
                          key={opt.id || opt.label}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setHighlightIdx(idx)}
                          onClick={() => handleSelectOption(opt.label)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-left transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-blue-50 text-brand-primary font-semibold"
                              : isHighlighted
                                ? "bg-slate-100 text-content-primary"
                                : "text-content-primary hover:bg-slate-50"
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Contextual + Add "<entered>" and permanent + Add Custom footer */}
                {onCreateCustom && (
                  <div className="border-t border-edge-subtle bg-slate-50/70 p-1.5 space-y-1">
                    {query.trim() && !exactMatchExists && (
                      <button
                        type="button"
                        data-testid={`${dataTestId || id}-add-typed`}
                        onClick={() => handleOpenCustomForm(query)}
                        className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-primary bg-blue-50 border border-blue-200 hover:bg-blue-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          Add &quot;{query.trim().replace(/\s+/g, " ")}&quot;
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`${dataTestId || id}-add-custom`}
                      onClick={() => handleOpenCustomForm("")}
                      className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-primary hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span>{addActionLabel}</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              /* Inline Custom Creation Form */
              <div className="p-3 space-y-2.5 bg-white">
                <div className="text-xs font-bold text-content-primary">
                  {addActionLabel.replace(/^\+\s*/, "")}
                </div>
                <div>
                  <label
                    htmlFor={`${id}-custom-input`}
                    className="block text-[11px] font-semibold text-content-secondary mb-1"
                  >
                    {customInputLabel}
                  </label>
                  <input
                    ref={customInputRef}
                    id={`${id}-custom-input`}
                    type="text"
                    maxLength={120}
                    value={customDraft}
                    onChange={(e) => {
                      setCustomDraft(e.target.value);
                      if (customError) setCustomError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        handleCancelCustom();
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSaveCustom();
                      }
                    }}
                    placeholder={customInputPlaceholder}
                    className="w-full px-3 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                  />
                  {customError && (
                    <p className="text-[11px] text-rose-600 mt-1">{customError}</p>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSavingCustom}
                    onClick={handleCancelCustom}
                    className="px-2.5 py-1.5 rounded-lg border border-edge text-xs font-semibold text-content-secondary hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid={`${dataTestId || id}-save-custom`}
                    disabled={isSavingCustom}
                    onClick={() => void handleSaveCustom()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold hover:opacity-95 cursor-pointer disabled:opacity-60"
                  >
                    {isSavingCustom && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{saveButtonLabel}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

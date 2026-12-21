import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';

export interface BackButtonProps {
  /** Safe internal fallback when no valid previous internal CRM page exists. Defaults to authenticated user's Overview. */
  fallbackPath?: string;
  /** Optional class overrides */
  className?: string;
  /** Optional callback invoked before navigating back. Return false to abort navigation. */
  onBeforeNavigate?: () => boolean | void;
  /** Optional test ID */
  testId?: string;
}

export const BackButton: React.FC<BackButtonProps> = ({
  fallbackPath,
  className = '',
  onBeforeNavigate,
  testId = 'smart-back-btn',
}) => {
  const { goBack } = useSmartNavigation();

  const handleClick = () => {
    if (onBeforeNavigate && onBeforeNavigate() === false) {
      return;
    }
    goBack(fallbackPath);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      data-testid={testId}
      aria-label="Go back"
      className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-content-secondary hover:text-brand-primary hover:bg-surface-subtle border border-edge bg-surface-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary cursor-pointer shrink-0 w-fit ${className}`}
    >
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Back</span>
    </button>
  );
};

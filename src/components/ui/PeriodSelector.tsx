import React from 'react';
import { DashboardPeriod } from '../../features/sales-dashboard/types/dashboard.types.js';

export interface PeriodSelectorProps {
  selectedPeriod: DashboardPeriod;
  onPeriodChange: (period: DashboardPeriod) => void;
}

export const PeriodSelector: React.FC<PeriodSelectorProps> = ({
  selectedPeriod,
  onPeriodChange,
}) => {
  const options: Array<{ id: DashboardPeriod; label: string }> = [
    { id: 'all', label: 'All Time' },
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'This Month' },
  ];

  return (
    <div
      className="inline-flex w-full sm:w-auto flex-wrap sm:flex-nowrap items-center p-1 bg-surface-subtle border border-edge rounded-lg text-xs font-medium gap-0.5 sm:gap-0"
      role="group"
      aria-label="Select dashboard time period"
    >
      {options.map((opt) => {
        const isActive = selectedPeriod === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            data-testid={`period-selector-${opt.id}`}
            onClick={() => onPeriodChange(opt.id)}
            className={`flex-1 sm:flex-initial min-h-[38px] sm:min-h-[34px] px-2 sm:px-3 py-1.5 rounded-md transition-all duration-150 font-medium whitespace-nowrap text-center ${
              isActive
                ? 'bg-surface-card text-brand-primary font-semibold shadow-sm'
                : 'text-content-secondary hover:text-content-primary hover:bg-slate-200/50'
            }`}
            aria-pressed={isActive}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};

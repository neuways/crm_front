import React from 'react';
import { Calendar, Clock } from 'lucide-react';
import type {
  PerformancePeriodMetadata,
  PerformancePeriodPreset,
} from '../../../types/team-performance.types.js';

export interface PerformancePeriodBarProps {
  period: PerformancePeriodPreset;
  startDate: string;
  endDate: string;
  metadata?: PerformancePeriodMetadata;
  onChangePeriod: (preset: PerformancePeriodPreset) => void;
  onChangeCustomDates: (startDate: string, endDate: string) => void;
}

const PRESET_OPTIONS: Array<{ value: PerformancePeriodPreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This Week' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
  { value: 'all', label: 'All Time' },
];

export const PerformancePeriodBar: React.FC<PerformancePeriodBarProps> = ({
  period,
  startDate,
  endDate,
  metadata,
  onChangePeriod,
  onChangeCustomDates,
}) => {
  return (
    <div className="space-y-2.5 w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div
          className="flex overflow-x-auto no-scrollbar gap-1.5 pb-1 whitespace-nowrap"
          role="group"
          aria-label="Date range presets"
        >
          {PRESET_OPTIONS.map((opt) => {
            const active = period === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangePeriod(opt.value)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
                  active
                    ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                    : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle hover:text-content-primary'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-content-muted shrink-0">
          <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
          <span className="truncate">
            {metadata?.startDateKey && metadata?.endDateKey
              ? `${metadata.startDateKey} to ${metadata.endDateKey}`
              : 'All Recorded History'}{' '}
            ({metadata?.timeZone || 'Asia/Kolkata'})
          </span>
        </div>
      </div>

      {period === 'custom' && (
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 pt-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-content-muted shrink-0 hidden sm:block" />
            <label htmlFor="perf-start-date" className="sr-only">
              Start Date
            </label>
            <input
              id="perf-start-date"
              type="date"
              value={startDate}
              onChange={(e) => onChangeCustomDates(e.target.value, endDate)}
              className="w-full min-w-0 min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            />
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs text-content-muted hidden sm:inline">to</span>
            <label htmlFor="perf-end-date" className="sr-only">
              End Date
            </label>
            <input
              id="perf-end-date"
              type="date"
              value={endDate}
              onChange={(e) => onChangeCustomDates(startDate, e.target.value)}
              className="w-full min-w-0 min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            />
          </div>
        </div>
      )}
    </div>
  );
};

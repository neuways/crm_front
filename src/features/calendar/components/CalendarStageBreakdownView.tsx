import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import { CalendarStageBreakdownRow } from '../../../types/calendar.types.js';
import { STAGE_COLORS, getRoleLabel } from '../calendarUtils.js';

export interface CalendarStageBreakdownViewProps {
  stages: CalendarStageBreakdownRow[];
  totalUniqueLeads: number;
  onDrillToLeads: (stageCode: string, employeeId?: string, rejectionReason?: string) => void;
}

export const CalendarStageBreakdownView: React.FC<CalendarStageBreakdownViewProps> = ({
  stages,
  totalUniqueLeads,
  onDrillToLeads,
}) => {
  const [expandedCode, setExpandedCode] = useState<string | null>(() => {
    const first = stages.find((s) => s.count > 0);
    return first ? first.stageCode : null;
  });

  if (totalUniqueLeads === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <Layers className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#0F172A]">
          No qualifying leads recorded on this date
        </p>
        <p className="text-xs text-[#475569] mt-1">
          Select another date or switch to Month View to inspect the full pipeline.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {stages.map((st) => {
        const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
        const isExpanded = expandedCode === st.stageCode;

        return (
          <div
            key={st.stageCode}
            className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setExpandedCode(isExpanded ? null : st.stageCode)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${style.dotCls}`} />
                <span className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                  {st.label}
                </span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${style.badgeCls}`}>
                  {st.count}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {st.count > 0 && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDrillToLeads(st.stageCode);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        onDrillToLeads(st.stageCode);
                      }
                    }}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline px-2 py-0.5"
                  >
                    View Leads
                  </span>
                )}
                {isExpanded ? (
                  <ChevronDown className="h-4 w-4 text-[#475569]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#475569]" />
                )}
              </div>
            </button>

            {isExpanded && (
              <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 space-y-2.5">
                {st.stageCode === 'REJECTED' && st.rejectionReasons && (
                  <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[#E2E8F0]">
                    {st.rejectionReasons.map((rr) => (
                      <button
                        key={rr.code}
                        type="button"
                        disabled={rr.count === 0}
                        onClick={() => onDrillToLeads('REJECTED', undefined, rr.code)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          rr.count > 0
                            ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] hover:bg-red-100 cursor-pointer'
                            : 'bg-white text-slate-400 border-[#E2E8F0] cursor-default'
                        }`}
                      >
                        {rr.label}: {rr.count}
                      </button>
                    ))}
                  </div>
                )}

                {st.employees.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {st.employees.map((emp) => (
                      <button
                        key={emp.employeeId}
                        type="button"
                        onClick={() => onDrillToLeads(st.stageCode, emp.employeeId)}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#2563EB] px-3 py-2 text-left cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A] truncate">
                            {emp.employeeName}
                          </p>
                          <p className="text-[10px] text-[#475569]">{getRoleLabel(emp.role)}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${style.badgeCls}`}>
                          {emp.count}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#475569]">No leads in this stage on the selected date.</p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

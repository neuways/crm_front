import React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import { CalendarCompletedRecord } from '../../../types/calendar.types.js';
import { formatShortDate } from '../calendarUtils.js';

export interface CalendarCompletedHistoryViewProps {
  items: CalendarCompletedRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  onPageChange: (page: number) => void;
  onViewLeadDetails: (enquiryId: string, canView: boolean) => void;
  isContactMasked: boolean;
}

export const CalendarCompletedHistoryView: React.FC<CalendarCompletedHistoryViewProps> = ({
  items,
  pagination,
  onPageChange,
  onViewLeadDetails,
  isContactMasked,
}) => {
  if (items.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <CheckCircle2 className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#0F172A]">
          No completed follow-ups recorded in this period
        </p>
        <p className="text-xs text-[#475569] mt-1">
          Actual completed follow-up activities appear here and are never mixed into Pending.
        </p>
      </div>
    );
  }

  const startItem = (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="space-y-3">
      {/* Desktop Table */}
      <div className="hidden lg:block bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-3">Customer &amp; Mobile</th>
                <th className="py-3 px-3">Completed Date &amp; Time</th>
                <th className="py-3 px-3">Purpose / Outcome</th>
                <th className="py-3 px-3">Current Stage</th>
                <th className="py-3 px-3">Performed By</th>
                <th className="py-3 px-3">Notes / Remark</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs">
              {items.map((item, idx) => (
                <tr key={item.taskId} className="hover:bg-[#F8FAFC] align-top">
                  <td className="py-3 px-3 text-center text-[#475569] tabular-nums">
                    {startItem + idx}
                  </td>
                  <td className="py-3 px-3">
                    <p className="font-bold text-[#0F172A]">{item.customerName}</p>
                    <p className="text-[11px] text-[#475569] tabular-nums mt-0.5">{item.mobile}</p>
                    {item.projectName !== '—' && (
                      <p className="text-[11px] text-slate-500 truncate max-w-[190px]">{item.projectName}</p>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <p className="font-semibold text-[#0F172A]">{formatShortDate(item.completedDate)}</p>
                    <p className="text-[11px] text-[#475569] mt-0.5">{item.completedTime} IST</p>
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                      {item.purpose}
                    </span>
                    <p className="text-[11px] font-medium text-[#0F172A] mt-1">{item.outcomeLabel}</p>
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-[#0F172A] border border-[#E2E8F0]">
                      {item.currentStageLabel}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <p className="font-semibold text-[#0F172A]">{item.performedByName}</p>
                    {item.assignedToName !== '—' && item.assignedToName !== item.performedByName && (
                      <p className="text-[10px] text-[#475569]">Owner: {item.assignedToName}</p>
                    )}
                  </td>
                  <td className="py-3 px-3 max-w-[240px]">
                    <p className="text-[11px] text-[#475569] line-clamp-2">{item.notes}</p>
                  </td>
                  <td className="py-3 px-3 text-right">
                    {!isContactMasked && item.canViewLeadDetails ? (
                      <button
                        type="button"
                        onClick={() => onViewLeadDetails(item.enquiryId, item.canViewLeadDetails)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#0F172A] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </button>
                    ) : (
                      <span className="text-[10px] text-[#475569]">History</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="lg:hidden space-y-2.5">
        {items.map((item) => (
          <div
            key={item.taskId}
            className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0F172A] truncate">{item.customerName}</p>
                <p className="text-xs text-[#475569] tabular-nums">{item.mobile}</p>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] shrink-0">
                Completed
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-[#475569]">
              <div>
                <span className="block text-[10px] uppercase font-semibold text-slate-400">Completed At</span>
                <span className="font-semibold text-[#0F172A]">
                  {formatShortDate(item.completedDate)} • {item.completedTime}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase font-semibold text-slate-400">Outcome</span>
                <span className="font-medium text-[#0F172A]">{item.outcomeLabel}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase font-semibold text-slate-400">Performed By</span>
                <span className="font-medium text-[#0F172A]">{item.performedByName}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase font-semibold text-slate-400">Stage</span>
                <span className="font-medium text-[#0F172A]">{item.currentStageLabel}</span>
              </div>
            </div>
            {item.notes && item.notes !== '—' && (
              <p className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 line-clamp-2">
                {item.notes}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Pagination */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#475569]">
        <span>
          Showing <strong className="text-[#0F172A] tabular-nums">{startItem}</strong>–
          <strong className="text-[#0F172A] tabular-nums">{endItem}</strong> of{' '}
          <strong className="text-[#0F172A] tabular-nums">{pagination.total}</strong> completed follow-up
          {pagination.total === 1 ? '' : 's'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>
          <span className="font-semibold text-[#0F172A] tabular-nums">
            Page {pagination.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  Eye,
  PhoneCall,
  ChevronLeft,
  ChevronRight,
  FileSearch,
} from 'lucide-react';
import { CalendarLeadRecord } from '../../../types/calendar.types.js';
import { CALENDAR_COLORS, STAGE_COLORS, formatShortDate } from '../calendarUtils.js';

export interface CalendarLeadDetailsViewProps {
  leads: CalendarLeadRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  onPageChange: (page: number) => void;
  onViewLeadDetails: (lead: CalendarLeadRecord) => void;
  onOpenFollowUp: (lead: CalendarLeadRecord) => void;
  isContactMasked: boolean;
  isNewLeadsMode?: boolean;
}

function getStatusPill(status: CalendarLeadRecord['followUpStatus']) {
  if (status === 'NEW_LEAD') {
    return { label: 'New Lead', cls: CALENDAR_COLORS.newLeads.pillCls };
  }
  if (status === 'PENDING') {
    return { label: 'Pending', cls: CALENDAR_COLORS.pending.pillCls };
  }
  if (status === 'TODAY') {
    return { label: "Today's", cls: CALENDAR_COLORS.today.pillCls };
  }
  if (status === 'FUTURE') {
    return { label: 'Future', cls: CALENDAR_COLORS.future.pillCls };
  }
  if (status === 'COMPLETED') {
    return { label: 'Completed', cls: CALENDAR_COLORS.completed.pillCls };
  }
  return { label: 'Historical', cls: CALENDAR_COLORS.completed.pillCls };
}

export const CalendarLeadDetailsView: React.FC<CalendarLeadDetailsViewProps> = ({
  leads,
  pagination,
  onPageChange,
  onViewLeadDetails,
  onOpenFollowUp,
  isContactMasked,
  isNewLeadsMode = false,
}) => {
  if (leads.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <FileSearch className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#0F172A]">
          {isNewLeadsMode
            ? 'No untouched New Leads created in this period'
            : 'No matching follow-up leads found'}
        </p>
        <p className="text-xs text-[#475569] mt-1">
          Adjust your filters, date range, or search criteria to see matching records.
        </p>
      </div>
    );
  }

  const startItem = (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);
  const showingNew = isNewLeadsMode || leads.every((l) => l.isNewLead);

  return (
    <div className="space-y-3">
      {/* Desktop Table */}
      <div className="hidden lg:block bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[1040px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-3">Customer &amp; Mobile</th>
                <th className="py-3 px-3">{showingNew ? 'Property & Source' : 'Property & Budget'}</th>
                <th className="py-3 px-3">{showingNew ? 'Created (IST)' : 'Schedule'}</th>
                <th className="py-3 px-3">Current Stage</th>
                <th className="py-3 px-3">{showingNew ? 'Status' : 'Latest Interaction'}</th>
                {!showingNew && <th className="py-3 px-3">Status</th>}
                <th className="py-3 px-3">Owner &amp; Hierarchy</th>
                <th className="py-3 px-3">Latest Remark</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs">
              {leads.map((lead, idx) => {
                const pill = getStatusPill(lead.followUpStatus);
                return (
                  <tr key={lead.enquiryId} className="hover:bg-[#F8FAFC] transition-colors align-top">
                    <td className="py-3 px-3 text-center text-[#475569] tabular-nums">
                      {startItem + idx}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-[#0F172A]">{lead.customerName}</p>
                      <p className="text-[11px] text-[#475569] mt-0.5 tabular-nums">{lead.mobile}</p>
                      {lead.leadId && (
                        <p className="text-[9.5px] font-mono text-slate-400 mt-0.5">ID: {lead.leadId}</p>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-[#0F172A]">{lead.projectName}</p>
                      <p className="text-[11px] text-[#475569] mt-0.5">
                        {lead.isNewLead ? lead.source || '—' : lead.budget}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {lead.isNewLead ? (
                        <>
                          <p className="font-semibold text-[#0F172A]">
                            {lead.createdAtDate ? formatShortDate(lead.createdAtDate) : '—'}
                          </p>
                          <p className="text-[11px] text-[#7C3AED] font-medium mt-0.5">
                            {lead.createdAtTime || '—'}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold text-[#0F172A]">{formatShortDate(lead.scheduledDate)}</p>
                          <p className="text-[11px] text-[#475569] mt-0.5">{lead.scheduledTime}</p>
                          {lead.actualActivityTime && (
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Act: {lead.actualActivityTime}
                            </p>
                          )}
                        </>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                          (STAGE_COLORS[lead.currentStageCode] || STAGE_COLORS.CONNECTED).badgeCls
                        }`}
                      >
                        {lead.isNewLead ? 'New Lead' : lead.currentStageLabel}
                      </span>
                      {lead.historicalStageLabel && (
                        <p className="text-[10px] text-[#475569] mt-1">
                          Hist: <strong>{lead.historicalStageLabel}</strong>
                        </p>
                      )}
                    </td>
                    {showingNew ? (
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${CALENDAR_COLORS.newLeads.pillCls}`}>
                          Untouched
                        </span>
                      </td>
                    ) : (
                      <>
                        <td className="py-3 px-3">
                          <span className="text-[11px] font-medium text-[#475569]">
                            {lead.latestInteractionLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${pill.cls}`}>
                            {pill.label}
                          </span>
                          {lead.overdueLabel && lead.followUpStatus === 'PENDING' && (
                            <p className="text-[10px] text-[#DC2626] mt-0.5">{lead.overdueLabel}</p>
                          )}
                        </td>
                      </>
                    )}
                    <td className="py-3 px-3">
                      <p className="font-semibold text-[#0F172A]">{lead.assignedToName}</p>
                      {lead.teamLeaderName !== '—' && (
                        <p className="text-[10px] text-[#475569]">TL: {lead.teamLeaderName}</p>
                      )}
                      {lead.managerName !== '—' && (
                        <p className="text-[10px] text-[#475569]">Mgr: {lead.managerName}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[200px]">
                      <p className="text-[11px] text-[#475569] line-clamp-2">{lead.latestRemark}</p>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {!isContactMasked ? (
                        <div className="inline-flex items-center gap-1.5">
                          {lead.canViewLeadDetails && (
                            <button
                              type="button"
                              onClick={() => onViewLeadDetails(lead)}
                              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0F172A] cursor-pointer"
                              title="View Lead Details"
                              aria-label={`View details for ${lead.customerName}`}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {lead.canEditFollowUp && (
                            <button
                              type="button"
                              onClick={() => onOpenFollowUp(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <PhoneCall className="h-3 w-3" />
                              <span>Follow-up</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] font-medium text-[#475569]">Read-only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tablet & Mobile Lead Cards */}
      <div className="lg:hidden space-y-2.5">
        {leads.map((lead) => {
          const pill = getStatusPill(lead.followUpStatus);
          return (
            <div
              key={lead.enquiryId}
              className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A] truncate">{lead.customerName}</p>
                  <p className="text-xs text-[#475569] tabular-nums mt-0.5">{lead.mobile}</p>
                </div>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${pill.cls}`}>
                  {pill.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    lead.isNewLead
                      ? CALENDAR_COLORS.newLeads.pillCls
                      : 'bg-slate-100 text-[#0F172A] border border-[#E2E8F0]'
                  }`}
                >
                  {lead.isNewLead ? 'New Lead' : lead.currentStageLabel}
                </span>
                {!lead.isNewLead && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-white text-[#475569] border border-[#E2E8F0]">
                    Last: {lead.latestInteractionLabel}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#475569]">
                <div>
                  <span className="block text-[10px] uppercase font-semibold text-slate-400">
                    {lead.isNewLead ? 'Created (IST)' : 'Schedule'}
                  </span>
                  <span className="font-semibold text-[#0F172A]">
                    {lead.isNewLead
                      ? `${lead.createdAtDate ? formatShortDate(lead.createdAtDate) : '—'} • ${lead.createdAtTime || '—'}`
                      : `${formatShortDate(lead.scheduledDate)} • ${lead.scheduledTime}`}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-semibold text-slate-400">Property</span>
                  <span className="font-medium text-[#0F172A] truncate block">{lead.projectName}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-semibold text-slate-400">
                    {lead.isNewLead ? 'Lead Source' : 'Budget'}
                  </span>
                  <span className="font-medium text-[#0F172A]">
                    {lead.isNewLead ? lead.source || '—' : lead.budget}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-semibold text-slate-400">Assigned To</span>
                  <span className="font-semibold text-[#0F172A]">{lead.assignedToName}</span>
                </div>
              </div>

              {lead.latestRemark && lead.latestRemark !== '—' && (
                <p className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 line-clamp-2">
                  {lead.latestRemark}
                </p>
              )}

              {!isContactMasked && (
                <div className="flex items-center gap-2 pt-1">
                  {lead.canViewLeadDetails && (
                    <button
                      type="button"
                      onClick={() => onViewLeadDetails(lead)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View Details</span>
                    </button>
                  )}
                  {lead.canEditFollowUp && (
                    <button
                      type="button"
                      onClick={() => onOpenFollowUp(lead)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      <span>Follow-up</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#475569]">
        <span>
          Showing <strong className="text-[#0F172A] tabular-nums">{startItem}</strong>–
          <strong className="text-[#0F172A] tabular-nums">{endItem}</strong> of{' '}
          <strong className="text-[#0F172A] tabular-nums">{pagination.total}</strong> lead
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

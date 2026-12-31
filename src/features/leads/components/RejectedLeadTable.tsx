import React, { useState, useEffect } from 'react';
import {
  XCircle,
  ArrowRight,
  Calendar,
  User,
  Building,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { StatusBadge } from '../../../components/ui/StatusBadge.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { IEnquiry } from '../../../types/enquiry.types.js';
import { getWorkflowStageMeta } from '../../../utils/followUpOutcome.js';

export type RejectedTableOutcomeFilter =
  | 'ALL'
  | 'JUNK'
  | 'NOT_INTERESTED'
  | 'DEAL_LOST'
  | 'BOOKED_OTHER'
  | 'BOOKED_BY_SOMEONE'
  | 'BOOKED_OUTER_SIDE'
  | 'REJECTED'
  | 'LEGACY';

export type ResolvedRejectionBucketKey =
  | 'JUNK'
  | 'NOT_INTERESTED'
  | 'DEAL_LOST'
  | 'BOOKED_OTHER'
  | 'BOOKED_BY_SOMEONE'
  | 'LEGACY';

/**
 * Mirrors server `currentStageResolver.ts` rejection reason classification exactly.
 * Never invents a missing historical reason for legacy records.
 */
export function resolveRejectedLeadStageReason(lead: IEnquiry): {
  key: ResolvedRejectionBucketKey;
  label: string;
} {
  const ct = String(lead.rejection?.closureType || '').trim().toUpperCase();
  const outcome = String(lead.lastFollowUpOutcome || '').trim().toUpperCase();
  const reason = String(lead.rejection?.reason || '').trim();

  if (ct === 'DEAL_LOST' || outcome === 'DEAL_LOST') {
    return { key: 'DEAL_LOST', label: 'Deal Lost' };
  }
  if (ct === 'JUNK' || outcome === 'JUNK' || /\bjunk\b/i.test(reason)) {
    return { key: 'JUNK', label: 'Junk' };
  }
  if (
    ct === 'BOOKED_BY_SOMEONE' ||
    /booked\s*by\s*someone|external\s*broker/i.test(reason)
  ) {
    return { key: 'BOOKED_BY_SOMEONE', label: 'Booked by Someone' };
  }
  if (
    ct === 'BOOKED_OTHER' ||
    ct === 'BOOKED_OUTER_SIDE' ||
    outcome === 'BOOKED_OTHER' ||
    outcome === 'BOOKED_OUTER_SIDE' ||
    /booked\s*other|booked\s*in\s*outer\s*side|another\s*builder/i.test(reason)
  ) {
    return { key: 'BOOKED_OTHER', label: 'Booked Other' };
  }
  if (outcome === 'NOT_INTERESTED' || /not\s*interested/i.test(reason)) {
    return { key: 'NOT_INTERESTED', label: 'Not Interested' };
  }
  return { key: 'LEGACY', label: 'Rejected' };
}

const normalizeOutcomeFilterValue = (
  raw: RejectedTableOutcomeFilter,
): 'ALL' | ResolvedRejectionBucketKey => {
  if (raw === 'BOOKED_OUTER_SIDE') return 'BOOKED_OTHER';
  if (raw === 'REJECTED') return 'ALL';
  return raw;
};

const RED_BADGE_CLS = 'bg-red-50 text-red-700 border-red-200';
const RED_PILL_ACTIVE_CLS = 'bg-red-700 text-white';
const RED_PILL_IDLE_CLS = 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100';

export interface RejectedLeadTableProps {
  leads: IEnquiry[];
  isLoading?: boolean;
  error?: string | null;
  totalCount?: number;
  initialOutcomeFilter?: RejectedTableOutcomeFilter;
  onRetry?: () => void;
  onViewDetails: (lead: IEnquiry) => void;
}

export const RejectedLeadTable: React.FC<RejectedLeadTableProps> = ({
  leads,
  isLoading = false,
  error = null,
  totalCount,
  initialOutcomeFilter = 'ALL',
  onRetry,
  onViewDetails,
}) => {
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | ResolvedRejectionBucketKey>(() =>
    normalizeOutcomeFilterValue(initialOutcomeFilter),
  );

  useEffect(() => {
    setOutcomeFilter(normalizeOutcomeFilterValue(initialOutcomeFilter));
    setCurrentPage(1);
  }, [initialOutcomeFilter]);
  const pageSize = 10;

  const classifiedLeads = leads.map((lead) => ({
    lead,
    resolved: resolveRejectedLeadStageReason(lead),
  }));

  const countByKey = (key: ResolvedRejectionBucketKey) =>
    classifiedLeads.filter((item) => item.resolved.key === key).length;

  const junkCount = countByKey('JUNK');
  const notInterestedCount = countByKey('NOT_INTERESTED');
  const dealLostCount = countByKey('DEAL_LOST');
  const bookedOtherCount = countByKey('BOOKED_OTHER');
  const bookedBySomeoneCount = countByKey('BOOKED_BY_SOMEONE');
  const legacyCount = countByKey('LEGACY');

  const filteredItems = classifiedLeads.filter(({ resolved }) => {
    if (outcomeFilter === 'ALL') return true;
    return resolved.key === outcomeFilter;
  });
  const filteredLeads = filteredItems.map((i) => i.lead);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIdx = filteredLeads.length === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endIdx = Math.min(safeCurrentPage * pageSize, filteredLeads.length);
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <Card className="mb-6" noPadding>
      {/* Header */}
      <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-edge">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600 shrink-0" aria-hidden="true" />
          <h2 className="text-base sm:text-lg font-bold text-content-primary">
            Rejected &amp; Lost Leads
          </h2>
          <StatusBadge
            label={`${totalCount !== undefined ? totalCount : leads.length} Records`}
            variant="warning"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onRetry && (
            <Button
              size="sm"
              variant="outline"
              icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
              onClick={onRetry}
              disabled={isLoading}
              className="min-h-[40px] w-full sm:w-auto justify-center"
            >
              Refresh
            </Button>
          )}
        </div>
      </div>

      {/* Rejection Reason Filter Pills (All 5 approved reasons + legacy fallback) */}
      {!isLoading && !error && leads.length > 0 && (
        <div className="px-4 sm:px-5 py-3 bg-surface-subtle border-b border-edge flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-content-muted text-[11px] uppercase tracking-wider mr-1">
            Rejection Reason:
          </span>
          <button
            type="button"
            data-testid="rejected-filter-all"
            onClick={() => { setOutcomeFilter('ALL'); setCurrentPage(1); }}
            className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              outcomeFilter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-surface-card border border-edge text-content-secondary hover:bg-surface-hover'
            }`}
          >
            All Rejected ({leads.length})
          </button>
          <button
            type="button"
            data-testid="rejected-filter-junk"
            onClick={() => { setOutcomeFilter('JUNK'); setCurrentPage(1); }}
            className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              outcomeFilter === 'JUNK' ? RED_PILL_ACTIVE_CLS : RED_PILL_IDLE_CLS
            }`}
          >
            Junk ({junkCount})
          </button>
          <button
            type="button"
            data-testid="rejected-filter-not-interested"
            onClick={() => { setOutcomeFilter('NOT_INTERESTED'); setCurrentPage(1); }}
            className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              outcomeFilter === 'NOT_INTERESTED' ? RED_PILL_ACTIVE_CLS : RED_PILL_IDLE_CLS
            }`}
          >
            Not Interested ({notInterestedCount})
          </button>
          <button
            type="button"
            data-testid="rejected-filter-deal-lost"
            onClick={() => { setOutcomeFilter('DEAL_LOST'); setCurrentPage(1); }}
            className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              outcomeFilter === 'DEAL_LOST' ? RED_PILL_ACTIVE_CLS : RED_PILL_IDLE_CLS
            }`}
          >
            Deal Lost ({dealLostCount})
          </button>
          <button
            type="button"
            data-testid="rejected-filter-booked-other"
            onClick={() => { setOutcomeFilter('BOOKED_OTHER'); setCurrentPage(1); }}
            className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              outcomeFilter === 'BOOKED_OTHER' ? RED_PILL_ACTIVE_CLS : RED_PILL_IDLE_CLS
            }`}
          >
            Booked Other ({bookedOtherCount})
          </button>
          <button
            type="button"
            data-testid="rejected-filter-booked-by-someone"
            onClick={() => { setOutcomeFilter('BOOKED_BY_SOMEONE'); setCurrentPage(1); }}
            className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              outcomeFilter === 'BOOKED_BY_SOMEONE' ? RED_PILL_ACTIVE_CLS : RED_PILL_IDLE_CLS
            }`}
          >
            Booked by Someone ({bookedBySomeoneCount})
          </button>
          {(legacyCount > 0 || outcomeFilter === 'LEGACY') && (
            <button
              type="button"
              data-testid="rejected-filter-legacy"
              onClick={() => { setOutcomeFilter('LEGACY'); setCurrentPage(1); }}
              className={`min-h-[36px] sm:min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                outcomeFilter === 'LEGACY' ? RED_PILL_ACTIVE_CLS : RED_PILL_IDLE_CLS
              }`}
            >
              Rejected (Legacy) ({legacyCount})
            </button>
          )}
        </div>
      )}

      {/* Body States */}
      {isLoading ? (
        <LoadingState message="Fetching rejected / lost enquiries from backend..." rows={5} />
      ) : error ? (
        <div className="p-6">
          <ErrorState message={error} onRetry={onRetry} />
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          title="No Rejected / Lost Leads"
          description="There are currently no enquiries marked as rejected or lost in the database."
        />
      ) : (
        <>
          {/* Mobile Closed / Rejected Lead Cards (< 768px) */}
          <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
            {filteredLeads.length === 0 ? (
              <div className="py-8 text-center text-xs text-content-muted">
                No closed leads match the selected &quot;{outcomeFilter}&quot; filter.
              </div>
            ) : (
              filteredItems
                .slice((safeCurrentPage - 1) * pageSize, safeCurrentPage * pageSize)
                .map(({ lead, resolved }) => {
                  const reason = lead.rejection?.reason || resolved.label;
                  const remarks = lead.rejection?.remarks || '—';
                  const dateStr = lead.rejection?.rejectedAt
                    ? new Date(lead.rejection.rejectedAt).toLocaleString('en-IN')
                    : new Date(lead.updatedAt).toLocaleString('en-IN');
                  const assignedName =
                    typeof lead.assignedTo === 'object' && lead.assignedTo
                      ? lead.assignedTo.name
                      : lead.assignedToName || 'Unassigned';
                  const names = (lead.name || 'Prospect').split(' ');
                  const initials = ((names[0]?.[0] || 'N') + (names[1]?.[0] || '')).toUpperCase();

                  return (
                    <div
                      key={lead.id || lead._id}
                      className="rounded-xl border border-edge bg-surface-card p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="h-8 w-8 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 bg-red-100 text-red-700">
                            {initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-sm text-content-primary truncate">
                              {lead.name}
                            </div>
                            {lead.projectName && (
                              <div className="text-[11px] text-content-muted truncate">
                                {lead.projectName}
                              </div>
                            )}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap shrink-0 ${RED_BADGE_CLS}`}
                        >
                          {resolved.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs pt-2.5 border-t border-edge-subtle">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                            Reason
                          </span>
                          <span className="font-semibold text-content-primary break-words">
                            {reason}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                            Assigned To
                          </span>
                          <span className="font-semibold text-brand-primary block truncate">
                            {assignedName}
                          </span>
                        </div>
                        <div className="min-w-0 col-span-2">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                            Closed At
                          </span>
                          <span className="text-[11px] text-content-secondary">{dateStr}</span>
                        </div>
                        {remarks !== '—' && (
                          <div className="min-w-0 col-span-2">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                              Remarks
                            </span>
                            <p className="text-xs text-content-secondary break-words">{remarks}</p>
                          </div>
                        )}
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        icon={<ArrowRight className="h-3.5 w-3.5" />}
                        onClick={() => onViewDetails(lead)}
                        className="w-full min-h-[40px] justify-center"
                      >
                        View Details
                      </Button>
                    </div>
                  );
                })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                  <th scope="col" className="py-3.5 pl-6 pr-3 w-14">
                    Sr. No.
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[210px]">
                    Lead &amp; Contact
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[185px]">
                    Ownership &amp; Hierarchy
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[130px]">
                    Previous Stage
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[150px]">
                    Current Stage
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[160px]">
                    Latest Interaction / Reason
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[170px]">
                    Last Remark
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[150px]">
                    Rejection Date &amp; Time
                  </th>
                  <th scope="col" className="py-3.5 pl-3 pr-6 text-right min-w-[120px]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-xs text-content-muted">
                      No closed leads match the selected &quot;{outcomeFilter}&quot; filter.
                    </td>
                  </tr>
                ) : (
                  filteredItems
                    .slice((safeCurrentPage - 1) * pageSize, safeCurrentPage * pageSize)
                    .map(({ lead, resolved }, index) => {
                    const srNo = String((safeCurrentPage - 1) * pageSize + index + 1).padStart(2, '0');

                    // Assigned agent & hierarchy metadata (never invent missing values)
                    const leadIdStr = String(lead.id || (lead as any)._id || '');
                    const leadRefShort = leadIdStr ? leadIdStr.slice(-8).toUpperCase() : '—';
                    const assignedName =
                      typeof lead.assignedTo === 'object' && lead.assignedTo
                        ? (lead.assignedTo as any).name
                        : lead.assignedToName || 'Unassigned';
                    const hierarchy = (lead as any).reportingHierarchy;
                    const teamLeaderName = hierarchy?.teamLeader?.name || (lead as any).teamLeaderName || null;
                    const managerName = hierarchy?.manager?.name || (lead as any).reportingManagerName || null;
                    const createdByName = (lead as any).createdByName || null;
                    const assignedByName = (lead as any).assignedByName || null;
                    const latestInteraction = lead.lastFollowUpOutcome
                      ? String(lead.lastFollowUpOutcome).replace(/_/g, ' ')
                      : null;

                    // Previous stage formatting
                    const prevStage = lead.rejection?.previousStage || lead.currentStage || 'FOLLOW_UP';
                    const stageBadge = getWorkflowStageMeta(prevStage);

                    // Rejection reason & remark
                    const reason = lead.rejection?.reason || resolved.label;
                    const remarks =
                      lead.rejection?.remarks ||
                      (lead as any).lastRemark ||
                      (lead as any).remark ||
                      '—';

                    // Rejection date
                    const dateStr = lead.rejection?.rejectedAt
                      ? new Date(lead.rejection.rejectedAt).toLocaleString('en-IN')
                      : new Date(lead.updatedAt).toLocaleString('en-IN');

                    // Initials
                    const names = (lead.name || 'Prospect').split(' ');
                    const initials = ((names[0]?.[0] || 'N') + (names[1]?.[0] || '')).toUpperCase();

                    return (
                      <tr
                        key={lead.id || (lead as any)._id}
                        className="hover:bg-surface-table-hover transition-colors duration-100 group"
                      >
                        {/* 1. Sr. No. */}
                        <td className="py-3.5 pl-6 pr-3 font-semibold text-content-subtle text-xs">
                          {srNo}
                        </td>

                        {/* 2. Lead ID, Customer Name, Mobile, Project, Source */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-start gap-2.5">
                            <div className="h-7 w-7 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 bg-red-100 text-red-700 mt-0.5">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <span className="font-semibold text-content-primary block">
                                {lead.name}
                              </span>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] text-content-muted">
                                <span className="font-mono" title={leadIdStr}>ID: {leadRefShort}</span>
                                {lead.mobile && <span>{lead.mobile}</span>}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] text-content-muted">
                                {lead.projectName && (
                                  <span className="font-medium text-slate-600 flex items-center gap-0.5">
                                    <Building className="h-2.5 w-2.5" />
                                    {lead.projectName}
                                  </span>
                                )}
                                {lead.source && (
                                  <span className="text-slate-500">· {lead.source}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 3. Ownership & Reporting Hierarchy */}
                        <td className="py-3.5 px-3 text-[11px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-brand-primary border border-blue-200 font-semibold text-[11px]">
                            <User className="h-3 w-3" />
                            {assignedName}
                          </span>
                          <div className="mt-1 space-y-0.5 text-[10px] text-content-muted">
                            {teamLeaderName && <div>TL: {teamLeaderName}</div>}
                            {managerName && <div>Mgr: {managerName}</div>}
                            {createdByName && <div>Created: {createdByName}</div>}
                            {assignedByName && <div>Assigned by: {assignedByName}</div>}
                          </div>
                        </td>

                        {/* 4. Previous Workflow Stage */}
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${stageBadge.cls}`}
                          >
                            {stageBadge.label}
                          </span>
                        </td>

                        {/* 5. Current Stage (Exact rejection reason in RED) */}
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${RED_BADGE_CLS}`}
                          >
                            {resolved.key === 'DEAL_LOST' ? (
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                            ) : (
                              <XCircle className="h-3 w-3 shrink-0" />
                            )}
                            {resolved.label}
                          </span>
                        </td>

                        {/* 6. Latest Interaction / Rejection Reason */}
                        <td className="py-3.5 px-3 text-xs text-content-secondary">
                          <span className="font-medium text-content-primary block">{reason}</span>
                          {latestInteraction && (
                            <span className="text-[10px] text-content-muted block mt-0.5">
                              Last: {latestInteraction}
                            </span>
                          )}
                        </td>

                        {/* 6. Remarks */}
                        <td className="py-3.5 px-3 text-xs text-content-secondary max-w-[200px] truncate" title={remarks}>
                          {remarks}
                        </td>

                        {/* 7. Rejection Date & Time */}
                        <td className="py-3.5 px-3 text-xs text-content-muted">
                          <div className="flex items-center gap-1 text-[11px]">
                            <Calendar className="h-3 w-3 text-slate-400 shrink-0" />
                            <span>{dateStr}</span>
                          </div>
                        </td>

                        {/* 8. Action */}
                        <td className="py-3.5 pl-3 pr-6 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<ArrowRight className="h-3 w-3" />}
                            onClick={() => onViewDetails(lead)}
                            className="py-1 px-3 text-xs shadow-xs"
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer: Pagination */}
          <div className="p-4 px-4 sm:px-6 border-t border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-content-muted">
            <div>
              Showing <span className="font-semibold text-content-primary">{startIdx}</span> to{' '}
              <span className="font-semibold text-content-primary">{endIdx}</span> of{' '}
              <span className="font-semibold text-content-primary">{filteredLeads.length}</span> records
              {outcomeFilter !== 'ALL' && ` (filtered from ${leads.length} total)`}
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safeCurrentPage === 1}
                  className="min-h-[36px] min-w-[36px] px-2 py-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                {pageNumbers.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCurrentPage(p)}
                    className={`min-h-[36px] min-w-[36px] px-2.5 py-1 rounded text-xs font-semibold ${
                      safeCurrentPage === p
                        ? 'bg-brand-primary text-white'
                        : 'text-content-muted hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safeCurrentPage === totalPages}
                  className="min-h-[36px] min-w-[36px] px-2 py-1"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
};

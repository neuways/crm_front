import React from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Lock,
  ExternalLink,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import type { DrilldownLeadRow } from '../../../types/team-performance.types.js';
import { formatLeadSourceLabel } from '../../../types/enquiry.types.js';
import { formatIstDateTimeDisplay } from '../../../utils/followUpValidation.js';

export interface EmployeeLeadDrilldownSectionProps {
  sectionRef?: React.Ref<HTMLDivElement>;
  activeLabel: string;
  metricType: string | null;
  leads: DrilldownLeadRow[];
  total: number;
  page: number;
  limit?: number;
  totalPages: number;
  search: string;
  stageFilter: string;
  isLoading: boolean;
  error: string | null;
  rolePrefix: string;
  onSearchChange: (val: string) => void;
  onStageFilterChange: (val: string) => void;
  onPageChange: (nextPage: number) => void;
  onClearDrilldown: () => void;
  onRetry: () => void;
}

function buildPageNumbers(
  current: number,
  totalPages: number
): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis-right');
  pages.push(totalPages);
  return pages;
}

const STAGE_OPTIONS = [
  'ALL',
  'NEW_LEAD',
  'CONNECTED',
  'DETAILS_SHARED',
  'MEETING_PLAN',
  'SITE_VISIT_PLAN',
  'MEETING_DONE',
  'SITE_VISIT_COMPLETED',
  'NEGOTIATION',
  'DEAL_DONE',
  'REJECTED',
  'JUNK',
  'NOT_INTERESTED',
  'DEAL_LOST',
  'BOOKED_OTHER',
  'BOOKED_BY_SOMEONE',
  'DNC',
];

const REJECTED_STAGE_CODES = new Set([
  'REJECTED',
  'JUNK',
  'NOT_INTERESTED',
  'DEAL_LOST',
  'BOOKED_OTHER',
  'BOOKED_BY_SOMEONE',
  'BOOKED_OUTER_SIDE',
  'BOOKED_OUTSIDE',
]);

const STAGE_LABELS: Record<string, string> = {
  NEW_LEAD: 'New',
  NEW_NO_INTERACTION: 'New',
  CONNECTED: 'Connected & Discussed',
  DETAILS_SHARED: 'Details Shared',
  MEETING_PLAN: 'Meeting Planned',
  MEETING_SCHEDULED: 'Meeting Planned',
  SITE_VISIT_PLAN: 'Site Visit Planned',
  SITE_VISIT_PLANNED: 'Site Visit Planned',
  MEETING_DONE: 'Meeting Done',
  SITE_VISIT_COMPLETED: 'Site Visit Done',
  NEGOTIATION: 'Negotiation',
  DEAL_DONE: 'Deal Done',
  REJECTED: 'Rejected (All)',
  JUNK: 'Junk',
  NOT_INTERESTED: 'Not Interested',
  DEAL_LOST: 'Deal Lost',
  BOOKED_OTHER: 'Booked Other',
  BOOKED_BY_SOMEONE: 'Booked by Someone',
  BOOKED_OUTER_SIDE: 'Booked Other',
  DNC: 'Do Not Contact',
};

function formatStageLabel(stage: string, explicitLabel?: string): string {
  if (explicitLabel && explicitLabel.trim()) {
    return explicitLabel.trim();
  }
  const normalized = String(stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (normalized === 'REJECTED') {
    return 'Rejected';
  }
  if (STAGE_LABELS[normalized]) {
    return STAGE_LABELS[normalized];
  }
  return String(stage || '').replace(/_/g, ' ');
}

function getStageBadgeClasses(stage: string, isRejectedFlag?: boolean): string {
  const normalized = String(stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (isRejectedFlag || REJECTED_STAGE_CODES.has(normalized)) {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  return 'bg-blue-50 text-brand-primary border-blue-200';
}

export const EmployeeLeadDrilldownSection: React.FC<
  EmployeeLeadDrilldownSectionProps
> = ({
  sectionRef,
  activeLabel,
  metricType,
  leads,
  total,
  page,
  limit = 10,
  totalPages,
  search,
  stageFilter,
  isLoading,
  error,
  rolePrefix,
  onSearchChange,
  onStageFilterChange,
  onPageChange,
  onClearDrilldown,
  onRetry,
}) => {
  const workflowBase = rolePrefix ? `/${rolePrefix}/leads` : '/leads';
  const startRecord = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRecord = Math.min(page * limit, total);
  const showPaginationControls = total > limit && totalPages > 1;
  const visiblePageItems = showPaginationControls ? buildPageNumbers(page, totalPages) : [];

  return (
    <div ref={sectionRef}>
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-extrabold">
                F
              </span>
              <h2 className="text-base sm:text-lg font-bold text-content-primary">
                Detailed Lead List (Drill-Down)
              </h2>
              {metricType && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-brand-primary border border-blue-200">
                  {activeLabel} ({total})
                  <button
                    type="button"
                    onClick={onClearDrilldown}
                    aria-label="Reset drill-down filter"
                    className="hover:text-content-primary cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
            <p className="text-xs text-content-muted">
              Click any numeric counter in Sections B–E to load exact matching records here.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto">
            <div className="relative min-w-0 sm:w-56">
              <Search className="w-3.5 h-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search customer, mobile, project..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary placeholder:text-content-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              />
            </div>

            <select
              value={stageFilter}
              onChange={(e) => onStageFilterChange(e.target.value)}
              aria-label="Filter drilldown leads by stage"
              className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            >
              {STAGE_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st === 'ALL' ? 'All Stages' : st === 'REJECTED' ? 'Rejected (All)' : formatStageLabel(st)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!metricType ? (
          <EmptyState
            title="Select any metric count above to inspect leads"
            description="Every assignment count, stage count, follow-up count, and activity metric is clickable and opens its matching lead list here."
            icon={<FileSpreadsheet className="w-6 h-6" />}
          />
        ) : isLoading ? (
          <LoadingState message={`Loading ${activeLabel}...`} rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : leads.length === 0 ? (
          <EmptyState
            title="No matching leads found"
            description="No records matched this metric or search filter."
          />
        ) : (
          <>
            {/* Desktop 16-column Drill-Down Table */}
            <div className="hidden lg:block border border-edge rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[1380px]">
                <thead>
                  <tr className="bg-surface-subtle border-b border-edge text-content-muted font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">Lead ID</th>
                    <th className="py-2.5 px-3">Customer Name</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Project Name</th>
                    <th className="py-2.5 px-3">Lead Source</th>
                    <th className="py-2.5 px-3">Created By</th>
                    <th className="py-2.5 px-3">Assigned By</th>
                    <th className="py-2.5 px-3">Assigned To</th>
                    <th className="py-2.5 px-3">Assigned Date</th>
                    <th className="py-2.5 px-3">Current Stage</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Last Follow-up</th>
                    <th className="py-2.5 px-3">Last Updated By</th>
                    <th className="py-2.5 px-3">Next Follow-up</th>
                    <th className="py-2.5 px-3">Latest Remark</th>
                    <th className="py-2.5 px-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {leads.map((row) => (
                    <tr
                      key={row.leadId}
                      className="hover:bg-surface-table-hover transition-colors align-top"
                    >
                      <td className="py-3 px-3 font-mono text-[11px] text-content-muted whitespace-nowrap">
                        #{row.leadId.slice(-6).toUpperCase()}
                      </td>
                      <td className="py-3 px-3 font-semibold text-content-primary min-w-[140px]">
                        {row.isAccessRestricted ? (
                          <span className="inline-flex items-center gap-1 text-content-muted">
                            <Lock className="w-3 h-3 shrink-0" />
                            {row.customerName}
                          </span>
                        ) : row.canViewWorkflow ? (
                          <Link
                            to={`${workflowBase}/${row.leadId}/workflow`}
                            className="text-brand-primary hover:underline"
                          >
                            {row.customerName}
                          </Link>
                        ) : (
                          row.customerName
                        )}
                        {row.matchedActivityCount && row.matchedActivityCount > 0 && (
                          <span className="block text-[10px] font-semibold text-emerald-700 mt-0.5">
                            {row.matchedActivityCount} matching activit
                            {row.matchedActivityCount === 1 ? 'y' : 'ies'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {row.isAccessRestricted || !row.mobile ? (
                          <span className="text-content-subtle italic">Restricted</span>
                        ) : (
                          <LeadMobileContactActions
                            displayMobile={row.mobile}
                            rawMobile={row.mobile}
                            leadName={row.customerName}
                          />
                        )}
                      </td>
                      <td className="py-3 px-3 text-content-secondary">
                        {row.projectName || '—'}
                      </td>
                      <td className="py-3 px-3 text-content-secondary">
                        {row.leadSource ? formatLeadSourceLabel(row.leadSource) : '—'}
                      </td>
                      <td className="py-3 px-3 text-content-secondary">
                        {row.createdByName}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-content-primary block">
                          {row.assignedByName}
                        </span>
                        <span className="text-[10px] text-content-muted">
                          {row.assignedByRole}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-content-primary">
                        {row.assignedToName}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-content-secondary">
                        {row.assignmentDate
                          ? new Date(row.assignmentDate).toLocaleDateString('en-IN')
                          : '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-bold ${getStageBadgeClasses(
                            row.currentStage,
                            row.isRejected
                          )}`}
                        >
                          {formatStageLabel(row.currentStage, row.currentStageLabel)}
                        </span>
                        {!row.isAccessRestricted && row.dealCompletionAt && (
                          <span
                            data-testid="drilldown-deal-completion-time"
                            className="block text-[10px] font-semibold text-emerald-700 mt-0.5"
                          >
                            Completed: {formatIstDateTimeDisplay(row.dealCompletionAt)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${
                            row.statusLabel === 'Rejected' || row.isRejected
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : row.leadStatus === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {row.statusLabel || row.leadStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-content-secondary whitespace-nowrap">
                        {row.lastFollowUpAt ? (
                          <>
                            <span className="block">
                              {new Date(row.lastFollowUpAt).toLocaleDateString('en-IN')}
                            </span>
                            {row.lastFollowUpOutcome && (
                              <span className="text-[10px] text-content-muted">
                                {row.lastFollowUpOutcome}
                              </span>
                            )}
                          </>
                        ) : (
                          'Not contacted'
                        )}
                      </td>
                      <td className="py-3 px-3 text-content-secondary">
                        {row.lastUpdatedByName || '—'}
                      </td>
                      <td className="py-3 px-3 text-content-secondary whitespace-nowrap">
                        {row.nextFollowUpDate
                          ? `${new Date(row.nextFollowUpDate).toLocaleDateString('en-IN')}${
                              row.nextFollowUpTime ? ` ${row.nextFollowUpTime}` : ''
                            }`
                          : '—'}
                      </td>
                      <td className="py-3 px-3 max-w-[200px] text-content-secondary">
                        <span className="line-clamp-2 break-words">
                          {row.isAccessRestricted ? 'Restricted' : row.latestRemark || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {row.canViewWorkflow ? (
                          <Link
                            to={`${workflowBase}/${row.leadId}/workflow`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-brand-primary/10 text-brand-primary hover:bg-brand-primary/20"
                          >
                            View
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-content-muted">
                            <Lock className="w-3 h-3" />
                            Locked
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Drill-Down Cards */}
            <div className="lg:hidden space-y-3">
              {leads.map((row) => (
                <div
                  key={`mob-${row.leadId}`}
                  className="p-3.5 rounded-xl border border-edge bg-surface-subtle/30 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-content-primary break-words">
                        {row.customerName}
                      </div>
                      <div className="text-[11px] font-mono text-content-muted">
                        #{row.leadId.slice(-6).toUpperCase()} • {row.projectName || 'No Project'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${getStageBadgeClasses(
                        row.currentStage,
                        row.isRejected
                      )}`}
                    >
                      {formatStageLabel(row.currentStage, row.currentStageLabel)}
                    </span>
                  </div>

                  {!row.isAccessRestricted && row.mobile && (
                    <div className="text-xs">
                      <LeadMobileContactActions
                        displayMobile={row.mobile}
                        rawMobile={row.mobile}
                        leadName={row.customerName}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-surface-card p-2.5 rounded-lg border border-edge-subtle">
                    <div>
                      <span className="text-content-muted block">Created By</span>
                      <span className="font-semibold text-content-primary">{row.createdByName}</span>
                    </div>
                    <div>
                      <span className="text-content-muted block">Assigned By</span>
                      <span className="font-semibold text-content-primary">
                        {row.assignedByName} ({row.assignedByRole})
                      </span>
                    </div>
                    <div>
                      <span className="text-content-muted block">Owner</span>
                      <span className="font-semibold text-content-primary">{row.assignedToName}</span>
                    </div>
                    <div>
                      <span className="text-content-muted block">Next Follow-up</span>
                      <span className="font-semibold text-content-primary">
                        {row.nextFollowUpDate
                          ? new Date(row.nextFollowUpDate).toLocaleDateString('en-IN')
                          : '—'}
                      </span>
                    </div>
                    {!row.isAccessRestricted && row.dealCompletionAt && (
                      <div className="col-span-2">
                        <span className="text-content-muted block">Deal Completed (IST)</span>
                        <span className="font-semibold text-emerald-700">
                          {formatIstDateTimeDisplay(row.dealCompletionAt)}
                        </span>
                      </div>
                    )}
                  </div>

                  {row.latestRemark && !row.isAccessRestricted && (
                    <p className="text-xs text-content-secondary break-words">
                      Remark: {row.latestRemark}
                    </p>
                  )}

                  <div className="pt-1">
                    {row.canViewWorkflow ? (
                      <Link
                        to={`${workflowBase}/${row.leadId}/workflow`}
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold bg-brand-primary text-white"
                      >
                        Open Lead Workflow
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <div className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold bg-surface-subtle text-content-muted border border-edge">
                        <Lock className="w-3.5 h-3.5" />
                        Outside Current Reporting Hierarchy
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-edge-subtle">
              <span className="text-xs text-content-muted font-medium">
                {total === 0
                  ? 'Showing 0 of 0 records'
                  : `Showing ${startRecord}–${endRecord} of ${total} records`}
              </span>

              {showPaginationControls && (
                <nav
                  className="flex flex-wrap items-center gap-1.5"
                  aria-label="Detailed lead list pagination"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="min-h-[36px]"
                  >
                    Previous
                  </Button>

                  {visiblePageItems.map((item) =>
                    typeof item === 'number' ? (
                      <button
                        key={`drill-page-${item}`}
                        type="button"
                        onClick={() => onPageChange(item)}
                        aria-current={item === page ? 'page' : undefined}
                        className={`min-h-[36px] min-w-[36px] px-2.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                          item === page
                            ? 'bg-brand-primary text-white border-brand-primary font-bold shadow-xs'
                            : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle hover:text-content-primary font-medium'
                        }`}
                      >
                        {item}
                      </button>
                    ) : (
                      <span
                        key={item}
                        className="px-1.5 text-xs text-content-muted select-none"
                        aria-hidden="true"
                      >
                        ...
                      </span>
                    )
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="min-h-[36px]"
                  >
                    Next
                  </Button>
                </nav>
              )}
            </div>
          </>
        )}
      </Card>
    </div>
  );
};

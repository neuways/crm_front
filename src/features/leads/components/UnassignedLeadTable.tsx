import React, { useState, useMemo, useEffect } from 'react';
import {
  UserCheck,
  Search,
  Filter,
  Phone,
  PhoneCall,
  ArrowRight,
  Mail,
  Building,
  Calendar,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Inbox
} from 'lucide-react';
import { IEnquiry, formatLeadSourceLabel } from '../../../types/enquiry.types.js';
import { Button } from '../../../components/ui/Button.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import { formatCrmTimestampParts } from '../../../utils/followUpOutcome.js';
import { formatBudgetShort } from '../../../utils/budgetFormatter.js';

export interface UnassignedLeadServerPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  searchTerm?: string;
  onSearchChange?: (val: string) => void;
  selectedReason?: string;
  onReasonChange?: (val: string) => void;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (limit: number) => void;
}

export interface UnassignedLeadTableProps {
  leads: IEnquiry[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onAssignClick: (lead: IEnquiry) => void;
  onBulkAssignClick: (selectedLeads: IEnquiry[]) => void;
  onFollowUpClick?: (lead: IEnquiry) => void;
  onLogCallClick?: (lead: IEnquiry) => void;
  selectedIds?: Set<string>;
  onSelectedIdsChange?: (next: Set<string>) => void;
  serverPagination?: UnassignedLeadServerPagination;
}

export const UnassignedLeadTable: React.FC<UnassignedLeadTableProps> = ({
  leads,
  isLoading,
  error,
  onRetry,
  onAssignClick,
  onBulkAssignClick,
  onFollowUpClick,
  onLogCallClick,
  selectedIds,
  onSelectedIdsChange,
  serverPagination,
}) => {
  const [localSearchTerm, setLocalSearchTerm] = useState<string>('');
  const [localSelectedReason, setLocalSelectedReason] = useState<string>('ALL');
  const [localSelectedLeadIds, setLocalSelectedLeadIds] = useState<Set<string>>(new Set());
  const selectedLeadIds = selectedIds ?? localSelectedLeadIds;
  const setSelectedLeadIds = (next: Set<string> | ((prev: Set<string>) => Set<string>)) => {
    const resolved = typeof next === 'function' ? next(selectedLeadIds) : next;
    if (onSelectedIdsChange) onSelectedIdsChange(resolved);
    else setLocalSelectedLeadIds(resolved);
  };
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = serverPagination ? serverPagination.limit : 15;

  const searchTerm =
    serverPagination?.searchTerm !== undefined ? serverPagination.searchTerm : localSearchTerm;
  const selectedReason =
    serverPagination?.selectedReason !== undefined
      ? serverPagination.selectedReason
      : localSelectedReason;

  const UNASSIGNED_REASONS = [
    'Property/project not selected',
    'Property mapping unavailable',
    'No eligible active Sales Agent',
    'Assignment failed',
    'Assignment pending manual review'
  ];

  // Filtering (skipped when backend already filters + paginates)
  const filteredLeads = useMemo(() => {
    if (serverPagination) {
      return leads;
    }
    return leads.filter((lead) => {
      // Reason filter
      if (selectedReason !== 'ALL') {
        const leadReason = lead.unassignedReason || 'Assignment pending manual review';
        if (leadReason !== selectedReason) return false;
      }

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const nameMatch = lead.name?.toLowerCase().includes(term);
        const mobileMatch = lead.mobile?.includes(term);
        const emailMatch = lead.email?.toLowerCase().includes(term);
        const projectMatch = lead.projectName?.toLowerCase().includes(term);
        const reasonMatch = lead.unassignedReason?.toLowerCase().includes(term);
        return nameMatch || mobileMatch || emailMatch || projectMatch || reasonMatch;
      }

      return true;
    });
  }, [leads, selectedReason, searchTerm, serverPagination]);

  // Pagination
  const totalCount = serverPagination ? serverPagination.total : filteredLeads.length;
  const totalPages = serverPagination
    ? Math.max(1, serverPagination.totalPages)
    : Math.ceil(filteredLeads.length / pageSize) || 1;
  const activePage = serverPagination ? Math.min(Math.max(1, serverPagination.page), totalPages) : currentPage;
  const paginatedLeads = useMemo(() => {
    if (serverPagination) {
      return filteredLeads;
    }
    const start = (activePage - 1) * pageSize;
    return filteredLeads.slice(start, start + pageSize);
  }, [filteredLeads, activePage, pageSize, serverPagination]);

  useEffect(() => {
    if (!onSelectedIdsChange) {
      setLocalSelectedLeadIds(new Set());
    }
  }, [leads, onSelectedIdsChange]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setSelectedLeadIds(new Set());
    if (serverPagination) {
      serverPagination.onPageChange(clamped);
    } else {
      setCurrentPage(clamped);
    }
  };

  // Multi-select handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const allIds = new Set(paginatedLeads.map((l) => l.id || (l as any)._id).filter(Boolean));
      setSelectedLeadIds(allIds);
    } else {
      setSelectedLeadIds(new Set());
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedLeadIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectedLeadObjects = useMemo(() => {
    return leads.filter((l) => selectedLeadIds.has(l.id || (l as any)._id));
  }, [leads, selectedLeadIds]);

  const formatBudget = (min?: number, max?: number) => {
    if (min == null && max == null) return 'Not Specified';
    if (!min && !max) return 'Not Specified';
    if (min && max) return `${formatBudgetShort(min)} - ${formatBudgetShort(max)}`;
    if (min) return `Min ${formatBudgetShort(min)}`;
    return `Max ${formatBudgetShort(max!)}`;
  };

  const getReasonBadge = (reason?: string) => {
    const r = reason || 'Assignment pending manual review';
    let colorClass = 'bg-slate-100 text-slate-700 border-slate-200';

    if (r.includes('not selected')) {
      colorClass = 'bg-amber-50 text-amber-800 border-amber-200';
    } else if (r.includes('mapping unavailable')) {
      colorClass = 'bg-rose-50 text-rose-800 border-rose-200';
    } else if (r.includes('No eligible active')) {
      colorClass = 'bg-orange-50 text-orange-800 border-orange-200';
    } else if (r.includes('failed')) {
      colorClass = 'bg-red-50 text-red-800 border-red-200';
    } else if (r.includes('manual review')) {
      colorClass = 'bg-blue-50 text-blue-800 border-blue-200';
    }

    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${colorClass}`}>
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>{r}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search and Filters Bar */}
      <div className="bg-surface-card border border-edge rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 w-full max-w-md min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-muted" />
          <input
            type="text"
            placeholder="Search unassigned leads by name, phone, project..."
            value={searchTerm}
            onChange={(e) => {
              const val = e.target.value;
              if (serverPagination?.onSearchChange) {
                serverPagination.onSearchChange(val);
              } else {
                setLocalSearchTerm(val);
                setCurrentPage(1);
              }
            }}
            className="min-h-[40px] w-full pl-9 pr-3 py-2 text-xs bg-surface-subtle border border-edge rounded-xl focus:outline-none focus:border-brand-primary text-content-primary"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 text-xs text-content-secondary">
            <Filter className="w-3.5 h-3.5 text-content-muted" />
            <span>Reason:</span>
          </div>
          <select
            value={selectedReason}
            onChange={(e) => {
              const val = e.target.value;
              if (serverPagination?.onReasonChange) {
                serverPagination.onReasonChange(val);
              } else {
                setLocalSelectedReason(val);
                setCurrentPage(1);
              }
            }}
            className="min-h-[40px] w-full sm:w-auto text-xs bg-surface-subtle border border-edge rounded-xl px-3 py-2 text-content-primary focus:outline-none focus:border-brand-primary"
          >
            <option value="ALL">
              All Reasons ({serverPagination ? serverPagination.total : leads.length})
            </option>
            {UNASSIGNED_REASONS.map((r) => {
              const count = leads.filter((l) => (l.unassignedReason || 'Assignment pending manual review') === r).length;
              return (
                <option key={r} value={r}>
                  {serverPagination ? r : `${r} (${count})`}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Floating Bulk Action Bar when items selected */}
      {selectedLeadIds.size > 0 && (
        <div className="p-3 bg-brand-primary/10 border border-brand-primary/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 animate-fadeIn">
          <div className="flex items-center gap-2 text-xs text-brand-primary font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{selectedLeadIds.size} lead(s) selected for assignment</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedLeadIds(new Set())}
              className="min-h-[40px] px-3 py-1.5 text-xs text-content-secondary hover:text-content-primary transition cursor-pointer"
            >
              Clear Selection
            </button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => onBulkAssignClick(selectedLeadObjects)}
              icon={<UserCheck className="w-3.5 h-3.5" />}
              className="min-h-[40px]"
            >
              Assign Selected ({selectedLeadIds.size})
            </Button>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
          <Button size="sm" variant="outline" onClick={onRetry} className="min-h-[40px]">
            Retry
          </Button>
        </div>
      )}

      {/* Leads Table */}
      <div className="bg-surface-card border border-edge rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-20 text-center text-xs text-content-muted flex flex-col items-center justify-center gap-2">
            <div className="w-7 h-7 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
            <span>Loading unassigned leads...</span>
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="py-20 text-center text-xs text-content-muted flex flex-col items-center justify-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
              <Inbox className="w-6 h-6 stroke-[1.5]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-content-primary">No manual unassigned leads found.</h3>
              <p className="text-xs text-content-muted max-w-sm">
                {searchTerm || selectedReason !== 'ALL'
                  ? 'No manual unassigned leads match your current search and filter criteria.'
                  : 'All manual leads are currently assigned to sales agents or teams.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Unassigned Lead Cards (< 768px) */}
            <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
              {paginatedLeads.map((lead) => {
                const leadId = lead.id || (lead as { _id?: string })._id || '';
                const isSelected = selectedLeadIds.has(leadId);

                return (
                  <div
                    key={leadId}
                    className={`rounded-xl border p-4 shadow-xs space-y-3 transition-colors ${
                      isSelected ? 'bg-brand-primary/5 border-brand-primary/40' : 'bg-surface-card border-edge'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(leadId)}
                          className="mt-1 h-4 w-4 rounded border-edge text-brand-primary focus:ring-brand-primary shrink-0"
                          aria-label={`Select lead ${lead.name}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm text-content-primary truncate">{lead.name}</div>
                          <div className="flex items-center gap-1.5 text-content-secondary text-xs mt-0.5">
                            <Phone className="w-3 h-3 text-content-muted shrink-0" />
                            <LeadMobileContactActions
                              displayMobile={lead.mobile}
                              rawMobile={lead.mobile}
                              normalizedMobile={lead.normalizedMobile}
                              leadName={lead.name}
                              className="text-xs"
                            />
                          </div>
                          {lead.email && (
                            <div className="flex items-center gap-1.5 text-content-muted text-[11px] mt-0.5 break-all">
                              <Mail className="w-3 h-3 shrink-0" />
                              <span>{lead.email}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
                        Unassigned
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs pt-2.5 border-t border-edge-subtle">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                          Project
                        </span>
                        <span className="font-medium text-brand-primary truncate block">
                          {lead.projectName || 'Not Selected'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                          Budget
                        </span>
                        <span className="font-semibold text-content-primary block truncate">
                          {formatBudget(lead.budgetMin, lead.budgetMax)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                          Source &amp; Date
                        </span>
                        <span className="text-[11px] text-content-secondary block truncate">
                          {lead.source ? formatLeadSourceLabel(lead.source) : 'Bulk Upload'}
                          {lead.createdAt
                            ? ` • ${
                                formatCrmTimestampParts(lead.createdAt)?.dateTimeLabel ||
                                'Recent'
                              }`
                            : ''}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                          Reason
                        </span>
                        <div className="flex flex-wrap">{getReasonBadge(lead.unassignedReason)}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {onLogCallClick && lead.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => onLogCallClick(lead)}
                          className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition shadow-xs"
                        >
                          <PhoneCall className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Log Call</span>
                        </button>
                      )}
                      {onFollowUpClick && (
                        <button
                          type="button"
                          onClick={() => onFollowUpClick(lead)}
                          className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-content-primary bg-surface-subtle hover:bg-slate-200/70 border border-edge rounded-xl transition shadow-xs"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                          <span>Follow-up</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAssignClick(lead)}
                        className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-primary bg-brand-primary/10 hover:bg-brand-primary/20 border border-brand-primary/30 rounded-xl transition shadow-xs"
                      >
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Assign</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-subtle border-b border-edge text-[11px] font-bold uppercase tracking-wider text-content-secondary">
                <tr>
                  <th className="py-3.5 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        paginatedLeads.length > 0 &&
                        paginatedLeads.every((l) => selectedLeadIds.has(l.id || (l as any)._id))
                      }
                      onChange={handleSelectAll}
                      className="rounded border-edge text-brand-primary focus:ring-brand-primary"
                      aria-label="Select all unassigned leads on page"
                    />
                  </th>
                  <th className="py-3.5 px-4">Customer Details</th>
                  <th className="py-3.5 px-4">Property / Project</th>
                  <th className="py-3.5 px-4">Budget &amp; Requirement</th>
                  <th className="py-3.5 px-4">Source &amp; Date</th>
                  <th className="py-3.5 px-4">Unassigned Reason</th>
                  <th className="py-3.5 px-4">Assignment Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge">
                {paginatedLeads.map((lead) => {
                  const leadId = lead.id || (lead as any)._id;
                  const isSelected = selectedLeadIds.has(leadId);

                  return (
                    <tr
                      key={leadId}
                      className={`hover:bg-surface-subtle/50 transition-colors ${
                        isSelected ? 'bg-brand-primary/5' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(leadId)}
                          className="rounded border-edge text-brand-primary focus:ring-brand-primary"
                          aria-label={`Select lead ${lead.name}`}
                        />
                      </td>

                      {/* Customer Details */}
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="font-bold text-content-primary">{lead.name}</div>
                        <div className="flex items-center gap-1.5 text-content-secondary text-[11px] mt-0.5">
                          <Phone className="w-3 h-3 text-content-muted shrink-0" />
                          <LeadMobileContactActions
                            displayMobile={lead.mobile}
                            rawMobile={lead.mobile}
                            normalizedMobile={lead.normalizedMobile}
                            leadName={lead.name}
                            className="text-[11px]"
                          />
                        </div>
                        {lead.email && (
                          <div className="flex items-center gap-1.5 text-content-muted text-[11px]">
                            <Mail className="w-3 h-3 text-content-muted" />
                            <span>{lead.email}</span>
                          </div>
                        )}
                      </td>

                      {/* Property / Project */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {lead.projectName ? (
                          <div className="flex items-center gap-1.5 font-medium text-brand-primary">
                            <Building className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                            <span>{lead.projectName}</span>
                          </div>
                        ) : (
                          <span className="text-content-muted italic">Not Selected</span>
                        )}
                      </td>

                      {/* Budget & Requirement */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-content-primary">
                          {formatBudget(lead.budgetMin, lead.budgetMax)}
                        </div>
                        {lead.requirement && (
                          <div className="text-[11px] text-content-muted mt-0.5">
                            Req: {lead.requirement}
                          </div>
                        )}
                      </td>

                      {/* Source & Date */}
                      <td className="py-3 px-4 whitespace-nowrap text-content-muted text-[11px]">
                        <div className="font-medium text-content-secondary">
                          {lead.source ? formatLeadSourceLabel(lead.source) : 'Bulk Upload'}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 text-content-subtle">
                          <Calendar className="w-3 h-3" />
                          <span>
                            {lead.createdAt
                              ? formatCrmTimestampParts(lead.createdAt)?.dateTimeLabel || 'Recent'
                              : 'Recent'}
                          </span>
                        </div>
                      </td>

                      {/* Unassigned Reason */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {getReasonBadge(lead.unassignedReason)}
                      </td>

                      {/* Assignment Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          Unassigned
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {onLogCallClick && lead.status !== 'CLOSED' && (
                            <button
                              type="button"
                              onClick={() => onLogCallClick(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition shadow-xs"
                              title="Log quick call attempt (Busy, Switched Off, Callback, Connected)"
                            >
                              <PhoneCall className="w-3 h-3 text-amber-600" />
                              <span>Log Call</span>
                            </button>
                          )}
                          {onFollowUpClick && (
                            <button
                              type="button"
                              onClick={() => onFollowUpClick(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-content-primary bg-surface-subtle hover:bg-slate-200/70 border border-edge rounded-xl transition shadow-xs"
                              title="Open lead workflow and follow-up details"
                            >
                              <ArrowRight className="w-3 h-3 text-brand-primary" />
                              <span>Follow-up</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onAssignClick(lead)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-primary bg-brand-primary/10 hover:bg-brand-primary/20 border border-brand-primary/30 rounded-xl transition shadow-xs active:scale-95"
                            title="Assign this lead to an agent"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Assign</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination Footer */}
        {paginatedLeads.length > 0 && (totalCount > 0 || totalPages > 1) && (
          <div className="p-4 border-t border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-content-muted">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                Showing{' '}
                <strong className="text-content-primary">
                  {totalCount === 0 ? 0 : (activePage - 1) * pageSize + 1}
                </strong>{' '}
                to{' '}
                <strong className="text-content-primary">
                  {Math.min(activePage * pageSize, totalCount)}
                </strong>{' '}
                of <strong className="text-content-primary">{totalCount}</strong> unassigned leads
              </div>
              {serverPagination?.onPageSizeChange && (
                <div className="inline-flex flex-wrap items-center gap-1.5">
                  <span>Show:</span>
                  {(serverPagination.pageSizeOptions || [10, 25, 50]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => serverPagination.onPageSizeChange?.(opt)}
                      className={`min-h-[32px] min-w-[32px] px-2 py-0.5 rounded border text-[11px] font-semibold transition ${
                        pageSize === opt
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-surface-subtle text-content-secondary border-edge hover:bg-surface-table-hover'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={activePage <= 1 || isLoading}
                  onClick={() => handlePageChange(activePage - 1)}
                  className="min-h-[40px]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </Button>
                <span className="px-2 text-content-primary font-medium">
                  Page {activePage} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={activePage >= totalPages || isLoading}
                  onClick={() => handlePageChange(activePage + 1)}
                  className="min-h-[40px]"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useOutletContext, useNavigate, useLocation } from 'react-router-dom';
import {
  Copy,
  Search,
  RefreshCw,
  Phone,
  Mail,
  Clock,
  ShieldAlert,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Filter,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  FileSpreadsheet,
  UserCheck
} from 'lucide-react';
import { UserProfile } from '../../types/auth.types.js';
import { enquiryService } from '../../services/enquiry.service.js';
import { DuplicateLeadSummary, DuplicateListingCategory, DuplicateRecordItem } from '../../types/enquiry.types.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import { LeadHierarchyDisplay } from '../../components/ui/LeadHierarchyDisplay.js';
import {
  escapeHtml,
  showActiveLeadSweetAlert,
  showDncSweetAlert,
} from '../../utils/duplicateSweetAlert.js';
import type { SweetAlertOptions, SweetAlertResult } from 'sweetalert2';

const fireSwal = async (
  options: SweetAlertOptions
): Promise<SweetAlertResult<unknown>> => {
  const { default: Swal } = await import('sweetalert2');
  return Swal.fire(options);
};

interface OutletContextType {
  currentUser: UserProfile;
}

export interface DuplicateDataPageProps {
  isEmbedded?: boolean;
  currentUser?: UserProfile;
  onReopened?: (result: { duplicateId: string; leadId: string }) => void;
}

export const DuplicateDataPage: React.FC<DuplicateDataPageProps> = ({
  isEmbedded = false,
  currentUser: propUser,
  onReopened
}) => {
  const outlet = useOutletContext<OutletContextType | null>();
  const currentUser = propUser || outlet?.currentUser;
  const navigate = useNavigate();
  const location = useLocation();
  const { getViewState, saveViewState } = useSmartNavigation();
  const dupStateKey = `duplicate-data:${isEmbedded ? 'embedded' : location.pathname}`;
  const restoredDup = getViewState<{
    activeCategory?: DuplicateListingCategory;
    page?: number;
    searchTerm?: string;
    matchReason?: string;
    sourceFilter?: 'MANUAL' | 'BULK' | 'ALL';
  }>(dupStateKey);

  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const reopenLock = useRef(false);

  const [records, setRecords] = useState<DuplicateRecordItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [categoryCounts, setCategoryCounts] = useState<{
    pending: number;
    reopened: number;
    dnc: number;
    activeConflict: number;
    total: number;
  }>({ pending: 0, reopened: 0, dnc: 0, activeConflict: 0, total: 0 });
  const [activeCategory, setActiveCategory] = useState<DuplicateListingCategory>(
    () => restoredDup?.activeCategory || 'PENDING'
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState<number>(() => Math.max(1, Number(restoredDup?.page) || 1));
  const [totalPages, setTotalPages] = useState<number>(1);
  const [searchTerm, setSearchTerm] = useState<string>(() => restoredDup?.searchTerm || '');
  const [debouncedSearch, setDebouncedSearch] = useState<string>(() => restoredDup?.searchTerm || '');
  const [matchReason, setMatchReason] = useState<string>(() => restoredDup?.matchReason || 'ALL');
  const [sourceFilter, setSourceFilter] = useState<'MANUAL' | 'BULK' | 'ALL'>(
    () => restoredDup?.sourceFilter || 'MANUAL'
  );

  // Persist Duplicate Data tab, filters, search, and page for Back restoration
  useEffect(() => {
    saveViewState(dupStateKey, {
      activeCategory,
      page,
      searchTerm,
      matchReason,
      sourceFilter,
    });
  }, [saveViewState, dupStateKey, activeCategory, page, searchTerm, matchReason, sourceFilter]);

  // Debounce search term (reset page only when search actually changes)
  useEffect(() => {
    if (searchTerm === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm, debouncedSearch]);

  const fetchDuplicates = useCallback(async (targetPage = 1) => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await enquiryService.getDuplicateRecords({
        page: targetPage,
        limit: 15,
        search: debouncedSearch.trim() || undefined,
        matchReason: matchReason !== 'ALL' ? matchReason : undefined,
        includeBulk: sourceFilter === 'ALL' || sourceFilter === 'BULK',
        source: sourceFilter,
        category: activeCategory,
      });

      const payload = res.data || ((res as any)?.duplicateRecords ? (res as any) : null);
      if (res.success && payload) {
        setRecords(payload.duplicateRecords || []);
        setTotalCount(payload.totalCount || 0);
        if (payload.counts) {
          setCategoryCounts(payload.counts);
        }
        setTotalPages(payload.pagination?.totalPages || 1);
        setPage(payload.pagination?.page || targetPage);
      } else {
        setRecords([]);
        setTotalCount(0);
        setError(res.message || 'Failed to retrieve duplicate records.');
      }
    } catch (err: any) {
      setRecords([]);
      setTotalCount(0);
      setError(err?.message || 'Error connecting to server.');
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, matchReason, sourceFilter, activeCategory]);

  useEffect(() => {
    fetchDuplicates(page);
  }, [fetchDuplicates, page]);

  useEffect(() => {
    const handleRefresh = () => {
      void fetchDuplicates(page);
    };
    window.addEventListener('nueways:duplicate-updated', handleRefresh);
    return () => window.removeEventListener('nueways:duplicate-updated', handleRefresh);
  }, [fetchDuplicates, page]);

  const getAuthorizedLeadDestination = useCallback(
    (leadId?: string | null): string | undefined => {
      if (!leadId) return undefined;
      const role = currentUser?.role;
      if (role === 'ADMIN') return `/admin/leads/${leadId}/workflow`;
      if (role === 'MANAGER') return `/manager/leads/${leadId}/workflow`;
      if (role === 'TEAM_LEADER') return `/team-leader/leads/${leadId}/workflow`;
      if (role === 'SALES') return `/sales/leads/${leadId}/workflow`;
      return undefined;
    },
    [currentUser?.role]
  );

  // Reopen duplicate enquiry as a new linked lead with SweetAlert2 confirmation & feedback.
  const handleReopenDuplicate = async (item: DuplicateRecordItem) => {
    if (
      reopenLock.current ||
      item.reviewStatus === 'REOPENED' ||
      item.hasActiveLeadConflict ||
      item.isDoNotContact
    ) {
      return;
    }

    const confirmResult = await fireSwal({
      icon: 'question',
      title: 'Reopen as New Lead?',
      text: 'Do you want to reopen this duplicate enquiry as a new lead?',
      showCancelButton: true,
      confirmButtonText: 'Yes, Reopen',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    reopenLock.current = true;
    setReopeningId(item.id);
    setError(null);
    try {
      const response = await enquiryService.reopenDuplicateAsNewLead({ duplicateId: item.id });
      if (!response.success || !response.data?.id) {
        const errorMessage =
          response.message || 'Failed to reopen duplicate enquiry as a new lead.';
        setError(errorMessage);

        if (response.statusCode === 409 || response.statusCode === 403) {
          void fetchDuplicates(page);
        }

        const respCode =
          response.responseCode || (response.data as { responseCode?: string } | undefined)?.responseCode;
        const leadSummary =
          response.leadSummary ||
          (response.data as { leadSummary?: DuplicateLeadSummary } | undefined)?.leadSummary;

        if (respCode === 'ACTIVE_LEAD_EXISTS' && leadSummary) {
          const actChoice = await showActiveLeadSweetAlert({
            summary: leadSummary,
            message: errorMessage,
          });
          if (
            leadSummary.canViewExistingLead === true &&
            !leadSummary.isRestrictedCrossTeam &&
            actChoice.action === 'view_lead' &&
            actChoice.destination
          ) {
            navigate(actChoice.destination);
          }
          return;
        }

        if (respCode === 'DNC_RESTRICTED') {
          await showDncSweetAlert({
            summary: leadSummary,
            requiresConfirmation: false,
            message: errorMessage,
          });
          return;
        }

        const existingLeadId =
          (response.data as { existingLeadId?: string; reopenedEnquiryId?: string } | undefined)
            ?.existingLeadId ||
          (response.data as { reopenedEnquiryId?: string } | undefined)?.reopenedEnquiryId;
        const conflictDestination = getAuthorizedLeadDestination(existingLeadId);

        const errAlert = await fireSwal({
          icon: response.statusCode === 409 ? 'warning' : 'error',
          title:
            response.statusCode === 409
              ? 'Cannot Reopen Duplicate'
              : 'Failed to Reopen Lead',
          text: errorMessage,
          showCancelButton: Boolean(conflictDestination),
          confirmButtonText: conflictDestination ? 'View Existing Lead' : 'OK',
          cancelButtonText: 'Close',
        });

        if (conflictDestination && errAlert.isConfirmed) {
          navigate(conflictDestination);
        }
        return;
      }

      const newLeadId = response.data.id;
      await fetchDuplicates(page);
      onReopened?.({ duplicateId: item.id, leadId: newLeadId });

      const destination =
        response.data.authorizedDestination || getAuthorizedLeadDestination(newLeadId);

      const successAlert = await fireSwal({
        icon: 'success',
        title: 'Lead Reopened Successfully!',
        text: 'The duplicate enquiry has been reopened successfully.',
        showConfirmButton: true,
        confirmButtonText: destination ? 'View Lead' : 'OK',
        showCancelButton: Boolean(destination),
        cancelButtonText: 'Close',
      });

      if (destination && successAlert.isConfirmed) {
        navigate(destination);
      }
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to reopen duplicate enquiry as a new lead.';
      setError(errorMessage);
      await fireSwal({
        icon: 'error',
        title: 'Failed to Reopen Lead',
        text: errorMessage,
        confirmButtonText: 'OK',
      });
    } finally {
      reopenLock.current = false;
      setReopeningId(null);
    }
  };

  const handleInspectHistoricalAttempts = async (item: DuplicateRecordItem) => {
    const attempts = item.historicalAttempts || [];
    const listHtml = attempts.length
      ? attempts
          .map(
            (att, idx) => `
              <div style="padding:8px 10px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc; margin-bottom:6px; text-align:left; font-size:12px;">
                <div style="display:flex; justify-content:space-between; font-weight:700; color:#0f172a;">
                  <span>Attempt #${attempts.length - idx} — ${escapeHtml(att.attemptedName || item.attemptedLead.name)}</span>
                  <span style="color:#64748b; font-weight:500;">${escapeHtml(
                    new Date(att.attemptedAt).toLocaleString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  )}</span>
                </div>
                <div style="color:#475569; margin-top:2px;">
                  By: ${escapeHtml(att.attemptedByName || 'Submitting Employee')} • Source: ${escapeHtml(att.attemptedSource || 'Direct')}
                  ${att.attemptedProjectName ? ` • Project: ${escapeHtml(att.attemptedProjectName)}` : ''}
                </div>
              </div>
            `
          )
          .join('')
      : '<p style="font-size:12px; color:#64748b;">Single submission event recorded.</p>';

    await fireSwal({
      title: 'Duplicate Submission Attempts',
      html: `<div style="max-height:50vh; overflow-y:auto;">${listHtml}</div>`,
      width: 560,
      confirmButtonText: 'Close',
      confirmButtonColor: '#475569',
    });
  };

  const renderActions = (item: DuplicateRecordItem) => {
    const isAlreadyReopened = item.reviewStatus === 'REOPENED';
    const isBlockedByActive = Boolean(item.hasActiveLeadConflict);
    const isDncRestricted = Boolean(item.isDoNotContact);
    const canViewRecord = item.canViewDuplicateRecord !== false;
    const existingLeadDestination = canViewRecord
      ? getAuthorizedLeadDestination(item.previousEnquiry.id)
      : undefined;
    const reopenedLeadDestination = canViewRecord
      ? getAuthorizedLeadDestination(item.reopenedEnquiryId)
      : undefined;
    const activeLeadDestination = item.activeLeadConflict?.authorizedDestination;

    return (
      <div className="flex flex-col items-stretch gap-1.5">
        {isDncRestricted ? (
          <div className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg whitespace-nowrap">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>DO NOT CONTACT</span>
          </div>
        ) : isBlockedByActive ? (
          <div className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap">
            <UserCheck className="w-3.5 h-3.5" />
            <span>Active Lead Exists</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleReopenDuplicate(item)}
            disabled={reopeningId !== null || isAlreadyReopened}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {reopeningId === item.id ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : isAlreadyReopened ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            {reopeningId === item.id
              ? 'Creating Lead...'
              : isAlreadyReopened
              ? 'Already Reopened'
              : 'Reopen as New Lead'}
          </button>
        )}
        {isBlockedByActive && activeLeadDestination && (
          <button
            type="button"
            onClick={() => navigate(activeLeadDestination)}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3 h-3" />
            View Active Lead
          </button>
        )}
        {isAlreadyReopened && reopenedLeadDestination && (
          <button
            type="button"
            onClick={() => navigate(reopenedLeadDestination)}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3 h-3" />
            View Reopened Lead
          </button>
        )}
        {existingLeadDestination && (
          <button
            type="button"
            onClick={() => navigate(existingLeadDestination)}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-primary hover:bg-surface-subtle border border-edge rounded-lg transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3 h-3" />
            View Existing Lead
          </button>
        )}
        {(item.attemptCount || 1) > 1 && (
          <button
            type="button"
            onClick={() => void handleInspectHistoricalAttempts(item)}
            className="min-h-[32px] inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-surface-subtle border border-edge rounded-lg transition-colors whitespace-nowrap"
          >
            <Clock className="w-3 h-3" />
            <span>{item.attemptCount} Attempts</span>
          </button>
        )}
      </div>
    );
  };

  const getScopeDescription = () => {
    if (currentUser?.role === 'ADMIN') {
      return 'Company-wide duplicate records across all teams, including manual entries and bulk uploads.';
    }
    if (currentUser?.role === 'MANAGER' || currentUser?.role === 'TEAM_LEADER') {
      return 'Duplicate records belonging only to your team members.';
    }
    return 'Duplicate records scoped strictly to your assigned leads.';
  };

  const getScopeBadge = () => {
    if (currentUser?.role === 'ADMIN') {
      return { label: 'Company-Wide Scope', className: 'bg-purple-50 text-purple-700 border-purple-200' };
    }
    if (currentUser?.role === 'MANAGER' || currentUser?.role === 'TEAM_LEADER') {
      return { label: 'My Team Scope', className: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    return { label: 'My Leads Scope', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  const scopeBadge = getScopeBadge();

  // Helper to resolve review status badge
  const renderReviewStatusBadge = (item: DuplicateRecordItem) => {
    if (item.isDoNotContact || item.reviewStatus === 'DNC_RESTRICTED') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-300">
          <ShieldAlert className="w-3 h-3" />
          <span>DNC Restricted</span>
        </span>
      );
    }
    if (item.hasActiveLeadConflict || item.reviewStatus === 'ACTIVE_LEAD_EXISTS') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300">
          <UserCheck className="w-3 h-3" />
          <span>Active Lead Exists</span>
        </span>
      );
    }
    if (item.reviewStatus === 'REOPENED') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <RotateCcw className="w-3 h-3" />
          <span>Reopened</span>
        </span>
      );
    }
    if (item.previousEnquiry.isDealDone) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" />
          <span>Deal Done</span>
        </span>
      );
    }
    if (item.previousEnquiry.isRejected) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          <RotateCcw className="w-3 h-3" />
          <span>Rejected</span>
        </span>
      );
    }
    if (item.previousEnquiry.status === 'ACTIVE') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-brand-primary border border-blue-200">
          <UserCheck className="w-3 h-3" />
          <span>Active in Pipeline</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
        <Clock className="w-3 h-3" />
        <span>Pending Review</span>
      </span>
    );
  };

  return (
    <div className="space-y-5 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Standalone Header (hidden if embedded) */}
      {!isEmbedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div>
            <BackButton className="mb-2" />
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
              <span>Neuways CRM</span>
              <span className="text-slate-300">/</span>
              <span>Duplicate Data Management</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
                Duplicate Data Records
              </h1>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${scopeBadge.className}`}>
                {scopeBadge.label}
              </span>
            </div>
            <p className="text-xs text-content-secondary mt-1 max-w-2xl">
              {getScopeDescription()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <div className="px-3.5 py-1.5 bg-surface-subtle border border-edge rounded-lg text-xs font-semibold text-content-primary">
              Total Duplicates: <strong className="text-brand-primary">{totalCount}</strong>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => fetchDuplicates(page)}
              disabled={isLoading}
              className="min-h-[40px] flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>
        </div>
      )}

      {/* Category Tabs: Pending Duplicates / Reopened History / DNC Restricted / Active Conflicts */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'PENDING', label: 'Pending Duplicates', count: categoryCounts.pending },
            { key: 'REOPENED', label: 'Reopened History', count: categoryCounts.reopened },
            { key: 'DNC', label: 'DNC Restricted', count: categoryCounts.dnc },
            { key: 'ACTIVE_CONFLICT', label: 'Active Lead Exists', count: categoryCounts.activeConflict },
          ] as Array<{ key: DuplicateListingCategory; label: string; count: number }>
        ).map((tab) => {
          const isActive = activeCategory === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveCategory(tab.key);
                setPage(1);
              }}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                isActive
                  ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                  : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-surface-subtle text-content-primary'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-surface-card border border-edge rounded-xl p-3.5 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-content-muted" />
          <input
            type="text"
            placeholder="Search by name, phone, email, project..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="min-h-[40px] w-full pl-9 pr-3 py-2 text-xs bg-surface-subtle border border-edge rounded-lg focus:outline-none focus:border-brand-primary text-content-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Source Filter */}
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
            <span className="text-[11px] font-semibold text-content-muted shrink-0">Source:</span>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as any);
                setPage(1);
              }}
              className="min-h-[40px] w-full sm:w-auto text-xs bg-surface-subtle border border-edge rounded-lg px-2.5 py-2 text-content-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="MANUAL">Manual Entry</option>
              <option value="BULK">Bulk Upload</option>
              <option value="ALL">All Sources</option>
            </select>
          </div>

          {/* Match Reason Filter */}
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
            <Filter className="w-3.5 h-3.5 text-content-muted shrink-0" />
            <select
              value={matchReason}
              onChange={(e) => {
                setMatchReason(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] w-full sm:w-auto text-xs bg-surface-subtle border border-edge rounded-lg px-2.5 py-2 text-content-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="ALL">All Match Types</option>
              <option value="MOBILE">Mobile Match Only</option>
              <option value="EMAIL">Email Match Only</option>
              <option value="BOTH">Both Fields Match</option>
            </select>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => fetchDuplicates(page)}
            disabled={isLoading}
            className="hidden sm:inline-flex min-h-[40px] items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Error alert */}
      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Duplicate Records Table */}
      <div className="bg-surface-card border border-edge rounded-xl shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="py-20 text-center text-content-muted text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-brand-primary" />
            <span>Loading duplicate records...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="py-20 text-center text-content-muted text-xs flex flex-col items-center justify-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
              <Copy className="w-6 h-6 stroke-[1.5]" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-sm font-bold text-content-primary">
                No Duplicate Records Found
              </h3>
              <p className="text-xs text-content-muted leading-relaxed">
                {searchTerm || matchReason !== 'ALL' || sourceFilter !== 'ALL'
                  ? 'No duplicate match events match your search filters.'
                  : 'No duplicate creation attempts have been detected in your authorized scope.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Duplicate Cards (< 768px) */}
            <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
              {records.map((item) => {
                const isBulk = item.source === 'Bulk Upload' || Boolean(item.importId);


                return (
                  <div
                    key={`mobile-dup-${item.id}`}
                    className="rounded-xl border border-edge bg-surface-card p-4 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-content-primary truncate">
                          {item.attemptedLead.name}
                        </div>
                        <div className="text-xs font-mono text-content-secondary">
                          {item.attemptedLead.mobile}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                          item.matchReason === 'BOTH'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : item.matchReason === 'EMAIL'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        <ShieldAlert className="w-3 h-3" />
                        <span>{item.matchReason === 'BOTH' ? 'Mobile & Email' : `${item.matchReason} Match`}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {renderReviewStatusBadge(item)}
                      {isBulk && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <FileSpreadsheet className="w-3 h-3" />
                          Bulk
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-edge-subtle">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                          Existing Lead
                        </span>
                        <span className="font-bold text-content-primary block truncate">
                          {item.previousEnquiry.name}
                        </span>
                        <span className="text-[11px] text-content-muted block truncate">
                          {item.previousEnquiry.projectName || 'No Project Specified'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                          Owner
                        </span>
                        {item.previousEnquiry.assignedTo ? (
                          <LeadHierarchyDisplay
                            lead={item.previousEnquiry}
                            variant="stacked"
                            unassignedText="Unassigned"
                          />
                        ) : (
                          <span className="text-content-muted italic">Unassigned</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-1">{renderActions(item)}</div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-subtle border-b border-edge text-[11px] font-bold uppercase tracking-wider text-content-secondary">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Actions</th>
                  <th className="py-3 px-4">Detection Date</th>
                  <th className="py-3 px-4">Attempted Lead Details</th>
                  <th className="py-3 px-4">Duplicate Reference</th>
                  <th className="py-3 px-4">Matched Field</th>
                  <th className="py-3 px-4">Existing / Previous Lead Record</th>
                  <th className="py-3 px-4">Lead Owner</th>
                  <th className="py-3 px-4">Review Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge">
                {records.map((item) => {
                  const isBulk = item.source === 'Bulk Upload' || (item as any).importId;


                  return (
                    <tr key={item.id} className="hover:bg-surface-subtle/50 transition-colors">
                      {/* Actions - First Column */}
                      <td className="py-3 px-4 min-w-[190px] align-top">
                        {renderActions(item)}
                      </td>

                      {/* Detection Date */}
                      <td className="py-3 px-4 whitespace-nowrap text-content-muted text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-content-subtle" />
                          <span>
                            {new Date(item.createdAt).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-content-subtle mt-0.5">
                          <span>By:</span>
                          <span className="font-medium text-content-secondary">{item.performedByName}</span>
                          {isBulk && (
                            <span className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <FileSpreadsheet className="w-2.5 h-2.5" />
                              Bulk
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Customer Details */}
                      <td className="py-3 px-4 min-w-[170px]">
                        <div className="font-bold text-content-primary">
                          {item.attemptedLead.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-content-secondary text-[11px] mt-0.5">
                          <Phone className="w-3 h-3 text-content-muted" />
                          <span>{item.attemptedLead.mobile}</span>
                        </div>
                        {item.attemptedLead.email && (
                          <div className="flex items-center gap-1.5 text-content-muted text-[11px]">
                            <Mail className="w-3 h-3 text-content-muted" />
                            <span className="truncate max-w-[160px]">{item.attemptedLead.email}</span>
                          </div>
                        )}
                        {item.attemptedLead.projectName && (
                          <div className="text-[10px] font-medium text-brand-primary mt-0.5">
                            Project: {item.attemptedLead.projectName}
                          </div>
                        )}
                      </td>

                      {/* Duplicate Reference */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-[11px] font-medium text-content-secondary">
                          {item.duplicateReference || item.importId || `DUP-${item.id.slice(-6).toUpperCase()}`}
                        </div>
                        {item.importRowNumber && (
                          <div className="text-[10px] text-content-muted">
                            Row #{item.importRowNumber}
                          </div>
                        )}
                      </td>

                      {/* Matched Field */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            item.matchReason === 'BOTH'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : item.matchReason === 'EMAIL'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          <ShieldAlert className="w-3 h-3" />
                          <span>{item.matchReason === 'BOTH' ? 'Mobile & Email' : `${item.matchReason} Match`}</span>
                        </span>
                      </td>

                      {/* Existing Lead Record */}
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="font-bold text-content-primary">
                          {item.previousEnquiry.name}
                        </div>
                        <div className="text-[11px] text-content-secondary">
                          {item.previousEnquiry.projectName ? item.previousEnquiry.projectName : 'No Project Specified'}
                        </div>
                        <div className="text-[10px] text-brand-primary font-mono mt-0.5">
                          ID: #{item.previousEnquiry.id ? item.previousEnquiry.id.slice(-6).toUpperCase() : 'N/A'}
                        </div>
                      </td>

                      {/* Lead Owner & Reporting Hierarchy */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {item.previousEnquiry.assignedTo ? (
                          <LeadHierarchyDisplay
                            lead={item.previousEnquiry}
                            variant="stacked"
                            unassignedText="Unassigned"
                          />
                        ) : (
                          <span className="text-content-muted italic">Unassigned</span>
                        )}
                      </td>

                      {/* Review Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {renderReviewStatusBadge(item)}
                        {item.previousEnquiry.currentStage && (
                          <div className="text-[10px] font-medium text-content-muted mt-1">
                            Stage: {item.previousEnquiry.currentStage}
                          </div>
                        )}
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
        {totalPages > 1 && (
          <div className="p-3.5 border-t border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-content-muted">
            <span>
              Page <strong className="text-content-primary">{page}</strong> of <strong className="text-content-primary">{totalPages}</strong>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[40px]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[40px]"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
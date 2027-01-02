import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';
import { useIstMidnightRefresh } from '../../hooks/useIstMidnightRefresh.js';
import {
  marketingManagerService,
  MmDatePreset,
  MmHierarchyOptionsResponse,
  MmWorkloadCategory,
  MmWorkloadDetailsResponse,
} from '../../services/marketing-manager.service.js';

const CATEGORY_TABS: Array<{
  key: MmWorkloadCategory;
  label: string;
  activeCls: string;
  idleCls: string;
  badgeCls: string;
}> = [
  {
    key: 'NEW',
    label: 'New Leads',
    activeCls: 'bg-brand-primary text-white border-brand-primary',
    idleCls: 'bg-white text-content-secondary border-edge hover:bg-blue-50',
    badgeCls: 'bg-blue-100 text-brand-primary',
  },
  {
    key: 'PENDING',
    label: 'Pending',
    activeCls: 'bg-rose-600 text-white border-rose-600',
    idleCls: 'bg-white text-content-secondary border-edge hover:bg-rose-50',
    badgeCls: 'bg-rose-100 text-rose-700',
  },
  {
    key: 'TODAY',
    label: "Today's",
    activeCls: 'bg-amber-600 text-white border-amber-600',
    idleCls: 'bg-white text-content-secondary border-edge hover:bg-amber-50',
    badgeCls: 'bg-amber-100 text-amber-800',
  },
  {
    key: 'FUTURE',
    label: 'Future',
    activeCls: 'bg-emerald-600 text-white border-emerald-600',
    idleCls: 'bg-white text-content-secondary border-edge hover:bg-emerald-50',
    badgeCls: 'bg-emerald-100 text-emerald-700',
  },
];

const parseCategory = (raw: string | null): MmWorkloadCategory => {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'NEW' || upper === 'PENDING' || upper === 'TODAY' || upper === 'FUTURE') {
    return upper;
  }
  return 'TODAY';
};

const parsePeriod = (raw: string | null): MmDatePreset => {
  const lower = String(raw || '').trim().toLowerCase();
  if (
    lower === 'all' ||
    lower === 'today' ||
    lower === 'yesterday' ||
    lower === 'week' ||
    lower === 'month' ||
    lower === 'custom'
  ) {
    return lower;
  }
  return 'all';
};

const formatRole = (role: string | null | undefined) =>
  role === 'TEAM_LEADER'
    ? 'Team Leader'
    : role === 'SALES'
      ? 'Sales Agent'
      : role === 'MANAGER'
        ? 'Manager'
        : role === 'UNASSIGNED'
          ? 'Unassigned Pool'
          : 'Employee';

const formatIstDateLabel = (dateKey: string | null | undefined): string => {
  if (!dateKey) return '—';
  const dt = new Date(`${dateKey}T00:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
};

const formatIstDateTime = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
};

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

const getStageBadgeClasses = (stage: string | null | undefined): string => {
  const key = String(stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (REJECTED_STAGE_CODES.has(key)) {
    return 'bg-red-50 text-red-700 border border-red-200';
  }
  if (key === 'DEAL_DONE') {
    return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
  }
  return 'bg-blue-50 text-brand-primary border border-blue-200';
};

const getCurrentStageCardStyle = (key: string, isActive: boolean): string => {
  if (isActive) {
    if (key === 'DEAL_DONE') return 'bg-emerald-600 border-emerald-600 text-white shadow-sm';
    return 'bg-brand-primary border-brand-primary text-white shadow-sm';
  }
  switch (key) {
    case 'CONNECTED':
      return 'bg-sky-50/70 border-sky-200 text-sky-900 hover:bg-sky-100/70';
    case 'DETAILS_SHARED':
      return 'bg-indigo-50/70 border-indigo-200 text-indigo-900 hover:bg-indigo-100/70';
    case 'MEETING_PLAN':
      return 'bg-amber-50/70 border-amber-200 text-amber-900 hover:bg-amber-100/70';
    case 'MEETING_DONE':
      return 'bg-orange-50/70 border-orange-200 text-orange-900 hover:bg-orange-100/70';
    case 'SITE_VISIT_PLAN':
      return 'bg-cyan-50/70 border-cyan-200 text-cyan-900 hover:bg-cyan-100/70';
    case 'SITE_VISIT_COMPLETED':
      return 'bg-teal-50/70 border-teal-200 text-teal-900 hover:bg-teal-100/70';
    case 'NEGOTIATION':
      return 'bg-purple-50/70 border-purple-200 text-purple-900 hover:bg-purple-100/70';
    case 'DEAL_DONE':
      return 'bg-emerald-50/80 border-emerald-300 text-emerald-900 hover:bg-emerald-100/80';
    default:
      return 'bg-slate-50/60 border-edge-subtle text-content-primary hover:bg-blue-50/40';
  }
};

export const MarketingManagerWorkloadPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const employeeId = searchParams.get('employeeId') || '';
  const activeType = parseCategory(searchParams.get('type'));
  const period = parsePeriod(searchParams.get('period'));
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';
  const managerId = searchParams.get('managerId') || '';
  const teamLeaderId = searchParams.get('teamLeaderId') || '';
  const assignedTo = searchParams.get('assignedTo') || '';
  const selectedStage = searchParams.get('stage') || 'ALL';
  const appliedSearch = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);
  const rawLimit = Number(searchParams.get('limit') || '10');
  const limit: 10 | 25 | 50 = rawLimit === 25 || rawLimit === 50 ? rawLimit : 10;

  const [searchInput, setSearchInput] = useState(appliedSearch);
  const [hierarchy, setHierarchy] = useState<MmHierarchyOptionsResponse>({
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [data, setData] = useState<MmWorkloadDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqRef = useRef(0);
  const activeFgCountRef = useRef(0);

  useEffect(() => {
    setSearchInput(appliedSearch);
  }, [appliedSearch]);

  useEffect(() => {
    void marketingManagerService.getHierarchyOptions().then((res) => {
      if (res.success && res.data) setHierarchy(res.data);
    });
  }, []);

  const filteredTeamLeaders = useMemo(() => {
    if (!managerId) return hierarchy.teamLeaders;
    return hierarchy.teamLeaders.filter((tl) => tl.managerId === managerId);
  }, [hierarchy.teamLeaders, managerId]);

  const filteredSalesAgents = useMemo(() => {
    let list = hierarchy.salesAgents;
    if (managerId) list = list.filter((sa) => sa.managerId === managerId);
    if (teamLeaderId) list = list.filter((sa) => sa.teamLeaderId === teamLeaderId);
    return list;
  }, [hierarchy.salesAgents, managerId, teamLeaderId]);

  const updateParams = useCallback(
    (updates: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(updates)) {
        if (!v || (k === 'stage' && v === 'ALL')) next.delete(k);
        else next.set(k, v);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const loadWorkload = useCallback(async (opts?: { silent?: boolean }) => {
    const reqId = ++reqRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      activeFgCountRef.current += 1;
      setIsLoading(true);
      setError(null);
    }
    try {
      const res = await marketingManagerService.getDashboardWorkloadDetails({
        period,
        dateFrom: period === 'custom' && dateFrom ? dateFrom : undefined,
        dateTo: period === 'custom' && dateTo ? dateTo : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        assignedTo: assignedTo || undefined,
        employeeId: employeeId || undefined,
        type: activeType,
        stage: activeType !== 'NEW' && selectedStage !== 'ALL' ? selectedStage : undefined,
        search: appliedSearch.trim() || undefined,
        page,
        limit,
      });
      if (reqId !== reqRef.current) return;
      if (!res.success || !res.data) {
        if (!opts?.silent) {
          setData(null);
          setError(res.message || 'Failed to load workload details.');
        }
        return;
      }
      setData(res.data);
      setError(null);
    } catch (err: unknown) {
      if (reqId !== reqRef.current) return;
      if (!opts?.silent) {
        setData(null);
        setError(err instanceof Error ? err.message : 'Unable to fetch workload details.');
      }
    } finally {
      if (isForeground) {
        activeFgCountRef.current = Math.max(0, activeFgCountRef.current - 1);
        if (activeFgCountRef.current === 0) setIsLoading(false);
      }
    }
  }, [
    period,
    dateFrom,
    dateTo,
    managerId,
    teamLeaderId,
    assignedTo,
    employeeId,
    activeType,
    selectedStage,
    appliedSearch,
    page,
    limit,
  ]);

  useEffect(() => {
    void loadWorkload();
  }, [loadWorkload]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void loadWorkload({ silent: true });
    });
  }, [loadWorkload]);

  useIstMidnightRefresh(
    () => {
      void loadWorkload({ silent: true });
    },
    { nextTransitionAt: data?.nextTransitionAt },
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim() || undefined, page: '1' });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    next.set('type', activeType);
    next.set('period', 'all');
    if (employeeId) next.set('employeeId', employeeId);
    next.set('page', '1');
    next.set('limit', String(limit));
    setSearchParams(next, { replace: true });
  };

  const getTabCount = (key: MmWorkloadCategory): number => {
    if (!data?.counts) return 0;
    if (key === 'NEW') return data.counts.newLeads;
    if (key === 'PENDING') return data.counts.pending;
    if (key === 'TODAY') return data.counts.today;
    return data.counts.future;
  };

  const headingName =
    data?.employee?.name ||
    (employeeId === 'UNASSIGNED'
      ? 'Unassigned Pool'
      : employeeId
        ? 'Employee'
        : 'All Employees');
  const headingRole = data?.employee?.role ? formatRole(data.employee.role) : null;
  const activeCount = getTabCount(activeType);
  const subtitle =
    activeType === 'NEW'
      ? 'Untouched eligible CRM enquiries sorted newest created first. Contact details are masked.'
      : activeType === 'PENDING'
        ? 'Overdue unresolved follow-ups whose scheduled date/time (IST) has passed, sorted oldest first.'
        : activeType === 'TODAY'
          ? 'Remaining unresolved follow-ups scheduled for today (IST), sorted earliest first.'
          : 'Upcoming unresolved follow-ups scheduled for future dates (IST), sorted nearest first.';

  const isDealDoneSelected = activeType !== 'NEW' && selectedStage === 'DEAL_DONE';
  const colSpan = activeType === 'NEW' ? 8 : activeType === 'PENDING' && !isDealDoneSelected ? 12 : 11;

  return (
    <div className="space-y-4 w-full max-w-full min-w-0" data-testid="mm-workload-details-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-2 border-b border-edge">
        <div className="min-w-0">
          <BackButton fallbackPath="/marketing-manager/dashboard" className="mb-2" />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 text-brand-primary shrink-0">
              <CalendarClock className="h-4 w-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
              {headingName} — Team Follow-up Workload
            </h1>
            {headingRole && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-content-secondary border border-edge">
                {headingRole}
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums bg-blue-50 text-brand-primary border border-blue-200">
              {data?.todayKey ? `${formatIstDateLabel(data.todayKey)} (IST)` : 'Asia/Kolkata'}
            </span>
          </div>
          <p className="text-xs text-content-muted mt-1">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadWorkload()}
            disabled={isLoading}
          >
            Refresh
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleResetFilters}
          >
            Reset
          </Button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2" data-testid="mm-workload-tabs">
        {CATEGORY_TABS.map((tab) => {
          const isActive = activeType === tab.key;
          const cnt = getTabCount(tab.key);
          return (
            <button
              key={tab.key}
              type="button"
              data-testid={`mm-workload-tab-${tab.key}`}
              onClick={() => updateParams({ type: tab.key, stage: 'ALL', page: '1' })}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                isActive ? tab.activeCls : tab.idleCls
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`inline-flex items-center justify-center min-w-[24px] px-1.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${
                  isActive ? 'bg-white/20 text-white' : tab.badgeCls
                }`}
              >
                {cnt.toLocaleString('en-IN')}
              </span>
            </button>
          );
        })}
      </div>

      {/* Current Stage Breakdown (7 active Current Stages + Deal Done won count outside active sum) */}
      {activeType !== 'NEW' && (
        <Card className="p-3.5" data-testid="mm-workload-stage-breakdown">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-content-primary uppercase tracking-wide">
                CURRENT STAGE BREAKDOWN
              </span>
              {selectedStage !== 'ALL' && (
                <button
                  type="button"
                  data-testid="mm-workload-clear-stage"
                  onClick={() => updateParams({ stage: 'ALL', page: '1' })}
                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold border border-edge bg-white text-content-secondary hover:bg-slate-50 cursor-pointer"
                >
                  Clear Selection
                </button>
              )}
            </div>
            <button
              type="button"
              data-testid="mm-workload-all-stages-btn"
              onClick={() => updateParams({ stage: 'ALL', page: '1' })}
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums border cursor-pointer transition-colors ${
                selectedStage === 'ALL'
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-blue-50 text-brand-primary border-blue-200 hover:bg-blue-100'
              }`}
            >
              All Stages ({(data?.activeStageTotal ?? activeCount).toLocaleString('en-IN')})
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
            {(data?.stages || []).map((st) => {
              const isActive = selectedStage === st.key;
              const isWonOutside = Boolean(st.isOutsideActiveFollowUps || st.key === 'DEAL_DONE');
              return (
                <button
                  key={st.key}
                  type="button"
                  data-testid={`mm-workload-stage-${st.key}`}
                  title={
                    isWonOutside
                      ? 'Confirmed Deal Done leads (outside active follow-up stages sum)'
                      : `Filter by ${st.label}`
                  }
                  onClick={() => updateParams({ stage: isActive ? 'ALL' : st.key, page: '1' })}
                  className={`flex flex-col justify-between p-2.5 rounded-lg border text-left transition-colors cursor-pointer min-h-[68px] ${getCurrentStageCardStyle(
                    st.key,
                    isActive,
                  )}`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[11px] font-semibold leading-tight">
                      {st.label}
                    </span>
                    {isWonOutside && (
                      <span
                        className={`shrink-0 px-1 py-0.5 rounded text-[9px] font-bold uppercase ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        Won
                      </span>
                    )}
                  </div>
                  <span className="mt-1.5 text-base font-extrabold tabular-nums">
                    {st.count.toLocaleString('en-IN')}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] text-content-muted">
            All Stages reflects the 7 active Current Stages. Deal Done shows confirmed won leads separately.
          </p>
        </Card>
      )}

      {/* Search & Hierarchy Filter Toolbar */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            aria-label="Filter by Manager"
            value={managerId}
            onChange={(e) =>
              updateParams({
                managerId: e.target.value || undefined,
                teamLeaderId: undefined,
                assignedTo: undefined,
                page: '1',
              })
            }
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="">All Managers</option>
            {hierarchy.managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Team Leader"
            value={teamLeaderId}
            onChange={(e) =>
              updateParams({
                teamLeaderId: e.target.value || undefined,
                assignedTo: undefined,
                page: '1',
              })
            }
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="">All Team Leaders</option>
            {filteredTeamLeaders.map((tl) => (
              <option key={tl.id} value={tl.id}>
                {tl.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Sales Agent"
            value={assignedTo}
            onChange={(e) => updateParams({ assignedTo: e.target.value || undefined, page: '1' })}
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="">All Sales Agents</option>
            {filteredSalesAgents.map((sa) => (
              <option key={sa.id} value={sa.id}>
                {sa.name}
              </option>
            ))}
          </select>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search workload leads"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search lead, ID, source..."
                className="pl-8 pr-3 py-1.5 border border-edge rounded-lg text-xs bg-white w-full"
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Search
            </Button>
          </form>
        </div>
      </Card>

      {/* Details Table */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-6">
            <LoadingState message="Loading workload leads..." />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState
              title="Unable to Load Workload Leads"
              message={error}
              onRetry={() => void loadWorkload()}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                  <tr>
                    <th className="px-3 py-3 text-center w-[64px]">Sr. No.</th>
                    <th className="px-3 py-3 min-w-[160px]">Lead Name</th>
                    <th className="px-3 py-3">Enquiry ID</th>
                    <th className="px-3 py-3 min-w-[150px]">Assigned Employee</th>
                    <th className="px-3 py-3">Mobile Number</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-3 py-3">Lead Source</th>
                    {activeType === 'NEW' ? (
                      <th className="px-3 py-3 whitespace-nowrap">Lead Added Date &amp; Time</th>
                    ) : (
                      <>
                        <th className="px-3 py-3">Current Stage</th>
                        <th className="px-3 py-3 min-w-[140px]">Latest Interaction</th>
                        <th className="px-3 py-3 whitespace-nowrap">Scheduled Date</th>
                        <th className="px-3 py-3 whitespace-nowrap">Scheduled Time</th>
                        {activeType === 'PENDING' && !isDealDoneSelected && (
                          <th className="px-3 py-3 whitespace-nowrap">Overdue</th>
                        )}
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle bg-white">
                  {!data?.rows.length ? (
                    <tr>
                      <td colSpan={colSpan} className="px-4 py-8 text-center text-content-muted">
                        No matching records found for the selected category and filters.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 text-center tabular-nums text-content-muted">
                          {r.srNo}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-content-primary">
                          {r.customerName}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-content-primary">
                          {r.leadId}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-content-primary">
                            {r.assignedEmployee}
                          </div>
                          <div className="text-[10px] text-content-muted">
                            {formatRole(r.assignedEmployeeRole)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-content-muted">
                          {r.mobile || '**********'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-content-muted">
                          {r.email || '****'}
                        </td>
                        <td className="px-3 py-2.5 text-content-secondary">
                          {r.leadSource || 'Direct'}
                        </td>
                        {activeType === 'NEW' ? (
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-content-primary">
                            {formatIstDateTime(r.createdAt)}
                          </td>
                        ) : (
                          <>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStageBadgeClasses(
                                  r.currentStage || r.currentStageLabel
                                )}`}
                              >
                                {r.currentStageLabel || r.stageLabel}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-content-secondary">
                              {r.previousOutcomeLabel}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-content-primary">
                              {formatIstDateLabel(r.scheduledDate)}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap tabular-nums font-semibold text-content-primary">
                              {r.scheduledTime || '—'}
                            </td>
                            {activeType === 'PENDING' && !isDealDoneSelected && (
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                {r.overdueDurationLabel ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 tabular-nums">
                                    {r.overdueDurationLabel}
                                  </span>
                                ) : (
                                  <span className="text-content-muted">—</span>
                                )}
                              </td>
                            )}
                          </>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {data && (
              <div className="px-4 py-3 border-t border-edge bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-content-muted">
                  <span>
                    Showing{' '}
                    <span className="font-semibold text-content-primary tabular-nums">
                      {data.rows.length ? (data.page - 1) * data.limit + 1 : 0}
                    </span>
                    –
                    <span className="font-semibold text-content-primary tabular-nums">
                      {(data.page - 1) * data.limit + data.rows.length}
                    </span>{' '}
                    of{' '}
                    <span className="font-semibold text-content-primary tabular-nums">
                      {data.total.toLocaleString('en-IN')}
                    </span>
                  </span>
                  <select
                    aria-label="Rows per page"
                    value={limit}
                    onChange={(e) => updateParams({ limit: e.target.value, page: '1' })}
                    className="px-2 py-1 border border-edge rounded bg-white text-xs text-content-primary"
                  >
                    <option value="10">10 / page</option>
                    <option value="25">25 / page</option>
                    <option value="50">50 / page</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={data.page <= 1}
                    onClick={() => updateParams({ page: String(Math.max(1, data.page - 1)) })}
                  >
                    Previous
                  </Button>
                  <span className="px-2 text-content-secondary tabular-nums font-medium">
                    Page {data.page} of {data.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={data.page >= data.totalPages}
                    onClick={() =>
                      updateParams({ page: String(Math.min(data.totalPages, data.page + 1)) })
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
};

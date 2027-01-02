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
  MmHierarchyOptionsResponse,
  MmTodaysFollowUpsResponse,
} from '../../services/marketing-manager.service.js';

const formatRole = (role: string | null | undefined) =>
  role === 'TEAM_LEADER'
    ? 'Team Leader'
    : role === 'SALES'
      ? 'Sales Agent'
      : role === 'MANAGER'
        ? 'Manager'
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

export const MarketingManagerTodaysFollowUpsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const employeeId = searchParams.get('employeeId') || '';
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
  const [data, setData] = useState<MmTodaysFollowUpsResponse | null>(null);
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
        if (!v || v === 'ALL') next.delete(k);
        else next.set(k, v);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const loadFollowUps = useCallback(async (opts?: { silent?: boolean }) => {
    const reqId = ++reqRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      activeFgCountRef.current += 1;
      setIsLoading(true);
      setError(null);
    }
    try {
      const res = await marketingManagerService.getDashboardTodaysFollowUps({
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        assignedTo: assignedTo || undefined,
        employeeId: employeeId || undefined,
        stage: selectedStage !== 'ALL' ? selectedStage : undefined,
        search: appliedSearch.trim() || undefined,
        page,
        limit,
      });
      if (reqId !== reqRef.current) return;
      if (!res.success || !res.data) {
        if (!opts?.silent) {
          setData(null);
          setError(res.message || "Failed to load Today's Follow-ups details.");
        }
        return;
      }
      setData(res.data);
      setError(null);
    } catch (err: unknown) {
      if (reqId !== reqRef.current) return;
      if (!opts?.silent) {
        setData(null);
        setError(
          err instanceof Error ? err.message : "Unable to fetch Today's Follow-ups details.",
        );
      }
    } finally {
      if (isForeground) {
        activeFgCountRef.current = Math.max(0, activeFgCountRef.current - 1);
        if (activeFgCountRef.current === 0) setIsLoading(false);
      }
    }
  }, [managerId, teamLeaderId, assignedTo, employeeId, selectedStage, appliedSearch, page, limit]);

  useEffect(() => {
    void loadFollowUps();
  }, [loadFollowUps]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void loadFollowUps({ silent: true });
    });
  }, [loadFollowUps]);

  useIstMidnightRefresh(() => {
    void loadFollowUps({ silent: true });
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim() || undefined, page: '1' });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    if (employeeId) next.set('employeeId', employeeId);
    next.set('page', '1');
    next.set('limit', String(limit));
    setSearchParams(next, { replace: true });
  };

  const headingName = data?.employee?.name || (employeeId ? 'Employee' : 'All Employees');
  const headingRole = data?.employee?.role ? formatRole(data.employee.role) : null;
  const employeeTotal = data?.employeeTotal ?? 0;

  return (
    <div className="space-y-4 w-full max-w-full min-w-0" data-testid="mm-todays-followups-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-2 border-b border-edge">
        <div className="min-w-0">
          <BackButton fallbackPath="/marketing-manager/dashboard" className="mb-2" />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 text-brand-primary shrink-0">
              <CalendarClock className="h-4 w-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
              {headingName} — Today&apos;s Follow-ups ({employeeTotal.toLocaleString('en-IN')})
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
          <p className="text-xs text-content-muted mt-1">
            Follow-ups scheduled for today and awaiting completion, sorted chronologically earliest first. Contact details are masked.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadFollowUps()}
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

      {/* Current Stage Breakdown (7 active Current Stages + Deal Done won count outside active sum) */}
      <Card className="p-3.5" data-testid="mm-todays-stage-breakdown">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-content-primary uppercase tracking-wide">
              CURRENT STAGE BREAKDOWN
            </span>
            {selectedStage !== 'ALL' && (
              <button
                type="button"
                data-testid="mm-todays-clear-stage"
                onClick={() => updateParams({ stage: 'ALL', page: '1' })}
                className="px-2 py-0.5 rounded-full text-[11px] font-semibold border border-edge bg-white text-content-secondary hover:bg-slate-50 cursor-pointer"
              >
                Clear Selection
              </button>
            )}
          </div>
          <button
            type="button"
            data-testid="mm-todays-stage-total-btn"
            onClick={() => updateParams({ stage: 'ALL', page: '1' })}
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums border cursor-pointer transition-colors ${
              selectedStage === 'ALL'
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-blue-50 text-brand-primary border-blue-200 hover:bg-blue-100'
            }`}
          >
            All Stages ({(data?.activeStageTotal ?? employeeTotal).toLocaleString('en-IN')})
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
                data-testid={`mm-todays-stage-${st.key}`}
                title={
                  isWonOutside
                    ? 'Confirmed Deal Done leads (outside active follow-up stages sum)'
                    : `Filter by ${st.label}`
                }
                onClick={() => updateParams({ stage: isActive ? 'ALL' : st.key, page: '1' })}
                className={`flex flex-col justify-between p-2.5 rounded-lg border text-left transition-colors cursor-pointer min-h-[68px] ${
                  isActive
                    ? isWonOutside
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                      : 'bg-brand-primary border-brand-primary text-white shadow-sm'
                    : isWonOutside
                      ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 hover:bg-emerald-100/80'
                      : 'bg-slate-50/60 border-edge-subtle text-content-primary hover:bg-blue-50/40'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[11px] font-semibold leading-tight">
                    {st.label}
                  </span>
                  {isWonOutside && (
                    <span
                      className={`shrink-0 px-1 py-0.5 rounded text-[9px] font-bold uppercase ${
                        isActive ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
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

      {/* Search & Hierarchy Filter Toolbar */}
      <Card className="p-3.5 space-y-2.5">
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
                aria-label="Search Today's Follow-ups"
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

      {/* Read-Only Masked 11-Column Details Table */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-6">
            <LoadingState message="Loading Today's Follow-ups..." />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState
              title="Unable to Load Today's Follow-ups"
              message={error}
              onRetry={() => void loadFollowUps()}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                  <tr>
                    <th className="px-3 py-3 text-center w-[64px]">Sr. No.</th>
                    <th className="px-3 py-3 min-w-[160px]">Lead Name</th>
                    <th className="px-3 py-3">Enquiry ID</th>
                    <th className="px-3 py-3 min-w-[150px]">Assigned Employee</th>
                    <th className="px-3 py-3">Mobile Number</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-3 py-3">Lead Source</th>
                    <th className="px-3 py-3">Current Stage</th>
                    <th className="px-3 py-3 min-w-[150px]">Latest Interaction</th>
                    <th className="px-3 py-3 whitespace-nowrap">Scheduled Date</th>
                    <th className="px-3 py-3 whitespace-nowrap">Scheduled Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle bg-white">
                  {!data?.rows.length ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-8 text-center text-content-muted">
                        No outstanding follow-ups scheduled for today match the selected filters.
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
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              r.currentStage === 'DEAL_DONE'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-blue-50 text-brand-primary border-blue-200'
                            }`}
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
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {data && data.total > 0 && (
              <div className="px-4 py-3 border-t border-edge flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
                <div className="flex items-center gap-2 text-content-muted">
                  <span>
                    Showing {data.rows.length} of {data.total} follow-up(s) — Page {data.page} of {data.totalPages}
                  </span>
                  <select
                    aria-label="Today's Follow-ups rows per page"
                    value={limit}
                    onChange={(e) => updateParams({ limit: e.target.value, page: '1' })}
                    className="px-2 py-1 border border-edge rounded bg-white"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => updateParams({ page: String(Math.max(1, page - 1)) })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= data.totalPages}
                    onClick={() => updateParams({ page: String(Math.min(data.totalPages, page + 1)) })}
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

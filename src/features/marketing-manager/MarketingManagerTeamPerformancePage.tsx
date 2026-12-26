import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, RefreshCw, RotateCcw, Search, Info } from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import {
  marketingManagerService,
  MM_OUTCOME_COLUMNS,
  MmDatePreset,
  MmEmployeeRow,
  MmHierarchyOptionsResponse,
  MmTeamPerformanceResponse,
} from '../../services/marketing-manager.service.js';

const VIEW_STATE_KEY = 'mm-team-performance-matrix';

const PRESET_OPTIONS: Array<{ key: MmDatePreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' },
];

interface SavedMatrixState {
  period?: MmDatePreset;
  startDate?: string;
  endDate?: string;
  managerId?: string;
  teamLeaderId?: string;
  salesAgentId?: string;
  search?: string;
  collapsedIds?: string[];
  scrollLeft?: number;
  scrollTop?: number;
}

const formatRole = (role: string) =>
  role === 'TEAM_LEADER' ? 'Team Leader' : role === 'SALES' ? 'Sales Agent' : 'Manager';

export const MarketingManagerTeamPerformancePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const restored = useMemo(
    () => getViewState<SavedMatrixState>(VIEW_STATE_KEY) || {},
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id]
  );

  const [period, setPeriod] = useState<MmDatePreset>(restored.period || 'month');
  const [startDate, setStartDate] = useState(restored.startDate || '');
  const [endDate, setEndDate] = useState(restored.endDate || '');
  const [managerId, setManagerId] = useState(restored.managerId || '');
  const [teamLeaderId, setTeamLeaderId] = useState(restored.teamLeaderId || '');
  const [salesAgentId, setSalesAgentId] = useState(restored.salesAgentId || '');
  const [search, setSearch] = useState(restored.search || '');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(
    () => new Set(restored.collapsedIds || [])
  );

  const [hierarchy, setHierarchy] = useState<MmHierarchyOptionsResponse>({
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [data, setData] = useState<MmTeamPerformanceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const restoredScrollRef = useRef(false);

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

  const fetchMatrix = useCallback(async () => {
    if (period === 'custom' && (!startDate || !endDate)) return;
    const reqId = ++reqIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const res = await marketingManagerService.getTeamPerformance({
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        salesAgentId: salesAgentId || undefined,
        search: search.trim() || undefined,
      });
      if (reqId !== reqIdRef.current) return;
      if (!res.success || !res.data) {
        setData(null);
        setError(res.message || 'Failed to load team performance matrix.');
        return;
      }
      setData(res.data);
    } catch (err: unknown) {
      if (reqId !== reqIdRef.current) return;
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to load performance data.');
    } finally {
      if (reqId === reqIdRef.current) setIsLoading(false);
    }
  }, [period, startDate, endDate, managerId, teamLeaderId, salesAgentId, search]);

  useEffect(() => {
    void fetchMatrix();
  }, [fetchMatrix]);

  // Restore scroll positions once after initial matrix data renders
  useEffect(() => {
    if (!data || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    requestAnimationFrame(() => {
      if (scrollContainerRef.current && typeof restored.scrollLeft === 'number') {
        scrollContainerRef.current.scrollLeft = restored.scrollLeft;
      }
      if (typeof restored.scrollTop === 'number' && typeof window !== 'undefined') {
        window.scrollTo(0, restored.scrollTop);
      }
    });
  }, [data, restored.scrollLeft, restored.scrollTop]);

  const persistCurrentState = useCallback(() => {
    saveViewState(VIEW_STATE_KEY, {
      period,
      startDate,
      endDate,
      managerId,
      teamLeaderId,
      salesAgentId,
      search,
      collapsedIds: Array.from(collapsedIds),
      scrollLeft: scrollContainerRef.current?.scrollLeft || 0,
      scrollTop: typeof window !== 'undefined' ? window.scrollY : 0,
    } satisfies SavedMatrixState);
  }, [saveViewState, period, startDate, endDate, managerId, teamLeaderId, salesAgentId, search, collapsedIds]);

  const handleToggleCollapse = (empId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(empId)) next.delete(empId);
      else next.add(empId);
      return next;
    });
  };

  const handleReset = () => {
    setPeriod('month');
    setStartDate('');
    setEndDate('');
    setManagerId('');
    setTeamLeaderId('');
    setSalesAgentId('');
    setSearch('');
    setCollapsedIds(new Set());
  };

  const handleCountClick = (row: MmEmployeeRow, metric: string, count: number) => {
    if (count <= 0 || row.rowType !== 'EMPLOYEE') return;
    persistCurrentState();
    const sp = new URLSearchParams({
      employeeId: row.employeeId,
      metric,
      period,
      ...(period === 'custom' && startDate && endDate ? { startDate, endDate } : {}),
    });
    navigate(`/marketing-manager/team-performance/stage?${sp.toString()}`);
  };

  // Hide descendants of collapsed hierarchy rows
  const visibleRows = useMemo(() => {
    if (!data?.rows) return [];
    const byId = new Map<string, MmEmployeeRow>();
    for (const r of data.rows) {
      if (r.rowType === 'EMPLOYEE') byId.set(r.employeeId, r);
    }
    const isHidden = (row: MmEmployeeRow): boolean => {
      let cur = row.parentId;
      const visited = new Set<string>();
      while (cur && !visited.has(cur)) {
        visited.add(cur);
        if (collapsedIds.has(cur)) return true;
        cur = byId.get(cur)?.parentId || null;
      }
      return false;
    };
    return data.rows.filter((r) => !isHidden(r));
  }, [data, collapsedIds]);

  const renderMetricCell = (
    row: MmEmployeeRow,
    metric: string,
    value: number,
    highlightClass?: string
  ) => {
    const isClickable = row.rowType === 'EMPLOYEE' && value > 0;
    return (
      <td
        key={metric}
        className={`px-2.5 py-2.5 text-center border-r border-edge-subtle tabular-nums text-xs ${highlightClass || ''}`}
      >
        {isClickable ? (
          <button
            type="button"
            onClick={() => handleCountClick(row, metric, value)}
            className="font-bold text-brand-primary hover:underline cursor-pointer px-1.5 py-0.5 rounded hover:bg-blue-50"
          >
            {value}
          </button>
        ) : (
          <span className={row.rowType === 'TEAM_TOTAL' ? 'font-bold text-content-primary' : 'text-content-subtle'}>
            {value}
          </span>
        )}
      </td>
    );
  };

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-edge">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
            Team Performance Matrix
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            All 23 columns (Employee info, 5 summary metrics, and all 15 interaction outcomes) backed by MongoDB.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={handleReset}>
            Reset Filters
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => void fetchMatrix()}
            disabled={isLoading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_OPTIONS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                period === p.key
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
            <input
              type="date"
              aria-label="Start Date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
            />
            <input
              type="date"
              aria-label="End Date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee name..."
              className="w-full pl-8 pr-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
            />
          </div>

          <select
            aria-label="All Managers"
            value={managerId}
            onChange={(e) => {
              setManagerId(e.target.value);
              setTeamLeaderId('');
              setSalesAgentId('');
            }}
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          >
            <option value="">All Managers</option>
            {hierarchy.managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="All Team Leaders"
            value={teamLeaderId}
            onChange={(e) => {
              setTeamLeaderId(e.target.value);
              setSalesAgentId('');
            }}
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          >
            <option value="">All Team Leaders</option>
            {filteredTeamLeaders.map((tl) => (
              <option key={tl.id} value={tl.id}>
                {tl.name}
              </option>
            ))}
          </select>

          <select
            aria-label="All Sales Agents"
            value={salesAgentId}
            onChange={(e) => setSalesAgentId(e.target.value)}
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          >
            <option value="">All Sales Agents</option>
            {filteredSalesAgents.map((sa) => (
              <option key={sa.id} value={sa.id}>
                {sa.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-start gap-2 text-[11px] text-content-muted bg-blue-50/60 border border-blue-200 rounded-lg px-3 py-2">
          <Info className="h-3.5 w-3.5 text-brand-primary shrink-0 mt-0.5" />
          <span>
            <strong>Current Ownership</strong> (Assigned, Pending, Today&apos;s, Future) reflects who currently owns each lead/task.{' '}
            <strong>Selected-Period Activity</strong> (all 15 Outcomes) credits the employee who actually performed the interaction in Asia/Kolkata — even after reassignment.
          </span>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState message="Calculating real-time 22-column performance matrix..." />
      ) : error ? (
        <ErrorState title="Unable to Load Performance Matrix" message={error} onRetry={() => void fetchMatrix()} />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="w-full overflow-x-auto max-h-[68vh] overflow-y-auto"
          >
            <table className="min-w-[2200px] w-full border-collapse text-left">
              <thead className="sticky top-0 z-20 bg-slate-100 border-b border-edge text-[11px] font-bold text-content-primary uppercase tracking-wide">
                <tr>
                  <th className="sticky left-0 z-30 bg-slate-100 px-3 py-3 border-r border-edge w-[56px] text-center">
                    Sr. No.
                  </th>
                  <th className="sticky left-[56px] z-30 bg-slate-100 px-3 py-3 border-r border-edge w-[210px] min-w-[210px]">
                    Employee Name
                  </th>
                  <th className="sticky left-[266px] z-30 bg-slate-100 px-3 py-3 border-r border-edge w-[125px] min-w-[125px]">
                    Employee Role
                  </th>
                  <th
                    className="px-2.5 py-3 border-r border-edge text-center w-[95px] bg-blue-50/70"
                    title="Current Ownership: Leads currently assigned to this employee"
                  >
                    Total Assigned Leads
                  </th>
                  <th
                    className="px-2.5 py-3 border-r border-edge text-center w-[90px] bg-amber-50/70"
                    title="Current Ownership: Active pending/in-progress/rescheduled follow-ups"
                  >
                    Pending Follow-ups
                  </th>
                  <th
                    className="px-2.5 py-3 border-r border-edge text-center w-[90px] bg-orange-50/70"
                    title="Current Ownership: Active follow-ups scheduled for today (IST)"
                  >
                    Today&apos;s Follow-ups
                  </th>
                  <th
                    className="px-2.5 py-3 border-r border-edge text-center w-[90px] bg-cyan-50/70"
                    title="Current Ownership: Active follow-ups scheduled after today (IST)"
                  >
                    Future Follow-ups
                  </th>
                  {MM_OUTCOME_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className={`px-2 py-3 border-r border-edge text-center w-[100px] leading-tight ${col.tone}`}
                      title={`Selected-Period Activity: ${col.label} interactions logged by this employee`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle bg-surface-card">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={22} className="px-4 py-8 text-center text-xs text-content-muted">
                      No matching sales employees found.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => {
                    const isTotal = row.rowType === 'TEAM_TOTAL';
                    const isCollapsed = collapsedIds.has(row.employeeId);
                    const stickyBg = isTotal ? 'bg-slate-50' : 'bg-white';

                    return (
                      <tr
                        key={row.employeeId}
                        className={isTotal ? 'bg-slate-50 font-semibold' : 'hover:bg-blue-50/30'}
                      >
                        <td
                          className={`sticky left-0 z-10 ${stickyBg} px-3 py-2.5 border-r border-edge text-center text-xs text-content-muted tabular-nums`}
                        >
                          {isTotal ? '' : row.srNo}
                        </td>
                        <td
                          className={`sticky left-[56px] z-10 ${stickyBg} px-3 py-2.5 border-r border-edge text-xs`}
                        >
                          <div
                            className="flex items-center gap-1.5 min-w-0"
                            style={{ paddingLeft: `${row.depth * 14}px` }}
                          >
                            {!isTotal && row.hasChildren ? (
                              <button
                                type="button"
                                onClick={() => handleToggleCollapse(row.employeeId)}
                                className="p-0.5 rounded hover:bg-slate-200 text-content-secondary shrink-0 cursor-pointer"
                                aria-label={isCollapsed ? `Expand ${row.name}` : `Collapse ${row.name}`}
                              >
                                {isCollapsed ? (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ) : (
                              <span className="w-4 shrink-0" />
                            )}
                            <span
                              className={`truncate ${
                                isTotal ? 'text-brand-primary italic' : 'text-content-primary font-medium'
                              }`}
                            >
                              {row.name}
                            </span>
                          </div>
                        </td>
                        <td
                          className={`sticky left-[266px] z-10 ${stickyBg} px-3 py-2.5 border-r border-edge text-[11px] text-content-secondary whitespace-nowrap`}
                        >
                          {isTotal ? 'Team Total' : formatRole(row.role)}
                        </td>

                        {renderMetricCell(row, 'TOTAL_ASSIGNED', row.totalAssignedLeads)}
                        {renderMetricCell(row, 'PENDING_FOLLOW_UPS', row.pendingFollowUps)}
                        {renderMetricCell(row, 'TODAYS_FOLLOW_UPS', row.todaysFollowUps)}
                        {renderMetricCell(row, 'FUTURE_FOLLOW_UPS', row.futureFollowUps)}
                        {MM_OUTCOME_COLUMNS.map((col) =>
                          renderMetricCell(row, col.key, row.outcomes[col.key] || 0)
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
              {data?.grandTotal && (
                <tfoot className="sticky bottom-0 z-20 bg-blue-50 border-t-2 border-brand-primary text-xs font-bold">
                  <tr>
                    <td className="sticky left-0 z-30 bg-blue-50 px-3 py-2.5 border-r border-edge" />
                    <td className="sticky left-[56px] z-30 bg-blue-50 px-3 py-2.5 border-r border-edge text-brand-primary">
                      Organization Total (Individual Rows)
                    </td>
                    <td className="sticky left-[266px] z-30 bg-blue-50 px-3 py-2.5 border-r border-edge text-brand-primary">
                      All Roles
                    </td>
                    <td className="px-2.5 py-2.5 text-center border-r border-edge tabular-nums">
                      {data.grandTotal.totalAssignedLeads}
                    </td>
                    <td className="px-2.5 py-2.5 text-center border-r border-edge tabular-nums">
                      {data.grandTotal.pendingFollowUps}
                    </td>
                    <td className="px-2.5 py-2.5 text-center border-r border-edge tabular-nums">
                      {data.grandTotal.todaysFollowUps}
                    </td>
                    <td className="px-2.5 py-2.5 text-center border-r border-edge tabular-nums">
                      {data.grandTotal.futureFollowUps}
                    </td>
                    {MM_OUTCOME_COLUMNS.map((col) => (
                      <td
                        key={col.key}
                        className="px-2.5 py-2.5 text-center border-r border-edge tabular-nums"
                      >
                        {data.grandTotal.outcomes[col.key] || 0}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

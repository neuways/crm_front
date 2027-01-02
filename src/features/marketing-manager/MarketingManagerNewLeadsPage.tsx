import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, RotateCcw, Search, Sparkles } from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';
import {
  marketingManagerService,
  MmDashboardNewLeadsResponse,
  MmDatePreset,
  MmHierarchyOptionsResponse,
} from '../../services/marketing-manager.service.js';

const PRESET_OPTIONS: Array<{ key: MmDatePreset; label: string }> = [
  { key: 'all', label: 'All Time' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' },
];

/**
 * Formats ONLY the original MongoDB enquiry.createdAt timestamp in Asia/Kolkata
 * using 12-hour AM/PM notation (e.g., "28 Dec 2026, 10:30 AM").
 * Returns an em dash ("—") when missing or invalid — never fabricates a date.
 */
export const formatLeadCreatedAtIst = (iso: string | null | undefined): string => {
  if (!iso || typeof iso !== 'string' || !iso.trim()) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
  return `${datePart}, ${timePart}`;
};

const makeIdempotencyKey = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const formatRole = (role: string | null | undefined) =>
  role === 'TEAM_LEADER'
    ? 'Team Leader'
    : role === 'SALES'
      ? 'Sales Agent'
      : role === 'MANAGER'
        ? 'Manager'
        : 'Unassigned';

export const MarketingManagerNewLeadsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const employeeId = searchParams.get('employeeId') || '';
  const period = ((searchParams.get('period') as MmDatePreset) || 'all');
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';
  const managerId = searchParams.get('managerId') || '';
  const teamLeaderId = searchParams.get('teamLeaderId') || '';
  const assignedTo = searchParams.get('assignedTo') || '';
  const status = searchParams.get('status') || 'ALL';
  const source = searchParams.get('source') || 'ALL';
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
  const [data, setData] = useState<MmDashboardNewLeadsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [assigningLeadId, setAssigningLeadId] = useState<string | null>(null);
  const [assignRecipientId, setAssignRecipientId] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignNotice, setAssignNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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

  const loadNewLeads = useCallback(async (opts?: { silent?: boolean }) => {
    if (period === 'custom' && (!dateFrom || !dateTo)) return;
    const reqId = ++reqRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      activeFgCountRef.current += 1;
      setIsLoading(true);
      setError(null);
    }
    try {
      const res = await marketingManagerService.getDashboardNewLeads({
        period,
        dateFrom: period === 'custom' ? dateFrom : undefined,
        dateTo: period === 'custom' ? dateTo : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        assignedTo: assignedTo || undefined,
        employeeId: employeeId || undefined,
        search: appliedSearch.trim() || undefined,
        source: source !== 'ALL' ? source : undefined,
        status: status !== 'ALL' ? status : undefined,
        page,
        limit,
      });
      if (reqId !== reqRef.current) return;
      if (!res.success || !res.data) {
        if (!opts?.silent) {
          setData(null);
          setError(res.message || 'Failed to load New Leads details.');
        }
        return;
      }
      setData(res.data);
      setError(null);
    } catch (err: unknown) {
      if (reqId !== reqRef.current) return;
      if (!opts?.silent) {
        setData(null);
        setError(err instanceof Error ? err.message : 'Unable to fetch New Leads details.');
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
    appliedSearch,
    source,
    status,
    page,
    limit,
  ]);

  useEffect(() => {
    void loadNewLeads();
  }, [loadNewLeads]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void loadNewLeads({ silent: true });
    });
  }, [loadNewLeads]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim() || undefined, page: '1' });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    next.set('period', 'all');
    next.set('page', '1');
    next.set('limit', String(limit));
    setSearchParams(next, { replace: true });
  };

  const handleInlineAssign = async () => {
    if (!assigningLeadId || !assignRecipientId) return;
    setIsAssigning(true);
    setAssignNotice(null);
    try {
      const res = await marketingManagerService.assignSingle({
        leadId: assigningLeadId,
        recipientId: assignRecipientId,
        idempotencyKey: makeIdempotencyKey('mm-new-leads-assign'),
      });
      if (!res.success) {
        setAssignNotice({ type: 'error', text: res.message || 'Assignment failed.' });
        return;
      }
      setAssignNotice({ type: 'success', text: res.message || 'Lead assigned successfully.' });
      setAssigningLeadId(null);
      setAssignRecipientId('');
      void loadNewLeads();
    } catch (err: unknown) {
      setAssignNotice({ type: 'error', text: err instanceof Error ? err.message : 'Assignment error.' });
    } finally {
      setIsAssigning(false);
    }
  };

  const selectedEmployeeLabel = useMemo(() => {
    if (!employeeId || employeeId === 'ALL') return 'All Eligible Employees';
    if (employeeId === 'UNASSIGNED') return 'Unassigned Pool';
    if (data?.employeeName) return data.employeeName;
    const all = [...hierarchy.managers, ...hierarchy.teamLeaders, ...hierarchy.salesAgents];
    return all.find((n) => n.id === employeeId)?.name || 'Sales Employee';
  }, [employeeId, data?.employeeName, hierarchy]);

  const availableSources = useMemo(() => {
    const base = new Set<string>(['Direct', 'Website', 'Referral', 'Walk-in', 'Bulk Upload']);
    for (const r of data?.rows || []) {
      if (r.source) base.add(r.source);
    }
    if (source && source !== 'ALL') base.add(source);
    return Array.from(base).sort((a, b) => a.localeCompare(b));
  }, [data?.rows, source]);

  const totalCount = data?.total ?? 0;

  return (
    <div
      className="space-y-4 w-full max-w-full min-w-0"
      data-testid="mm-new-leads-details-page"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-2 border-b border-edge">
        <div className="min-w-0">
          <BackButton fallbackPath="/marketing-manager/dashboard" className="mb-2" />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 text-brand-primary shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
              {selectedEmployeeLabel} — New Leads
            </h1>
            <span
              data-testid="mm-new-leads-total-badge"
              className="px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums bg-blue-50 text-brand-primary border border-blue-200"
            >
              {totalCount.toLocaleString('en-IN')} Matching
            </span>
          </div>
          <p className="text-xs text-content-muted mt-1">
            Untouched eligible CRM enquiries sorted newest created first (Asia/Kolkata). Contact details are masked.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadNewLeads()}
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

      {/* Filters Toolbar */}
      <Card className="p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_OPTIONS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() =>
                  updateParams({
                    period: p.key,
                    ...(p.key !== 'custom' ? { dateFrom: undefined, dateTo: undefined } : {}),
                    page: '1',
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  period === p.key
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-white text-content-secondary border-edge hover:bg-surface-subtle'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="h-3.5 w-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search New Leads"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search lead name, ID, source..."
                className="pl-8 pr-3 py-1.5 border border-edge rounded-lg text-xs bg-white w-full sm:w-60"
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Search
            </Button>
          </form>
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-md">
            <input
              type="date"
              aria-label="Start Date"
              value={dateFrom}
              onChange={(e) => updateParams({ dateFrom: e.target.value || undefined, page: '1' })}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            />
            <input
              type="date"
              aria-label="End Date"
              value={dateTo}
              onChange={(e) => updateParams({ dateTo: e.target.value || undefined, page: '1' })}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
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

          <select
            aria-label="Filter by Lead Source"
            value={source}
            onChange={(e) => updateParams({ source: e.target.value, page: '1' })}
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="ALL">All Sources</option>
            {availableSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Status"
            value={status}
            onChange={(e) => updateParams({ status: e.target.value, page: '1' })}
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </Card>

      {assignNotice && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            assignNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{assignNotice.text}</span>
          <button
            type="button"
            className="text-[11px] font-bold underline cursor-pointer"
            onClick={() => setAssignNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Detailed New Leads Table (NO Next Follow-up, NO Outcome, NO Stage columns) */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-6">
            <LoadingState message="Loading New Leads..." />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState title="Unable to Load New Leads" message={error} onRetry={() => void loadNewLeads()} />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                  <tr>
                    <th className="px-3 py-3 text-center w-[64px]">Sr. No.</th>
                    <th className="px-3 py-3 min-w-[180px]">Lead Name</th>
                    <th className="px-3 py-3">Enquiry ID</th>
                    <th className="px-3 py-3">Mobile Number</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-3 py-3">Lead Source</th>
                    <th className="px-3 py-3 min-w-[160px]">Assigned Employee</th>
                    <th className="px-3 py-3 whitespace-nowrap">Lead Added Date &amp; Time</th>
                    <th className="px-3 py-3 text-right w-[160px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle bg-white">
                  {!data?.rows.length ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-content-muted">
                        No eligible New Leads found for the selected filters.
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
                        <td className="px-3 py-2.5 font-mono text-content-muted">
                          {r.mobile || '**********'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-content-muted">
                          {r.email || '****'}
                        </td>
                        <td className="px-3 py-2.5 text-content-secondary">
                          {r.source || 'Direct'}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-content-primary">
                            {r.assignedToName || 'Unassigned'}
                          </div>
                          {r.assignedToRole && (
                            <div className="text-[10px] text-content-muted">
                              {formatRole(r.assignedToRole)}
                            </div>
                          )}
                        </td>
                        <td
                          data-testid={`mm-new-lead-created-at-${r.id}`}
                          className="px-3 py-2.5 whitespace-nowrap text-content-primary tabular-nums"
                        >
                          {formatLeadCreatedAtIst(r.createdAt)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {r.canAssign ? (
                            assigningLeadId === r.id ? (
                              <div className="flex flex-col items-end gap-1">
                                <select
                                  value={assignRecipientId}
                                  onChange={(e) => setAssignRecipientId(e.target.value)}
                                  className="px-2 py-1 border border-edge rounded text-[11px] bg-white max-w-[155px]"
                                >
                                  <option value="">Select staff...</option>
                                  {hierarchy.managers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name} (Mgr)
                                    </option>
                                  ))}
                                  {hierarchy.teamLeaders.map((tl) => (
                                    <option key={tl.id} value={tl.id}>
                                      {tl.name} (TL)
                                    </option>
                                  ))}
                                  {hierarchy.salesAgents.map((sa) => (
                                    <option key={sa.id} value={sa.id}>
                                      {sa.name} (Sales)
                                    </option>
                                  ))}
                                </select>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    isLoading={isAssigning}
                                    disabled={!assignRecipientId}
                                    onClick={() => void handleInlineAssign()}
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setAssigningLeadId(null);
                                      setAssignRecipientId('');
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setAssigningLeadId(r.id);
                                  setAssignRecipientId('');
                                }}
                              >
                                Assign
                              </Button>
                            )
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-content-muted border border-edge">
                              {r.assignmentStatus === 'ASSIGNED' ? 'Assigned' : 'View Only'}
                            </span>
                          )}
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
                    Showing {data.rows.length} of {data.total} lead(s) — Page {data.page} of {data.totalPages}
                  </span>
                  <select
                    aria-label="New Leads rows per page"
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

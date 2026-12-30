import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Card } from "../../components/ui/Card.js";
import { Button } from "../../components/ui/Button.js";
import { LoadingState } from "../../components/ui/LoadingState.js";
import { ErrorState } from "../../components/ui/ErrorState.js";
import { subscribeToFollowUpSyncEvents } from "../sales-dashboard/hooks/useLeadQualificationOverview.js";
import { useAuth } from "../../context/AuthContext.js";
import { useSmartNavigation } from "../../context/NavigationHistoryContext.js";
import {
  marketingManagerService,
  MM_CURRENT_STAGE_COLUMNS,
  MM_OUTCOME_COLUMNS,
  MmDatePreset,
  MmEmployeeRow,
  MmHierarchyOptionsResponse,
  MmTeamPerformanceResponse,
} from "../../services/marketing-manager.service.js";

const VIEW_STATE_KEY = "mm-team-performance-matrix";

const PRESET_OPTIONS: Array<{ key: MmDatePreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "custom", label: "Custom Range" },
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
  role === "TEAM_LEADER"
    ? "Team Leader"
    : role === "SALES"
      ? "Sales Agent"
      : "Manager";

export const MarketingManagerTeamPerformancePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const restored = useMemo(
    () => getViewState<SavedMatrixState>(VIEW_STATE_KEY) || {},
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id],
  );

  const [period, setPeriod] = useState<MmDatePreset>(
    restored.period || "month",
  );
  const [startDate, setStartDate] = useState(restored.startDate || "");
  const [endDate, setEndDate] = useState(restored.endDate || "");
  const [managerId, setManagerId] = useState(restored.managerId || "");
  const [teamLeaderId, setTeamLeaderId] = useState(restored.teamLeaderId || "");
  const [salesAgentId, setSalesAgentId] = useState(restored.salesAgentId || "");
  const [search, setSearch] = useState(restored.search || "");
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(
    () => new Set(restored.collapsedIds || []),
  );

  const [hierarchy, setHierarchy] = useState<MmHierarchyOptionsResponse>({
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [data, setData] = useState<MmTeamPerformanceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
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
    if (teamLeaderId)
      list = list.filter((sa) => sa.teamLeaderId === teamLeaderId);
    return list;
  }, [hierarchy.salesAgents, managerId, teamLeaderId]);

  const fetching = useRef(false);
  const fetchMatrix = useCallback(
    async (background = false) => {
      if (background && fetching.current) return;
      if (period === "custom" && (!startDate || !endDate)) {
        setIsLoading(false);
        setData(null);
        setError("Select both dates to view team performance.");
        return;
      }
      const reqId = ++reqIdRef.current;
      fetching.current = true;
      if (!background) setIsLoading(true);
      setError(null);
      try {
        const res = await marketingManagerService.getTeamPerformance({
          period,
          startDate: period === "custom" ? startDate : undefined,
          endDate: period === "custom" ? endDate : undefined,
          managerId: managerId || undefined,
          teamLeaderId: teamLeaderId || undefined,
          salesAgentId: salesAgentId || undefined,
          search: search.trim() || undefined,
        });
        if (reqId !== reqIdRef.current) return;
        if (!res.success || !res.data) {
          const isTransient =
            res.statusCode === 0 ||
            res.statusCode === 408 ||
            res.statusCode === 429 ||
            res.statusCode === 502 ||
            res.statusCode === 503 ||
            res.statusCode === 504 ||
            res.error === "SessionChanged";
          if (background && isTransient) {
            return;
          }
          setData(null);
          setError(res.message || "Failed to load team performance matrix.");
          return;
        }
        const result = res.data;
        if (
          ![...result.rows, result.grandTotal].every((row) =>
            Number.isFinite(row.newLeads),
          )
        ) {
          setData(null);
          setError(
            "New Leads counts are missing. Check the Marketing Manager API version and refresh.",
          );
          return;
        }
        setData(result);
      } catch (err: unknown) {
        if (reqId !== reqIdRef.current) return;
        if (background) return;
        setData(null);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load performance data.",
        );
      } finally {
        if (reqId === reqIdRef.current) {
          fetching.current = false;
          setIsLoading(false);
        }
      }
    },
    [period, startDate, endDate, managerId, teamLeaderId, salesAgentId, search],
  );

  useEffect(() => {
    void fetchMatrix();
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void fetchMatrix(true);
    };
    document.addEventListener("visibilitychange", refreshVisible);
    const unsubscribeSync = subscribeToFollowUpSyncEvents(() => {
      void fetchMatrix(true);
    });
    const timer = window.setInterval(refreshVisible, 60000);
    return () => {
      reqIdRef.current++;
      fetching.current = false;
      document.removeEventListener("visibilitychange", refreshVisible);
      unsubscribeSync();
      window.clearInterval(timer);
    };
  }, [fetchMatrix]);

  // Restore scroll positions once after initial matrix data renders
  useEffect(() => {
    if (!data || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    requestAnimationFrame(() => {
      if (
        scrollContainerRef.current &&
        typeof restored.scrollLeft === "number"
      ) {
        scrollContainerRef.current.scrollLeft = restored.scrollLeft;
      }
      if (
        typeof restored.scrollTop === "number" &&
        typeof window !== "undefined"
      ) {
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
      scrollTop: typeof window !== "undefined" ? window.scrollY : 0,
    } satisfies SavedMatrixState);
  }, [
    saveViewState,
    period,
    startDate,
    endDate,
    managerId,
    teamLeaderId,
    salesAgentId,
    search,
    collapsedIds,
  ]);

  const handleToggleCollapse = (empId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(empId)) next.delete(empId);
      else next.add(empId);
      return next;
    });
  };

  const handleReset = () => {
    setPeriod("month");
    setStartDate("");
    setEndDate("");
    setManagerId("");
    setTeamLeaderId("");
    setSalesAgentId("");
    setSearch("");
    setCollapsedIds(new Set());
  };

  const buildDrilldownUrl = (targetEmployeeId: string, metric: string) => {
    const sp = new URLSearchParams({
      employeeId: targetEmployeeId,
      metric,
      period,
      ...(period === "custom" && startDate && endDate
        ? { startDate, endDate }
        : {}),
      ...(managerId ? { managerId } : {}),
      ...(teamLeaderId ? { teamLeaderId } : {}),
      ...(salesAgentId ? { salesAgentId } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    });
    return `/marketing-manager/team-performance/stage?${sp.toString()}`;
  };

  const handleCountClick = (
    row: MmEmployeeRow,
    metric: string,
    count: number,
  ) => {
    if (count <= 0) return;
    persistCurrentState();
    navigate(buildDrilldownUrl(row.employeeId, metric));
  };

  const handleOrgCountClick = (metric: string, count: number) => {
    if (count <= 0) return;
    persistCurrentState();
    navigate(buildDrilldownUrl("ALL", metric));
  };

  const handleEmployeeNameClick = (row: MmEmployeeRow) => {
    if (row.rowType !== "EMPLOYEE") return;
    persistCurrentState();
    navigate(buildDrilldownUrl(row.employeeId, "TOTAL_ASSIGNED"));
  };

  const handleExportExcel = async () => {
    if (isExporting || (period === "custom" && (!startDate || !endDate)))
      return;
    setIsExporting(true);
    try {
      await marketingManagerService.exportTeamPerformanceExcel({
        period,
        startDate: period === "custom" ? startDate : undefined,
        endDate: period === "custom" ? endDate : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        salesAgentId: salesAgentId || undefined,
        search: search.trim() || undefined,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to export team performance summary.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintSummary = () => {
    if (!data) return;
    const esc = (v: unknown) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const generatedAt = new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    const filterSummary =
      [
        managerId
          ? `Manager: ${hierarchy.managers.find((m) => m.id === managerId)?.name || managerId}`
          : "",
        teamLeaderId
          ? `TL: ${hierarchy.teamLeaders.find((t) => t.id === teamLeaderId)?.name || teamLeaderId}`
          : "",
        salesAgentId
          ? `Agent: ${hierarchy.salesAgents.find((a) => a.id === salesAgentId)?.name || salesAgentId}`
          : "",
        search.trim() ? `Search: ${search.trim()}` : "",
      ]
        .filter(Boolean)
        .join(" | ") || "All Active Sales Hierarchy";

    const allRows = data.rows;
    const formatPrintMetric = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) ? esc(v) : "—";
    const section1Rows = allRows
      .map((r) => {
        const isTotal = r.rowType === "TEAM_TOTAL";
        const indent = "&nbsp;".repeat(r.depth * 3);
        return `<tr class="${isTotal ? "subtotal" : ""}">
          <td>${isTotal ? "" : esc(r.srNo)}</td>
          <td>${indent}${esc(r.name)}</td>
          <td>${esc(isTotal ? "Team Total" : formatRole(r.role))}</td>
          <td class="num">${formatPrintMetric(r.totalAssignedLeads)}</td>
          <td class="num">${formatPrintMetric(r.newLeads)}</td>
          <td class="num">${formatPrintMetric(r.pendingFollowUps)}</td>
          <td class="num">${formatPrintMetric(r.todaysFollowUps)}</td>
          <td class="num">${formatPrintMetric(r.futureFollowUps)}</td>
        </tr>`;
      })
      .join("");

    const section2Rows = allRows
      .map((r) => {
        const isTotal = r.rowType === "TEAM_TOTAL";
        const indent = "&nbsp;".repeat(r.depth * 2);
        return `<tr class="${isTotal ? "subtotal" : ""}">
          <td>${isTotal ? "" : esc(r.srNo)}</td>
          <td>${indent}${esc(r.name)}</td>
          <td>${esc(isTotal ? "Team Total" : formatRole(r.role))}</td>
          ${MM_OUTCOME_COLUMNS.map((c) => `<td class="num">${esc(r.outcomes[c.key] || 0)}</td>`).join("")}
        </tr>`;
      })
      .join("");

    const gt = data.grandTotal;
    const printWin = window.open("", "_blank", "width=1200,height=800");
    if (!printWin) return;
    printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Neuways CRM — Team Performance Summary</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; font-size: 9.5px; }
    header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1d4ed8; padding-bottom: 6px; margin-bottom: 10px; }
    header h1 { margin: 0; font-size: 15px; color: #1d4ed8; }
    header .meta { font-size: 9px; color: #475569; text-align: right; }
    h2 { font-size: 11px; margin: 10px 0 4px; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; }
    th { background: #f1f5f9; font-size: 8.5px; text-transform: uppercase; }
    td.num, th.num { text-align: center; font-variant-numeric: tabular-nums; }
    tr.subtotal td { background: #f8fafc; font-weight: bold; }
    tr.grand td { background: #eff6ff; font-weight: bold; border-top: 2px solid #1d4ed8; }
    .page-break { page-break-before: always; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Neuways CRM — Team Performance Summary</h1>
      <div style="font-size:9px;color:#475569;">Period: ${esc(data.period.preset.toUpperCase())} (${esc(data.period.startDateKey)} to ${esc(data.period.endDateKey)} IST) · ${esc(filterSummary)}</div>
    </div>
    <div class="meta">Generated: ${esc(generatedAt)} IST<br/>Aggregate Performance Only (No Customer PII)</div>
  </header>

  <h2>Section 1: Employee Ownership &amp; Follow-up Summary</h2>
  <table>
    <thead>
      <tr>
        <th class="num" style="width:5%;">Sr.</th>
        <th style="width:28%;">Employee Name</th>
        <th style="width:13%;">Role</th>
        <th class="num">Total Assigned</th>
        <th class="num">New Leads</th>
        <th class="num">Pending Follow-ups</th>
        <th class="num">Today's Follow-ups</th>
        <th class="num">Future Follow-ups</th>
      </tr>
    </thead>
    <tbody>
      ${section1Rows}
      <tr class="grand">
        <td></td>
        <td>Organization Total</td>
        <td>All Roles</td>
        <td class="num">${esc(gt.totalAssignedLeads)}</td>
        <td class="num">${esc(gt.newLeads)}</td>
        <td class="num">${esc(gt.pendingFollowUps)}</td>
        <td class="num">${esc(gt.todaysFollowUps)}</td>
        <td class="num">${esc(gt.futureFollowUps)}</td>
      </tr>
    </tbody>
  </table>

  <h2 class="page-break">Section 2: Interaction Outcomes (Selected Period Activity)</h2>
  <table>
    <thead>
      <tr>
        <th class="num" style="width:4%;">Sr.</th>
        <th style="width:18%;">Employee Name</th>
        <th style="width:9%;">Role</th>
        ${MM_OUTCOME_COLUMNS.map((c) => `<th class="num">${esc(c.label)}</th>`).join("")}
      </tr>
    </thead>
    <tbody>
      ${section2Rows}
      <tr class="grand">
        <td></td>
        <td>Organization Total</td>
        <td>All Roles</td>
        ${MM_OUTCOME_COLUMNS.map((c) => `<td class="num">${esc(gt.outcomes[c.key] || 0)}</td>`).join("")}
      </tr>
    </tbody>
  </table>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`);
    printWin.document.close();
  };

  // Hide descendants of collapsed hierarchy rows
  const visibleRows = useMemo(() => {
    if (!data?.rows) return [];
    const byId = new Map<string, MmEmployeeRow>();
    for (const r of data.rows) {
      if (r.rowType === "EMPLOYEE") byId.set(r.employeeId, r);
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
    value: number | undefined | null,
    highlightClass?: string,
  ) => {
    const isValidNumber = typeof value === "number" && Number.isFinite(value);
    const isClickable = isValidNumber && value > 0;
    return (
      <td
        key={metric}
        className={`px-2.5 py-2.5 text-center border-r border-edge-subtle tabular-nums text-xs ${highlightClass || ""}`}
      >
        {isClickable ? (
          <button
            type="button"
            onClick={() => handleCountClick(row, metric, value)}
            className="font-bold text-brand-primary hover:underline cursor-pointer px-1.5 py-0.5 rounded hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            {value}
          </button>
        ) : isValidNumber ? (
          <span
            className={
              row.rowType === "TEAM_TOTAL"
                ? "font-bold text-content-muted"
                : "text-content-subtle"
            }
          >
            {value}
          </span>
        ) : (
          <span
            className="text-amber-600 font-medium"
            title="Metric unavailable from current server response"
          >
            —
          </span>
        )}
      </td>
    );
  };

  const renderOrgMetricCell = (
    metric: string,
    value: number | undefined | null,
  ) => {
    const isValidNumber = typeof value === "number" && Number.isFinite(value);
    return (
      <td
        key={`org-${metric}`}
        className="px-2.5 py-2.5 text-center border-r border-edge tabular-nums"
      >
        {isValidNumber && value > 0 ? (
          <button
            type="button"
            onClick={() => handleOrgCountClick(metric, value)}
            className="font-bold text-brand-primary hover:underline cursor-pointer px-1.5 py-0.5 rounded hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            {value}
          </button>
        ) : isValidNumber ? (
          <span className="text-content-subtle">{value}</span>
        ) : (
          <span
            className="text-amber-600 font-medium"
            title="Metric unavailable from current server response"
          >
            —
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
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={<Download className="h-3.5 w-3.5 text-emerald-600" />}
            onClick={() => void handleExportExcel()}
            disabled={isExporting || isLoading || !data}
          >
            {isExporting ? "Exporting..." : "Export Excel"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<Printer className="h-3.5 w-3.5 text-indigo-600" />}
            onClick={handlePrintSummary}
            disabled={isLoading || !data}
          >
            Print Summary
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleReset}
          >
            Reset Filters
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
            }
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
                  ? "bg-brand-primary text-white border-brand-primary"
                  : "bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === "custom" && (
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
              setTeamLeaderId("");
              setSalesAgentId("");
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
              setSalesAgentId("");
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
      </Card>

      {isLoading ? (
        <LoadingState message="Calculating real-time 23-column performance matrix..." />
      ) : error ? (
        <ErrorState
          title="Unable to Load Performance Matrix"
          message={error}
          onRetry={() => void fetchMatrix()}
        />
      ) : (
        <div className="space-y-4">
          {/* Section 1: Authoritative Live Current Operational Stages */}
          <Card className="p-0 overflow-hidden" data-testid="mm-live-current-stages-card">
            <div className="px-4 py-3 border-b border-edge bg-blue-50/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div>
                <h2 className="text-sm font-extrabold text-content-primary">
                  Live Current Operational Stages (Now)
                </h2>
                <p className="text-[11px] text-content-muted">
                  Unique currently assigned leads in each live stage (excludes closed/cancelled/completed/superseded meetings from Meeting Scheduled).
                </p>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-center">
                LIVE STATE
              </span>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="min-w-[1650px] w-full border-collapse text-left">
                <thead className="bg-slate-100 border-b border-edge text-[10px] font-bold text-content-primary uppercase tracking-wide">
                  <tr>
                    <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2.5 border-r border-edge w-[52px] text-center">
                      Sr.
                    </th>
                    <th className="sticky left-[52px] z-20 bg-slate-100 px-3 py-2.5 border-r border-edge w-[200px] min-w-[200px]">
                      Employee Name
                    </th>
                    <th className="sticky left-[252px] z-20 bg-slate-100 px-3 py-2.5 border-r border-edge w-[115px] min-w-[115px]">
                      Role
                    </th>
                    {MM_CURRENT_STAGE_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`px-2 py-2.5 border-r border-edge text-center leading-tight ${col.tone}`}
                        title={`Live Current Stage: Unique leads currently in ${col.label}`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle bg-surface-card">
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3 + MM_CURRENT_STAGE_COLUMNS.length}
                        className="px-4 py-6 text-center text-xs text-content-muted"
                      >
                        No matching sales employees found.
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((row) => {
                      const isTotal = row.rowType === "TEAM_TOTAL";
                      const stickyBg = isTotal ? "bg-slate-50" : "bg-white";
                      return (
                        <tr
                          key={`live-${row.employeeId}`}
                          className={
                            isTotal
                              ? "bg-slate-50 font-semibold"
                              : "hover:bg-blue-50/30"
                          }
                        >
                          <td
                            className={`sticky left-0 z-10 ${stickyBg} px-3 py-2 border-r border-edge text-center text-xs text-content-muted tabular-nums`}
                          >
                            {isTotal ? "" : row.srNo}
                          </td>
                          <td
                            className={`sticky left-[52px] z-10 ${stickyBg} px-3 py-2 border-r border-edge text-xs`}
                          >
                            <span
                              className={
                                isTotal
                                  ? "truncate text-brand-primary italic"
                                  : "truncate font-medium text-content-primary"
                              }
                              style={{ paddingLeft: `${row.depth * 12}px` }}
                            >
                              {row.name}
                            </span>
                          </td>
                          <td
                            className={`sticky left-[252px] z-10 ${stickyBg} px-3 py-2 border-r border-edge text-[11px] text-content-secondary whitespace-nowrap`}
                          >
                            {isTotal ? "Team Total" : formatRole(row.role)}
                          </td>
                          {MM_CURRENT_STAGE_COLUMNS.map((col) =>
                            renderMetricCell(
                              row,
                              col.key,
                              row.currentStages?.[col.field],
                              col.key === "CURRENT_REJECTED"
                                ? "bg-red-50/30"
                                : undefined,
                            ),
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {data?.grandTotal?.currentStages && (
                  <tfoot className="bg-blue-50 border-t-2 border-brand-primary text-xs font-bold">
                    <tr>
                      <td className="sticky left-0 z-20 bg-blue-50 px-3 py-2 border-r border-edge" />
                      <td className="sticky left-[52px] z-20 bg-blue-50 px-3 py-2 border-r border-edge text-brand-primary">
                        Organization Total
                      </td>
                      <td className="sticky left-[252px] z-20 bg-blue-50 px-3 py-2 border-r border-edge text-brand-primary">
                        All Roles
                      </td>
                      {MM_CURRENT_STAGE_COLUMNS.map((col) =>
                        renderOrgMetricCell(
                          col.key,
                          data.grandTotal.currentStages?.[col.field],
                        ),
                      )}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>

          {/* Section 2: Existing 23-Column Ownership & Historical Period Activity Matrix */}
          <Card className="p-0 overflow-hidden" data-testid="mm-historical-matrix-card">
            <div className="px-4 py-3 border-b border-edge bg-amber-50/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div>
                <h2 className="text-sm font-extrabold text-content-primary">
                  Ownership &amp; Historical Period Activity Matrix
                </h2>
                <p className="text-[11px] text-content-muted">
                  Ownership/queue columns show current assigned work. The 15 outcome columns count historical interaction logs recorded during the selected date range.
                </p>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 self-start sm:self-center">
                SELECTED-PERIOD ACTIVITY
              </span>
            </div>
            <div
              ref={scrollContainerRef}
              className="w-full overflow-x-auto max-h-[68vh] overflow-y-auto"
            >
              <table className="min-w-[2200px] w-full border-collapse text-left">
                <thead className="sticky top-0 z-20 bg-slate-100 border-b border-edge text-[11px] font-bold text-content-primary uppercase tracking-wide">
                  <tr className="text-[10px] border-b border-edge">
                    <th
                      colSpan={3}
                      className="sticky left-0 z-30 bg-slate-200/80 px-3 py-1.5 border-r border-edge text-left text-content-secondary"
                    >
                      Employee Hierarchy
                    </th>
                    <th
                      colSpan={5}
                      className="px-2 py-1.5 border-r border-edge text-center bg-blue-100/70 text-brand-primary"
                    >
                      Live Current Ownership &amp; Follow-up Queue
                    </th>
                    <th
                      colSpan={MM_OUTCOME_COLUMNS.length}
                      className="px-2 py-1.5 border-r border-edge text-center bg-amber-100/70 text-amber-900"
                    >
                      Historical Activity Logs (Selected Period)
                    </th>
                  </tr>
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
                    title="Current Ownership: CRM leads currently assigned to this employee (excluding unconfirmed automation contacts)"
                  >
                    Total Assigned Leads
                  </th>
                  <th
                    className="px-2.5 py-3 border-r border-edge text-center w-[85px] bg-sky-50/70"
                    title="Current Ownership: Untouched new CRM leads assigned to this employee created in the selected IST period"
                  >
                    New Leads
                  </th>
                  <th
                    className="px-2.5 py-3 border-r border-edge text-center w-[90px] bg-amber-50/70"
                    title="Unique open leads with an overdue follow-up (IST). Each lead counts once."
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
                    <td
                      colSpan={23}
                      className="px-4 py-8 text-center text-xs text-content-muted"
                    >
                      No matching sales employees found.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => {
                    const isTotal = row.rowType === "TEAM_TOTAL";
                    const isCollapsed = collapsedIds.has(row.employeeId);
                    const stickyBg = isTotal ? "bg-slate-50" : "bg-white";

                    return (
                      <tr
                        key={row.employeeId}
                        className={
                          isTotal
                            ? "bg-slate-50 font-semibold"
                            : "hover:bg-blue-50/30"
                        }
                      >
                        <td
                          className={`sticky left-0 z-10 ${stickyBg} px-3 py-2.5 border-r border-edge text-center text-xs text-content-muted tabular-nums`}
                        >
                          {isTotal ? "" : row.srNo}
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
                                onClick={() =>
                                  handleToggleCollapse(row.employeeId)
                                }
                                className="p-0.5 rounded hover:bg-slate-200 text-content-secondary shrink-0 cursor-pointer"
                                aria-label={
                                  isCollapsed
                                    ? `Expand ${row.name}`
                                    : `Collapse ${row.name}`
                                }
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
                            {isTotal ? (
                              <span className="truncate text-brand-primary italic">
                                {row.name}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleEmployeeNameClick(row)}
                                className="truncate text-brand-primary hover:underline font-medium text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
                                title={`View ${row.name}'s restricted masked leads`}
                              >
                                {row.name}
                              </button>
                            )}
                          </div>
                        </td>
                        <td
                          className={`sticky left-[266px] z-10 ${stickyBg} px-3 py-2.5 border-r border-edge text-[11px] text-content-secondary whitespace-nowrap`}
                        >
                          {isTotal ? "Team Total" : formatRole(row.role)}
                        </td>

                        {renderMetricCell(
                          row,
                          "TOTAL_ASSIGNED",
                          row.totalAssignedLeads,
                        )}
                        {renderMetricCell(row, "NEW_LEADS", row.newLeads)}
                        {renderMetricCell(
                          row,
                          "PENDING_FOLLOW_UPS",
                          row.pendingFollowUps,
                        )}
                        {renderMetricCell(
                          row,
                          "TODAYS_FOLLOW_UPS",
                          row.todaysFollowUps,
                        )}
                        {renderMetricCell(
                          row,
                          "FUTURE_FOLLOW_UPS",
                          row.futureFollowUps,
                        )}
                        {MM_OUTCOME_COLUMNS.map((col) =>
                          renderMetricCell(
                            row,
                            col.key,
                            row.outcomes[col.key] || 0,
                          ),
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
                      Organization Total
                    </td>
                    <td className="sticky left-[266px] z-30 bg-blue-50 px-3 py-2.5 border-r border-edge text-brand-primary">
                      All Roles
                    </td>
                    {renderOrgMetricCell(
                      "TOTAL_ASSIGNED",
                      data.grandTotal.totalAssignedLeads,
                    )}
                    {renderOrgMetricCell("NEW_LEADS", data.grandTotal.newLeads)}
                    {renderOrgMetricCell(
                      "PENDING_FOLLOW_UPS",
                      data.grandTotal.pendingFollowUps,
                    )}
                    {renderOrgMetricCell(
                      "TODAYS_FOLLOW_UPS",
                      data.grandTotal.todaysFollowUps,
                    )}
                    {renderOrgMetricCell(
                      "FUTURE_FOLLOW_UPS",
                      data.grandTotal.futureFollowUps,
                    )}
                    {MM_OUTCOME_COLUMNS.map((col) =>
                      renderOrgMetricCell(
                        col.key,
                        data.grandTotal.outcomes[col.key] || 0,
                      ),
                    )}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
        </div>
      )}
    </div>
  );
};

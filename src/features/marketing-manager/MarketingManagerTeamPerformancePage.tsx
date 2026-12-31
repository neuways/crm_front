import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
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
import { useAuth } from "../../context/AuthContext.js";
import { useSmartNavigation } from "../../context/NavigationHistoryContext.js";
import {
  marketingManagerService,
  MM_UNIFIED_PIPELINE_COLUMNS,
  MM_UNIFIED_REJECTION_COLUMNS,
  MmDatePreset,
  MmEmployeeRow,
  MmHierarchyOptionsResponse,
  MmMetricsCounts,
  MmTeamPerformanceResponse,
} from "../../services/marketing-manager.service.js";

const VIEW_STATE_KEY = "mm-team-performance-matrix";

const PRESET_OPTIONS: Array<{ key: MmDatePreset; label: string }> = [
  { key: "all", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "custom", label: "Custom Range" },
];

const WORKLOAD_COLUMNS = [
  {
    metric: "TOTAL_ASSIGNED",
    field: "totalAssignedLeads" as const,
    label: "Assigned Leads",
    headerClass: "bg-blue-100/80 text-slate-900",
    cellClass: "bg-blue-50/30",
    btnClass: "text-slate-900 hover:bg-blue-100",
    tooltip:
      "Current Ownership: Unique eligible CRM leads currently assigned to this employee",
  },
  {
    metric: "NEW_LEADS",
    field: "newLeads" as const,
    label: "New Leads",
    headerClass: "bg-blue-50 text-blue-800",
    cellClass: "",
    btnClass: "text-blue-700 hover:bg-blue-50",
    tooltip:
      "Untouched eligible CRM leads created in the selected IST period (All Time includes all untouched leads)",
  },
  {
    metric: "PENDING_FOLLOW_UPS",
    field: "pendingFollowUps" as const,
    label: "Pending Leads",
    headerClass: "bg-red-50 text-red-800",
    cellClass: "bg-red-50/20",
    btnClass: "text-red-700 hover:bg-red-50",
    tooltip:
      "Unique open leads with overdue follow-ups (IST). Priority: Pending > Today > Future",
  },
  {
    metric: "TODAYS_FOLLOW_UPS",
    field: "todaysFollowUps" as const,
    label: "Today's Leads",
    headerClass: "bg-sky-50 text-blue-800",
    cellClass: "",
    btnClass: "text-blue-700 hover:bg-sky-50",
    tooltip:
      "Unique open leads with remaining follow-ups scheduled for today (IST)",
  },
  {
    metric: "FUTURE_FOLLOW_UPS",
    field: "futureFollowUps" as const,
    label: "Future Leads",
    headerClass: "bg-purple-50 text-purple-800",
    cellClass: "",
    btnClass: "text-purple-700 hover:bg-purple-50",
    tooltip:
      "Unique open leads with upcoming follow-ups scheduled after today (IST)",
  },
] as const;

const TOTAL_UNIFIED_COLUMNS =
  3 +
  WORKLOAD_COLUMNS.length +
  MM_UNIFIED_PIPELINE_COLUMNS.length +
  MM_UNIFIED_REJECTION_COLUMNS.length; // 21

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

function readFiniteMetric(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function findMissingFields(row: MmMetricsCounts): string[] {
  const missing: string[] = [];
  for (const col of WORKLOAD_COLUMNS) {
    if (readFiniteMetric(row[col.field]) === null) missing.push(col.label);
  }
  if (!row.currentStages) {
    missing.push("Current Sales Pipeline");
    return missing;
  }
  for (const col of MM_UNIFIED_PIPELINE_COLUMNS) {
    if (readFiniteMetric(row.currentStages[col.field]) === null) {
      missing.push(col.label);
    }
  }
  for (const col of MM_UNIFIED_REJECTION_COLUMNS) {
    if (readFiniteMetric(row.currentStages[col.field]) === null) {
      missing.push(col.label);
    }
  }
  return missing;
}

function getPipelineBtnClass(field: string): string {
  switch (field) {
    case "connected":
      return "text-blue-700 hover:bg-blue-50";
    case "detailsShared":
      return "text-indigo-700 hover:bg-indigo-50";
    case "meetingPlan":
    case "meetingDone":
      return "text-violet-700 hover:bg-violet-50";
    case "siteVisitPlan":
    case "siteVisitCompleted":
      return "text-teal-700 hover:bg-teal-50";
    case "negotiation":
      return "text-orange-700 hover:bg-orange-50";
    case "dealDone":
      return "text-emerald-700 hover:bg-emerald-50";
    default:
      return "text-brand-primary hover:bg-blue-50";
  }
}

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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const dataRef = useRef<MmTeamPerformanceResponse | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const restoredScrollRef = useRef(false);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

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
    async (manualRefresh = false) => {
      if (manualRefresh && fetching.current) return;
      if (period === "custom" && (!startDate || !endDate)) {
        setIsLoading(false);
        setIsRefreshing(false);
        setData(null);
        setStaleWarning(null);
        setError("Select both dates to view team performance.");
        return;
      }
      const reqId = ++reqIdRef.current;
      fetching.current = true;
      const keepExisting = manualRefresh && Boolean(dataRef.current);
      if (keepExisting) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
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
          const msg = res.message || "Failed to load team performance matrix.";
          if (keepExisting) {
            setStaleWarning(`Refresh failed (${msg}). Showing last loaded data.`);
            return;
          }
          setData(null);
          setStaleWarning(null);
          setError(msg);
          return;
        }
        if (period === "all" && res.data.period?.preset !== "all") {
          setStaleWarning(
            `All Time was requested, but the server returned "${String(res.data.period?.preset || "unknown").toUpperCase()}" data. Rebuild and restart the backend server to enable All Time.`,
          );
        } else {
          setStaleWarning(null);
        }
        setData(res.data);
      } catch (err: unknown) {
        if (reqId !== reqIdRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to load performance data.";
        if (keepExisting) {
          setStaleWarning(`Refresh failed (${msg}). Showing last loaded data.`);
          return;
        }
        setData(null);
        setStaleWarning(null);
        setError(msg);
      } finally {
        if (reqId === reqIdRef.current) {
          fetching.current = false;
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [period, startDate, endDate, managerId, teamLeaderId, salesAgentId, search],
  );

  // Manual refresh only: fetch once on mount and when the user explicitly changes filters.
  useEffect(() => {
    void fetchMatrix(false);
    return () => {
      reqIdRef.current++;
      fetching.current = false;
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

  const missingApiFields = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const r of [...data.rows, data.grandTotal]) {
      for (const f of findMissingFields(r)) set.add(f);
    }
    return Array.from(set);
  }, [data]);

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
    const periodText =
      data.period.preset === "all"
        ? "Period: ALL TIME (Asia/Kolkata)"
        : `Period: ${esc(data.period.preset.toUpperCase())} (${esc(data.period.startDateKey)} to ${esc(data.period.endDateKey)} IST)`;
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

    const fmt = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) ? esc(v) : "—";

    const bodyRows = data.rows
      .map((r) => {
        const isTotal = r.rowType === "TEAM_TOTAL";
        const indent = "&nbsp;".repeat(r.depth * 2);
        return `<tr class="${isTotal ? "subtotal" : ""}">
          <td class="num">${isTotal ? "" : esc(r.srNo)}</td>
          <td>${indent}${esc(r.name)}</td>
          <td>${esc(isTotal ? "Team Total" : formatRole(r.role))}</td>
          ${WORKLOAD_COLUMNS.map((c) => `<td class="num">${fmt(r[c.field])}</td>`).join("")}
          ${MM_UNIFIED_PIPELINE_COLUMNS.map((c) => `<td class="num">${fmt(r.currentStages?.[c.field])}</td>`).join("")}
          ${MM_UNIFIED_REJECTION_COLUMNS.map((c) => `<td class="num rej">${fmt(r.currentStages?.[c.field])}</td>`).join("")}
        </tr>`;
      })
      .join("");

    const gt = data.grandTotal;
    const printWin = window.open("", "_blank", "width=1400,height=850");
    if (!printWin) return;
    printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Neuways CRM — Unified Team Performance Matrix</title>
  <style>
    @page { size: A4 landscape; margin: 7mm; }
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; font-size: 8px; }
    header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1d4ed8; padding-bottom: 5px; margin-bottom: 7px; }
    header h1 { margin: 0; font-size: 13px; color: #1d4ed8; }
    header .meta { font-size: 8px; color: #475569; text-align: right; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 3px 2px; text-align: left; word-wrap: break-word; }
    th { background: #f1f5f9; font-size: 6.8px; text-transform: uppercase; text-align: center; }
    th.grp-emp { background: #e2e8f0; }
    th.grp-work { background: #dbeafe; color: #1e3a8a; }
    th.grp-pipe { background: #e0e7ff; color: #312e81; }
    th.grp-rej { background: #fee2e2; color: #991b1b; }
    td.num, th.num { text-align: center; font-variant-numeric: tabular-nums; }
    td.rej { color: #b91c1c; }
    tr.subtotal td { background: #f8fafc; font-weight: bold; }
    tr.grand td { background: #eff6ff; font-weight: bold; border-top: 2px solid #1d4ed8; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Neuways CRM — Unified Team Performance Matrix</h1>
      <div style="font-size:8px;color:#475569;">${periodText} · ${esc(filterSummary)}</div>
    </div>
    <div class="meta">Generated: ${esc(generatedAt)} IST<br/>Aggregate Performance Only (No Customer PII)</div>
  </header>
  <table>
    <thead>
      <tr>
        <th colspan="3" class="grp-emp">Employee Information</th>
        <th colspan="5" class="grp-work">Lead Ownership &amp; Workload</th>
        <th colspan="8" class="grp-pipe">Current Sales Pipeline</th>
        <th colspan="5" class="grp-rej">Rejection Reasons</th>
      </tr>
      <tr>
        <th style="width:3%;">Sr.</th>
        <th style="width:13%;text-align:left;">Employee Name</th>
        <th style="width:6%;">Role</th>
        ${WORKLOAD_COLUMNS.map((c) => `<th>${esc(c.label)}</th>`).join("")}
        ${MM_UNIFIED_PIPELINE_COLUMNS.map((c) => `<th>${esc(c.label)}</th>`).join("")}
        ${MM_UNIFIED_REJECTION_COLUMNS.map((c) => `<th style="color:#991b1b;">${esc(c.label)}</th>`).join("")}
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
      <tr class="grand">
        <td></td>
        <td>Organization Total</td>
        <td>All Roles</td>
        ${WORKLOAD_COLUMNS.map((c) => `<td class="num">${fmt(gt[c.field])}</td>`).join("")}
        ${MM_UNIFIED_PIPELINE_COLUMNS.map((c) => `<td class="num">${fmt(gt.currentStages?.[c.field])}</td>`).join("")}
        ${MM_UNIFIED_REJECTION_COLUMNS.map((c) => `<td class="num rej">${fmt(gt.currentStages?.[c.field])}</td>`).join("")}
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
    rawValue: unknown,
    opts?: { cellClass?: string; btnClass?: string; isRejection?: boolean },
  ) => {
    const value = readFiniteMetric(rawValue);
    const isClickable = value !== null && value > 0;
    return (
      <td
        key={metric}
        className={`px-2 py-1.5 text-center border-r border-edge-subtle tabular-nums text-xs ${opts?.cellClass || ""}`}
      >
        {isClickable ? (
          <button
            type="button"
            onClick={() => handleCountClick(row, metric, value)}
            className={`font-bold hover:underline cursor-pointer px-1.5 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
              opts?.btnClass || "text-brand-primary hover:bg-blue-50"
            }`}
          >
            {value}
          </button>
        ) : value !== null ? (
          <span
            className={
              row.rowType === "TEAM_TOTAL"
                ? opts?.isRejection
                  ? "font-bold text-red-300"
                  : "font-bold text-content-muted"
                : opts?.isRejection
                  ? "text-red-300"
                  : "text-content-subtle"
            }
          >
            {value}
          </span>
        ) : (
          <span
            className="text-amber-600 font-semibold"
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
    rawValue: unknown,
    opts?: { btnClass?: string; cellClass?: string },
  ) => {
    const value = readFiniteMetric(rawValue);
    return (
      <td
        key={`org-${metric}`}
        className={`px-2 py-2.5 text-center border-r border-edge tabular-nums ${opts?.cellClass || ""}`}
      >
        {value !== null && value > 0 ? (
          <button
            type="button"
            onClick={() => handleOrgCountClick(metric, value)}
            className={`font-bold hover:underline cursor-pointer px-1.5 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
              opts?.btnClass || "text-brand-primary hover:bg-blue-100"
            }`}
          >
            {value}
          </button>
        ) : value !== null ? (
          <span className="text-content-subtle">{value}</span>
        ) : (
          <span
            className="text-amber-600 font-semibold"
            title="Metric unavailable from current server response"
          >
            —
          </span>
        )}
      </td>
    );
  };

  const gtRec = data?.grandTotal?.reconciliation;

  return (
    <div className="space-y-3 w-full max-w-full min-w-0">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 pb-2 border-b border-edge">
        <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight whitespace-nowrap">
          Team Performance Matrix
        </h1>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            icon={<Download className="h-3.5 w-3.5 text-emerald-600" />}
            onClick={() => void handleExportExcel()}
            disabled={isExporting || isLoading || !data}
          >
            {isExporting ? "Exporting..." : "Export Excel"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            icon={<Printer className="h-3.5 w-3.5 text-indigo-600" />}
            onClick={handlePrintSummary}
            disabled={isLoading || !data}
          >
            Print Summary
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleReset}
          >
            Reset Filters
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="whitespace-nowrap shrink-0"
            icon={
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing || isLoading ? "animate-spin" : ""}`}
              />
            }
            onClick={() => void fetchMatrix(true)}
            disabled={isRefreshing || isLoading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_OPTIONS.map((p) => (
            <button
              key={p.key}
              type="button"
              data-testid={`mm-period-${p.key}`}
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

      {staleWarning && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            {staleWarning}
          </span>
          <button
            type="button"
            onClick={() => void fetchMatrix(true)}
            className="font-bold text-amber-900 underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {missingApiFields.length > 0 && (
        <div
          role="alert"
          data-testid="mm-missing-fields-warning"
          className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2"
        >
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            Some metrics are unavailable from the running API ({missingApiFields.join(", ")}). Showing &ldquo;—&rdquo; instead of zero. Verify the backend build is up to date.
          </span>
        </div>
      )}

      {isLoading ? (
        <LoadingState message="Calculating unified 21-column team performance matrix..." />
      ) : error ? (
        <ErrorState
          title="Unable to Load Performance Matrix"
          message={error}
          onRetry={() => void fetchMatrix()}
        />
      ) : (
        <Card className="p-0 overflow-hidden" data-testid="mm-unified-performance-card">
          <div
            ref={scrollContainerRef}
            className="w-full overflow-x-auto max-h-[76vh] overflow-y-auto"
          >
            <table
              data-testid="mm-unified-performance-table"
              className="min-w-[2050px] w-full border-collapse text-left"
            >
              <thead className="sticky top-0 z-20 bg-slate-100 border-b border-edge text-[10px] font-bold text-content-primary uppercase tracking-wide">
                {/* Grouped Header Row */}
                <tr className="border-b border-edge">
                  <th
                    colSpan={3}
                    className="sticky left-0 z-30 bg-slate-200/90 px-3 py-1.5 border-r-2 border-slate-300 text-left text-slate-800"
                  >
                    Employee Information
                  </th>
                  <th
                    colSpan={WORKLOAD_COLUMNS.length}
                    className="px-2 py-1.5 border-r-2 border-slate-300 text-center bg-blue-100/80 text-blue-900"
                  >
                    Lead Ownership &amp; Workload
                  </th>
                  <th
                    colSpan={MM_UNIFIED_PIPELINE_COLUMNS.length}
                    className="px-2 py-1.5 border-r-2 border-slate-300 text-center bg-indigo-100/70 text-indigo-900"
                  >
                    Current Sales Pipeline
                  </th>
                  <th
                    colSpan={MM_UNIFIED_REJECTION_COLUMNS.length}
                    className="px-2 py-1.5 text-center bg-red-100/80 text-red-900"
                  >
                    Rejection Reasons
                  </th>
                </tr>

                {/* Individual 21 Column Headers */}
                <tr>
                  <th className="sticky left-0 z-30 bg-slate-100 px-2.5 py-2.5 border-r border-edge w-[52px] min-w-[52px] text-center">
                    Sr. No.
                  </th>
                  <th className="sticky left-[52px] z-30 bg-slate-100 px-3 py-2.5 border-r border-edge w-[210px] min-w-[210px]">
                    Employee Name
                  </th>
                  <th className="sticky left-[262px] z-30 bg-slate-100 px-2.5 py-2.5 border-r-2 border-slate-300 w-[112px] min-w-[112px]">
                    Role
                  </th>
                  {WORKLOAD_COLUMNS.map((col, idx) => (
                    <th
                      key={col.metric}
                      className={`px-2 py-2.5 text-center leading-tight min-w-[88px] ${col.headerClass} ${
                        idx === WORKLOAD_COLUMNS.length - 1
                          ? "border-r-2 border-slate-300"
                          : "border-r border-edge"
                      }`}
                      title={col.tooltip}
                    >
                      {col.label}
                    </th>
                  ))}
                  {MM_UNIFIED_PIPELINE_COLUMNS.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`px-2 py-2.5 text-center leading-tight min-w-[92px] ${col.tone} ${
                        idx === MM_UNIFIED_PIPELINE_COLUMNS.length - 1
                          ? "border-r-2 border-slate-300"
                          : "border-r border-edge"
                      }`}
                      title={`Current Operational Stage: Unique leads currently in ${col.label}`}
                    >
                      {col.label}
                    </th>
                  ))}
                  {MM_UNIFIED_REJECTION_COLUMNS.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`px-2 py-2.5 text-center leading-tight min-w-[92px] ${col.tone} ${
                        idx === MM_UNIFIED_REJECTION_COLUMNS.length - 1
                          ? ""
                          : "border-r border-edge"
                      }`}
                      title={`Current Rejection Reason: Unique leads currently rejected as ${col.label}`}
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
                      colSpan={TOTAL_UNIFIED_COLUMNS}
                      className="px-4 py-8 text-center text-xs text-content-muted"
                    >
                      No matching sales employees found.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => {
                    const isTotal = row.rowType === "TEAM_TOTAL";
                    const isCollapsed = collapsedIds.has(row.employeeId);
                    const stickyBg = isTotal ? "bg-slate-100" : "bg-white";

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
                          className={`sticky left-0 z-10 ${stickyBg} px-2.5 py-1.5 border-r border-edge text-center text-xs text-content-muted tabular-nums`}
                        >
                          {isTotal ? "" : row.srNo}
                        </td>
                        <td
                          className={`sticky left-[52px] z-10 ${stickyBg} px-3 py-1.5 border-r border-edge text-xs`}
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
                          className={`sticky left-[262px] z-10 ${stickyBg} px-2.5 py-1.5 border-r-2 border-slate-300 text-[11px] text-content-secondary whitespace-nowrap`}
                        >
                          {isTotal ? "Team Total" : formatRole(row.role)}
                        </td>

                        {WORKLOAD_COLUMNS.map((col, idx) =>
                          renderMetricCell(row, col.metric, row[col.field], {
                            cellClass: `${col.cellClass} ${
                              idx === WORKLOAD_COLUMNS.length - 1
                                ? "border-r-2 border-slate-300"
                                : ""
                            }`,
                            btnClass: col.btnClass,
                            isRejection: col.metric === "PENDING_FOLLOW_UPS",
                          }),
                        )}

                        {MM_UNIFIED_PIPELINE_COLUMNS.map((col, idx) =>
                          renderMetricCell(
                            row,
                            col.key,
                            row.currentStages?.[col.field],
                            {
                              cellClass:
                                idx === MM_UNIFIED_PIPELINE_COLUMNS.length - 1
                                  ? "border-r-2 border-slate-300"
                                  : undefined,
                              btnClass: getPipelineBtnClass(col.field),
                            },
                          ),
                        )}

                        {MM_UNIFIED_REJECTION_COLUMNS.map((col, idx) =>
                          renderMetricCell(
                            row,
                            col.key,
                            row.currentStages?.[col.field],
                            {
                              cellClass: `bg-red-50/25 ${
                                idx === MM_UNIFIED_REJECTION_COLUMNS.length - 1
                                  ? "border-r-0"
                                  : ""
                              }`,
                              btnClass: "text-red-700 hover:bg-red-100",
                              isRejection: true,
                            },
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
                    <td className="sticky left-0 z-30 bg-blue-50 px-2.5 py-2.5 border-r border-edge" />
                    <td className="sticky left-[52px] z-30 bg-blue-50 px-3 py-2.5 border-r border-edge text-brand-primary">
                      Organization Total
                    </td>
                    <td className="sticky left-[262px] z-30 bg-blue-50 px-2.5 py-2.5 border-r-2 border-slate-300 text-brand-primary">
                      All Roles
                    </td>
                    {WORKLOAD_COLUMNS.map((col, idx) =>
                      renderOrgMetricCell(col.metric, data.grandTotal[col.field], {
                        btnClass: col.btnClass,
                        cellClass:
                          idx === WORKLOAD_COLUMNS.length - 1
                            ? "border-r-2 border-slate-300"
                            : undefined,
                      }),
                    )}
                    {MM_UNIFIED_PIPELINE_COLUMNS.map((col, idx) =>
                      renderOrgMetricCell(
                        col.key,
                        data.grandTotal.currentStages?.[col.field],
                        {
                          btnClass: getPipelineBtnClass(col.field),
                          cellClass:
                            idx === MM_UNIFIED_PIPELINE_COLUMNS.length - 1
                              ? "border-r-2 border-slate-300"
                              : undefined,
                        },
                      ),
                    )}
                    {MM_UNIFIED_REJECTION_COLUMNS.map((col, idx) =>
                      renderOrgMetricCell(
                        col.key,
                        data.grandTotal.currentStages?.[col.field],
                        {
                          btnClass: "text-red-700 hover:bg-red-100",
                          cellClass: `bg-red-50/30 ${
                            idx === MM_UNIFIED_REJECTION_COLUMNS.length - 1
                              ? "border-r-0"
                              : ""
                          }`,
                        },
                      ),
                    )}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {gtRec &&
            (gtRec.olderUntouchedNewLeads > 0 ||
              gtRec.legacyRejected > 0 ||
              gtRec.dnc > 0 ||
              gtRec.unexplainedDifference !== 0) && (
              <div className="px-4 py-2 border-t border-edge bg-slate-50 text-[11px] text-content-muted flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold text-content-secondary">
                  Reconciliation notes:
                </span>
                {gtRec.olderUntouchedNewLeads > 0 && (
                  <span>
                    Older untouched New Leads outside period:{" "}
                    <strong className="text-content-primary tabular-nums">
                      {gtRec.olderUntouchedNewLeads}
                    </strong>{" "}
                    (switch to All Time to include in New Leads)
                  </span>
                )}
                {gtRec.legacyRejected > 0 && (
                  <span>
                    Legacy Rejected (no specific reason):{" "}
                    <strong className="text-red-700 tabular-nums">
                      {gtRec.legacyRejected}
                    </strong>
                  </span>
                )}
                {gtRec.dnc > 0 && (
                  <span>
                    Do Not Contact:{" "}
                    <button
                      type="button"
                      onClick={() => handleOrgCountClick("CURRENT_DNC", gtRec.dnc)}
                      className="font-bold text-content-primary hover:underline cursor-pointer tabular-nums"
                    >
                      {gtRec.dnc}
                    </button>
                  </span>
                )}
                {gtRec.unexplainedDifference !== 0 && (
                  <span className="text-amber-700 font-semibold">
                    Unexplained difference: {gtRec.unexplainedDifference}
                  </span>
                )}
              </div>
            )}
        </Card>
      )}
    </div>
  );
};

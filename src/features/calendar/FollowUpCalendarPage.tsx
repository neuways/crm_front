import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Download,
  SlidersHorizontal,
  Search,
  X,
  ArrowLeft,
  Layers,
  Clock,
  Users,
  List,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { calendarService } from '../../services/calendar.service.js';
import {
  CalendarCompletedResponse,
  CalendarDayBucket,
  CalendarDetailTab,
  CalendarEmployeesResponse,
  CalendarLeadRecord,
  CalendarLeadsResponse,
  CalendarQueryParams,
  CalendarScheduleResponse,
  CalendarScope,
  CalendarStageMode,
  CalendarStagesResponse,
  CalendarStatusFilter,
  CalendarSummaryResponse,
  CalendarViewMode,
} from '../../types/calendar.types.js';
import {
  EMPTY_COUNTS,
  MONTH_NAMES,
  buildLeadWorkflowPath,
  formatReadableDate,
  formatShortDate,
  getDefaultCalendarScopeForRole,
  getMonthRange,
  getTodayIstParts,
  getWeekRangeMondayToSunday,
  mapCalendarLeadToQuickModalItem,
  parseDateKey,
  shiftDateKey,
  shiftMonth,
} from './calendarUtils.js';
import { CalendarSummaryCards } from './components/CalendarSummaryCards.js';
import { CalendarCurrentStageOverview } from './components/CalendarCurrentStageOverview.js';
import { CalendarMonthGrid } from './components/CalendarMonthGrid.js';
import { CalendarWeekView } from './components/CalendarWeekView.js';
import { CalendarStageBreakdownView } from './components/CalendarStageBreakdownView.js';
import { CalendarTimeScheduleView } from './components/CalendarTimeScheduleView.js';
import { CalendarEmployeeBreakdownView } from './components/CalendarEmployeeBreakdownView.js';
import { CalendarLeadDetailsView } from './components/CalendarLeadDetailsView.js';
import { CalendarCompletedHistoryView } from './components/CalendarCompletedHistoryView.js';
import { QuickCallLogModal } from '../sales-dashboard/components/QuickCallLogModal.js';

const ALL_TEN_STAGE_OPTIONS = [
  { key: 'NEW_LEAD', label: 'New Lead' },
  { key: 'CONNECTED', label: 'Connected & Discussed' },
  { key: 'DETAILS_SHARED', label: 'Details Shared' },
  { key: 'MEETING_PLAN', label: 'Meeting Planned' },
  { key: 'MEETING_DONE', label: 'Meeting Done' },
  { key: 'SITE_VISIT_PLAN', label: 'Site Visit Planned' },
  { key: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done' },
  { key: 'NEGOTIATION', label: 'Negotiation' },
  { key: 'DEAL_DONE', label: 'Deal Done' },
  { key: 'REJECTED', label: 'Rejected' },
];

export const FollowUpCalendarPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const role = user?.role || 'SALES';
  const userId = user?.id || '';
  const isSales = role === 'SALES';
  const isMarketingManager = role === 'MARKETING_MANAGER';

  const canShowTeamTab = !isSales;
  const canShowMyTab = !isMarketingManager;

  const initialToday = useMemo(() => getTodayIstParts(), []);

  const [scope, setScope] = useState<CalendarScope>(() => getDefaultCalendarScopeForRole(role));
  const [stageMode, setStageMode] = useState<CalendarStageMode>('current');
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [previousViewMode, setPreviousViewMode] = useState<'month' | 'week'>('month');
  const [detailTab, setDetailTab] = useState<CalendarDetailTab>('stages');
  const [activeYear, setActiveYear] = useState<number>(initialToday.year);
  const [activeMonth, setActiveMonth] = useState<number>(initialToday.month);
  const [selectedDate, setSelectedDate] = useState<string>(initialToday.dateKey);
  const [todayKey, setTodayKey] = useState<string>(initialToday.dateKey);

  // Filters (default status filter = ALL_RECORDS!)
  const [managerId, setManagerId] = useState<string>('');
  const [teamLeaderId, setTeamLeaderId] = useState<string>('');
  const [employeeId, setEmployeeId] = useState<string>('');
  const [currentStage, setCurrentStage] = useState<string>('ALL');
  const [rejectionReason, setRejectionReason] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<CalendarStatusFilter>('ALL_RECORDS');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState<boolean>(false);

  // Data state
  const [summaryData, setSummaryData] = useState<CalendarSummaryResponse | null>(null);
  const [stagesData, setStagesData] = useState<CalendarStagesResponse | null>(null);
  const [scheduleData, setScheduleData] = useState<CalendarScheduleResponse | null>(null);
  const [employeesData, setEmployeesData] = useState<CalendarEmployeesResponse | null>(null);
  const [leadsData, setLeadsData] = useState<CalendarLeadsResponse | null>(null);
  const [completedData, setCompletedData] = useState<CalendarCompletedResponse | null>(null);
  const [isRangeDrilldownOpen, setIsRangeDrilldownOpen] = useState<boolean>(false);

  // UX state
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [followUpModalLead, setFollowUpModalLead] = useState<CalendarLeadRecord | null>(null);

  const requestSeqRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const savedScrollYRef = useRef<number>(0);
  const lastAuthIdentityRef = useRef<string>(`${userId}::${role}`);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const yearOptions = useMemo(() => {
    const out: number[] = [];
    for (let y = initialToday.year - 5; y <= initialToday.year + 3; y += 1) out.push(y);
    if (!out.includes(activeYear)) out.push(activeYear);
    return out.sort((a, b) => a - b);
  }, [initialToday.year, activeYear]);

  useEffect(() => {
    const currentIdentity = `${userId}::${role}`;
    if (lastAuthIdentityRef.current !== currentIdentity) {
      lastAuthIdentityRef.current = currentIdentity;
      abortRef.current?.abort();
      requestSeqRef.current += 1;
      setSummaryData(null);
      setStagesData(null);
      setScheduleData(null);
      setEmployeesData(null);
      setLeadsData(null);
      setCompletedData(null);
      setManagerId('');
      setTeamLeaderId('');
      setEmployeeId('');
      setCurrentStage('ALL');
      setRejectionReason('ALL');
      setStatusFilter('ALL_RECORDS');
      setSearchInput('');
      setAppliedSearch('');
      setPage(1);
      setIsRangeDrilldownOpen(false);
      setScope(getDefaultCalendarScopeForRole(role));
      hasLoadedOnceRef.current = false;
    }
  }, [userId, role]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3500);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const activeRange = useMemo(() => {
    if (viewMode === 'day') {
      return { startDate: selectedDate, endDate: selectedDate, weekDays: [] as string[] };
    }
    if (viewMode === 'week') {
      const wk = getWeekRangeMondayToSunday(selectedDate);
      return { startDate: wk.startDate, endDate: wk.endDate, weekDays: wk.days };
    }
    const mr = getMonthRange(activeYear, activeMonth);
    return { startDate: mr.startDate, endDate: mr.endDate, weekDays: [] as string[] };
  }, [viewMode, selectedDate, activeYear, activeMonth]);

  // Fetch Calendar data strictly on explicit user/mount actions only (no background polling)
  const fetchCalendarData = useCallback(
    async (opts?: { isManualRefresh?: boolean; overridePage?: number }) => {
      const seq = ++requestSeqRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (opts?.isManualRefresh || hasLoadedOnceRef.current) setIsRefreshing(true);
      else setIsInitialLoading(true);
      setErrorMsg(null);

      const queryParams: CalendarQueryParams = {
        scope,
        stageMode,
        startDate: activeRange.startDate,
        endDate: activeRange.endDate,
        ...(viewMode === 'day' ? { selectedDate } : {}),
        ...(scope === 'team' && managerId ? { managerId } : {}),
        ...(scope === 'team' && teamLeaderId ? { teamLeaderId } : {}),
        ...(scope === 'team' && employeeId ? { employeeId } : {}),
        ...(currentStage !== 'ALL' ? { currentStage } : {}),
        ...(currentStage === 'REJECTED' && rejectionReason !== 'ALL' ? { rejectionReason } : {}),
        ...(statusFilter !== 'ALL_RECORDS' ? { status: statusFilter } : {}),
        ...(appliedSearch ? { search: appliedSearch } : {}),
      };

      try {
        if (viewMode === 'day') {
          const summaryPromise = calendarService.getSummary(queryParams, controller.signal);
          const tabPromise =
            detailTab === 'stages'
              ? calendarService.getStages(queryParams, controller.signal)
              : detailTab === 'time'
              ? calendarService.getSchedule(queryParams, controller.signal)
              : detailTab === 'employees'
              ? calendarService.getEmployees(queryParams, controller.signal)
              : detailTab === 'completed'
              ? calendarService.getCompleted({ ...queryParams, page: opts?.overridePage ?? page, limit: 25 }, controller.signal)
              : calendarService.getLeads({ ...queryParams, page: opts?.overridePage ?? page, limit: 25 }, controller.signal);

          const [sumRes, detailRes] = await Promise.all([summaryPromise, tabPromise]);
          if (seq !== requestSeqRef.current) return;
          if (!sumRes.success || !sumRes.data) throw new Error(sumRes.message || 'Failed to load calendar summary.');
          if (!detailRes.success || !detailRes.data) throw new Error(detailRes.message || 'Failed to load selected date details.');

          setSummaryData(sumRes.data);
          setTodayKey(sumRes.data.range.todayKey);
          if (detailTab === 'stages') setStagesData(detailRes.data as CalendarStagesResponse);
          else if (detailTab === 'time') setScheduleData(detailRes.data as CalendarScheduleResponse);
          else if (detailTab === 'employees') setEmployeesData(detailRes.data as CalendarEmployeesResponse);
          else if (detailTab === 'completed') setCompletedData(detailRes.data as CalendarCompletedResponse);
          else setLeadsData(detailRes.data as CalendarLeadsResponse);
          hasLoadedOnceRef.current = true;
        } else {
          const sumPromise = calendarService.getSummary(queryParams, controller.signal);
          const drillPromise = isRangeDrilldownOpen
            ? statusFilter === 'COMPLETED'
              ? calendarService.getCompleted({ ...queryParams, page: opts?.overridePage ?? page, limit: 25 }, controller.signal)
              : calendarService.getLeads({ ...queryParams, page: opts?.overridePage ?? page, limit: 25 }, controller.signal)
            : Promise.resolve(null);

          const [sumRes, drillRes] = await Promise.all([sumPromise, drillPromise]);
          if (seq !== requestSeqRef.current) return;
          if (!sumRes.success || !sumRes.data) throw new Error(sumRes.message || 'Failed to load calendar data.');

          setSummaryData(sumRes.data);
          setTodayKey(sumRes.data.range.todayKey);
          if (drillRes) {
            if (!drillRes.success || !drillRes.data) throw new Error(drillRes.message || 'Failed to load matching records.');
            if (statusFilter === 'COMPLETED') setCompletedData(drillRes.data as CalendarCompletedResponse);
            else setLeadsData(drillRes.data as CalendarLeadsResponse);
          }
          hasLoadedOnceRef.current = true;
        }
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        if (err?.name === 'AbortError' || err?.message === 'RequestTimeout') return;
        setErrorMsg(err?.message || 'Unable to load Follow-up Calendar right now. Please try again.');
      } finally {
        if (seq === requestSeqRef.current) {
          setIsInitialLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [
      scope, stageMode, viewMode, detailTab, activeRange.startDate, activeRange.endDate,
      selectedDate, managerId, teamLeaderId, employeeId, currentStage, rejectionReason,
      statusFilter, appliedSearch, page, isRangeDrilldownOpen,
    ],
  );

  useEffect(() => {
    void fetchCalendarData();
    return () => { abortRef.current?.abort(); };
  }, [fetchCalendarData]);

  const handleSwitchScope = (nextScope: CalendarScope) => {
    if (nextScope === scope) return;
    if (nextScope === 'team' && !canShowTeamTab) return;
    if (nextScope === 'my' && !canShowMyTab) return;
    abortRef.current?.abort();
    requestSeqRef.current += 1;
    setSummaryData(null);
    setStagesData(null);
    setScheduleData(null);
    setEmployeesData(null);
    setLeadsData(null);
    setCompletedData(null);
    setManagerId('');
    setTeamLeaderId('');
    setEmployeeId('');
    setPage(1);
    setIsRangeDrilldownOpen(false);
    setErrorMsg(null);
    setScope(nextScope);
  };

  const handleManualRefresh = () => {
    if (isRefreshing) return;
    void fetchCalendarData({ isManualRefresh: true });
  };

  const handleToday = () => {
    const t = getTodayIstParts();
    setTodayKey(t.dateKey);
    setActiveYear(t.year);
    setActiveMonth(t.month);
    setSelectedDate(t.dateKey);
    setPage(1);
  };

  const handlePrevPeriod = () => {
    if (viewMode === 'month') {
      const prev = shiftMonth(activeYear, activeMonth, -1);
      setActiveYear(prev.year);
      setActiveMonth(prev.month);
    } else if (viewMode === 'week') {
      const nextAnchor = shiftDateKey(selectedDate, -7);
      const p = parseDateKey(nextAnchor);
      setSelectedDate(nextAnchor);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    } else {
      const prevDay = shiftDateKey(selectedDate, -1);
      const p = parseDateKey(prevDay);
      setSelectedDate(prevDay);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    }
    setPage(1);
  };

  const handleNextPeriod = () => {
    if (viewMode === 'month') {
      const next = shiftMonth(activeYear, activeMonth, 1);
      setActiveYear(next.year);
      setActiveMonth(next.month);
    } else if (viewMode === 'week') {
      const nextAnchor = shiftDateKey(selectedDate, 7);
      const p = parseDateKey(nextAnchor);
      setSelectedDate(nextAnchor);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    } else {
      const nextDay = shiftDateKey(selectedDate, 1);
      const p = parseDateKey(nextDay);
      setSelectedDate(nextDay);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    }
    setPage(1);
  };

  const handleOpenDateDetails = (
    dateKey: string,
    opts?: { status?: CalendarStatusFilter; tab?: CalendarDetailTab; stageCode?: string },
  ) => {
    if (viewMode !== 'day' && typeof window !== 'undefined') {
      savedScrollYRef.current = window.scrollY;
      setPreviousViewMode(viewMode);
    }
    const p = parseDateKey(dateKey);
    setSelectedDate(dateKey);
    setActiveYear(p.year);
    setActiveMonth(p.month);
    if (opts?.stageCode !== undefined) {
      setCurrentStage(opts.stageCode);
      setRejectionReason('ALL');
    }
    if (opts?.status !== undefined) setStatusFilter(opts.status);
    if (opts?.tab) setDetailTab(opts.tab);
    else if (opts?.status === 'NEW_LEAD') setDetailTab('leads');
    else if (opts?.status === 'COMPLETED') setDetailTab('completed');
    else setDetailTab('stages');
    setIsRangeDrilldownOpen(false);
    setViewMode('day');
    setPage(1);
  };

  const handleBackToCalendar = () => {
    setViewMode(previousViewMode);
    window.setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' as ScrollBehavior });
      }
    }, 30);
  };

  const handleKpiClick = (nextStatus: CalendarStatusFilter) => {
    const mapped: CalendarStatusFilter = nextStatus === 'ALL_RECORDS' ? 'OUTSTANDING' : nextStatus;
    setStatusFilter(mapped);
    setPage(1);
    if (viewMode === 'day') {
      setDetailTab(mapped === 'COMPLETED' ? 'completed' : 'leads');
    } else {
      setLeadsData(null);
      setCompletedData(null);
      setIsRangeDrilldownOpen(true);
    }
  };

  const handleSelectOverviewStage = (stageCode: string) => {
    setCurrentStage(stageCode);
    setRejectionReason('ALL');
    setStatusFilter('ALL_RECORDS');
    setPage(1);
    if (stageCode !== 'ALL') {
      if (viewMode === 'day') setDetailTab('leads');
      else {
        setLeadsData(null);
        setIsRangeDrilldownOpen(true);
      }
    } else if (viewMode !== 'day') {
      setIsRangeDrilldownOpen(false);
    }
  };

  const handleStageBreakdownDrill = (stageCode: string, empId?: string, rejReason?: string) => {
    setCurrentStage(stageCode);
    if (rejReason) setRejectionReason(rejReason);
    else setRejectionReason('ALL');
    if (empId && scope === 'team') setEmployeeId(empId);
    setStatusFilter('ALL_RECORDS');
    setPage(1);
    setDetailTab('leads');
  };

  const handleEmployeeDrillDown = (targetEmpId: string, targetStatus: CalendarStatusFilter) => {
    if (scope === 'team') setEmployeeId(targetEmpId);
    setStatusFilter(targetStatus);
    setPage(1);
    setDetailTab(targetStatus === 'COMPLETED' ? 'completed' : 'leads');
  };

  const handleResetFilters = () => {
    setManagerId('');
    setTeamLeaderId('');
    setEmployeeId('');
    setCurrentStage('ALL');
    setRejectionReason('ALL');
    setStatusFilter('ALL_RECORDS');
    setSearchInput('');
    setAppliedSearch('');
    setPage(1);
    setIsRangeDrilldownOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);
    try {
      const result = await calendarService.exportExcel({
        scope,
        stageMode,
        startDate: activeRange.startDate,
        endDate: activeRange.endDate,
        ...(viewMode === 'day' ? { selectedDate } : {}),
        ...(scope === 'team' && managerId ? { managerId } : {}),
        ...(scope === 'team' && teamLeaderId ? { teamLeaderId } : {}),
        ...(scope === 'team' && employeeId ? { employeeId } : {}),
        ...(currentStage !== 'ALL' ? { currentStage } : {}),
        ...(currentStage === 'REJECTED' && rejectionReason !== 'ALL' ? { rejectionReason } : {}),
        ...(statusFilter !== 'ALL_RECORDS' && statusFilter !== 'COMPLETED' ? { status: statusFilter } : {}),
        ...(appliedSearch ? { search: appliedSearch } : {}),
      });
      setToastMsg(`Exported ${result.exportedCount} record(s) to ${result.filename}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to export calendar Excel file.');
    } finally {
      setIsExporting(false);
    }
  };

  const filterOptions = summaryData?.filterOptions;
  const availableManagers = filterOptions?.managers || [];
  const availableTeamLeaders = useMemo(() => {
    const list = filterOptions?.teamLeaders || [];
    return managerId ? list.filter((tl) => tl.managerId === managerId) : list;
  }, [filterOptions?.teamLeaders, managerId]);
  const availableSalesAgents = useMemo(() => {
    const list = filterOptions?.salesAgents || [];
    if (teamLeaderId) return list.filter((sa) => sa.teamLeaderId === teamLeaderId);
    if (managerId) return list.filter((sa) => sa.managerId === managerId);
    return list;
  }, [filterOptions?.salesAgents, managerId, teamLeaderId]);

  const showManagerFilter = scope === 'team' && (role === 'ADMIN' || role === 'MARKETING_MANAGER') && availableManagers.length > 0;
  const showTlFilter = scope === 'team' && (role === 'ADMIN' || role === 'MANAGER' || role === 'MARKETING_MANAGER') && availableTeamLeaders.length > 0;
  const showSalesFilter = scope === 'team' && !isSales && availableSalesAgents.length > 0;

  const daysByKey = useMemo(() => {
    const m = new Map<string, CalendarDayBucket>();
    for (const d of summaryData?.days || []) m.set(d.dateKey, d);
    return m;
  }, [summaryData?.days]);

  const activeFilterCount =
    (managerId ? 1 : 0) +
    (teamLeaderId ? 1 : 0) +
    (employeeId ? 1 : 0) +
    (currentStage !== 'ALL' ? 1 : 0) +
    (rejectionReason !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL_RECORDS' ? 1 : 0) +
    (appliedSearch ? 1 : 0);

  const counts = summaryData?.totals || EMPTY_COUNTS;
  const isContactMasked = Boolean(summaryData?.permissions?.isContactMasked || isMarketingManager);
  const scopeLabel = scope === 'my' ? 'My' : 'All Team';

  const handleViewLeadDetails = (lead: CalendarLeadRecord) => {
    if (!lead.canViewLeadDetails || isContactMasked) return;
    navigate(buildLeadWorkflowPath(role, lead.enquiryId));
  };
  const handleViewLeadById = (enquiryId: string, canView: boolean) => {
    if (!canView || isContactMasked) return;
    navigate(buildLeadWorkflowPath(role, enquiryId));
  };
  const handleOpenFollowUp = (lead: CalendarLeadRecord) => {
    if (!lead.canEditFollowUp || isContactMasked) return;
    setFollowUpModalLead(lead);
  };

  const renderFilterControls = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
      {showManagerFilter && (
        <select
          aria-label="Filter by Manager"
          value={managerId}
          onChange={(e) => { setManagerId(e.target.value); setTeamLeaderId(''); setEmployeeId(''); setPage(1); }}
          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">All Managers</option>
          {availableManagers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      )}
      {showTlFilter && (
        <select
          aria-label="Filter by Team Leader"
          value={teamLeaderId}
          onChange={(e) => { setTeamLeaderId(e.target.value); setEmployeeId(''); setPage(1); }}
          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">All Team Leaders</option>
          {availableTeamLeaders.map((tl) => <option key={tl.id} value={tl.id}>{tl.name}</option>)}
        </select>
      )}
      {showSalesFilter && (
        <select
          aria-label="Filter by Sales Agent"
          value={employeeId}
          onChange={(e) => { setEmployeeId(e.target.value); setPage(1); }}
          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">All Sales Agents</option>
          {availableSalesAgents.map((sa) => <option key={sa.id} value={sa.id}>{sa.name}</option>)}
        </select>
      )}
      <select
        aria-label="Filter by Current Stage"
        value={currentStage}
        onChange={(e) => { setCurrentStage(e.target.value); setRejectionReason('ALL'); setPage(1); }}
        className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
      >
        <option value="ALL">All Current Stages</option>
        {ALL_TEN_STAGE_OPTIONS.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}
      </select>
      <select
        aria-label="Filter by Follow-up Status"
        value={statusFilter}
        onChange={(e) => {
          const next = e.target.value as CalendarStatusFilter;
          setStatusFilter(next);
          setPage(1);
          if (viewMode === 'day' && next === 'COMPLETED') setDetailTab('completed');
          else if (viewMode === 'day' && next === 'NEW_LEAD') setDetailTab('leads');
        }}
        className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
      >
        <option value="ALL_RECORDS">All Records</option>
        <option value="OUTSTANDING">All Outstanding</option>
        <option value="NEW_LEAD">New Leads</option>
        <option value="PENDING">Pending</option>
        <option value="TODAY">Today&apos;s</option>
        <option value="FUTURE">Future</option>
        <option value="COMPLETED">Completed History</option>
      </select>
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={isContactMasked ? 'Search customer/project...' : 'Customer or mobile...'}
            className="w-full h-9 rounded-lg border border-[#E2E8F0] bg-white pl-8 pr-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-[#475569] inline-flex items-center gap-1 text-xs font-semibold shrink-0 cursor-pointer"
            title="Reset Filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Reset</span>
          </button>
        )}
      </form>
    </div>
  );

  const renderRangeDrilldownPanel = () => {
    if (!isRangeDrilldownOpen) return null;
    const stageLbl = currentStage !== 'ALL' ? ALL_TEN_STAGE_OPTIONS.find((s) => s.key === currentStage)?.label : '';
    return (
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-[#0F172A]">
            {stageLbl ? `${stageLbl} ` : ''}
            {statusFilter === 'NEW_LEAD'
              ? 'Untouched New Leads'
              : statusFilter === 'COMPLETED'
              ? 'Completed Follow-up History'
              : statusFilter === 'OUTSTANDING'
              ? 'All Outstanding Follow-ups'
              : statusFilter === 'ALL_RECORDS'
              ? 'Matching Leads'
              : `${statusFilter.replace('_', ' ')} Follow-ups`}{' '}
            ({formatShortDate(activeRange.startDate)} – {formatShortDate(activeRange.endDate)})
          </h3>
          <button
            type="button"
            onClick={() => { setIsRangeDrilldownOpen(false); setLeadsData(null); setCompletedData(null); }}
            className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            Close List
          </button>
        </div>
        {statusFilter === 'COMPLETED' ? (
          <CalendarCompletedHistoryView
            items={completedData?.items || []}
            pagination={completedData?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
            onPageChange={(nextPage) => setPage(nextPage)}
            onViewLeadDetails={handleViewLeadById}
            isContactMasked={isContactMasked}
          />
        ) : (
          <CalendarLeadDetailsView
            leads={leadsData?.leads || []}
            pagination={leadsData?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
            onPageChange={(nextPage) => setPage(nextPage)}
            onViewLeadDetails={handleViewLeadDetails}
            onOpenFollowUp={handleOpenFollowUp}
            isContactMasked={isContactMasked}
            isNewLeadsMode={statusFilter === 'NEW_LEAD'}
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 w-full min-w-0 bg-[#F8FAFC]">
      {/* Page Heading & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] inline-flex items-center justify-center shrink-0">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight truncate">
                Follow-up Calendar
              </h1>
              <p className="text-xs text-[#475569] mt-0.5">
                {scope === 'my'
                  ? 'Personal pipeline stages, follow-up schedules & completed history (Asia/Kolkata)'
                  : 'Authorized team pipeline stages, follow-ups & completed history (Asia/Kolkata)'}
                {summaryData?.range?.currentTimeLabel ? ` • Updated ${summaryData.range.currentTimeLabel} IST` : ''}
              </p>
            </div>
          </div>

          <div
            className="mt-3 inline-flex items-center p-1 rounded-xl bg-white border border-[#E2E8F0] shadow-xs"
            role="tablist"
            aria-label="Calendar ownership scope"
          >
            {canShowTeamTab && (
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'team'}
                data-testid="calendar-scope-team"
                onClick={() => handleSwitchScope('team')}
                className={`min-h-[36px] px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  scope === 'team' ? 'bg-[#2563EB] text-white shadow-xs' : 'bg-transparent text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                All Team
              </button>
            )}
            {canShowMyTab && (
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'my'}
                data-testid="calendar-scope-my"
                onClick={() => handleSwitchScope('my')}
                className={`min-h-[36px] px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  scope === 'my' ? 'bg-[#2563EB] text-white shadow-xs' : 'bg-transparent text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                My
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            data-testid="calendar-refresh-btn"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={isExporting}
            data-testid="calendar-export-btn"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2" role="status">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] px-4 py-3 text-xs font-medium flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" role="alert">
          <div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /><span>{errorMsg}</span></div>
          <button type="button" onClick={handleManualRefresh} className="self-start sm:self-auto px-3 py-1 rounded-lg bg-white border border-[#FECACA] text-[#DC2626] font-bold hover:bg-red-50 cursor-pointer">Retry</button>
        </div>
      )}

      {isContactMasked && (
        <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#7C3AED] px-4 py-2.5 text-xs font-medium">
          Marketing Manager view: Read-only authorized sales organization calendar. Customer mobile numbers and emails are masked.
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {viewMode === 'day' && (
            <button
              type="button"
              onClick={handleBackToCalendar}
              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0F172A] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Calendar</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToday}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-blue-100 text-xs font-bold text-[#2563EB] cursor-pointer"
          >
            Today
          </button>
          <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
            <button type="button" onClick={handlePrevPeriod} className="h-9 w-9 inline-flex items-center justify-center hover:bg-slate-50 text-[#0F172A] cursor-pointer" aria-label="Previous period">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={handleNextPeriod} className="h-9 w-9 inline-flex items-center justify-center border-l border-[#E2E8F0] hover:bg-slate-50 text-[#0F172A] cursor-pointer" aria-label="Next period">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {viewMode === 'day' ? (
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A] ml-1">{formatReadableDate(selectedDate)}</h2>
          ) : viewMode === 'week' ? (
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A] ml-1">{formatShortDate(activeRange.startDate)} – {formatShortDate(activeRange.endDate)}</h2>
          ) : (
            <div className="flex items-center gap-1.5">
              <select aria-label="Select Month" value={activeMonth} onChange={(e) => { setActiveMonth(Number(e.target.value)); setPage(1); }} className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#2563EB] focus:outline-none cursor-pointer">
                {MONTH_NAMES.map((mName, idx) => <option key={mName} value={idx + 1}>{mName}</option>)}
              </select>
              <select aria-label="Select Year" value={activeYear} onChange={(e) => { setActiveYear(Number(e.target.value)); setPage(1); }} className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#2563EB] focus:outline-none cursor-pointer">
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 justify-between lg:justify-end">
          <button type="button" onClick={() => setIsFilterSheetOpen(true)} className="lg:hidden min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold">{activeFilterCount}</span>}
          </button>
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-[#E2E8F0]">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  if (mode === 'day' && viewMode !== 'day') setPreviousViewMode(viewMode);
                  setIsRangeDrilldownOpen(false);
                  setViewMode(mode);
                  setPage(1);
                }}
                className={`min-h-[30px] px-3 py-1 rounded-md text-xs font-bold capitalize transition-colors cursor-pointer ${
                  viewMode === mode ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop Cascading Filters */}
      <div className="hidden lg:block bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-xs">
        {renderFilterControls()}
      </div>

      {/* Existing 5 KPI Cards (unchanged) */}
      <CalendarSummaryCards
        counts={counts}
        activeStatus={statusFilter}
        onSelectStatus={handleKpiClick}
        scopeLabel={scopeLabel}
      />

      {/* Current Stage Overview (5-col, 2-row compact section right below the 5 KPI cards!) */}
      <CalendarCurrentStageOverview
        stages={summaryData?.stageSummary || ALL_TEN_STAGE_OPTIONS.map((o) => ({ stageCode: o.key as any, label: o.label, shortLabel: o.label, count: 0 }))}
        rejectionReasons={summaryData?.rejectionReasons || []}
        stageMode={stageMode}
        activeStage={currentStage}
        activeRejectionReason={rejectionReason}
        totalUniqueLeads={counts.totalUniqueLeads}
        onChangeStageMode={(m) => { setStageMode(m); setPage(1); }}
        onSelectStage={handleSelectOverviewStage}
        onSelectRejectionReason={(r) => { setRejectionReason(r); setPage(1); }}
      />

      {/* Main Content */}
      {isInitialLoading && !summaryData ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 flex flex-col items-center justify-center gap-3">
          <div className="h-8 w-8 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-[#475569]">Loading Follow-up Calendar...</span>
        </div>
      ) : viewMode === 'month' ? (
        <div className="space-y-4">
          <CalendarMonthGrid
            year={activeYear}
            month={activeMonth}
            todayKey={todayKey}
            selectedDate={selectedDate}
            daysByKey={daysByKey}
            onSelectDate={setSelectedDate}
            onOpenDateDetails={handleOpenDateDetails}
          />
          {renderRangeDrilldownPanel()}
        </div>
      ) : viewMode === 'week' ? (
        <div className="space-y-4">
          <CalendarWeekView
            weekDays={activeRange.weekDays}
            todayKey={todayKey}
            selectedDate={selectedDate}
            daysByKey={daysByKey}
            onOpenDateDetails={handleOpenDateDetails}
          />
          {renderRangeDrilldownPanel()}
        </div>
      ) : (
        <div className="space-y-4">
          {/* 5 Functional Selected Date Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E2E8F0] shadow-xs overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setDetailTab('stages')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${detailTab === 'stages' ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'}`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Current Stage Breakdown ({counts.totalUniqueLeads})</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('time')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${detailTab === 'time' ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'}`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Time-wise Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('employees')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${detailTab === 'employees' ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'}`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Employee-wise Breakdown</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('leads')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${detailTab === 'leads' ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'}`}
              >
                <List className="h-3.5 w-3.5" />
                <span>Lead Details</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('completed')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${detailTab === 'completed' ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-50'}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Completed History ({counts.completed})</span>
              </button>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start sm:self-auto px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-bold text-[#2563EB]">
              Scope: {scope === 'my' ? 'MY' : 'ALL TEAM'}
            </span>
          </div>

          {detailTab === 'stages' ? (
            <CalendarStageBreakdownView
              stages={stagesData?.stages || []}
              totalUniqueLeads={stagesData?.totalUniqueLeads || 0}
              onDrillToLeads={handleStageBreakdownDrill}
            />
          ) : detailTab === 'time' ? (
            <CalendarTimeScheduleView
              groups={scheduleData?.groups || []}
              selectedDate={selectedDate}
              todayKey={todayKey}
              nowMinuteOfDay={scheduleData?.range?.nowMinuteOfDay ?? summaryData?.range?.nowMinuteOfDay}
              currentTimeLabel={scheduleData?.range?.currentTimeLabel ?? summaryData?.range?.currentTimeLabel}
              onViewLeadDetails={handleViewLeadDetails}
              onOpenFollowUp={handleOpenFollowUp}
              isContactMasked={isContactMasked}
            />
          ) : detailTab === 'employees' ? (
            <CalendarEmployeeBreakdownView
              employees={employeesData?.employees || []}
              scope={scope}
              onDrillDown={handleEmployeeDrillDown}
            />
          ) : detailTab === 'completed' ? (
            <CalendarCompletedHistoryView
              items={completedData?.items || []}
              pagination={completedData?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
              onPageChange={(nextPage) => setPage(nextPage)}
              onViewLeadDetails={handleViewLeadById}
              isContactMasked={isContactMasked}
            />
          ) : (
            <CalendarLeadDetailsView
              leads={leadsData?.leads || []}
              pagination={leadsData?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
              onPageChange={(nextPage) => setPage(nextPage)}
              onViewLeadDetails={handleViewLeadDetails}
              onOpenFollowUp={handleOpenFollowUp}
              isContactMasked={isContactMasked}
              isNewLeadsMode={statusFilter === 'NEW_LEAD'}
            />
          )}
        </div>
      )}

      {/* Mobile Filter Bottom Sheet */}
      {isFilterSheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-slate-900/40 backdrop-blur-xs" onClick={() => setIsFilterSheetOpen(false)} role="dialog" aria-modal="true" aria-label="Calendar filters">
          <div className="bg-white rounded-t-2xl border-t border-[#E2E8F0] p-4 max-h-[85vh] overflow-y-auto space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">Filter Calendar</h3>
              <button type="button" onClick={() => setIsFilterSheetOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer" aria-label="Close filters">
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderFilterControls()}
            <div className="flex items-center gap-2 pt-2">
              <button type="button" onClick={() => { handleResetFilters(); setIsFilterSheetOpen(false); }} className="flex-1 min-h-[40px] rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer">Reset</button>
              <button type="button" onClick={() => { setAppliedSearch(searchInput.trim()); setPage(1); setIsFilterSheetOpen(false); }} className="flex-1 min-h-[40px] rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      {!isContactMasked && (
        <QuickCallLogModal
          isOpen={Boolean(followUpModalLead)}
          lead={followUpModalLead ? mapCalendarLeadToQuickModalItem(followUpModalLead) : null}
          taskId={followUpModalLead?.taskId || undefined}
          onClose={() => setFollowUpModalLead(null)}
          onLogged={() => {
            setFollowUpModalLead(null);
            setToastMsg('Follow-up updated. Reconciling calendar records...');
            void fetchCalendarData({ isManualRefresh: true });
          }}
        />
      )}
    </div>
  );
};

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
import { CalendarDigitalClock } from './components/CalendarDigitalClock.js';
import { CalendarCurrentStageOverview } from './components/CalendarCurrentStageOverview.js';
import { CalendarMonthGrid } from './components/CalendarMonthGrid.js';
import { CalendarWeekView } from './components/CalendarWeekView.js';
import { CalendarStageBreakdownView } from './components/CalendarStageBreakdownView.js';
import { CalendarTimeScheduleView } from './components/CalendarTimeScheduleView.js';
import { CalendarEmployeeBreakdownView } from './components/CalendarEmployeeBreakdownView.js';
import { CalendarLeadDetailsView } from './components/CalendarLeadDetailsView.js';
import { CalendarCompletedHistoryView } from './components/CalendarCompletedHistoryView.js';
import { QuickCallLogModal } from '../sales-dashboard/components/QuickCallLogModal.js';

const OVERVIEW_TEN_STAGE_OPTIONS = [
  { key: 'CONNECTED', label: 'Connected & Discussed' },
  { key: 'DETAILS_SHARED', label: 'Details Shared' },
  { key: 'MEETING_PLAN', label: 'Meeting Planned' },
  { key: 'MEETING_DONE', label: 'Meeting Done' },
  { key: 'SITE_VISIT_PLAN', label: 'Site Visit Planned' },
  { key: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done' },
  { key: 'NEGOTIATION', label: 'Negotiation' },
  { key: 'DEAL_DONE', label: 'Deal Done' },
  { key: 'DEAL_LOST', label: 'Deal Lost' },
  { key: 'NOT_INTERESTED', label: 'Not Interested' },
];

const STAGE_FILTER_OPTIONS = [
  { key: 'NEW_LEAD', label: 'New Lead' },
  ...OVERVIEW_TEN_STAGE_OPTIONS,
  { key: 'REJECTED', label: 'Other Rejected' },
];

interface SavedDrawerFilterSnapshot {
  statusFilter: CalendarStatusFilter;
  currentStage: string;
  rejectionReason: string;
  employeeId: string;
}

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
  const [detailTab, setDetailTab] = useState<CalendarDetailTab>('time');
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

  // Desktop right-side drawer / Mobile full-screen details overlay (keeps grid mounted!)
  const [isDateDrawerOpen, setIsDateDrawerOpen] = useState<boolean>(false);
  const [drawerStatus, setDrawerStatus] = useState<CalendarStatusFilter>('ALL_RECORDS');
  const [drawerStage, setDrawerStage] = useState<string>('ALL');
  const [drawerRejectionReason, setDrawerRejectionReason] = useState<string>('ALL');
  const [drawerEmployeeId, setDrawerEmployeeId] = useState<string>('');
  const [drawerPage, setDrawerPage] = useState<number>(1);
  const savedSnapshotRef = useRef<SavedDrawerFilterSnapshot | null>(null);
  const drawerTriggerElRef = useRef<HTMLElement | null>(null);

  // Data state
  const [summaryData, setSummaryData] = useState<CalendarSummaryResponse | null>(null);
  const [stagesData, setStagesData] = useState<CalendarStagesResponse | null>(null);
  const [scheduleData, setScheduleData] = useState<CalendarScheduleResponse | null>(null);
  const [employeesData, setEmployeesData] = useState<CalendarEmployeesResponse | null>(null);
  const [leadsData, setLeadsData] = useState<CalendarLeadsResponse | null>(null);
  const [completedData, setCompletedData] = useState<CalendarCompletedResponse | null>(null);

  // Separate drawer data so closing never disturbs range/grid data
  const [drawerLoading, setDrawerLoading] = useState<boolean>(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerStagesData, setDrawerStagesData] = useState<CalendarStagesResponse | null>(null);
  const [drawerScheduleData, setDrawerScheduleData] = useState<CalendarScheduleResponse | null>(null);
  const [drawerEmployeesData, setDrawerEmployeesData] = useState<CalendarEmployeesResponse | null>(null);
  const [drawerLeadsData, setDrawerLeadsData] = useState<CalendarLeadsResponse | null>(null);
  const [drawerCompletedData, setDrawerCompletedData] = useState<CalendarCompletedResponse | null>(null);
  const [drawerTotals, setDrawerTotals] = useState<CalendarSummaryResponse['totals'] | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isRangeDrilldownOpen, setIsRangeDrilldownOpen] = useState<boolean>(false);
  const [followUpModalLead, setFollowUpModalLead] = useState<CalendarLeadRecord | null>(null);

  const hasLoadedOnceRef = useRef<boolean>(false);
  const savedScrollYRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);
  const drawerAbortRef = useRef<AbortController | null>(null);
  const drawerSeqRef = useRef<number>(0);

  useEffect(() => {
    setScope(getDefaultCalendarScopeForRole(role));
    setManagerId('');
    setTeamLeaderId('');
    setEmployeeId('');
  }, [role, userId]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const yearOptions = useMemo(() => {
    const base = initialToday.year;
    const out: number[] = [];
    for (let y = base - 5; y <= base + 2; y += 1) out.push(y);
    if (!out.includes(activeYear)) out.push(activeYear);
    return out.sort((a, b) => a - b);
  }, [initialToday.year, activeYear]);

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
          // Single-pass bundle: 1 loadCalendarDataset() execution instead of 2!
          const res = await calendarService.getBundle(
            { ...queryParams, tab: detailTab, page: opts?.overridePage ?? page, limit: 25 },
            controller.signal,
          );
          if (seq !== requestSeqRef.current) return;
          if (!res.success || !res.data) throw new Error(res.message || 'Failed to load selected date details.');

          setSummaryData(res.data.summary);
          setTodayKey(res.data.summary.range.todayKey);
          const tabData = res.data.tabData;
          if (detailTab === 'stages') setStagesData(tabData as CalendarStagesResponse);
          else if (detailTab === 'time') setScheduleData(tabData as CalendarScheduleResponse);
          else if (detailTab === 'employees') setEmployeesData(tabData as CalendarEmployeesResponse);
          else if (detailTab === 'completed') setCompletedData(tabData as CalendarCompletedResponse);
          else setLeadsData(tabData as CalendarLeadsResponse);
          hasLoadedOnceRef.current = true;
        } else if (isRangeDrilldownOpen) {
          // Single-pass bundle for range drilldown (summary + active tab, defaulting to Time-wise Schedule in 1 DB scan!)
          const res = await calendarService.getBundle(
            { ...queryParams, tab: detailTab, page: opts?.overridePage ?? page, limit: 25 },
            controller.signal,
          );
          if (seq !== requestSeqRef.current) return;
          if (!res.success || !res.data) throw new Error(res.message || 'Failed to load matching records.');

          setSummaryData(res.data.summary);
          setTodayKey(res.data.summary.range.todayKey);
          const tabData = res.data.tabData;
          if (detailTab === 'stages') setStagesData(tabData as CalendarStagesResponse);
          else if (detailTab === 'time') setScheduleData(tabData as CalendarScheduleResponse);
          else if (detailTab === 'employees') setEmployeesData(tabData as CalendarEmployeesResponse);
          else if (detailTab === 'completed') setCompletedData(tabData as CalendarCompletedResponse);
          else setLeadsData(tabData as CalendarLeadsResponse);
          hasLoadedOnceRef.current = true;
        } else {
          const sumRes = await calendarService.getSummary(queryParams, controller.signal);
          if (seq !== requestSeqRef.current) return;
          if (!sumRes.success || !sumRes.data) throw new Error(sumRes.message || 'Failed to load calendar data.');

          setSummaryData(sumRes.data);
          setTodayKey(sumRes.data.range.todayKey);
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

  // Fetch Date Drawer details via single-pass /calendar/bundle (zero duplicate DB scans, never touches parent month/grid!)
  const fetchDrawerData = useCallback(async () => {
    if (!isDateDrawerOpen || viewMode === 'day') return;
    const seq = ++drawerSeqRef.current;
    drawerAbortRef.current?.abort();
    const controller = new AbortController();
    drawerAbortRef.current = controller;

    setDrawerLoading(true);
    setDrawerError(null);

    const effEmpId = scope === 'team' ? (drawerEmployeeId || employeeId) : '';
    const params: CalendarQueryParams = {
      scope,
      stageMode,
      selectedDate,
      startDate: selectedDate,
      endDate: selectedDate,
      tab: detailTab,
      page: drawerPage,
      limit: 25,
      ...(scope === 'team' && managerId ? { managerId } : {}),
      ...(scope === 'team' && teamLeaderId ? { teamLeaderId } : {}),
      ...(effEmpId ? { employeeId: effEmpId } : {}),
      ...(drawerStage !== 'ALL' ? { currentStage: drawerStage } : {}),
      ...(drawerStage === 'REJECTED' && drawerRejectionReason !== 'ALL' ? { rejectionReason: drawerRejectionReason } : {}),
      ...(drawerStatus !== 'ALL_RECORDS' ? { status: drawerStatus } : {}),
      ...(appliedSearch ? { search: appliedSearch } : {}),
    };

    try {
      const res = await calendarService.getBundle(params, controller.signal);
      if (seq !== drawerSeqRef.current) return;
      if (!res.success || !res.data) throw new Error(res.message || 'Failed to load selected date details.');

      setDrawerTotals(res.data.summary.totals);
      const tabData = res.data.tabData;
      if (detailTab === 'stages') setDrawerStagesData(tabData as CalendarStagesResponse);
      else if (detailTab === 'time') setDrawerScheduleData(tabData as CalendarScheduleResponse);
      else if (detailTab === 'employees') setDrawerEmployeesData(tabData as CalendarEmployeesResponse);
      else if (detailTab === 'completed') setDrawerCompletedData(tabData as CalendarCompletedResponse);
      else setDrawerLeadsData(tabData as CalendarLeadsResponse);
    } catch (err: any) {
      if (seq !== drawerSeqRef.current) return;
      if (err?.name === 'AbortError' || err?.message === 'RequestTimeout') return;
      setDrawerError(err?.message || 'Unable to load details for this date.');
    } finally {
      if (seq === drawerSeqRef.current) setDrawerLoading(false);
    }
  }, [
    isDateDrawerOpen, viewMode, scope, stageMode, selectedDate, detailTab, drawerPage,
    managerId, teamLeaderId, employeeId, drawerEmployeeId, drawerStage, drawerRejectionReason,
    drawerStatus, appliedSearch,
  ]);

  useEffect(() => {
    if (isDateDrawerOpen && viewMode !== 'day') {
      void fetchDrawerData();
    }
    return () => { drawerAbortRef.current?.abort(); };
  }, [isDateDrawerOpen, viewMode, fetchDrawerData]);

  // Close drawer on Escape key and restore focus & scroll
  const handleCloseDateDrawer = useCallback(() => {
    drawerAbortRef.current?.abort();
    drawerSeqRef.current += 1;
    setIsDateDrawerOpen(false);
    setDrawerError(null);
    // Restore exact snapshot filters if saved
    if (savedSnapshotRef.current) {
      savedSnapshotRef.current = null;
    }
    const trigger = drawerTriggerElRef.current;
    window.setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' as ScrollBehavior });
      }
      if (trigger && typeof trigger.focus === 'function') trigger.focus();
    }, 30);
  }, []);

  useEffect(() => {
    if (!isDateDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !followUpModalLead) handleCloseDateDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDateDrawerOpen, followUpModalLead, handleCloseDateDrawer]);

  const handleSwitchScope = (nextScope: CalendarScope) => {
    if (nextScope === scope) return;
    if (nextScope === 'team' && !canShowTeamTab) return;
    if (nextScope === 'my' && !canShowMyTab) return;
    abortRef.current?.abort();
    requestSeqRef.current += 1;
    setIsDateDrawerOpen(false);
    setSummaryData(null);
    setStagesData(null);
    setScheduleData(null);
    setEmployeesData(null);
    setLeadsData(null);
    setCompletedData(null);
    setDrawerStagesData(null);
    setDrawerScheduleData(null);
    setDrawerEmployeesData(null);
    setDrawerLeadsData(null);
    setDrawerCompletedData(null);
    setManagerId('');
    setTeamLeaderId('');
    setEmployeeId('');
    setDrawerEmployeeId('');
    setCurrentStage('ALL');
    setRejectionReason('ALL');
    setStatusFilter('ALL_RECORDS');
    setIsRangeDrilldownOpen(false);
    setPage(1);
    setScope(nextScope);
  };

  const handleManualRefresh = () => {
    void fetchCalendarData({ isManualRefresh: true });
    if (isDateDrawerOpen && viewMode !== 'day') void fetchDrawerData();
  };

  const handleToday = () => {
    const t = getTodayIstParts();
    setTodayKey(t.dateKey);
    setSelectedDate(t.dateKey);
    setActiveYear(t.year);
    setActiveMonth(t.month);
    setPage(1);
    setDrawerPage(1);
  };

  const handlePrevPeriod = () => {
    if (viewMode === 'day') {
      const next = shiftDateKey(selectedDate, -1);
      const p = parseDateKey(next);
      setSelectedDate(next);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    } else if (viewMode === 'week') {
      const next = shiftDateKey(selectedDate, -7);
      const p = parseDateKey(next);
      setSelectedDate(next);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    } else {
      const next = shiftMonth(activeYear, activeMonth, -1);
      setActiveYear(next.year);
      setActiveMonth(next.month);
    }
    setPage(1);
  };

  const handleNextPeriod = () => {
    if (viewMode === 'day') {
      const next = shiftDateKey(selectedDate, 1);
      const p = parseDateKey(next);
      setSelectedDate(next);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    } else if (viewMode === 'week') {
      const next = shiftDateKey(selectedDate, 7);
      const p = parseDateKey(next);
      setSelectedDate(next);
      setActiveYear(p.year);
      setActiveMonth(p.month);
    } else {
      const next = shiftMonth(activeYear, activeMonth, 1);
      setActiveYear(next.year);
      setActiveMonth(next.month);
    }
    setPage(1);
  };

  const handleOpenDateDetails = (
    dateKey: string,
    opts?: { status?: CalendarStatusFilter; tab?: CalendarDetailTab; stageCode?: string },
  ) => {
    if (typeof window !== 'undefined' && !isDateDrawerOpen && viewMode !== 'day') {
      savedScrollYRef.current = window.scrollY;
      drawerTriggerElRef.current = document.activeElement as HTMLElement | null;
      savedSnapshotRef.current = { statusFilter, currentStage, rejectionReason, employeeId };
    }
    const p = parseDateKey(dateKey);
    setSelectedDate(dateKey);
    setActiveYear(p.year);
    setActiveMonth(p.month);

    // Every open trigger defaults to Time-wise Schedule ('time') unless explicitly overridden
    const nextTab: CalendarDetailTab = opts?.tab ? opts.tab : 'time';
    setDetailTab(nextTab);

    if (viewMode === 'day') {
      // Explicit Day view updates day filters directly
      if (opts?.stageCode !== undefined) { setCurrentStage(opts.stageCode); setRejectionReason('ALL'); }
      if (opts?.status !== undefined) setStatusFilter(opts.status);
      setPage(1);
      return;
    }

    // Drawer mode: keep parent Month/Week filters & grid 100% untouched!
    setDrawerStage(opts?.stageCode !== undefined ? opts.stageCode : currentStage);
    setDrawerRejectionReason(opts?.stageCode !== undefined ? 'ALL' : rejectionReason);
    setDrawerStatus(opts?.status !== undefined ? opts.status : statusFilter);
    setDrawerEmployeeId(employeeId);
    setDrawerPage(1);
    setDrawerStagesData(null);
    setDrawerScheduleData(null);
    setDrawerEmployeesData(null);
    setDrawerLeadsData(null);
    setDrawerCompletedData(null);
    setDrawerTotals(null);
    setIsDateDrawerOpen(true);
  };

  const handleBackToCalendar = () => {
    setViewMode(previousViewMode);
    if (savedSnapshotRef.current) {
      setStatusFilter(savedSnapshotRef.current.statusFilter);
      setCurrentStage(savedSnapshotRef.current.currentStage);
      setRejectionReason(savedSnapshotRef.current.rejectionReason);
      setEmployeeId(savedSnapshotRef.current.employeeId);
      savedSnapshotRef.current = null;
    }
    window.setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' as ScrollBehavior });
      }
    }, 30);
  };

  const handleKpiClick = (nextStatus: CalendarStatusFilter) => {
    const mapped: CalendarStatusFilter = nextStatus === 'ALL_RECORDS' ? 'OUTSTANDING' : nextStatus;
    const toggled: CalendarStatusFilter = statusFilter === mapped ? 'ALL_RECORDS' : mapped;
    // Clear incompatible stale stage selection so users never silently hit an empty screen
    if (
      toggled === 'OUTSTANDING' ||
      toggled === 'PENDING' ||
      toggled === 'TODAY' ||
      toggled === 'FUTURE'
    ) {
      if (['NEW_LEAD', 'DEAL_DONE', 'DEAL_LOST', 'NOT_INTERESTED', 'REJECTED'].includes(currentStage)) {
        setCurrentStage('ALL');
        setRejectionReason('ALL');
      }
    } else if (toggled === 'NEW_LEAD' && currentStage !== 'ALL' && currentStage !== 'NEW_LEAD') {
      setCurrentStage('ALL');
      setRejectionReason('ALL');
    }
    setStatusFilter(toggled);
    setPage(1);
    setDetailTab('time');
    if (viewMode === 'day') {
      return;
    } else if (toggled === 'ALL_RECORDS') {
      setIsRangeDrilldownOpen(false);
    } else {
      if (typeof window !== 'undefined' && !isRangeDrilldownOpen) {
        savedScrollYRef.current = window.scrollY;
      }
      setLeadsData(null);
      setScheduleData(null);
      setCompletedData(null);
      setIsRangeDrilldownOpen(true);
    }
  };

  const handleSelectOverviewStage = (stageCode: string) => {
    setCurrentStage(stageCode);
    setRejectionReason('ALL');
    if (stageCode !== 'ALL') {
      // Clear incompatible KPI filter when drilling into a specific stage (esp. terminal stages)
      if (
        statusFilter === 'NEW_LEAD' ||
        statusFilter === 'COMPLETED' ||
        ['DEAL_DONE', 'DEAL_LOST', 'NOT_INTERESTED', 'REJECTED'].includes(stageCode)
      ) {
        setStatusFilter('ALL_RECORDS');
      }
    } else {
      setStatusFilter('ALL_RECORDS');
    }
    setPage(1);
    if (stageCode !== 'ALL') {
      setDetailTab('time');
      if (viewMode !== 'day') {
        if (typeof window !== 'undefined' && !isRangeDrilldownOpen) {
          savedScrollYRef.current = window.scrollY;
        }
        setLeadsData(null);
        setScheduleData(null);
        setIsRangeDrilldownOpen(true);
      }
    } else if (viewMode !== 'day') {
      setIsRangeDrilldownOpen(false);
    }
  };

  const handleClearDrilldownSelection = () => {
    setCurrentStage('ALL');
    setRejectionReason('ALL');
    setStatusFilter('ALL_RECORDS');
    setIsRangeDrilldownOpen(false);
    setLeadsData(null);
    setScheduleData(null);
    setCompletedData(null);
    setPage(1);
    window.setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' as ScrollBehavior });
      }
    }, 30);
  };

  const handleStageBreakdownDrill = (stageCode: string, empId?: string, rejReason?: string) => {
    if (isDateDrawerOpen && viewMode !== 'day') {
      setDrawerStage(stageCode);
      setDrawerRejectionReason(rejReason || 'ALL');
      if (empId && scope === 'team') setDrawerEmployeeId(empId);
      setDrawerStatus('ALL_RECORDS');
      setDrawerPage(1);
      setDetailTab('time');
      return;
    }
    setCurrentStage(stageCode);
    setRejectionReason(rejReason || 'ALL');
    if (empId && scope === 'team') setEmployeeId(empId);
    setStatusFilter('ALL_RECORDS');
    setPage(1);
    setDetailTab('time');
  };

  const handleEmployeeDrillDown = (targetEmpId: string, targetStatus: CalendarStatusFilter) => {
    if (isDateDrawerOpen && viewMode !== 'day') {
      if (scope === 'team') setDrawerEmployeeId(targetEmpId);
      setDrawerStatus(targetStatus);
      setDrawerPage(1);
      setDetailTab('time');
      return;
    }
    if (scope === 'team') setEmployeeId(targetEmpId);
    setStatusFilter(targetStatus);
    setPage(1);
    setDetailTab('time');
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
    setDrawerPage(1);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    if (appliedSearch) {
      setAppliedSearch('');
      setPage(1);
      setDrawerPage(1);
    }
  };

  const handleExportExcel = async (useDrawerScope = false) => {
    if (isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);
    const effStatus = useDrawerScope ? drawerStatus : statusFilter;
    const effStage = useDrawerScope ? drawerStage : currentStage;
    const effRej = useDrawerScope ? drawerRejectionReason : rejectionReason;
    const effEmp = useDrawerScope ? (drawerEmployeeId || employeeId) : employeeId;
    try {
      const result = await calendarService.exportExcel({
        scope,
        stageMode,
        startDate: useDrawerScope ? selectedDate : activeRange.startDate,
        endDate: useDrawerScope ? selectedDate : activeRange.endDate,
        ...(useDrawerScope || viewMode === 'day' ? { selectedDate } : {}),
        ...(scope === 'team' && managerId ? { managerId } : {}),
        ...(scope === 'team' && teamLeaderId ? { teamLeaderId } : {}),
        ...(scope === 'team' && effEmp ? { employeeId: effEmp } : {}),
        ...(effStage !== 'ALL' ? { currentStage: effStage } : {}),
        ...(effStage === 'REJECTED' && effRej !== 'ALL' ? { rejectionReason: effRej } : {}),
        ...(effStatus !== 'ALL_RECORDS' ? { status: effStatus } : {}),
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
    <div className="flex flex-wrap items-center gap-2">
      {showManagerFilter && (
        <select
          aria-label="Filter by Manager"
          value={managerId}
          onChange={(e) => { setManagerId(e.target.value); setTeamLeaderId(''); setEmployeeId(''); setPage(1); }}
          className="h-9 min-w-[140px] flex-1 sm:flex-initial rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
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
          className="h-9 min-w-[145px] flex-1 sm:flex-initial rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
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
          className="h-9 min-w-[145px] flex-1 sm:flex-initial rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        >
          <option value="">All Sales Agents</option>
          {availableSalesAgents.map((sa) => <option key={sa.id} value={sa.id}>{sa.name}</option>)}
        </select>
      )}
      <select
        aria-label="Filter by Current Stage"
        value={currentStage}
        onChange={(e) => { setCurrentStage(e.target.value); setRejectionReason('ALL'); setPage(1); }}
        className="h-9 min-w-[155px] flex-1 sm:flex-initial rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
      >
        <option value="ALL">All Current Stages</option>
        {STAGE_FILTER_OPTIONS.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}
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
        className="h-9 min-w-[145px] flex-1 sm:flex-initial rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
      >
        <option value="ALL_RECORDS">All Records</option>
        <option value="OUTSTANDING">All Outstanding</option>
        <option value="NEW_LEAD">New Leads</option>
        <option value="PENDING">Pending</option>
        <option value="TODAY">Today&apos;s</option>
        <option value="FUTURE">Future</option>
        <option value="COMPLETED">Completed History</option>
      </select>
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 flex-1 min-w-[210px]">
        <div className="relative flex-1 min-w-0">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={isContactMasked ? 'Search customer or project...' : 'Search customer, mobile or project...'}
            className="w-full h-9 rounded-lg border border-[#E2E8F0] bg-white pl-8 pr-7 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-slate-600 inline-flex items-center gap-1 text-xs font-semibold shrink-0 cursor-pointer"
            title="Reset all filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        )}
      </form>
    </div>
  );

  const renderRangeDrilldownPanel = () => {
    if (!isRangeDrilldownOpen) return null;
    const stageLbl = currentStage !== 'ALL' ? STAGE_FILTER_OPTIONS.find((s) => s.key === currentStage)?.label : '';
    const newEarlier = counts.newLeadsEarlier ?? 0;
    return (
      <div
        data-testid="calendar-range-drilldown"
        className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <button
              type="button"
              onClick={handleClearDrilldownSelection}
              data-testid="calendar-back-to-calendar-btn"
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0F172A] cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Calendar</span>
            </button>
            <h3 className="text-sm font-bold text-[#0F172A] min-w-0">
              {stageLbl ? `${stageLbl} ` : ''}
              {statusFilter === 'NEW_LEAD'
                ? `All Untouched New Leads${newEarlier > 0 ? ` (incl. ${newEarlier} earlier)` : ''}`
                : statusFilter === 'COMPLETED'
                ? 'Completed Follow-up History'
                : statusFilter === 'OUTSTANDING'
                ? 'Total Open Follow-ups'
                : statusFilter === 'ALL_RECORDS'
                ? 'Matching Leads'
                : `${statusFilter.replace('_', ' ')} Follow-ups`}{' '}
              {statusFilter !== 'NEW_LEAD' && (
                <span className="font-medium text-slate-500">
                  ({formatShortDate(activeRange.startDate)} – {formatShortDate(activeRange.endDate)})
                </span>
              )}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClearDrilldownSelection}
            data-testid="calendar-clear-selection-btn"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            <span>Clear Selection</span>
          </button>
        </div>
        {renderDetailTabsContent(false)}
      </div>
    );
  };

  const renderDetailTabsContent = (isDrawer: boolean) => {
    const tStages = isDrawer ? drawerStagesData : stagesData;
    const tSched = isDrawer ? drawerScheduleData : scheduleData;
    const tEmps = isDrawer ? drawerEmployeesData : employeesData;
    const tLeads = isDrawer ? drawerLeadsData : leadsData;
    const tComp = isDrawer ? drawerCompletedData : completedData;
    const tCounts = (isDrawer ? drawerTotals : counts) || EMPTY_COUNTS;
    const effStatus = isDrawer ? drawerStatus : statusFilter;
    const onPageCh = isDrawer ? (p: number) => setDrawerPage(p) : (p: number) => setPage(p);

    return (
      <div className="space-y-3">
        {/* Mobile (<lg): 5 equal tappable icon+label tabs — ZERO horizontal clipping! */}
        <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 border border-[#E2E8F0] lg:hidden" role="tablist" aria-label="Selected date views">
          {([
            { id: 'time' as CalendarDetailTab, label: 'Schedule', Icon: Clock },
            { id: 'stages' as CalendarDetailTab, label: 'Stages', Icon: Layers },
            { id: 'employees' as CalendarDetailTab, label: 'Team', Icon: Users },
            { id: 'leads' as CalendarDetailTab, label: 'Leads', Icon: List },
            { id: 'completed' as CalendarDetailTab, label: 'History', Icon: CheckCircle2 },
          ]).map(({ id, label, Icon }) => {
            const active = detailTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setDetailTab(id); if (isDrawer) setDrawerPage(1); }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-white text-[#2563EB] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate max-w-full leading-tight">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Desktop (lg+): Compact inline pill bar */}
        <div className="hidden lg:inline-flex items-center p-1 rounded-xl bg-slate-100 border border-[#E2E8F0] max-w-full">
            <button
              type="button"
              onClick={() => { setDetailTab('time'); if (isDrawer) setDrawerPage(1); }}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${detailTab === 'time' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'}`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Time-wise Schedule</span>
            </button>
            <button
              type="button"
              onClick={() => { setDetailTab('stages'); if (isDrawer) setDrawerPage(1); }}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${detailTab === 'stages' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'}`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Stages ({tCounts.totalUniqueLeads})</span>
            </button>
          <button
            type="button"
            onClick={() => { setDetailTab('employees'); if (isDrawer) setDrawerPage(1); }}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${detailTab === 'employees' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'}`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Employees</span>
          </button>
          <button
            type="button"
            onClick={() => { setDetailTab('leads'); if (isDrawer) setDrawerPage(1); }}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${detailTab === 'leads' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'}`}
          >
            <List className="h-3.5 w-3.5" />
            <span>Leads</span>
          </button>
          <button
            type="button"
            onClick={() => { setDetailTab('completed'); if (isDrawer) setDrawerPage(1); }}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${detailTab === 'completed' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'}`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Completed ({tCounts.completed})</span>
          </button>
        </div>

        {isDrawer && drawerError && (
          <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] px-3 py-2 text-xs flex items-center justify-between gap-2">
            <span>{drawerError}</span>
            <button type="button" onClick={() => void fetchDrawerData()} className="font-bold underline cursor-pointer">Retry</button>
          </div>
        )}

        {isDrawer && drawerLoading && (
          <div className="py-10 flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
            <div className="h-4 w-4 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
            <span>Loading {formatShortDate(selectedDate)}...</span>
          </div>
        )}

        {!(isDrawer && drawerLoading) && (
          detailTab === 'stages' ? (
            <CalendarStageBreakdownView
              stages={tStages?.stages || []}
              totalUniqueLeads={tStages?.totalUniqueLeads || 0}
              onDrillToLeads={handleStageBreakdownDrill}
            />
          ) : detailTab === 'time' ? (
            <CalendarTimeScheduleView
              groups={tSched?.groups || []}
              dateGroups={isDrawer ? undefined : tSched?.dateGroups}
              unscheduledLeads={tSched?.unscheduledLeads}
              selectedDate={selectedDate}
              todayKey={todayKey}
              nowMinuteOfDay={tSched?.range?.nowMinuteOfDay ?? summaryData?.range?.nowMinuteOfDay}
              currentTimeLabel={tSched?.range?.currentTimeLabel ?? summaryData?.range?.currentTimeLabel}
              onViewLeadDetails={handleViewLeadDetails}
              onOpenFollowUp={handleOpenFollowUp}
              isContactMasked={isContactMasked}
            />
          ) : detailTab === 'employees' ? (
            <CalendarEmployeeBreakdownView
              employees={tEmps?.employees || []}
              scope={scope}
              onDrillDown={handleEmployeeDrillDown}
            />
          ) : detailTab === 'completed' ? (
            <CalendarCompletedHistoryView
              items={tComp?.items || []}
              pagination={tComp?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
              onPageChange={onPageCh}
              onViewLeadDetails={handleViewLeadById}
              isContactMasked={isContactMasked}
            />
          ) : (
            <CalendarLeadDetailsView
              leads={tLeads?.leads || []}
              pagination={tLeads?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 }}
              onPageChange={onPageCh}
              onViewLeadDetails={handleViewLeadDetails}
              onOpenFollowUp={handleOpenFollowUp}
              isContactMasked={isContactMasked}
              isNewLeadsMode={effStatus === 'NEW_LEAD'}
            />
          )
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-2.5 lg:gap-3 w-full min-w-0 bg-[#F8FAFC]">
      {/* 1. Compact Header — Mobile Row 1: Icon + Title + Icon Refresh/Export; Row 2: Scope + Updated */}
      <div className="order-1 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-2 min-w-0 lg:justify-start">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-8 w-8 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] inline-flex items-center justify-center shrink-0">
              <CalendarDays className="h-4 w-4" />
            </span>
            <h1 className="text-base sm:text-lg lg:text-xl font-bold text-[#0F172A] tracking-tight truncate">
              Follow-up Calendar
            </h1>
          </div>

          {/* Mobile compact icon-only Refresh + Export */}
          <div className="flex items-center gap-1.5 shrink-0 lg:hidden">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              aria-label="Refresh calendar"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0F172A] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel(false)}
              disabled={isExporting}
              aria-label="Export Excel"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>

          {/* Desktop inline scope tabs */}
          <div className="hidden lg:inline-flex items-center shrink-0">
            {canShowTeamTab && canShowMyTab ? (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#E2E8F0]"
                role="tablist"
                aria-label="Calendar ownership scope"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'team'}
                  data-testid="calendar-scope-team"
                  onClick={() => handleSwitchScope('team')}
                  className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    scope === 'team' ? 'bg-[#2563EB] text-white' : 'bg-transparent text-slate-600 hover:text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  All Team
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'my'}
                  data-testid="calendar-scope-my"
                  onClick={() => handleSwitchScope('my')}
                  className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    scope === 'my' ? 'bg-[#2563EB] text-white' : 'bg-transparent text-slate-600 hover:text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  My
                </button>
              </div>
            ) : canShowTeamTab ? (
              <span
                data-testid="calendar-scope-team"
                className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                All Team · Read-only
              </span>
            ) : (
              <span
                data-testid="calendar-scope-my"
                className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#2563EB] whitespace-nowrap"
              >
                My Calendar
              </span>
            )}
          </div>
        </div>

        {/* Mobile Row 2: Scope control + subtle Updated timestamp */}
        <div className="flex items-center justify-between gap-2 lg:hidden">
          {canShowTeamTab && canShowMyTab ? (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#E2E8F0]" role="tablist" aria-label="Calendar ownership scope">
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'team'}
                onClick={() => handleSwitchScope('team')}
                className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${scope === 'team' ? 'bg-[#2563EB] text-white' : 'text-slate-600'}`}
              >
                All Team
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'my'}
                onClick={() => handleSwitchScope('my')}
                className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${scope === 'my' ? 'bg-[#2563EB] text-white' : 'text-slate-600'}`}
              >
                My
              </button>
            </div>
          ) : canShowTeamTab ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-semibold text-slate-700">
              All Team · Read-only
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-semibold text-[#2563EB]">
              My Calendar
            </span>
          )}
          {summaryData?.range?.currentTimeLabel && (
            <span className="text-[10.5px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
              Data {summaryData.range.currentTimeLabel} IST
            </span>
          )}
        </div>

        {/* Desktop right-aligned: Updated + Refresh + Export */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          {summaryData?.range?.currentTimeLabel && (
            <span className="hidden xl:inline text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
              Data updated {summaryData.range.currentTimeLabel} IST
            </span>
          )}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            data-testid="calendar-refresh-btn"
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportExcel(false)}
            disabled={isExporting}
            data-testid="calendar-export-btn"
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
          </button>
        </div>
      </div>

      {/* 2. Alerts / Masked Notice (Full-width dark clock bar REMOVED — clock now sits compactly inside toolbar center!) */}
      {toastMsg && (
        <div className="order-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2" role="status">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {errorMsg && (
        <div className="order-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] px-3 py-2.5 text-xs font-medium flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" role="alert">
          <div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /><span>{errorMsg}</span></div>
          <button type="button" onClick={handleManualRefresh} className="self-start sm:self-auto px-2.5 py-1 rounded-lg bg-white border border-[#FECACA] text-[#DC2626] font-bold hover:bg-red-50 cursor-pointer">Retry</button>
        </div>
      )}

      {isContactMasked && (
        <div className="order-2 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] text-[#7C3AED] px-3 py-1.5 text-[11.5px] font-medium">
          Read-only sales organization view — customer mobile numbers and emails are masked.
        </div>
      )}

      {/* 3. Unified Compact Navigation Toolbar: LEFT (Today + < Month Year >) | CENTER (Compact Digital Clock) | RIGHT (Month | Week | Day) */}
      <div className="order-3 bg-white border border-[#E2E8F0] rounded-xl p-2 lg:p-2.5 space-y-2 lg:space-y-2.5">
        <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-3">
          {/* LEFT: Navigation controls */}
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {viewMode === 'day' && (
              <button
                type="button"
                onClick={handleBackToCalendar}
                data-testid="calendar-day-back-btn"
                className="h-9 inline-flex items-center gap-1 px-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0F172A] cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Calendar</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToday}
              className="h-9 px-2.5 sm:px-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-blue-100 text-xs font-semibold text-[#2563EB] cursor-pointer shrink-0"
            >
              Today
            </button>

            {viewMode === 'month' ? (
              <div className="inline-flex items-center h-9 rounded-lg border border-[#E2E8F0] bg-white overflow-hidden min-w-0">
                <button type="button" onClick={handlePrevPeriod} className="h-full w-7 sm:w-8 inline-flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0" aria-label="Previous month">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  aria-label="Select Month"
                  value={activeMonth}
                  onChange={(e) => { setActiveMonth(Number(e.target.value)); setPage(1); }}
                  className="h-full bg-transparent px-1 sm:px-2 text-xs font-bold text-[#0F172A] focus:outline-none cursor-pointer border-l border-[#E2E8F0] min-w-0"
                >
                  {MONTH_NAMES.map((mName, idx) => <option key={mName} value={idx + 1}>{mName}</option>)}
                </select>
                <select
                  aria-label="Select Year"
                  value={activeYear}
                  onChange={(e) => { setActiveYear(Number(e.target.value)); setPage(1); }}
                  className="h-full bg-transparent px-1 sm:px-2 text-xs font-bold text-[#0F172A] focus:outline-none cursor-pointer border-r border-[#E2E8F0] shrink-0"
                >
                  {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <button type="button" onClick={handleNextPeriod} className="h-full w-7 sm:w-8 inline-flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0" aria-label="Next month">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="inline-flex items-center h-9 rounded-lg border border-[#E2E8F0] bg-white overflow-hidden shrink-0">
                  <button type="button" onClick={handlePrevPeriod} className="h-full w-8 inline-flex items-center justify-center hover:bg-slate-50 text-slate-700 cursor-pointer" aria-label="Previous period">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={handleNextPeriod} className="h-full w-8 inline-flex items-center justify-center border-l border-[#E2E8F0] hover:bg-slate-50 text-slate-700 cursor-pointer" aria-label="Next period">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <h2 className="text-xs sm:text-sm font-bold text-[#0F172A] ml-1 truncate">
                  {viewMode === 'day'
                    ? formatReadableDate(selectedDate)
                    : `${formatShortDate(activeRange.startDate)} – ${formatShortDate(activeRange.endDate)}`}
                </h2>
              </>
            )}
          </div>

          {/* CENTER (desktop): Compact Live Digital Clock */}
          <div className="hidden lg:flex items-center justify-center">
            <CalendarDigitalClock />
          </div>

          {/* RIGHT: Mobile clock + Filters button + View Switcher */}
          <div className="flex items-center gap-2 justify-between lg:justify-end flex-wrap">
            <button type="button" onClick={() => setIsFilterSheetOpen(true)} className="lg:hidden h-9 inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer shrink-0">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold">{activeFilterCount}</span>}
            </button>
            <div className="lg:hidden flex items-center">
              <CalendarDigitalClock />
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-[#E2E8F0] shrink-0">
              {(['month', 'week', 'day'] as CalendarViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (mode === 'day' && viewMode !== 'day') {
                      setPreviousViewMode(viewMode);
                      setIsDateDrawerOpen(false);
                    }
                    setIsRangeDrilldownOpen(false);
                    setViewMode(mode);
                    setPage(1);
                  }}
                  className={`min-h-[30px] px-3 py-1 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    viewMode === mode ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="hidden lg:block pt-2 border-t border-slate-100">
          {renderFilterControls()}
        </div>
      </div>

      {/* 4. Exactly 5 Operational KPI Cards (2+3 mobile grid, zero horizontal scroll!) */}
      <div className="order-4">
        <CalendarSummaryCards
          counts={counts}
          activeStatus={statusFilter}
          onSelectStatus={handleKpiClick}
        />
      </div>

      {/* 6 on mobile / 5 on desktop: Current Stage Overview (exact 10 cards: Connected & Discussed .. Not Interested) */}
      <div className="order-6 lg:order-5">
        <CalendarCurrentStageOverview
          stages={summaryData?.stageSummary || OVERVIEW_TEN_STAGE_OPTIONS.map((o) => ({ stageCode: o.key as any, label: o.label, shortLabel: o.label, count: 0 }))}
          stageMode={stageMode}
          activeStage={currentStage}
          activeStatus={statusFilter}
          stageOverviewTotal={counts.stageOverviewTotal ?? 0}
          onChangeStageMode={(m) => { setStageMode(m); setPage(1); }}
          onSelectStage={handleSelectOverviewStage}
          onClearStage={() => handleSelectOverviewStage('ALL')}
        />
      </div>

      {/* 5 on mobile / 6 on desktop: Main Calendar Grid / Week / Day View */}
      <div className="order-5 lg:order-6">
        {isInitialLoading && !summaryData ? (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 flex flex-col items-center justify-center gap-2.5">
            <div className="h-7 w-7 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-medium text-slate-600">Loading Follow-up Calendar...</span>
          </div>
        ) : viewMode === 'month' ? (
          <div className="space-y-3">
            {renderRangeDrilldownPanel()}
            <CalendarMonthGrid
              year={activeYear}
              month={activeMonth}
              todayKey={todayKey}
              selectedDate={selectedDate}
              daysByKey={daysByKey}
              onSelectDate={setSelectedDate}
              onOpenDateDetails={handleOpenDateDetails}
            />
          </div>
        ) : viewMode === 'week' ? (
          <div className="space-y-3">
            {renderRangeDrilldownPanel()}
            <CalendarWeekView
              weekDays={activeRange.weekDays}
              todayKey={todayKey}
              selectedDate={selectedDate}
              daysByKey={daysByKey}
              onOpenDateDetails={handleOpenDateDetails}
            />
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
              <button
                type="button"
                onClick={handleBackToCalendar}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0F172A] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Calendar</span>
              </button>
              {(currentStage !== 'ALL' || statusFilter !== 'ALL_RECORDS') && (
                <button
                  type="button"
                  onClick={handleClearDrilldownSelection}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear Selection</span>
                </button>
              )}
            </div>
            {renderDetailTabsContent(false)}
          </div>
        )}
      </div>

      {/* Right-Side Date Details Drawer (Desktop >=lg) / Full-Screen Details Overlay (Mobile <lg) */}
      {isDateDrawerOpen && viewMode !== 'day' && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${formatReadableDate(selectedDate)}`}
          data-testid="calendar-date-drawer"
          onClick={handleCloseDateDrawer}
        >
          <div
            className="w-full h-full lg:w-[min(680px,92vw)] bg-[#F8FAFC] border-l border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={handleCloseDateDrawer}
                  data-testid="calendar-drawer-back-btn"
                  className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0F172A] cursor-pointer shrink-0"
                  aria-label="Back to Calendar"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Back</span>
                </button>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
                    {formatReadableDate(selectedDate)}
                  </h2>
                  <p className="text-[11px] text-slate-600 tabular-nums mt-0.5 truncate">
                    {drawerTotals ? (
                      <>
                        {drawerTotals.totalUniqueLeads} unique · {drawerTotals.pending} pending · {drawerTotals.today} today · {drawerTotals.future} future · {drawerTotals.completed} completed tasks
                      </>
                    ) : (
                      'Selected date details'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleExportExcel(true)}
                  disabled={isExporting}
                  className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#0F172A] cursor-pointer"
                  title="Export this date"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseDateDrawer}
                  data-testid="calendar-drawer-close"
                  aria-label="Close date details"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {renderDetailTabsContent(true)}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Filter Bottom Sheet */}
      {isFilterSheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-slate-900/40 backdrop-blur-xs" onClick={() => setIsFilterSheetOpen(false)} role="dialog" aria-modal="true" aria-label="Calendar filters">
          <div className="bg-white rounded-t-2xl border-t border-[#E2E8F0] p-4 max-h-[85vh] overflow-y-auto space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">Filter Calendar</h3>
              <button type="button" onClick={() => setIsFilterSheetOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer" aria-label="Close filters">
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
            if (isDateDrawerOpen && viewMode !== 'day') void fetchDrawerData();
          }}
        />
      )}
    </div>
  );
};

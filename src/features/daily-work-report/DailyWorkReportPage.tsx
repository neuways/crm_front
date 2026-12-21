import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, FileText, Users, History } from 'lucide-react';
import { BackButton } from '../../components/ui/BackButton.js';
import { useAuth } from '../../context/AuthContext.js';
import { MyReportTab } from './components/MyReportTab.js';
import { TeamReportsTab } from './components/TeamReportsTab.js';
import { ReportHistoryTab } from './components/ReportHistoryTab.js';

export type DailyWorkReportTabKey = 'my-report' | 'team' | 'history';

export const DailyWorkReportPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [refreshToken, setRefreshToken] = useState(0);

  const isAdmin = user?.role === 'ADMIN';
  const canViewMyReport = !isAdmin;
  const canViewTeamReports =
    user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'TEAM_LEADER';
  const defaultTab: DailyWorkReportTabKey = isAdmin ? 'team' : 'my-report';

  const tabs = useMemo(() => {
    const list: Array<{
      key: DailyWorkReportTabKey;
      label: string;
      icon: React.ReactNode;
    }> = [];
    if (canViewMyReport) {
      list.push({
        key: 'my-report',
        label: 'My Report',
        icon: <FileText className="w-4 h-4" />,
      });
    }
    if (canViewTeamReports) {
      list.push({
        key: 'team',
        label: 'Team Reports',
        icon: <Users className="w-4 h-4" />,
      });
    }
    list.push({
      key: 'history',
      label: 'Report History',
      icon: <History className="w-4 h-4" />,
    });
    return list;
  }, [canViewMyReport, canViewTeamReports]);

  const rawTab = searchParams.get('tab');
  const activeTab: DailyWorkReportTabKey = useMemo(() => {
    if (rawTab === 'team' && canViewTeamReports) return 'team';
    if (rawTab === 'history') return 'history';
    if (rawTab === 'my-report' && canViewMyReport) return 'my-report';
    return defaultTab;
  }, [rawTab, canViewMyReport, canViewTeamReports, defaultTab]);

  useEffect(() => {
    if (!isAdmin || rawTab !== 'my-report') return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'team');
    setSearchParams(next, { replace: true });
  }, [isAdmin, rawTab, searchParams, setSearchParams]);

  const queryDate = searchParams.get('date') || undefined;
  const queryEmployeeId = searchParams.get('employeeId') || undefined;

  const setActiveTab = (nextTab: DailyWorkReportTabKey, extra?: Record<string, string | null>) => {
    const resolvedTab: DailyWorkReportTabKey =
      !canViewMyReport && nextTab === 'my-report' ? 'team' : nextTab;
    const next = new URLSearchParams(searchParams);
    next.set('tab', resolvedTab);
    if (resolvedTab !== 'team') {
      next.delete('employeeId');
    }
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="p-3 sm:p-6 max-w-[1440px] mx-auto space-y-5 w-full min-w-0 overflow-x-hidden">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <BackButton className="mb-1" />
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-brand-primary/10 text-brand-primary shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-content-primary truncate">
              Daily Work Report
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-content-muted">
            Track daily calls, fresh leads, meetings, site visits and successful closures.
          </p>
        </div>
      </div>

      {/* Role-Scoped Navigation Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 border-b border-edge pb-1"
        role="tablist"
        aria-label="Daily Work Report Sections"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key, tab.key === 'my-report' ? { date: null } : undefined)}
              data-testid={`dwr-tab-${tab.key}`}
              className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-brand-primary text-white shadow-xs'
                  : 'text-content-secondary hover:bg-surface-subtle hover:text-content-primary'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {canViewMyReport && activeTab === 'my-report' && (
        <MyReportTab
          selectedDate={queryDate}
          onDateChange={(d) => setActiveTab('my-report', { date: d })}
          onReportMutated={() => setRefreshToken((n) => n + 1)}
        />
      )}

      {activeTab === 'team' && canViewTeamReports && (
        <TeamReportsTab
          initialEmployeeId={queryEmployeeId}
          initialDate={queryDate}
          refreshToken={refreshToken}
        />
      )}

      {activeTab === 'history' && (
        <ReportHistoryTab
          refreshToken={refreshToken}
          onEditToday={
            canViewMyReport ? () => setActiveTab('my-report', { date: null }) : undefined
          }
        />
      )}
    </div>
  );
};

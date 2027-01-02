import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';
import { ProtectedRoute, SessionVerificationSplash } from '../components/auth/ProtectedRoute.js';
import { AppLayout } from '../components/layout/AppLayout.js';
import { LoginPage } from '../features/auth/LoginPage.js';

function lazyNamed<
  TModule extends Record<K, React.ComponentType<any>>,
  K extends keyof TModule & string,
>(
  loader: () => Promise<TModule>,
  exportName: K
): React.LazyExoticComponent<TModule[K]> {
  return lazy(() => loader().then((mod) => ({ default: mod[exportName] })));
}

const AuthorizedLandingPage = lazyNamed(() => import('../features/auth/AuthorizedLandingPage.js'), 'AuthorizedLandingPage');
const SalesDashboardPage = lazyNamed(() => import('../features/sales-dashboard/SalesDashboardPage.js'), 'SalesDashboardPage');
const LeadWorkflowPage = lazyNamed(() => import('../features/sales-dashboard/LeadWorkflowPage.js'), 'LeadWorkflowPage');
const CompletedDealsPage = lazyNamed(() => import('../features/sales-dashboard/CompletedDealsPage.js'), 'CompletedDealsPage');
const CompletedDealDetailPage = lazyNamed(() => import('../features/sales-dashboard/CompletedDealDetailPage.js'), 'CompletedDealDetailPage');
const EmployeeManagementPage = lazyNamed(() => import('../features/admin/EmployeeManagementPage.js'), 'EmployeeManagementPage');
const AddEmployeePage = lazyNamed(() => import('../features/admin/AddEmployeePage.js'), 'AddEmployeePage');
const AdminDashboardPage = lazyNamed(() => import('../features/admin/AdminDashboardPage.js'), 'AdminDashboardPage');
const ManagerDashboardPage = lazyNamed(() => import('../features/manager/ManagerDashboardPage.js'), 'ManagerDashboardPage');
const ManagerPendingFollowUpsPage = lazyNamed(() => import('../features/manager/ManagerPendingFollowUpsPage.js'), 'ManagerPendingFollowUpsPage');
const TeamPerformancePage = lazyNamed(() => import('../features/team-performance/TeamPerformancePage.js'), 'TeamPerformancePage');
const EmployeePerformanceDetailsPage = lazyNamed(() => import('../features/team-performance/EmployeePerformanceDetailsPage.js'), 'EmployeePerformanceDetailsPage');
const LeadsPage = lazyNamed(() => import('../features/leads/LeadsPage.js'), 'LeadsPage');
const PendingFollowUpsPage = lazyNamed(() => import('../features/follow-ups/PendingFollowUpsPage.js'), 'PendingFollowUpsPage');
const FutureFollowUpsPage = lazyNamed(() => import('../features/follow-ups/FutureFollowUpsPage.js'), 'FutureFollowUpsPage');
const ActivitiesTimelinePage = lazyNamed(() => import('../features/activities/ActivitiesTimelinePage.js'), 'ActivitiesTimelinePage');
const NotificationsPage = lazyNamed(() => import('../features/notifications/NotificationsPage.js'), 'NotificationsPage');
const PersonalRemindersPage = lazyNamed(() => import('../features/reminders/PersonalRemindersPage.js'), 'PersonalRemindersPage');
const DuplicateDataPage = lazyNamed(() => import('../features/duplicate-data/DuplicateDataPage.js'), 'DuplicateDataPage');
const BulkUploadPage = lazyNamed(() => import('../features/bulk-upload/BulkUploadPage.js'), 'BulkUploadPage');
const DailyWorkReportPage = lazyNamed(() => import('../features/daily-work-report/DailyWorkReportPage.js'), 'DailyWorkReportPage');
const LeadAutomationPage = lazyNamed(() => import('../features/lead-automation/LeadAutomationPage.js'), 'LeadAutomationPage');
const MarketingManagerDashboardPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerDashboardPage.js'), 'MarketingManagerDashboardPage');
const MarketingManagerBreakdownPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerBreakdownPage.js'), 'MarketingManagerBreakdownPage');
const MarketingManagerDashboardLeadsPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerDashboardLeadsPage.js'), 'MarketingManagerDashboardLeadsPage');
const MarketingManagerNewLeadsPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerNewLeadsPage.js'), 'MarketingManagerNewLeadsPage');
const MarketingManagerTodaysFollowUpsPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerTodaysFollowUpsPage.js'), 'MarketingManagerTodaysFollowUpsPage');
const MarketingManagerWorkloadPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerWorkloadPage.js'), 'MarketingManagerWorkloadPage');
const MarketingManagerTeamPerformancePage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerTeamPerformancePage.js'), 'MarketingManagerTeamPerformancePage');
const MarketingManagerStageDetailsPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerStageDetailsPage.js'), 'MarketingManagerStageDetailsPage');
const MarketingManagerUnassignedLeadsPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerUnassignedLeadsPage.js'), 'MarketingManagerUnassignedLeadsPage');
const MarketingManagerAddLeadPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerAddLeadPage.js'), 'MarketingManagerAddLeadPage');
const MarketingManagerBulkUploadPage = lazyNamed(() => import('../features/marketing-manager/MarketingManagerBulkUploadPage.js'), 'MarketingManagerBulkUploadPage');
const FollowUpCalendarPage = lazyNamed(() => import('../features/calendar/FollowUpCalendarPage.js'), 'FollowUpCalendarPage');

const RouteFallback: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center p-6">
    <div className="flex flex-col items-center gap-2.5">
      <div className="w-7 h-7 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
      <span className="text-xs font-medium text-content-muted">Loading view...</span>
    </div>
  </div>
);

export const AppRoutes: React.FC = () => {
  const { isAuthenticated, isDemoMode, user, isInitializing, isLoading } = useAuth();
  const isCheckingSession = isInitializing ?? isLoading;

  // Root redirect destination for authenticated employees
  const getRootDestination = () => {
    if (user?.role === 'MARKETING_MANAGER') {
      return '/marketing-manager/dashboard';
    }
    if (user?.role === 'ADMIN') {
      return '/admin/dashboard';
    }
    if (user?.role === 'MANAGER') {
      return '/manager/dashboard';
    }
    if (user?.role === 'TEAM_LEADER') {
      return '/team-leader/dashboard';
    }
    return '/sales/dashboard';
  };

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
      {/* Public Login Route */}
      <Route
        path="/login"
        element={
          isCheckingSession ? (
            <SessionVerificationSplash />
          ) : isAuthenticated ? (
            <Navigate to={getRootDestination()} replace />
          ) : (
            <LoginPage />
          )
        }
      />

      {/* Authorized Landing for ADMIN and MANAGER */}
      <Route
        path="/authorized-landing"
        element={
          <ProtectedRoute>
            <AuthorizedLandingPage />
          </ProtectedRoute>
        }
      />

      {/* Protected App Shell */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        {/* Index & Generic Dashboard Redirects */}
        <Route index element={<Navigate to={getRootDestination()} replace />} />
        <Route path="dashboard" element={<Navigate to={getRootDestination()} replace />} />

        {/* Dedicated Marketing Manager Routes (MARKETING_MANAGER only) */}
        <Route
          path="marketing-manager/dashboard"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/dashboard/breakdown"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerBreakdownPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/dashboard/leads"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerDashboardLeadsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/team-performance"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerTeamPerformancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/team-performance/stage"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerStageDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/unassigned-leads"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerUnassignedLeadsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/new-leads"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerNewLeadsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/todays-follow-ups"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerTodaysFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/workload"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerWorkloadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/new-lead"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerAddLeadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/bulk-upload"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <MarketingManagerBulkUploadPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="marketing-manager/calendar"
          element={
            <ProtectedRoute allowedRoles={['MARKETING_MANAGER']}>
              <FollowUpCalendarPage />
            </ProtectedRoute>
          }
        />

        {/* Sales Agent Dashboard Route */}
        <Route path="sales/dashboard" element={<SalesDashboardPage />} />
        <Route
          path="sales/my-performance"
          element={
            <ProtectedRoute allowedRoles={['SALES']}>
              <EmployeePerformanceDetailsPage isSelfView />
            </ProtectedRoute>
          }
        />

        {/* Dedicated Lead Sequential Workflow Page Route */}
        <Route path="sales/leads/:leadId/workflow" element={<LeadWorkflowPage />} />
        <Route path="leads/:leadId/workflow" element={<LeadWorkflowPage />} />

        {/* Completed Deals Register Routes */}
        <Route path="completed-deals" element={<CompletedDealsPage />} />
        <Route path="completed-deals/:dealId" element={<CompletedDealDetailPage />} />
        <Route path="sales/completed-deals" element={<CompletedDealsPage />} />
        <Route path="sales/completed-deals/:dealId" element={<CompletedDealDetailPage />} />

        {/* Pipeline Navigation Routes */}
        <Route path="leads" element={<LeadsPage />} />
        <Route path="sales/leads" element={<LeadsPage />} />
        <Route path="follow-ups/pending" element={<PendingFollowUpsPage />} />
        <Route
          path="sales/follow-ups/pending"
          element={
            <ProtectedRoute allowedRoles={['SALES']}>
              <PendingFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route path="follow-ups/future" element={<FutureFollowUpsPage />} />
        <Route path="activities" element={<ActivitiesTimelinePage />} />
        <Route path="reminders" element={<PersonalRemindersPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="daily-work-report" element={<DailyWorkReportPage />} />
        <Route
          path="sales/daily-work-report"
          element={
            <ProtectedRoute allowedRoles={['SALES']}>
              <DailyWorkReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="sales/calendar"
          element={
            <ProtectedRoute allowedRoles={['SALES']}>
              <FollowUpCalendarPage />
            </ProtectedRoute>
          }
        />
        <Route path="duplicate-data" element={<DuplicateDataPage />} />
        <Route path="duplicates" element={<DuplicateDataPage />} />
        <Route path="bulk-upload" element={<BulkUploadPage />} />
        <Route path="sales/bulk-upload" element={<BulkUploadPage />} />

        {/* Admin Dashboard & Management Routes (ADMIN only) */}
        <Route
          path="admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/overview"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/employees"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <EmployeeManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/employees/new"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AddEmployeePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/team-performance"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <TeamPerformancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/team-performance/:employeeId"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <EmployeePerformanceDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/leads"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <LeadsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/leads/:leadId/workflow"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <LeadWorkflowPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/follow-ups/pending"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <PendingFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/follow-ups/future"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <FutureFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/completed-deals"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <CompletedDealsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/completed-deals/:dealId"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <CompletedDealDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/activities"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <ActivitiesTimelinePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/daily-work-report"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <DailyWorkReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/lead-automation"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <LeadAutomationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/calendar"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <FollowUpCalendarPage />
            </ProtectedRoute>
          }
        />

        {/* Manager Dashboard & Team Management Routes (MANAGER only) */}
        <Route
          path="manager/dashboard"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <ManagerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/overview"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <ManagerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/team"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <Navigate to="/manager/team-performance" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/sales-team"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <Navigate to="/manager/team-performance" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/team-performance"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <TeamPerformancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/team-performance/:employeeId"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <EmployeePerformanceDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/assign-leads"
          element={
            <ProtectedRoute allowedRoles={['MANAGER', 'ADMIN']}>
              <Navigate to="/leads" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/assign-leads"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'MANAGER']}>
              <Navigate to="/leads" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/leads"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <LeadsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/leads/:leadId/workflow"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <LeadWorkflowPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/follow-ups/pending"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <ManagerPendingFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/follow-ups/future"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <FutureFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/completed-deals"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <CompletedDealsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/completed-deals/:dealId"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <CompletedDealDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/rejected-deals"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <LeadsPage defaultTab="REJECTED" />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/activities"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <ActivitiesTimelinePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/activities/:leadId"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <ActivitiesTimelinePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/daily-work-report"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <DailyWorkReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="manager/calendar"
          element={
            <ProtectedRoute allowedRoles={['MANAGER']}>
              <FollowUpCalendarPage />
            </ProtectedRoute>
          }
        />

        {/* Team Leader Dashboard & Team Management Routes (TEAM_LEADER only — reuses Manager dashboard UI) */}
        <Route
          path="team-leader/dashboard"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <ManagerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/overview"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <ManagerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/team"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <Navigate to="/team-leader/team-performance" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/sales-team"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <Navigate to="/team-leader/team-performance" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/team-performance"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <TeamPerformancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/team-performance/:employeeId"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <EmployeePerformanceDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/assign-leads"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <Navigate to="/team-leader/leads" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/leads"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <LeadsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/leads/:leadId/workflow"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <LeadWorkflowPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/follow-ups/pending"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <ManagerPendingFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/follow-ups/future"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <FutureFollowUpsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/completed-deals"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <CompletedDealsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/completed-deals/:dealId"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <CompletedDealDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/rejected-deals"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <LeadsPage defaultTab="REJECTED" />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/activities"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <ActivitiesTimelinePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/activities/:leadId"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <ActivitiesTimelinePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/daily-work-report"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <DailyWorkReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="team-leader/calendar"
          element={
            <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
              <FollowUpCalendarPage />
            </ProtectedRoute>
          }
        />

        {/* Catch-all fallback */}
        <Route
          path="*"
          element={
            isAuthenticated || isDemoMode ? (
              <Navigate to={getRootDestination()} replace />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Route>
    </Routes>
    </Suspense>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  Users,
  UserCog,
  Network,
  Megaphone,
  UserPlus,
  Search,
  RefreshCw,
  Shield,
  Briefcase,
  UserCheck,
  UserX,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Edit2,
  Building,
  Trash2,
} from 'lucide-react';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { Card } from '../../components/ui/Card.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import { AddEmployeeModal } from './components/AddEmployeeModal.js';
import { EditEmployeeModal } from './components/EditEmployeeModal.js';
import { EmployeeProfile } from '../../types/user.types.js';
import { userService } from '../../services/user.service.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';

export type EmployeeRoleFilter =
  | 'ALL'
  | 'ADMIN'
  | 'MANAGER'
  | 'TEAM_LEADER'
  | 'SALES'
  | 'MARKETING_MANAGER';

export type EmployeeStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export interface EmployeeSummaryMetrics {
  total: number;
  managers: number;
  teamLeaders: number;
  sales: number;
  marketingManagers: number;
  active: number;
}

export function computeEmployeeSummaryMetrics(
  employees: ReadonlyArray<Pick<EmployeeProfile, 'role' | 'isActive'>>,
): EmployeeSummaryMetrics {
  let managers = 0;
  let teamLeaders = 0;
  let sales = 0;
  let marketingManagers = 0;
  let active = 0;

  for (const emp of employees) {
    if (emp.role === 'MANAGER') managers++;
    else if (emp.role === 'TEAM_LEADER') teamLeaders++;
    else if (emp.role === 'SALES') sales++;
    else if (emp.role === 'MARKETING_MANAGER') marketingManagers++;
    if (emp.isActive) active++;
  }

  return {
    total: employees.length,
    managers,
    teamLeaders,
    sales,
    marketingManagers,
    active,
  };
}

export function filterEmployeeDirectory<
  T extends Pick<EmployeeProfile, 'name' | 'email' | 'phone' | 'role' | 'isActive'>,
>(
  employees: ReadonlyArray<T>,
  searchQuery: string,
  roleFilter: EmployeeRoleFilter,
  statusFilter: EmployeeStatusFilter,
): T[] {
  const normalizedSearch = searchQuery.trim().toLowerCase();
  return employees.filter((emp) => {
    const matchesSearch =
      normalizedSearch === '' ||
      emp.name.toLowerCase().includes(normalizedSearch) ||
      emp.email.toLowerCase().includes(normalizedSearch) ||
      (emp.phone || '').toLowerCase().includes(normalizedSearch);

    const matchesRole = roleFilter === 'ALL' || emp.role === roleFilter;

    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && emp.isActive) ||
      (statusFilter === 'INACTIVE' && !emp.isActive);

    return matchesSearch && matchesRole && matchesStatus;
  });
}

const parseRoleFilterParam = (value: string | null): EmployeeRoleFilter => {
  const upper = value?.toUpperCase();
  if (
    upper === 'ADMIN' ||
    upper === 'MANAGER' ||
    upper === 'TEAM_LEADER' ||
    upper === 'SALES' ||
    upper === 'MARKETING_MANAGER'
  ) {
    return upper;
  }
  return 'ALL';
};

const parseStatusFilterParam = (value: string | null): 'ALL' | 'ACTIVE' | 'INACTIVE' => {
  const upper = value?.toUpperCase();
  if (upper === 'ACTIVE' || upper === 'INACTIVE') {
    return upper;
  }
  return 'ALL';
};

export const EmployeeManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: currentUser } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const restoredEmpState = getViewState<{ searchQuery?: string }>('employee-management');
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState(restoredEmpState?.searchQuery || '');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES' | 'MARKETING_MANAGER'>(() =>
    parseRoleFilterParam(searchParams.get('role'))
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>(() =>
    parseStatusFilterParam(searchParams.get('status'))
  );

  useEffect(() => {
    setRoleFilter(parseRoleFilterParam(searchParams.get('role')));
    setStatusFilter(parseStatusFilterParam(searchParams.get('status')));
  }, [searchParams]);

  useEffect(() => {
    saveViewState('employee-management', { searchQuery });
  }, [saveViewState, searchQuery]);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeProfile | null>(null);
  const [statusToggleTarget, setStatusToggleTarget] = useState<EmployeeProfile | null>(null);
  const [transferOption, setTransferOption] = useState<'TRANSFER_TO_MANAGER' | 'ADMIN_HANDLE'>('TRANSFER_TO_MANAGER');
  const [selectedTargetManagerId, setSelectedTargetManagerId] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<EmployeeProfile | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDeletingEmployee, setIsDeletingEmployee] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  const fetchEmployees = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await userService.listEmployees();
      if (!res.success || !res.data) {
        setError(res.message || res.error || 'Failed to retrieve employee directory.');
        return;
      }
      setEmployees(res.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (location.state && (location.state as any).successMessage) {
      setActionSuccessMessage((location.state as any).successMessage);
      fetchEmployees();
      window.history.replaceState({}, document.title);
      const timer = setTimeout(() => setActionSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [location.state]);

  const handleEmployeeCreated = (newEmp: EmployeeProfile) => {
    setEmployees((prev) => [newEmp, ...prev]);
    setActionSuccessMessage(`Employee account created for ${newEmp.name} (${newEmp.email}).`);
    setTimeout(() => setActionSuccessMessage(null), 5000);
  };

  const handleEmployeeUpdated = (updated: EmployeeProfile) => {
    setEmployees((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    setActionSuccessMessage(`Employee account for ${updated.name} updated successfully.`);
    setTimeout(() => setActionSuccessMessage(null), 5000);
    setEditingEmployee(null);
  };

  const handleInitiateStatusToggle = (emp: EmployeeProfile) => {
    setStatusToggleTarget(emp);
    if (emp.role === 'MANAGER' && emp.isActive) {
      const otherActiveManagers = employees.filter(
        (e) => e.role === 'MANAGER' && e.isActive && e.id !== emp.id
      );
      if (otherActiveManagers.length > 0) {
        setTransferOption('TRANSFER_TO_MANAGER');
        setSelectedTargetManagerId(otherActiveManagers[0].id);
      } else {
        setTransferOption('ADMIN_HANDLE');
        setSelectedTargetManagerId('');
      }
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusToggleTarget) return;

    setIsUpdatingStatus(true);
    try {
      const nextStatus = !statusToggleTarget.isActive;
      let res;
      if (statusToggleTarget.role === 'MANAGER' && !nextStatus) {
        res = await userService.updateEmployeeStatus(statusToggleTarget.id, false, {
          transferOption,
          targetManagerId: transferOption === 'TRANSFER_TO_MANAGER' ? selectedTargetManagerId : undefined
        });
      } else {
        res = await userService.updateEmployeeStatus(statusToggleTarget.id, nextStatus);
      }

      if (!res.success || !res.data) {
        alert(res.message || res.error || 'Failed to update employee status.');
        return;
      }

      // Refresh list to update any transferred sales agents / manager IDs
      const listRes = await userService.listEmployees();
      if (listRes.success && listRes.data) {
        setEmployees(listRes.data);
      } else {
        setEmployees((prev) =>
          prev.map((emp) => (emp.id === statusToggleTarget.id ? res.data! : emp))
        );
      }

      setActionSuccessMessage(
        `Account for ${statusToggleTarget.name} has been ${nextStatus ? 'activated' : 'deactivated'}.`
      );
      setTimeout(() => setActionSuccessMessage(null), 5000);
      setStatusToggleTarget(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error updating status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeletingEmployee(true);
    try {
      const res = await userService.deleteEmployee(deleteTarget.id);
      if (!res.success) {
        alert(res.message || res.error || 'Failed to delete employee account.');
        return;
      }

      setEmployees((prev) => prev.filter((emp) => emp.id !== deleteTarget.id));
      setActionSuccessMessage(
        `Employee ${deleteTarget.name} (${deleteTarget.role}) deleted successfully.`
      );
      setTimeout(() => setActionSuccessMessage(null), 5000);
      setDeleteTarget(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error deleting employee account.');
    } finally {
      setIsDeletingEmployee(false);
    }
  };

  // Metrics (organization-wide across full authorized directory, unaffected by search/filter)
  const metrics = useMemo(() => computeEmployeeSummaryMetrics(employees), [employees]);

  // Filtered employees
  const filteredEmployees = useMemo(
    () => filterEmployeeDirectory(employees, searchQuery, roleFilter, statusFilter),
    [employees, searchQuery, roleFilter, statusFilter],
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() !== '' || roleFilter !== 'ALL' || statusFilter !== 'ALL',
  );

  const syncUrlParams = (nextRole: EmployeeRoleFilter, nextStatus: EmployeeStatusFilter) => {
    const nextParams: Record<string, string> = {};
    if (nextRole !== 'ALL') nextParams.role = nextRole;
    if (nextStatus !== 'ALL') nextParams.status = nextStatus.toLowerCase();
    setSearchParams(nextParams, { replace: true });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    setSearchParams({}, { replace: true });
  };

  const handleRoleKpiClick = (targetRole: Exclude<EmployeeRoleFilter, 'ALL'>) => {
    if (roleFilter === targetRole && statusFilter === 'ALL' && searchQuery.trim() === '') {
      handleResetFilters();
      return;
    }
    setSearchQuery('');
    setRoleFilter(targetRole);
    setStatusFilter('ALL');
    syncUrlParams(targetRole, 'ALL');
  };

  const handleActiveKpiClick = () => {
    if (statusFilter === 'ACTIVE' && roleFilter === 'ALL' && searchQuery.trim() === '') {
      handleResetFilters();
      return;
    }
    setSearchQuery('');
    setRoleFilter('ALL');
    setStatusFilter('ACTIVE');
    syncUrlParams('ALL', 'ACTIVE');
  };

  const summaryKpiItems = [
    {
      key: 'total',
      testId: 'emp-kpi-total',
      label: 'Total Employees',
      value: metrics.total,
      icon: Users,
      iconWrapCls: 'bg-blue-50 text-blue-600',
      valueCls: 'text-content-primary',
      isSelected: roleFilter === 'ALL' && statusFilter === 'ALL' && searchQuery.trim() === '',
      ariaLabel: `Show all employees in directory (${metrics.total})`,
      onClick: handleResetFilters,
    },
    {
      key: 'managers',
      testId: 'emp-kpi-managers',
      label: 'Managers',
      value: metrics.managers,
      icon: UserCog,
      iconWrapCls: 'bg-indigo-50 text-indigo-600',
      valueCls: 'text-content-primary',
      isSelected: roleFilter === 'MANAGER' && statusFilter === 'ALL' && searchQuery.trim() === '',
      ariaLabel: `Filter employees by Managers (${metrics.managers})`,
      onClick: () => handleRoleKpiClick('MANAGER'),
    },
    {
      key: 'team-leaders',
      testId: 'emp-kpi-team-leaders',
      label: 'Team Leaders',
      value: metrics.teamLeaders,
      icon: Network,
      iconWrapCls: 'bg-amber-50 text-amber-600',
      valueCls: 'text-content-primary',
      isSelected: roleFilter === 'TEAM_LEADER' && statusFilter === 'ALL' && searchQuery.trim() === '',
      ariaLabel: `Filter employees by Team Leaders (${metrics.teamLeaders})`,
      onClick: () => handleRoleKpiClick('TEAM_LEADER'),
    },
    {
      key: 'sales',
      testId: 'emp-kpi-sales',
      label: 'Sales Agents',
      value: metrics.sales,
      icon: Briefcase,
      iconWrapCls: 'bg-sky-50 text-sky-600',
      valueCls: 'text-content-primary',
      isSelected: roleFilter === 'SALES' && statusFilter === 'ALL' && searchQuery.trim() === '',
      ariaLabel: `Filter employees by Sales Agents (${metrics.sales})`,
      onClick: () => handleRoleKpiClick('SALES'),
    },
    {
      key: 'marketing-managers',
      testId: 'emp-kpi-marketing-managers',
      label: 'Marketing Managers',
      value: metrics.marketingManagers,
      icon: Megaphone,
      iconWrapCls: 'bg-purple-50 text-purple-600',
      valueCls: 'text-content-primary',
      isSelected:
        roleFilter === 'MARKETING_MANAGER' && statusFilter === 'ALL' && searchQuery.trim() === '',
      ariaLabel: `Filter employees by Marketing Managers (${metrics.marketingManagers})`,
      onClick: () => handleRoleKpiClick('MARKETING_MANAGER'),
    },
    {
      key: 'active',
      testId: 'emp-kpi-active',
      label: 'Active Employees',
      value: metrics.active,
      icon: UserCheck,
      iconWrapCls: 'bg-emerald-50 text-emerald-600',
      valueCls: 'text-emerald-700',
      isSelected: statusFilter === 'ACTIVE' && roleFilter === 'ALL' && searchQuery.trim() === '',
      ariaLabel: `Filter employees by Active status (${metrics.active})`,
      onClick: handleActiveKpiClick,
    },
  ];

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return <StatusBadge label="ADMIN" variant="primary" showDot />;
      case 'MANAGER':
        return <StatusBadge label="MANAGER" variant="info" showDot />;
      case 'TEAM_LEADER':
        return <StatusBadge label="TEAM LEADER" variant="warning" showDot />;
      case 'MARKETING_MANAGER':
        return <StatusBadge label="MARKETING MANAGER" variant="success" showDot />;
      case 'SALES':
        return <StatusBadge label="SALES" variant="neutral" showDot />;
      default:
        return <StatusBadge label={role} variant="neutral" />;
    }
  };

  return (
    <div className="space-y-3.5 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Compact Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2 border-b border-edge">
        <div className="flex items-center gap-2.5 min-w-0">
          <BackButton className="shrink-0" />
          <h1 className="text-[22px] sm:text-2xl font-bold text-content-primary tracking-tight leading-tight truncate">
            Employee Management
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={fetchEmployees}
            disabled={isLoading}
            className="min-h-[36px] h-9 w-full sm:w-auto justify-center"
          >
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            icon={<UserPlus className="h-3.5 w-3.5" />}
            onClick={() => navigate('/admin/employees/new')}
            className="min-h-[36px] h-9 w-full sm:w-auto justify-center shadow-xs"
          >
            Add Employee
          </Button>
        </div>
      </div>

      {/* Success Banner */}
      {actionSuccessMessage && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-xl flex items-center justify-between text-xs text-green-950 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-status-success shrink-0" />
            <span>{actionSuccessMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccessMessage(null)}
            className="text-green-700 hover:text-green-950 font-bold px-2 py-0.5 rounded cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unified Compact 6-Metric Employee Summary Strip */}
      <div
        data-testid="employee-summary-strip"
        className="bg-surface-card border border-edge rounded-xl shadow-xs overflow-hidden"
      >
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {summaryKpiItems.map((item, idx) => {
            const Icon = item.icon;
            const mobileBorderTop = idx >= 2 ? 'border-t border-edge' : '';
            const mobileBorderLeft = idx % 2 === 1 ? 'border-l border-edge' : '';
            const mdBorderTop = idx >= 3 ? 'md:border-t md:border-edge' : 'md:border-t-0';
            const mdBorderLeft = idx % 3 !== 0 ? 'md:border-l md:border-edge' : 'md:border-l-0';
            const lgBorderLeft = idx > 0 ? 'lg:border-l lg:border-edge' : 'lg:border-l-0';

            return (
              <button
                key={item.key}
                type="button"
                data-testid={item.testId}
                aria-label={item.ariaLabel}
                aria-pressed={item.isSelected}
                onClick={item.onClick}
                className={`group flex items-center gap-2.5 px-3 py-2.5 lg:max-h-[76px] text-left transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary ${mobileBorderTop} ${mobileBorderLeft} ${mdBorderTop} ${mdBorderLeft} lg:border-t-0 ${lgBorderLeft} ${
                  item.isSelected
                    ? 'bg-blue-50/80 ring-1 ring-inset ring-blue-300'
                    : 'bg-surface-card hover:bg-surface-subtle/70'
                }`}
              >
                <div
                  className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${item.iconWrapCls}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium text-content-muted leading-tight truncate">
                    {item.label}
                  </div>
                  <div
                    className={`text-[22px] leading-tight font-semibold tabular-nums mt-0.5 ${item.valueCls}`}
                  >
                    {item.value}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Search and Filter Toolbar */}
      <div
        data-testid="employee-filter-toolbar"
        className="bg-surface-card border border-edge rounded-xl px-3 py-2.5 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 w-full min-w-0">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-content-subtle">
              <Search className="h-4 w-4" />
            </div>
            <input
              type="text"
              data-testid="employee-search-input"
              aria-label="Search employees by name, email or mobile"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by employee name, email or mobile..."
              className="h-9 min-h-[36px] w-full pl-9 pr-3 py-1.5 bg-surface-card border border-edge rounded-lg text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto shrink-0">
            {/* Role Filter */}
            <select
              data-testid="employee-role-filter"
              aria-label="Filter by employee role"
              value={roleFilter}
              onChange={(e) => {
                const nextRole = e.target.value as EmployeeRoleFilter;
                setRoleFilter(nextRole);
                syncUrlParams(nextRole, statusFilter);
              }}
              className="h-9 min-h-[36px] flex-1 sm:flex-initial sm:w-44 px-3 py-1.5 bg-surface-card border border-edge rounded-lg text-xs text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">Admin</option>
              <option value="MANAGER">Manager</option>
              <option value="TEAM_LEADER">Team Leader</option>
              <option value="SALES">Sales Agent</option>
              <option value="MARKETING_MANAGER">Marketing Manager</option>
            </select>

            {/* Status Filter */}
            <select
              data-testid="employee-status-filter"
              aria-label="Filter by account status"
              value={statusFilter}
              onChange={(e) => {
                const nextStatus = e.target.value as EmployeeStatusFilter;
                setStatusFilter(nextStatus);
                syncUrlParams(roleFilter, nextStatus);
              }}
              className="h-9 min-h-[36px] flex-1 sm:flex-initial sm:w-36 px-3 py-1.5 bg-surface-card border border-edge rounded-lg text-xs text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <button
              type="button"
              data-testid="employee-reset-filters-btn"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              className="h-9 min-h-[36px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-edge bg-white text-xs font-semibold text-content-secondary hover:bg-surface-subtle hover:text-content-primary transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>Reset Filters</span>
            </button>
          </div>
        </div>
      </div>

      {/* Directory Content */}
      {isLoading ? (
        <LoadingState message="Loading registered employees directory..." />
      ) : error ? (
        <ErrorState
          title="Failed to Load Employees"
          message={error}
          onRetry={fetchEmployees}
        />
      ) : filteredEmployees.length === 0 ? (
        <EmptyState
          title="No Employees Found"
          description={
            searchQuery || roleFilter !== 'ALL' || statusFilter !== 'ALL'
              ? 'No employees match the selected search or filter criteria.'
              : 'No employees have been provisioned yet.'
          }
          actionLabel="Provision First Employee"
          onAction={() => navigate('/admin/employees/new')}
        />
      ) : (
        <Card className="overflow-hidden p-0">
          {/* Mobile Employee Cards (< 768px) */}
          <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
            {filteredEmployees.map((emp) => {
              const isCurrent = currentUser?.id === emp.id || currentUser?.email === emp.email;
              const initials = emp.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .substring(0, 2)
                .toUpperCase();

              return (
                <div
                  key={`mobile-emp-${emp.id}`}
                  className="rounded-xl border border-edge bg-surface-card p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="h-9 w-9 rounded-full bg-blue-100 text-brand-primary font-bold text-xs flex items-center justify-center shrink-0 border border-blue-200">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/team-performance/${emp.id}`)}
                          className="font-bold text-sm text-brand-primary hover:underline truncate block text-left max-w-full cursor-pointer"
                          title={`View ${emp.name}'s lead assignment & performance details`}
                        >
                          {emp.name}{' '}
                          {isCurrent && (
                            <span className="text-[10px] text-brand-primary font-semibold">(You)</span>
                          )}
                        </button>
                        <div className="text-[11px] font-mono text-content-secondary break-all">
                          {emp.email}
                        </div>
                        {emp.phone && (
                          <a
                            href={`tel:${emp.phone}`}
                            className="inline-block text-[11px] font-mono text-brand-primary hover:underline mt-0.5"
                          >
                            {emp.phone}
                          </a>
                        )}
                      </div>
                    </div>
                    {emp.isActive ? (
                      <StatusBadge label="Active" variant="success" showDot />
                    ) : (
                      <StatusBadge label="Inactive" variant="danger" showDot />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {getRoleBadge(emp.role)}
                    {emp.managerName && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-content-secondary text-[11px] font-medium border border-edge">
                        <Shield className="h-3 w-3 text-indigo-500 shrink-0" />
                        {emp.managerName}
                      </span>
                    )}
                    {emp.hasGoogleLinked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        Google Linked
                      </span>
                    )}
                  </div>

                  {!isCurrent && emp.role !== 'ADMIN' && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-edge-subtle">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingEmployee(emp)}
                        className="min-h-[40px] flex-1 justify-center text-xs"
                        icon={<Edit2 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleInitiateStatusToggle(emp)}
                        className={`min-h-[40px] flex-1 justify-center text-xs ${
                          emp.isActive ? 'text-status-danger border-red-200' : 'text-status-success border-green-200'
                        }`}
                        icon={emp.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                      >
                        {emp.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDeleteTarget(emp)}
                        className="min-h-[40px] px-3 text-status-danger border-red-200 hover:bg-red-50 text-xs"
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-subtle/80 border-b border-edge text-content-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Email Address</th>
                  <th className="py-3 px-4">Mobile Number</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Manager</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Authentication</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge">
                {filteredEmployees.map((emp) => {
                  const isCurrent = currentUser?.id === emp.id || currentUser?.email === emp.email;

                  return (
                    <tr key={emp.id} className="hover:bg-surface-subtle/40 transition-colors">
                      {/* Name & Avatar */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-blue-100 text-brand-primary font-bold text-xs flex items-center justify-center shrink-0 border border-blue-200">
                            {emp.name
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .substring(0, 2)
                              .toUpperCase()}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/team-performance/${emp.id}`)}
                              className="font-semibold text-content-primary hover:text-brand-primary hover:underline block text-left cursor-pointer"
                              title={`View ${emp.name}'s lead assignment & performance details`}
                            >
                              {emp.name}
                            </button>
                            {isCurrent && (
                              <span className="text-[10px] text-brand-primary font-semibold">
                                (You)
                              </span>
                            )}
                          </div>
                          {emp.role === 'SALES' && emp.assignedProperties && emp.assignedProperties.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {emp.assignedProperties.map((p) => (
                                <span
                                  key={p.id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-brand-primary border border-blue-200"
                                >
                                  <Building className="h-2.5 w-2.5" />
                                  {p.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Email */}
                      <td className="py-3 px-4 text-content-secondary font-mono text-xs">
                        {emp.email}
                      </td>

                      {/* Mobile Number */}
                      <td className="py-3 px-4 text-content-secondary font-mono text-xs whitespace-nowrap">
                        {emp.phone ? emp.phone : <span className="text-content-subtle italic font-sans">—</span>}
                      </td>

                      {/* Role */}
                      <td className="py-3 px-4">
                        {getRoleBadge(emp.role)}
                      </td>

                      {/* Assigned Manager */}
                      <td className="py-3 px-4">
                        {emp.role === 'TEAM_LEADER' ? (
                          emp.managerId && emp.managerName ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-content-primary">
                              <Shield className="h-3 w-3 text-indigo-500" />
                              {emp.managerName}
                            </span>
                          ) : (
                            <span className="text-content-muted text-[11px]">Unassigned</span>
                          )
                        ) : emp.role === 'SALES' ? (() => {
                          if (!emp.managerId) {
                            return (
                              <span className="text-content-muted text-[11px]">Unassigned</span>
                            );
                          }

                          const supervisorRecord = employees.find((e) => e.id === emp.managerId);
                          const supervisorRole = emp.managerRole || supervisorRecord?.role;
                          const isAdminSupervisor = supervisorRole === 'ADMIN';

                          if (isAdminSupervisor) {
                            return (
                              <span className="inline-flex items-center gap-1 font-medium text-content-secondary text-[11px]">
                                <Shield className="h-3 w-3 text-brand-primary" />
                                {emp.managerName ? `Direct Admin — ${emp.managerName}` : 'Direct Admin'}
                              </span>
                            );
                          }

                          return (
                            <span className="inline-flex items-center gap-1 font-semibold text-content-primary">
                              <Shield
                                className={`h-3 w-3 ${
                                  supervisorRole === 'TEAM_LEADER'
                                    ? 'text-amber-500'
                                    : 'text-indigo-500'
                                }`}
                              />
                              {emp.managerName || 'Assigned Supervisor'}
                              {supervisorRole === 'TEAM_LEADER' && (
                                <span className="text-[10px] font-normal text-content-muted">(TL)</span>
                              )}
                            </span>
                          );
                        })() : (
                          <span className="text-content-subtle text-[11px]">—</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        {emp.isActive ? (
                          <StatusBadge label="Active" variant="success" showDot />
                        ) : (
                          <StatusBadge label="Inactive" variant="danger" showDot />
                        )}
                      </td>

                      {/* Authentication Methods */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {emp.hasGoogleLinked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Google Linked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              Google Ready
                            </span>
                          )}

                          {emp.mustChangePassword && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                              <Lock className="h-3 w-3 text-amber-600" />
                              Temp Password
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Created Date */}
                      <td className="py-3 px-4 text-content-muted text-[11px]">
                        {new Date(emp.createdAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isCurrent && emp.role !== 'ADMIN' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingEmployee(emp)}
                              className="text-content-secondary hover:text-brand-primary hover:bg-blue-50 text-xs py-1 px-2"
                              icon={<Edit2 className="h-3.5 w-3.5" />}
                            >
                              Edit
                            </Button>
                          )}
                          {isCurrent ? (
                            <span className="text-[11px] text-content-subtle italic">
                              Current session
                            </span>
                          ) : emp.role === 'ADMIN' ? (
                            <span className="text-[11px] text-content-subtle italic">
                              Protected admin
                            </span>
                          ) : (
                            <>
                              <Button
                                variant={emp.isActive ? 'ghost' : 'outline'}
                                size="sm"
                                onClick={() => handleInitiateStatusToggle(emp)}
                                className={
                                  emp.isActive
                                    ? 'text-status-danger hover:bg-red-50 hover:text-red-700 text-xs py-1 px-2'
                                    : 'text-status-success hover:bg-green-50 hover:text-green-700 text-xs py-1 px-2'
                                }
                                icon={
                                  emp.isActive ? (
                                    <UserX className="h-3.5 w-3.5" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5" />
                                  )
                                }
                              >
                                {emp.isActive ? 'Deactivate' : 'Activate'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteTarget(emp)}
                                className="text-status-danger hover:bg-red-50 hover:text-red-700 text-xs py-1 px-2"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                              >
                                Delete
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Employee Modal */}
      <AddEmployeeModal
        isOpen={isAddModalOpen}
        managers={employees.filter((e) => e.role === 'MANAGER')}
        teamLeaders={employees.filter((e) => e.role === 'TEAM_LEADER')}
        onClose={() => setIsAddModalOpen(false)}
        onEmployeeCreated={handleEmployeeCreated}
      />

      {/* Edit Employee Modal */}
      <EditEmployeeModal
        isOpen={Boolean(editingEmployee)}
        employee={editingEmployee}
        managers={employees.filter((e) => e.role === 'MANAGER')}
        teamLeaders={employees.filter((e) => e.role === 'TEAM_LEADER')}
        admins={employees.filter((e) => e.role === 'ADMIN' && e.isActive)}
        onClose={() => setEditingEmployee(null)}
        onEmployeeUpdated={handleEmployeeUpdated}
      />

      {/* Status Toggle Confirmation Modal */}
      {statusToggleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          {statusToggleTarget.role === 'MANAGER' && statusToggleTarget.isActive ? (
            <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl shrink-0 bg-red-50 text-status-danger">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-content-primary">
                    Deactivate Manager Account?
                  </h3>
                  <span className="text-xs text-content-muted font-mono">
                    {statusToggleTarget.name} ({statusToggleTarget.email})
                  </span>
                </div>
              </div>

              <p className="text-xs text-content-secondary leading-relaxed">
                Deactivating this Manager will immediately revoke their system access. Please specify how reporting sales agents and active leads should be handled:
              </p>

              {/* Options */}
              <div className="space-y-3 pt-1">
                {(() => {
                  const otherActiveManagers = employees.filter(
                    (e) => e.role === 'MANAGER' && e.isActive && e.id !== statusToggleTarget.id
                  );

                  return (
                    <>
                      {/* Option A: Transfer to Another Active Manager */}
                      <label
                        className={`block p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                          transferOption === 'TRANSFER_TO_MANAGER' && otherActiveManagers.length > 0
                            ? 'border-brand-primary bg-blue-50/40 text-content-primary'
                            : otherActiveManagers.length === 0
                            ? 'border-edge opacity-60 cursor-not-allowed bg-slate-50'
                            : 'border-edge hover:bg-surface-subtle text-content-secondary'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="managerTransferOption"
                            value="TRANSFER_TO_MANAGER"
                            checked={transferOption === 'TRANSFER_TO_MANAGER' && otherActiveManagers.length > 0}
                            disabled={otherActiveManagers.length === 0}
                            onChange={() => {
                              if (otherActiveManagers.length > 0) {
                                setTransferOption('TRANSFER_TO_MANAGER');
                                if (!selectedTargetManagerId) {
                                  setSelectedTargetManagerId(otherActiveManagers[0].id);
                                }
                              }
                            }}
                            className="mt-0.5 text-brand-primary focus:ring-brand-primary"
                          />
                          <div className="space-y-1.5 flex-1">
                            <span className="font-semibold block text-content-primary">
                              Option A: Transfer to Another Active Manager
                            </span>
                            <span className="text-[11px] text-content-muted block leading-normal">
                              Reassigns reporting sales agents and active leads directly to the selected active Manager.
                            </span>
                            {otherActiveManagers.length > 0 ? (
                              <div className="pt-1.5">
                                <select
                                  value={selectedTargetManagerId}
                                  onChange={(e) => setSelectedTargetManagerId(e.target.value)}
                                  disabled={transferOption !== 'TRANSFER_TO_MANAGER'}
                                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-edge bg-surface-card focus:outline-none focus:ring-1 focus:ring-brand-primary"
                                >
                                  {otherActiveManagers.map((mgr) => (
                                    <option key={mgr.id} value={mgr.id}>
                                      {mgr.name} ({mgr.email})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <span className="text-[11px] text-amber-700 italic block pt-1">
                                No other active managers available.
                              </span>
                            )}
                          </div>
                        </div>
                      </label>

                      {/* Option B: Administrator Handles Directly */}
                      <label
                        className={`block p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                          transferOption === 'ADMIN_HANDLE' || otherActiveManagers.length === 0
                            ? 'border-brand-primary bg-blue-50/40 text-content-primary'
                            : 'border-edge hover:bg-surface-subtle text-content-secondary'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="managerTransferOption"
                            value="ADMIN_HANDLE"
                            checked={transferOption === 'ADMIN_HANDLE' || otherActiveManagers.length === 0}
                            onChange={() => setTransferOption('ADMIN_HANDLE')}
                            className="mt-0.5 text-brand-primary focus:ring-brand-primary"
                          />
                          <div className="space-y-1 flex-1">
                            <span className="font-semibold block text-content-primary">
                              Option B: Administrator Handles Team &amp; Leads Directly
                            </span>
                            <span className="text-[11px] text-content-muted block leading-normal">
                              Reporting sales agents are released to the unassigned pool under Admin control. Leads are transferred to your Admin account for subsequent reassignment.
                            </span>
                          </div>
                        </div>
                      </label>
                    </>
                  );
                })()}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-edge">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStatusToggleTarget(null)}
                  disabled={isUpdatingStatus}
                  className="w-full sm:w-auto min-h-[40px]"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  isLoading={isUpdatingStatus}
                  disabled={
                    isUpdatingStatus ||
                    (transferOption === 'TRANSFER_TO_MANAGER' &&
                      !selectedTargetManagerId &&
                      employees.some((e) => e.role === 'MANAGER' && e.isActive && e.id !== statusToggleTarget.id))
                  }
                  onClick={handleConfirmToggleStatus}
                  className="w-full sm:w-auto min-h-[40px]"
                >
                  Confirm Deactivation
                </Button>
              </div>
            </div>
          ) : (
            <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-sm w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-3 mb-3">
                <div
                  className={`p-2.5 rounded-xl shrink-0 ${
                    statusToggleTarget.isActive
                      ? 'bg-red-50 text-status-danger'
                      : 'bg-green-50 text-status-success'
                  }`}
                >
                  {statusToggleTarget.isActive ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : (
                    <UserCheck className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-content-primary">
                    {statusToggleTarget.isActive ? 'Deactivate Employee?' : 'Reactivate Employee?'}
                  </h3>
                  <span className="text-xs text-content-muted font-mono">
                    {statusToggleTarget.email}
                  </span>
                </div>
              </div>

              <p className="text-xs text-content-secondary leading-relaxed mb-5">
                {statusToggleTarget.isActive
                  ? `Deactivating ${statusToggleTarget.name} will immediately revoke their ability to log in via password or Google Sign-In.`
                  : `Reactivating ${statusToggleTarget.name} will restore their login access with role ${statusToggleTarget.role}.`}
              </p>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStatusToggleTarget(null)}
                  disabled={isUpdatingStatus}
                  className="w-full sm:w-auto min-h-[40px]"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant={statusToggleTarget.isActive ? 'danger' : 'primary'}
                  isLoading={isUpdatingStatus}
                  onClick={handleConfirmToggleStatus}
                  className="w-full sm:w-auto min-h-[40px]"
                >
                  {statusToggleTarget.isActive ? 'Confirm Deactivation' : 'Confirm Activation'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Delete Employee Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-sm w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-red-50 text-status-danger">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-content-primary">
                  Delete Employee Account?
                </h3>
                <span className="text-xs text-content-muted font-mono">
                  {deleteTarget.email}
                </span>
              </div>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed mb-5">
              Permanently delete <strong className="text-content-primary">{deleteTarget.name}</strong> ({deleteTarget.role})? This action cannot be undone. Associated properties, team memberships, and assigned leads will be unassigned automatically.
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeletingEmployee}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                isLoading={isDeletingEmployee}
                onClick={handleConfirmDelete}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

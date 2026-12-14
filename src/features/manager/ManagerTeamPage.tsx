import React, { useState, useEffect, useCallback, useContext, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext.js';
import {
  Users,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Filter,
  UserCheck,
  ArrowRight,
  Layers,
  UserPlus,
  UserX,
} from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { MetricCard } from '../../components/ui/MetricCard.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { enquiryService } from '../../services/enquiry.service.js';
import type {
  AgentWorkloadCategory,
  EligibleAgentSummary,
  TeamMemberPerformance
} from '../../types/enquiry.types.js';
import { AssignAgentModal } from './components/AssignAgentModal.js';
import { ReassignAgentLeadsModal } from './components/ReassignAgentLeadsModal.js';
import { RemoveTeamAgentModal } from './components/RemoveTeamAgentModal.js';
import { WorkloadRecordsDrilldown } from './components/WorkloadRecordsDrilldown.js';
import { TeamStrengthPanel } from './components/TeamStrengthPanel.js';

type ActiveTeamDrilldown =
  | { kind: 'TEAM_STRENGTH' }
  | { kind: 'TEAM_KPI'; category: 'ACTIVE_LEADS' | 'PENDING_TASKS' | 'COMPLETED_DEALS'; title: string }
  | { kind: 'AGENT_CATEGORY'; agentId: string; agentName: string; category: AgentWorkloadCategory };

const VALID_DRILLDOWN_CATEGORIES: AgentWorkloadCategory[] = [
  'ACTIVE_LEADS',
  'TODAY_LEADS',
  'FOLLOW_UP_STAGE',
  'MEETING_STAGE',
  'SITE_VISIT_STAGE',
  'PENDING_TASKS',
  'FUTURE_TASKS',
  'COMPLETED_DEALS',
  'REJECTED_LOST',
];

export const ManagerTeamPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [team, setTeam] = useState<TeamMemberPerformance[]>([]);
  const [rosterAgents, setRosterAgents] = useState<EligibleAgentSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

  // Team Assignment & Membership State
  const [isAssignAgentModalOpen, setIsAssignAgentModalOpen] = useState<boolean>(false);

  // Reassign FROM Agent Modal State
  const [isReassignModalOpen, setIsReassignModalOpen] = useState<boolean>(false);
  const [targetAgentForReassignment, setTargetAgentForReassignment] = useState<TeamMemberPerformance | null>(null);

  // Safe Team Remove Modal State
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState<boolean>(false);
  const [targetAgentForRemoval, setTargetAgentForRemoval] = useState<TeamMemberPerformance | null>(null);

  // Retrieve authenticated manager / team leader ID (AuthContext preferred, localStorage fallback)
  const authContext = useContext(AuthContext);
  const viewerRole: 'MANAGER' | 'TEAM_LEADER' = (() => {
    if (authContext?.user?.role === 'TEAM_LEADER') return 'TEAM_LEADER';
    try {
      const stored = localStorage.getItem('nueways_user');
      if (stored && JSON.parse(stored).role === 'TEAM_LEADER') return 'TEAM_LEADER';
    } catch {
      // Fallback
    }
    return 'MANAGER';
  })();
  const isTeamLeader = viewerRole === 'TEAM_LEADER';
  const currentManagerId = (() => {
    if (authContext?.user?.id) return authContext.user.id;
    try {
      const stored = localStorage.getItem('nueways_user');
      if (stored) {
        const u = JSON.parse(stored);
        return u.id || 'me';
      }
    } catch {
      // Fallback
    }
    return 'me';
  })();

  const fetchTeamData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [res, rosterRes] = await Promise.all([
        enquiryService.getTeamPerformance(),
        enquiryService.getTeamRoster().catch(() => null),
      ]);
      const payload = res.data || ((res as any)?.team ? (res as any) : null);
      if (res.success && payload) {
        setTeam(payload.team || []);
      } else {
        setError(res.message || 'Failed to retrieve sales team performance metrics.');
      }
      if (rosterRes?.success && rosterRes.data?.agents) {
        setRosterAgents(rosterRes.data.agents);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected network error occurred while querying team performance.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeamData();
  }, [fetchTeamData]);

  // URL-synced active drilldown (KPI Card or Table Number click)
  const kpiViewParam = (searchParams.get('kpiView') || '').toUpperCase();
  const agentIdParam = searchParams.get('agentId') || '';
  const categoryParam = (searchParams.get('category') || '').toUpperCase() as AgentWorkloadCategory;
  const agentNameParam = searchParams.get('agentName') || '';

  const activeDrilldown: ActiveTeamDrilldown | null = useMemo(() => {
    if (kpiViewParam === 'TEAM_STRENGTH') {
      return { kind: 'TEAM_STRENGTH' };
    }
    if (kpiViewParam === 'PIPELINE_PORTFOLIO') {
      return { kind: 'TEAM_KPI', category: 'ACTIVE_LEADS', title: 'Pipeline Portfolio' };
    }
    if (kpiViewParam === 'TEAM_BACKLOG') {
      return { kind: 'TEAM_KPI', category: 'PENDING_TASKS', title: 'Team Backlog' };
    }
    if (kpiViewParam === 'TEAM_WINS') {
      return { kind: 'TEAM_KPI', category: 'COMPLETED_DEALS', title: 'Team Wins' };
    }
    if (agentIdParam && VALID_DRILLDOWN_CATEGORIES.includes(categoryParam)) {
      const matched = team.find((m) => m.id === agentIdParam);
      return {
        kind: 'AGENT_CATEGORY',
        agentId: agentIdParam,
        agentName: matched?.name || agentNameParam || 'Sales Agent',
        category: categoryParam,
      };
    }
    return null;
  }, [kpiViewParam, agentIdParam, categoryParam, agentNameParam, team]);

  const handleOpenKpiView = (
    view: 'TEAM_STRENGTH' | 'PIPELINE_PORTFOLIO' | 'TEAM_BACKLOG' | 'TEAM_WINS'
  ) => {
    const next = new URLSearchParams(searchParams);
    next.set('kpiView', view);
    next.delete('agentId');
    next.delete('category');
    next.delete('agentName');
    setSearchParams(next);
  };

  const handleSelectAgentCategory = (
    agent: TeamMemberPerformance,
    category: AgentWorkloadCategory
  ) => {
    const next = new URLSearchParams(searchParams);
    next.delete('kpiView');
    next.set('agentId', agent.id);
    next.set('category', category);
    next.set('agentName', agent.name);
    setSearchParams(next);
  };

  const handleCloseDrilldown = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('kpiView');
    next.delete('agentId');
    next.delete('category');
    next.delete('agentName');
    setSearchParams(next);
  };

  // Reassign FROM Agent is disabled for Managers & Team Leaders (assigned leads are locked)
  const handleOpenReassignModal = (agent: TeamMemberPerformance) => {
    if (isTeamLeader || viewerRole === 'MANAGER') {
      return;
    }
    setTargetAgentForReassignment(agent);
    setIsReassignModalOpen(true);
  };

  // Open Remove Agent confirmation modal for selected Sales Agent
  const handleOpenRemoveModal = (agent: TeamMemberPerformance) => {
    setTargetAgentForRemoval(agent);
    setIsRemoveModalOpen(true);
  };

  const handleAgentRemoved = (removedAgentId: string, msg: string) => {
    setActionNotice(msg);
    if (activeDrilldown?.kind === 'AGENT_CATEGORY' && activeDrilldown.agentId === removedAgentId) {
      handleCloseDrilldown();
    }
    void fetchTeamData();
    setRefreshToken((prev) => prev + 1);
  };

  // Rollup Aggregations across Manager's Team
  const totalAgents = team.length;
  const activeAgents = team.filter((a) => a.isActive).length;
  const totalActiveLeads = team.reduce((acc, curr) => acc + (curr.activeLeadsCount || 0), 0);
  const totalPendingFollowUps = team.reduce((acc, curr) => acc + (curr.pendingFollowUpsCount || 0), 0);
  const totalFutureFollowUps = team.reduce((acc, curr) => acc + (curr.futureFollowUpsCount || 0), 0);
  const totalCompletedDeals = team.reduce((acc, curr) => acc + (curr.completedDealsCount || 0), 0);

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* -----------------------------------------------------------------
       * Page Header
       * ----------------------------------------------------------------- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>Sales Team</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Sales Team Performance
          </h1>
          
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => {
              void fetchTeamData();
              setRefreshToken((prev) => prev + 1);
            }}
            disabled={isLoading}
            className="min-h-[40px] w-full sm:w-auto justify-center"
          >
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<UserPlus className="h-4 w-4 text-brand-primary" />}
            onClick={() => setIsAssignAgentModalOpen(true)}
            className="min-h-[40px] w-full sm:w-auto justify-center border-blue-200 text-brand-primary hover:bg-blue-50"
          >
            Assign Sales Agent
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<UserCheck className="h-4 w-4 text-emerald-600" />}
            onClick={() =>
              navigate(isTeamLeader ? '/team-leader/leads?tab=unassigned' : '/manager/leads?tab=unassigned')
            }
            className="min-h-[40px] w-full sm:w-auto justify-center border-emerald-200 text-emerald-700 hover:bg-emerald-50"
          >
            Assign Leads
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Filter className="h-4 w-4" />}
            onClick={() => navigate(isTeamLeader ? '/team-leader/leads' : '/manager/leads')}
            className="min-h-[40px] w-full sm:w-auto justify-center shadow-sm shadow-blue-500/20"
          >
            View Team Leads
          </Button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* -----------------------------------------------------------------
       * Top KPI Summary Cards (All 4 Clickable)
       * ----------------------------------------------------------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Sales Agents"
          subtitle="Team Strength"
          value={totalAgents}
          badgeText={`${activeAgents} Active`}
          badgeType={activeAgents > 0 ? 'positive' : 'neutral'}
          icon={<Users className="w-5 h-5" />}
          iconBgColor="bg-blue-50 text-brand-primary"
          isMockData={false}
          onClick={() => handleOpenKpiView('TEAM_STRENGTH')}
          ariaLabel={`Team Strength: ${totalAgents} Sales Agents`}
        />
        <MetricCard
          title="Active Leads"
          subtitle="Pipeline Portfolio"
          value={totalActiveLeads}
          badgeText="In Progress"
          badgeType="info"
          icon={<Layers className="w-5 h-5" />}
          iconBgColor="bg-purple-50 text-purple-600"
          isMockData={false}
          onClick={() => handleOpenKpiView('PIPELINE_PORTFOLIO')}
          ariaLabel={`Pipeline Portfolio: ${totalActiveLeads} Active Leads`}
        />
        <MetricCard
          title="Pending Follow-ups"
          subtitle="Team Backlog"
          value={totalPendingFollowUps}
          badgeText={totalPendingFollowUps > 0 ? '• Action Due' : `${totalFutureFollowUps} Scheduled`}
          badgeType={totalPendingFollowUps > 0 ? 'warning' : 'positive'}
          icon={<Clock className="w-5 h-5" />}
          iconBgColor="bg-amber-50 text-amber-600"
          isMockData={false}
          onClick={() => handleOpenKpiView('TEAM_BACKLOG')}
          ariaLabel={`Team Backlog: ${totalPendingFollowUps} Pending Follow-ups`}
        />
        <MetricCard
          title="Completed Deals"
          subtitle="Team Wins"
          value={totalCompletedDeals}
          badgeText="Finalized"
          badgeType="positive"
          icon={<CheckCircle2 className="w-5 h-5" />}
          iconBgColor="bg-emerald-50 text-emerald-600"
          isMockData={false}
          onClick={() => handleOpenKpiView('TEAM_WINS')}
          ariaLabel={`Team Wins: ${totalCompletedDeals} Completed Deals`}
        />
      </div>

      {/* -----------------------------------------------------------------
       * Team Roster & Performance Table OR Active Drilldown
       * ----------------------------------------------------------------- */}
      {isLoading ? (
        <LoadingState message="Loading sales team performance metrics..." rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchTeamData} />
      ) : activeDrilldown?.kind === 'TEAM_STRENGTH' ? (
        <Card noPadding>
          <TeamStrengthPanel
            team={team}
            rosterAgents={rosterAgents}
            viewerRole={viewerRole}
            onBack={handleCloseDrilldown}
            onSelectAgentCategory={handleSelectAgentCategory}
            onOpenReassign={handleOpenReassignModal}
            onOpenRemove={handleOpenRemoveModal}
          />
        </Card>
      ) : activeDrilldown?.kind === 'TEAM_KPI' ? (
        <Card noPadding>
          <WorkloadRecordsDrilldown
            agentId="team"
            agentName={activeDrilldown.title}
            category={activeDrilldown.category}
            scope="TEAM"
            backButtonLabel="Back to Sales Team Performance"
            showFullTeamManagementButton={false}
            refreshToken={refreshToken}
            onBack={handleCloseDrilldown}
            onNavigate={(path) => navigate(path)}
            onParentRefresh={fetchTeamData}
          />
        </Card>
      ) : activeDrilldown?.kind === 'AGENT_CATEGORY' ? (
        <Card noPadding>
          <WorkloadRecordsDrilldown
            agentId={activeDrilldown.agentId}
            agentName={activeDrilldown.agentName}
            category={activeDrilldown.category}
            scope="AGENT"
            backButtonLabel="Back to Sales Team Performance"
            showFullTeamManagementButton={false}
            refreshToken={refreshToken}
            onBack={handleCloseDrilldown}
            onNavigate={(path) => navigate(path)}
            onParentRefresh={fetchTeamData}
          />
        </Card>
      ) : team.length === 0 ? (
        <div className="p-10 border border-edge rounded-2xl bg-surface-card text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-blue-50 text-brand-primary mx-auto flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto">
            <h3 className="text-base font-bold text-content-primary">No Sales Agents in Team</h3>
            <p className="text-xs text-content-muted mt-1 leading-relaxed">
              There are currently no active sales agents assigned to your management team. You can view eligible sales agents and assign available agents to your team below.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            icon={<UserPlus className="w-4 h-4" />}
            onClick={() => setIsAssignAgentModalOpen(true)}
            className="shadow-sm shadow-blue-500/20"
          >
            Assign Sales Agent
          </Button>
        </div>
      ) : (
        <Card noPadding className="overflow-hidden">
          <div className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 border-b border-edge">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-primary shrink-0" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-bold text-content-primary">
                Sales Agents
              </h2>
              <StatusBadge
                label={`${team.length} Team Member${team.length === 1 ? '' : 's'}`}
                variant="primary"
              />
            </div>
          </div>

          {/* Mobile Sales Agent Cards (< 768px) */}
          <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
            {team.map((agent) => {
              const names = agent.name.split(' ');
              const initials = ((names[0]?.[0] || 'S') + (names[1]?.[0] || '')).toUpperCase();
              const followUpCount = agent.stageWorkload?.followUp ?? 0;
              const meetingCount = agent.stageWorkload?.meetingPlan ?? 0;
              const siteVisitCount = agent.stageWorkload?.siteVisitPlan ?? 0;
              const rejectedLostCount = (agent.rejectedCount || 0) + (agent.dealLostCount || 0);

              return (
                <div
                  key={`mobile-team-${agent.id}`}
                  className="rounded-xl border border-edge bg-surface-card p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="h-9 w-9 rounded-full bg-blue-100 text-brand-primary font-bold text-xs flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `${isTeamLeader ? '/team-leader' : '/manager'}/team-performance/${agent.id}`
                              )
                            }
                            className="font-bold text-sm text-brand-primary hover:underline truncate text-left cursor-pointer"
                            title={`Inspect ${agent.name}'s performance & lead breakdown`}
                          >
                            {agent.name}
                          </button>
                          {agent.role === 'TEAM_LEADER' && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                              TL
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-content-muted block truncate font-mono">
                          {agent.email}
                        </span>
                        {!isTeamLeader && agent.managerName && agent.role !== 'TEAM_LEADER' && (
                          <span className="text-[10px] text-content-muted block truncate">
                            Reports to {agent.managerName}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                      Active
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-edge-subtle">
                    <button
                      type="button"
                      onClick={() => handleSelectAgentCategory(agent, 'ACTIVE_LEADS')}
                      className="min-h-[40px] p-2 rounded-lg bg-blue-50/70 border border-blue-100 text-left cursor-pointer"
                    >
                      <span className="block text-[10px] font-semibold text-content-muted">Active</span>
                      <span className="text-sm font-extrabold text-brand-primary">{agent.activeLeadsCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAgentCategory(agent, 'PENDING_TASKS')}
                      className="min-h-[40px] p-2 rounded-lg bg-amber-50/70 border border-amber-200 text-left cursor-pointer"
                    >
                      <span className="block text-[10px] font-semibold text-content-muted">Pending</span>
                      <span className="text-sm font-extrabold text-amber-800">{agent.pendingFollowUpsCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAgentCategory(agent, 'FUTURE_TASKS')}
                      className="min-h-[40px] p-2 rounded-lg bg-slate-50 border border-edge text-left cursor-pointer"
                    >
                      <span className="block text-[10px] font-semibold text-content-muted">Future</span>
                      <span className="text-sm font-extrabold text-slate-700">{agent.futureFollowUpsCount}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleSelectAgentCategory(agent, 'FOLLOW_UP_STAGE')}
                      className="min-h-[36px] px-2 py-1 rounded bg-surface-subtle border border-edge font-semibold text-slate-700 cursor-pointer"
                    >
                      F-up: {followUpCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAgentCategory(agent, 'MEETING_STAGE')}
                      className="min-h-[36px] px-2 py-1 rounded bg-surface-subtle border border-edge font-semibold text-purple-700 cursor-pointer"
                    >
                      Mtg: {meetingCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAgentCategory(agent, 'SITE_VISIT_STAGE')}
                      className="min-h-[36px] px-2 py-1 rounded bg-surface-subtle border border-edge font-semibold text-amber-800 cursor-pointer"
                    >
                      Visit: {siteVisitCount}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-edge-subtle">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSelectAgentCategory(agent, 'COMPLETED_DEALS')}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {agent.completedDealsCount} Won
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectAgentCategory(agent, 'REJECTED_LOST')}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-50 text-red-700 border border-red-100 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        {rejectedLostCount} Lost
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenRemoveModal(agent)}
                        className="min-h-[36px] px-2.5 text-xs text-red-700 hover:bg-red-50 border-red-200 cursor-pointer"
                      >
                        <UserX className="w-3 h-3 mr-1" />
                        Remove
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleSelectAgentCategory(agent, 'ACTIVE_LEADS')}
                        className="min-h-[36px] min-w-[36px] px-2 text-xs cursor-pointer"
                        aria-label={`Inspect active leads for ${agent.name}`}
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                  <th scope="col" className="py-3.5 pl-6 pr-3 min-w-[200px]">
                    Sales Agent
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[110px]">
                    Membership Status
                  </th>
                  <th scope="col" className="py-3.5 px-3 text-center min-w-[100px]">
                    Active Leads
                  </th>
                  <th scope="col" className="py-3.5 px-4 min-w-[180px]">
                    Stage Workload
                  </th>
                  <th scope="col" className="py-3.5 px-3 text-center min-w-[120px]">
                    Pending / Future
                  </th>
                  <th scope="col" className="py-3.5 px-3 text-center min-w-[130px]">
                    Outcomes (Deals / Lost)
                  </th>
                  <th scope="col" className="py-3.5 pl-3 pr-6 text-right min-w-[180px]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {team.map((agent) => {
                  const names = agent.name.split(' ');
                  const initials = (names[0]?.[0] || 'S') + (names[1]?.[0] || '');
                  const followUpCount = agent.stageWorkload?.followUp ?? 0;
                  const meetingCount = agent.stageWorkload?.meetingPlan ?? 0;
                  const siteVisitCount = agent.stageWorkload?.siteVisitPlan ?? 0;
                  const rejectedLostCount =
                    (agent.rejectedCount || 0) + (agent.dealLostCount || 0);

                  return (
                    <tr
                      key={agent.id}
                      className="hover:bg-surface-table-hover transition-colors duration-100"
                    >
                      {/* 1. Agent Name & Email */}
                      <td className="py-4 pl-6 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-blue-100 text-brand-primary font-bold text-xs flex items-center justify-center shrink-0">
                            {initials.toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `${isTeamLeader ? '/team-leader' : '/manager'}/team-performance/${agent.id}`
                                  )
                                }
                                className="font-bold text-content-primary hover:text-brand-primary hover:underline block truncate text-left cursor-pointer"
                                title={`Inspect ${agent.name}'s performance & lead breakdown`}
                              >
                                {agent.name}
                              </button>
                              {agent.role === 'TEAM_LEADER' && (
                                <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                  TL
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-content-muted block truncate font-mono">
                              {agent.email}
                            </span>
                            {!isTeamLeader && agent.managerName && agent.role !== 'TEAM_LEADER' && (
                              <span className="text-[10px] text-content-muted block truncate">
                                Reports to {agent.managerName}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 2. Membership Status Badge */}
                      <td className="py-4 px-3">
                        <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active in Team
                        </span>
                      </td>

                      {/* 3. Active Leads Count (Clickable) */}
                      <td className="py-4 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleSelectAgentCategory(agent, 'ACTIVE_LEADS')}
                          title={`View ${agent.name}'s Active Leads (${agent.activeLeadsCount})`}
                          aria-label={`View Active Leads for ${agent.name}: ${agent.activeLeadsCount}`}
                          className="inline-flex items-center justify-center min-w-[2.5rem] px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-brand-primary border border-blue-100 cursor-pointer hover:bg-blue-100 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary transition-colors"
                        >
                          {agent.activeLeadsCount}
                        </button>
                      </td>

                      {/* 4. Stage Workload (Follow-up, Meeting, Site Visit - All Clickable) */}
                      <td className="py-4 px-4">
                        <div className="space-y-1 text-[11px]">
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-blue-500" />
                              Follow-up:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectAgentCategory(agent, 'FOLLOW_UP_STAGE')}
                              title={`View ${agent.name}'s Follow-up Stage Leads (${followUpCount})`}
                              aria-label={`View Follow-up stage leads for ${agent.name}: ${followUpCount}`}
                              className="px-1.5 py-0.5 rounded font-semibold text-slate-800 cursor-pointer hover:bg-blue-50 hover:text-brand-primary hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary transition-colors"
                            >
                              {followUpCount}
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-purple-500" />
                              Meeting:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectAgentCategory(agent, 'MEETING_STAGE')}
                              title={`View ${agent.name}'s Meeting Stage Leads (${meetingCount})`}
                              aria-label={`View Meeting stage leads for ${agent.name}: ${meetingCount}`}
                              className="px-1.5 py-0.5 rounded font-semibold text-slate-800 cursor-pointer hover:bg-purple-50 hover:text-purple-700 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 transition-colors"
                            >
                              {meetingCount}
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-slate-600">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-amber-500" />
                              Site Visit:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectAgentCategory(agent, 'SITE_VISIT_STAGE')}
                              title={`View ${agent.name}'s Site Visit Stage Leads (${siteVisitCount})`}
                              aria-label={`View Site Visit stage leads for ${agent.name}: ${siteVisitCount}`}
                              className="px-1.5 py-0.5 rounded font-semibold text-slate-800 cursor-pointer hover:bg-amber-50 hover:text-amber-800 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors"
                            >
                              {siteVisitCount}
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* 5. Pending / Future Follow-ups (All Clickable) */}
                      <td className="py-4 px-3 text-center">
                        <div className="inline-flex flex-col items-center gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleSelectAgentCategory(agent, 'PENDING_TASKS')}
                            title={`View ${agent.name}'s Pending Tasks (${agent.pendingFollowUpsCount})`}
                            aria-label={`View Pending Tasks for ${agent.name}: ${agent.pendingFollowUpsCount}`}
                            className={`px-2 py-0.5 rounded font-semibold cursor-pointer hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors ${
                              agent.pendingFollowUpsCount > 0
                                ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                : 'bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                          >
                            {agent.pendingFollowUpsCount} Pending
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectAgentCategory(agent, 'FUTURE_TASKS')}
                            title={`View ${agent.name}'s Future Tasks (${agent.futureFollowUpsCount})`}
                            aria-label={`View Future Tasks for ${agent.name}: ${agent.futureFollowUpsCount}`}
                            className="px-2 py-0.5 rounded text-slate-500 font-medium cursor-pointer hover:bg-slate-100 hover:text-slate-800 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 transition-colors"
                          >
                            {agent.futureFollowUpsCount} Future
                          </button>
                        </div>
                      </td>

                      {/* 6. Completed Deals / Rejected & Lost (All Clickable) */}
                      <td className="py-4 px-3 text-center">
                        <div className="inline-flex items-center gap-2 text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => handleSelectAgentCategory(agent, 'COMPLETED_DEALS')}
                            title={`View ${agent.name}'s Completed Deals (${agent.completedDealsCount})`}
                            aria-label={`View Completed Deals for ${agent.name}: ${agent.completedDealsCount}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-100 cursor-pointer hover:bg-emerald-100 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {agent.completedDealsCount}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectAgentCategory(agent, 'REJECTED_LOST')}
                            title={`View ${agent.name}'s Rejected / Lost Deals (${rejectedLostCount})`}
                            aria-label={`View Rejected / Lost Deals for ${agent.name}: ${rejectedLostCount}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-100 cursor-pointer hover:bg-red-100 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 transition-colors"
                          >
                            <XCircle className="w-3 h-3" />
                            {rejectedLostCount}
                          </button>
                        </div>
                      </td>

                      {/* 7. Action Controls (Reassign, Remove, Open) */}
                      <td className="py-4 pl-3 pr-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenRemoveModal(agent)}
                            className="py-1 px-2 text-xs text-red-700 hover:bg-red-50 border-red-200 cursor-pointer"
                            title={`Remove ${agent.name} from team`}
                          >
                            <UserX className="w-3 h-3 mr-1" />
                            Remove
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleSelectAgentCategory(agent, 'ACTIVE_LEADS')}
                            className="py-1 px-2 text-xs cursor-pointer"
                            title={`View leads for ${agent.name}`}
                            aria-label={`Inspect active leads for ${agent.name}`}
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Button>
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

      {/* -----------------------------------------------------------------
       * Assign Sales Agent Modal Dialog
       * ----------------------------------------------------------------- */}
      <AssignAgentModal
        isOpen={isAssignAgentModalOpen}
        onClose={() => setIsAssignAgentModalOpen(false)}
        currentManagerId={currentManagerId}
        viewerRole={viewerRole}
        onSuccess={() => {
          void fetchTeamData();
          setRefreshToken((prev) => prev + 1);
        }}
      />

      {/* -----------------------------------------------------------------
       * Reassign Leads FROM Selected Sales Agent Modal Dialog (Admin Only)
       * ----------------------------------------------------------------- */}
      {!isTeamLeader && viewerRole !== 'MANAGER' && (
        <ReassignAgentLeadsModal
          isOpen={isReassignModalOpen}
          onClose={() => {
            setIsReassignModalOpen(false);
            setTargetAgentForReassignment(null);
          }}
          sourceAgent={targetAgentForReassignment}
          teamMembers={team}
          onSuccess={() => {
            void fetchTeamData();
            setRefreshToken((prev) => prev + 1);
          }}
        />
      )}

      {/* -----------------------------------------------------------------
       * Safe Remove Agent From Team Confirmation Modal Dialog
       * ----------------------------------------------------------------- */}
      <RemoveTeamAgentModal
        isOpen={isRemoveModalOpen}
        onClose={() => {
          setIsRemoveModalOpen(false);
          setTargetAgentForRemoval(null);
        }}
        targetAgent={targetAgentForRemoval}
        teamMembers={team}
        viewerRole={viewerRole}
        onRemoved={handleAgentRemoved}
      />
    </div>
  );
};

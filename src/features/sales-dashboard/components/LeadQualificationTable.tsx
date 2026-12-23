import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Grid3X3,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  User,
  Building,
  Calendar,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LeadQualificationMatrix, NewLeadItem } from '../types/dashboard.types.js';
import {
  LeadQualificationOverviewData,
  QualificationJourneyStageRow,
  QualifiedJourneyProspectItem,
} from '../../../types/enquiry.types.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import { getFollowUpOutcomeMeta, getWorkflowStageMeta } from '../../../utils/followUpOutcome.js';
import { LeadHierarchyDisplay } from '../../../components/ui/LeadHierarchyDisplay.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';

export interface LeadQualificationTableProps {
  matrix: LeadQualificationMatrix;
  overview?: LeadQualificationOverviewData | null;
  isLoadingOverview?: boolean;
  overviewPage?: number;
  onOverviewPageChange?: (nextPage: number) => void;
  viewerRole?: 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES';
  isDemoMode?: boolean;
  activeLeads?: NewLeadItem[];
  onQualificationSaved?: () => void;
}

const EMPTY_ACTIVE_LEADS: NewLeadItem[] = [];

const CANONICAL_STAGE_ROWS: Array<{
  percentage: number;
  percentageLabel: QualificationJourneyStageRow['percentageLabel'];
  stageLabel: string;
}> = [
  { percentage: 10, percentageLabel: '10%', stageLabel: 'Connected & Discussed' },
  { percentage: 20, percentageLabel: '20%', stageLabel: 'Details Shared' },
  { percentage: 30, percentageLabel: '30%', stageLabel: 'Meeting Planned' },
  { percentage: 40, percentageLabel: '40%', stageLabel: 'Site Visit Planned / Meeting Done' },
  { percentage: 60, percentageLabel: '60%', stageLabel: 'Site Visit Done' },
  { percentage: 100, percentageLabel: '100%', stageLabel: 'Deal Done' },
];

const STAGE_BADGE_CLASSES: Record<number, string> = {
  10: 'bg-blue-50 text-blue-800 border-blue-200',
  20: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  30: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  40: 'bg-violet-50 text-violet-800 border-violet-200',
  60: 'bg-purple-50 text-purple-800 border-purple-200',
  100: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

function formatCrmDateTime(iso?: string, timeZone: string = 'Asia/Kolkata'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

function resolveOpenLeadPath(
  viewerRole: 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES',
  enquiryId: string
): string {
  if (viewerRole === 'ADMIN') return `/admin/leads/${enquiryId}/workflow`;
  if (viewerRole === 'TEAM_LEADER') return `/team-leader/leads/${enquiryId}/workflow`;
  if (viewerRole === 'MANAGER') return `/manager/leads/${enquiryId}/workflow`;
  return `/sales/leads/${enquiryId}/workflow`;
}

export const LeadQualificationTable: React.FC<LeadQualificationTableProps> = ({
  matrix,
  overview = null,
  isLoadingOverview = false,
  viewerRole = 'SALES',
  isDemoMode = false,
  activeLeads = EMPTY_ACTIVE_LEADS,
}) => {
  const navigate = useNavigate();

  const [selectedStage, setSelectedStage] = useState<QualificationJourneyStageRow | null>(null);
  const [stageProspects, setStageProspects] = useState<QualifiedJourneyProspectItem[]>([]);
  const [inlinePage, setInlinePage] = useState<number>(1);
  const [inlineTotal, setInlineTotal] = useState<number>(0);
  const [inlineTotalPages, setInlineTotalPages] = useState<number>(1);
  const [isLoadingInline, setIsLoadingInline] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const activeLeadsRef = useRef<NewLeadItem[]>(activeLeads);
  activeLeadsRef.current = activeLeads;
  const selectedStageRef = useRef<QualificationJourneyStageRow | null>(selectedStage);
  selectedStageRef.current = selectedStage;
  const inlineSeqRef = useRef<number>(0);

  const stageRows: QualificationJourneyStageRow[] = useMemo(() => {
    if (!isDemoMode && overview?.stages && overview.stages.length > 0) {
      return overview.stages;
    }
    return CANONICAL_STAGE_ROWS.map((def, idx) => {
      const hotCount = overview
        ? overview.hotRow.values[idx] || 0
        : matrix.hotRow?.values?.[idx] || 0;
      const possibleCount = overview
        ? overview.possRow.values[idx] || 0
        : matrix.possRow?.values?.[idx] || 0;
      return {
        percentage: def.percentage,
        percentageLabel: def.percentageLabel,
        stageLabel: def.stageLabel,
        leadCount: hotCount + possibleCount,
        hotCount,
        possibleCount,
      };
    });
  }, [isDemoMode, overview, matrix.hotRow, matrix.possRow]);

  const totalStageLeads = useMemo(
    () => stageRows.reduce((sum, row) => sum + row.leadCount, 0),
    [stageRows]
  );

  const totalActive = overview?.totalActiveLeads ?? matrix.totalActiveLeads ?? activeLeads.length;
  const tz = overview?.businessTimezone || 'Asia/Kolkata';

  const loadFilteredStageLeads = useCallback(
    async (stageRow: QualificationJourneyStageRow, targetPage: number) => {
      const seq = ++inlineSeqRef.current;

      if (isDemoMode) {
        const demoProspects: QualifiedJourneyProspectItem[] = activeLeadsRef.current
          .slice(0, stageRow.leadCount)
          .map((lead) => ({
            enquiryId: lead.id,
            customerName: lead.name,
            mobile: lead.mobile || '',
            projectName: lead.projectName,
            currentStage: (lead.currentStage || 'FOLLOW_UP') as QualifiedJourneyProspectItem['currentStage'],
            currentStageLabel: getWorkflowStageMeta(lead.currentStage).label,
            assignedAgentName: lead.assignedTo?.name || 'Demo Sales Agent',
            currentInteractionOutcomeLabel: stageRow.stageLabel,
            journeyProgress: stageRow.percentage,
            journeyProgressLabel: stageRow.percentageLabel,
            journeyProgressStage: stageRow.stageLabel,
            priority: 'POSSIBLE',
            isBantQualified: false,
            lastActivity: lead.remark || stageRow.stageLabel,
          }));
        setStageProspects(demoProspects);
        setInlineTotal(demoProspects.length);
        setInlinePage(1);
        setInlineTotalPages(1);
        setIsLoadingInline(false);
        return;
      }

      setIsLoadingInline(true);
      setInlineError(null);
      try {
        const res = await enquiryService.getLeadQualificationOverview({
          journeyProgress: stageRow.percentage,
          page: targetPage,
          limit: 15,
        });
        if (seq !== inlineSeqRef.current) return;
        if (!res.success || !res.data) {
          setInlineError(res.message || 'Failed to load leads for this qualification stage.');
          return;
        }
        setStageProspects(res.data.prospects || []);
        setInlinePage(res.data.pagination.page);
        setInlineTotal(res.data.pagination.total);
        setInlineTotalPages(res.data.pagination.totalPages);
      } catch (err: unknown) {
        if (seq !== inlineSeqRef.current) return;
        setInlineError(err instanceof Error ? err.message : 'Unable to fetch stage leads.');
      } finally {
        if (seq === inlineSeqRef.current) {
          setIsLoadingInline(false);
        }
      }
    },
    [isDemoMode]
  );

  const selectedPercentage = selectedStage?.percentage ?? null;

  useEffect(() => {
    if (selectedPercentage !== null && selectedStageRef.current) {
      void loadFilteredStageLeads(selectedStageRef.current, 1);
    } else {
      inlineSeqRef.current += 1;
      setIsLoadingInline(false);
      setInlineError(null);
      setStageProspects([]);
    }
  }, [selectedPercentage, overview?.evaluatedAt, loadFilteredStageLeads]);

  const handleSelectStage = (row: QualificationJourneyStageRow) => {
    setInlinePage(1);
    setSelectedStage(row);
  };

  return (
    <Card className="mb-6 overflow-hidden" noPadding data-testid="lead-qualification-section">
      {/* Header */}
      <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-edge">
        <div>
          <div className="flex items-center agap-3 flex-wrap">
            <div className="p-1.5 bg-blue-50 text-brand-primary rounded-md shrink-0">
              <Grid3X3 className="h-4 w-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-content-primary">
              {matrix.title || 'Lead Qualification'}
            </h2>
            <span
              data-testid="qualification-stage-total-badge"
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-brand-primary border border-blue-200"
            >
              {totalStageLeads} Qualified Lead{totalStageLeads === 1 ? '' : 's'}
              {!isDemoMode && totalActive > 0 ? ` · ${totalActive} Active Pipeline` : ''}
            </span>
          </div>
          <p className="text-xs text-content-muted mt-1 pl-8">
            Direct stage-wise customer journey lead distribution. Click any stage percentage or count to view matching leads inline.
          </p>
        </div>

        {selectedStage && (
          <Button
            size="sm"
            variant="outline"
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => setSelectedStage(null)}
            data-testid="qual-back-to-matrix-btn"
          >
            Back to Lead Qualification
          </Button>
        )}
      </div>

      {/* Inline View Switch: Filtered Stage List OR Direct 6-Stage Qualification Table */}
      {selectedStage ? (
        <div data-testid="qualification-inline-stage-list">
          <div className="px-6 py-3 bg-slate-50/80 border-b border-edge flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  STAGE_BADGE_CLASSES[selectedStage.percentage] || 'bg-blue-50 text-blue-800 border-blue-200'
                }`}
              >
                {selectedStage.percentageLabel} – {selectedStage.stageLabel}
              </span>
              <span className="text-xs font-semibold text-content-muted">
                {inlineTotal} matching lead{inlineTotal === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {inlineError && (
            <div className="m-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {inlineError}
            </div>
          )}

          {isLoadingInline ? (
            <div className="py-10 text-center text-xs text-content-muted">
              Loading leads at {selectedStage.percentageLabel} – {selectedStage.stageLabel}...
            </div>
          ) : stageProspects.length === 0 ? (
            <div className="py-10 text-center text-xs text-content-muted flex flex-col items-center gap-2">
              <AlertCircle className="w-7 h-7 text-slate-300" />
              <span>
                No leads currently at {selectedStage.percentageLabel} – {selectedStage.stageLabel}.
              </span>
              <Button
                size="sm"
                variant="outline"
                icon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setSelectedStage(null)}
              >
                Back to Matrix
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-edge">
              {stageProspects.map((item) => {
                const journeyProgress = item.journeyProgress;
                const journeyStage = item.journeyProgressStage;
                const outcomeMeta = getFollowUpOutcomeMeta(item.currentInteractionOutcome);
                const stageMeta = getWorkflowStageMeta(item.currentStage);

                return (
                  <div
                    key={item.enquiryId}
                    data-testid={`qual-inline-lead-${item.enquiryId}`}
                    className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-surface-subtle/40 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-content-primary">
                          {item.customerName}
                        </span>
                        {item.mobile && (
                          <LeadMobileContactActions
                            displayMobile={item.mobile}
                            rawMobile={item.mobile}
                            normalizedMobile={item.normalizedMobile}
                            leadName={item.customerName}
                            triggerClassName="text-xs font-mono text-brand-primary font-semibold"
                          />
                        )}
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${stageMeta.cls}`}>
                          {stageMeta.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            outcomeMeta?.badgeCls || 'bg-blue-50 text-brand-primary border-blue-200'
                          }`}
                        >
                          {outcomeMeta && (
                            <span className={`w-1.5 h-1.5 rounded-full ${outcomeMeta.dotCls}`} />
                          )}
                          {item.currentInteractionOutcomeLabel}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Journey {journeyProgress}%{journeyStage ? ` · ${journeyStage}` : ''}
                        </span>
                        {item.isBantQualified && typeof item.calculatedScore === 'number' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {item.priority === 'HOT' ? 'Hot' : 'Possible'} · BANT {item.calculatedScore}/100
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-muted">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <LeadHierarchyDisplay
                            lead={item}
                            variant="inline"
                            unassignedText={item.assignedAgentName || 'Unassigned'}
                          />
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Building className="w-3.5 h-3.5 text-slate-400" />
                          Project: <strong className="text-content-secondary">{item.projectName || 'General'}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Last Activity:{' '}
                          <strong className="text-content-secondary">
                            {item.lastActivity || 'Updated'}
                            {item.lastActivityAt ? ` (${formatCrmDateTime(item.lastActivityAt, tz)})` : ''}
                          </strong>
                        </span>
                        {item.nextFollowUpDate && (
                          <span className="inline-flex items-center gap-1 text-brand-primary font-semibold">
                            <Calendar className="w-3.5 h-3.5" />
                            Next Follow-up: {item.nextFollowUpDate}
                            {item.nextFollowUpTime ? ` at ${item.nextFollowUpTime}` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {!isDemoMode && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<ArrowRight className="h-3.5 w-3.5" />}
                          onClick={() => navigate(resolveOpenLeadPath(viewerRole, item.enquiryId))}
                          data-testid={`qual-inline-open-lead-${item.enquiryId}`}
                        >
                          Open Lead
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!isDemoMode && inlineTotalPages > 1 && (
            <div className="px-6 py-3 border-t border-edge bg-slate-50/70 flex items-center justify-between text-xs">
              <span className="text-content-muted">
                Page <strong>{inlinePage}</strong> of <strong>{inlineTotalPages}</strong> ({inlineTotal} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isLoadingInline || inlinePage <= 1}
                  onClick={() => void loadFilteredStageLeads(selectedStage, inlinePage - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isLoadingInline || inlinePage >= inlineTotalPages}
                  onClick={() => void loadFilteredStageLeads(selectedStage, inlinePage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs sm:text-sm" data-testid="qualification-matrix-table">
            <thead>
              <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                <th scope="col" className="py-3.5 pl-6 pr-3">
                  Qualification Stage
                </th>
                <th scope="col" className="py-3.5 pl-3 pr-6 text-right min-w-[140px]">
                  Lead Count
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge-subtle">
              {stageRows.map((row) => {
                const badgeCls =
                  STAGE_BADGE_CLASSES[row.percentage] || 'bg-blue-50 text-blue-800 border-blue-200';
                return (
                  <tr
                    key={row.percentage}
                    data-testid={`qual-stage-row-${row.percentage}`}
                    className="hover:bg-surface-table-hover transition-colors duration-100"
                  >
                    <td className="py-3.5 pl-6 pr-3">
                      <button
                        type="button"
                        onClick={() => handleSelectStage(row)}
                        data-testid={`qual-stage-label-btn-${row.percentage}`}
                        className="inline-flex items-center gap-2.5 text-left group cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-primary rounded-md px-1 py-0.5 -ml-1"
                      >
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${badgeCls}`}
                        >
                          {row.percentageLabel}
                        </span>
                        <span className="font-semibold text-content-primary group-hover:text-brand-primary transition-colors">
                           {row.stageLabel}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => handleSelectStage(row)}
                        disabled={isLoadingOverview && !overview}
                        data-testid={`qual-stage-btn-${row.percentage}`}
                        title={`View leads at ${row.percentageLabel} – ${row.stageLabel}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                          row.leadCount > 0
                            ? 'bg-blue-50 text-brand-primary border-blue-200 hover:bg-brand-primary hover:text-white'
                            : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 hover:text-content-primary'
                        }`}
                      >
                        <span>{row.leadCount}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-75 shrink-0" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

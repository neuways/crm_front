import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enquiryService } from '../../../services/enquiry.service.js';
import { LeadQualificationOverviewData } from '../../../types/enquiry.types.js';
import { LeadQualificationMatrix } from '../types/dashboard.types.js';

export interface UseLeadQualificationOverviewOptions {
  enabled?: boolean;
  isDemoMode?: boolean;
  pageSize?: number;
}

const DEFAULT_MATRIX: LeadQualificationMatrix = {
  title: 'Lead Qualification',
  subtitle: 'Customer journey milestone distribution from follow-up workflow (10%–100%) and buyer readiness',
  percentages: ['10%', '20%', '30%', '40%', '60%', '100%'] as unknown as LeadQualificationMatrix['percentages'],
  hotRow: { values: [0, 0, 0, 0, 0, 0] },
  possRow: { values: [0, 0, 0, 0, 0, 0] },
  isPopulated: false,
  totalActiveLeads: 0,
  scoredLeadsCount: 0,
  unscoredLeadsCount: 0,
  hotCount: 0,
  possCount: 0,
  scoredPercentage: 0,
  leads: [],
};

export function useLeadQualificationOverview(options?: UseLeadQualificationOverviewOptions) {
  const enabled = options?.enabled ?? true;
  const isDemoMode = options?.isDemoMode ?? false;
  const pageSize = options?.pageSize ?? 20;

  const [overview, setOverview] = useState<LeadQualificationOverviewData | null>(null);
  const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(enabled && !isDemoMode);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef<number>(0);

  const fetchOverview = useCallback(
    async (targetPage: number = page) => {
      if (!enabled || isDemoMode) {
        setIsLoading(false);
        return;
      }
      const seq = ++seqRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const res = await enquiryService.getLeadQualificationOverview({
          page: targetPage,
          limit: pageSize,
        });
        if (seq !== seqRef.current) return;
        if (res.success && res.data) {
          setOverview(res.data);
          setPage(res.data.pagination.page);
        } else {
          setError(res.message || 'Failed to load Lead Qualification distribution.');
        }
      } catch (err: unknown) {
        if (seq !== seqRef.current) return;
        setError(err instanceof Error ? err.message : 'Unable to load Lead Qualification distribution.');
      } finally {
        if (seq === seqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [enabled, isDemoMode, page, pageSize]
  );

  useEffect(() => {
    void fetchOverview(page);
  }, [fetchOverview, page]);

  useEffect(() => {
    if (!enabled || isDemoMode || typeof window === 'undefined') return;
    const handleSync = () => {
      void fetchOverview(page);
    };
    window.addEventListener('nueways:reconnected', handleSync);
    window.addEventListener('nueways:followup-updated', handleSync);
    return () => {
      window.removeEventListener('nueways:reconnected', handleSync);
      window.removeEventListener('nueways:followup-updated', handleSync);
    };
  }, [enabled, isDemoMode, fetchOverview, page]);

  const matrix = useMemo<LeadQualificationMatrix>(() => {
    if (!overview) return DEFAULT_MATRIX;
    return {
      title: 'Lead Qualification',
      subtitle: 'Customer journey milestone distribution from follow-up workflow (10%–100%) and buyer readiness',
      percentages: overview.percentages as unknown as LeadQualificationMatrix['percentages'],
      hotRow: overview.hotRow,
      possRow: overview.possRow,
      isPopulated: overview.isPopulated,
      totalActiveLeads: overview.totalActiveLeads,
      scoredLeadsCount: overview.progressedLeadsCount,
      unscoredLeadsCount: Math.max(0, overview.totalActiveLeads - overview.progressedLeadsCount),
      hotCount: overview.hotCount,
      possCount: overview.possCount,
      scoredPercentage:
        overview.totalActiveLeads > 0
          ? Math.round((overview.progressedLeadsCount / overview.totalActiveLeads) * 100)
          : 0,
      leads: overview.prospects.map((p) => ({
        id: p.enquiryId,
        name: p.customerName,
        currentStage: p.currentStage,
        priority: p.priority,
        readinessScore: p.journeyProgress,
        scoreLabel: p.scoreLabel || p.journeyProgressLabel,
        calculatedScore: p.calculatedScore ?? p.journeyProgress,
        budgetStatus: p.budgetStatus,
        timeline: p.timeline,
        decisionMaker: p.decisionMaker,
        needClarity: p.needClarity,
        notes: p.qualificationNotes,
        journeyProgress: p.journeyProgress,
        journeyProgressStage: p.journeyProgressStage,
      })),
    };
  }, [overview]);

  return {
    overview,
    matrix,
    page,
    setPage,
    isLoading,
    error,
    refresh: () => fetchOverview(page),
  };
}

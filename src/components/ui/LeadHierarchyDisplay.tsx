import React from 'react';
import { LeadHierarchySegment, resolveLeadHierarchyDisplay } from '../../utils/leadHierarchy.js';

export interface LeadHierarchyDisplayProps {
  lead: unknown;
  variant?: 'badges' | 'inline' | 'stacked';
  hideSupervisors?: boolean;
  highlightOwner?: boolean;
  ownerSuffix?: string;
  unassignedText?: string;
  className?: string;
}

const SEGMENT_BADGE_CLASS: Record<LeadHierarchySegment['key'], string> = {
  SALES: 'bg-blue-50 text-brand-primary border-blue-100',
  TEAM_LEADER: 'bg-amber-50 text-amber-800 border-amber-200',
  MANAGER: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  ADMIN: 'bg-slate-100 text-slate-700 border-slate-200',
};

/**
 * Shared role-aware display of a lead's ownership & reporting hierarchy:
 * Sales Agent -> Reporting Team Leader -> Reporting Manager.
 */
export const LeadHierarchyDisplay: React.FC<LeadHierarchyDisplayProps> = ({
  lead,
  variant = 'badges',
  hideSupervisors = false,
  ownerSuffix = '',
  unassignedText = 'Unassigned',
  className = '',
}) => {
  const resolved = resolveLeadHierarchyDisplay(lead);

  if (!resolved.isAssigned || resolved.segments.length === 0) {
    return (
      <span className={`inline-flex items-center text-[11px] font-medium text-content-muted italic ${className}`}>
        {unassignedText}
      </span>
    );
  }

  const visibleSegments = hideSupervisors
    ? resolved.primarySegment
      ? [resolved.primarySegment]
      : []
    : resolved.segments;

  if (variant === 'inline') {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-content-muted ${className}`}
        title={resolved.formattedTitle}
      >
        {visibleSegments.map((seg, idx) => (
          <span key={`${seg.key}-${seg.name}`} className="inline-flex items-center gap-1">
            {idx > 0 && <span className="text-slate-300">•</span>}
            <span>{seg.shortLabel}:</span>
            <strong className="text-content-primary font-semibold">
              {seg.name}
              {idx === 0 && ownerSuffix ? ownerSuffix : ''}
            </strong>
          </span>
        ))}
      </span>
    );
  }

  if (variant === 'stacked') {
    const primary = visibleSegments[0];
    const supervisors = visibleSegments.slice(1);
    return (
      <div className={`flex flex-col items-start gap-1 ${className}`} title={resolved.formattedTitle}>
        {primary && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${SEGMENT_BADGE_CLASS[primary.key]}`}
          >
            {primary.shortLabel}: {primary.name}
            {ownerSuffix}
          </span>
        )}
        {supervisors.map((sup) => (
          <span
            key={`${sup.key}-${sup.name}`}
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${SEGMENT_BADGE_CLASS[sup.key]}`}
          >
            {sup.shortLabel}: {sup.name}
          </span>
        ))}
      </div>
    );
  }

  return (
    <span
      className={`flex flex-wrap items-center gap-1.5 min-w-0 max-w-full text-[10px] font-semibold ${className}`}
      title={resolved.formattedTitle}
    >
      {visibleSegments.map((seg, idx) => (
        <span
          key={`${seg.key}-${seg.name}`}
          className={`inline-flex items-center px-1.5 py-0.5 rounded border max-w-full break-words ${SEGMENT_BADGE_CLASS[seg.key]}`}
          title={`${seg.fullLabel}: ${seg.name}`}
        >
          {seg.shortLabel}: {seg.name}
          {idx === 0 && ownerSuffix ? ownerSuffix : ''}
        </span>
      ))}
    </span>
  );
};

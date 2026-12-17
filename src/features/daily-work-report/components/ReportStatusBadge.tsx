import React from 'react';
import { StatusBadge } from '../../../components/ui/StatusBadge.js';
import type { DailyWorkReportStatus } from '../../../types/daily-work-report.types.js';
import { getStatusBadgeProps } from '../utils/reportFormatters.js';

export interface ReportStatusBadgeProps {
  status: DailyWorkReportStatus;
  className?: string;
}

export const ReportStatusBadge: React.FC<ReportStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  const props = getStatusBadgeProps(status);
  return (
    <StatusBadge
      label={props.label}
      variant={props.variant}
      showDot
      className={className}
    />
  );
};

import { NewLeadItem } from '../features/sales-dashboard/types/dashboard.types.js';
import { getFollowUpOutcomeMeta, getWorkflowStageMeta } from './followUpOutcome.js';
import { resolveLeadHierarchyDisplay } from './leadHierarchy.js';

/** Escapes a single CSV value and guards against spreadsheet formula injection. */
export const escapeCsvCell = (rawValue: unknown): string => {
  const str = rawValue === undefined || rawValue === null ? '' : String(rawValue);
  const trimmedLeading = str.trimStart();
  const safe =
    trimmedLeading.length > 0 && /^[=+\-@\t\r]/.test(trimmedLeading) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

/** Formats and triggers browser download of a UTF-8 CSV report for lead rows. */
export const downloadNewLeadsCsv = (
  rows: NewLeadItem[],
  filenamePrefix: string,
  filterLabel?: string
): void => {
  const headers = [
    'Sr. No.',
    'Lead Name',
    'Mobile',
    'Project',
    'Assigned Agent',
    'Assigned Role',
    'Team Leader',
    'Reporting Manager',
    'Current Stage',
    'Status',
    'Follow-up Outcome',
    'Next Follow-up',
    'Remark',
    'Latest Remark',
    'Created At',
  ];

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((lead, idx) => {
      const stageLabel =
        getWorkflowStageMeta(lead.currentStage)?.label || lead.currentStage || '';
      const outcomeLabel = lead.lastFollowUpOutcome
        ? getFollowUpOutcomeMeta(lead.lastFollowUpOutcome)?.label || lead.lastFollowUpOutcome
        : '';
      const nextFollowUpLabel = lead.nextFollowUpDate
        ? `${new Date(lead.nextFollowUpDate).toLocaleDateString()}${
            lead.nextFollowUpTime ? ` ${lead.nextFollowUpTime}` : ''
          }`
        : '';
      const createdAtLabel = lead.createdAt
        ? new Date(lead.createdAt).toLocaleString()
        : '';
      const hierarchy = resolveLeadHierarchyDisplay(lead);

      return [
        idx + 1,
        lead.name || '',
        lead.mobile || '',
        lead.projectName || '',
        lead.assignedTo?.name || '',
        hierarchy.assignedUserRole || lead.assignedTo?.role || '',
        hierarchy.teamLeaderName || '',
        hierarchy.managerName || '',
        stageLabel,
        lead.status || 'ACTIVE',
        outcomeLabel,
        nextFollowUpLabel,
        lead.enquiryRemark || '',
        lead.remark || '',
        createdAtLabel,
      ]
        .map(escapeCsvCell)
        .join(',');
    }),
  ];

  const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const cleanedSlug = filterLabel
    ? filterLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    : '';
  const slugSuffix = cleanedSlug ? `-${cleanedSlug}` : '';
  link.href = url;
  link.download = `${filenamePrefix}${slugSuffix}-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

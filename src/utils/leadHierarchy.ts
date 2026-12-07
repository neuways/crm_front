export interface LeadHierarchyNode {
  id: string;
  name: string;
  role: string;
}

export interface LeadReportingHierarchy {
  assignedUserRole?: string | null;
  salesAgent: LeadHierarchyNode | null;
  teamLeader: LeadHierarchyNode | null;
  manager: LeadHierarchyNode | null;
}

export interface LeadHierarchySegment {
  key: 'SALES' | 'TEAM_LEADER' | 'MANAGER' | 'ADMIN';
  shortLabel: string;
  fullLabel: string;
  name: string;
}

export interface ResolvedLeadHierarchyDisplay {
  isAssigned: boolean;
  assignedUserName: string | null;
  assignedUserRole: string | null;
  salesAgentName: string | null;
  teamLeaderName: string | null;
  managerName: string | null;
  primaryOwnerLabel: string | null;
  primaryOwnerName: string | null;
  primarySegment: LeadHierarchySegment | null;
  supervisorSegments: LeadHierarchySegment[];
  segments: LeadHierarchySegment[];
  formattedTitle: string;
}

const cleanStr = (val: unknown): string | null => {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unassigned') return null;
  return trimmed;
};

const cleanRole = (val: unknown): string | null => {
  if (typeof val !== 'string') return null;
  const upper = val.trim().toUpperCase();
  return upper || null;
};

/**
 * Resolves the accurate 3-level CRM reporting hierarchy (Sales Agent -> Team Leader -> Manager)
 * for any lead, follow-up item, qualification prospect, workload item, duplicate record, or completed deal.
 * Guarantees a Team Leader is never mislabeled as a Manager and never invents a Sales Agent
 * when a lead is directly owned by a Team Leader or Manager.
 */
export const resolveLeadHierarchyDisplay = (input: any): ResolvedLeadHierarchyDisplay => {
  if (!input || typeof input !== 'object') {
    return {
      isAssigned: false,
      assignedUserName: null,
      assignedUserRole: null,
      salesAgentName: null,
      teamLeaderName: null,
      managerName: null,
      primaryOwnerLabel: null,
      primaryOwnerName: null,
      primarySegment: null,
      supervisorSegments: [],
      segments: [],
      formattedTitle: '',
    };
  }

  const rawAssignedObj =
    input.assignedTo && typeof input.assignedTo === 'object' ? input.assignedTo : null;

  const hierarchySource: LeadReportingHierarchy | undefined =
    input.reportingHierarchy || input.previousReportingHierarchy;

  let assignedUserName = cleanStr(
    rawAssignedObj?.name ??
      input.assignedAgentName ??
      input.assignedToName ??
      input.previousAssignedAgent
  );
  let assignedUserRole = cleanRole(
    hierarchySource?.assignedUserRole ??
      rawAssignedObj?.role ??
      input.assignedAgentRole
  );

  let salesAgentName: string | null = null;
  let teamLeaderName: string | null = null;
  let managerName: string | null = null;

  if (
    hierarchySource &&
    typeof hierarchySource === 'object' &&
    ('salesAgent' in hierarchySource ||
      'teamLeader' in hierarchySource ||
      'manager' in hierarchySource)
  ) {
    salesAgentName = cleanStr(hierarchySource.salesAgent?.name);
    teamLeaderName = cleanStr(hierarchySource.teamLeader?.name);
    managerName = cleanStr(hierarchySource.manager?.name);
    if (!assignedUserRole) {
      assignedUserRole = salesAgentName
        ? 'SALES'
        : teamLeaderName
        ? 'TEAM_LEADER'
        : managerName
        ? 'MANAGER'
        : null;
    }
    if (!assignedUserName) {
      assignedUserName = salesAgentName || teamLeaderName || managerName;
    }
  } else {
    const sup1 =
      rawAssignedObj?.managerId && typeof rawAssignedObj.managerId === 'object'
        ? rawAssignedObj.managerId
        : null;
    const sup1Name = cleanStr(sup1?.name);
    const sup1Role = cleanRole(sup1?.role);

    const sup2 =
      sup1?.managerId && typeof sup1.managerId === 'object' ? sup1.managerId : null;
    const sup2Name = cleanStr(sup2?.name);
    const sup2Role = cleanRole(sup2?.role);

    const explicitTL = cleanStr(
      rawAssignedObj?.teamLeaderName ?? input.teamLeaderName ?? input.previousTeamLeader
    );
    const explicitMgr = cleanStr(
      rawAssignedObj?.reportingManagerName ?? input.reportingManagerName
    );
    const legacyMgrRole = cleanRole(
      rawAssignedObj?.managerRole ?? rawAssignedObj?.directSupervisorRole
    );
    const legacyMgrName = cleanStr(rawAssignedObj?.managerName);
    const directSupName = cleanStr(rawAssignedObj?.directSupervisorName);

    const effectiveRole = assignedUserRole || (assignedUserName ? 'SALES' : null);
    assignedUserRole = effectiveRole;

    if (effectiveRole === 'TEAM_LEADER') {
      teamLeaderName = assignedUserName || explicitTL;
      managerName =
        explicitMgr ||
        (sup1Role === 'MANAGER'
          ? sup1Name
          : legacyMgrRole !== 'TEAM_LEADER' && legacyMgrName !== teamLeaderName
          ? legacyMgrName || cleanStr(input.previousManager)
          : cleanStr(input.previousManager) !== teamLeaderName
          ? cleanStr(input.previousManager)
          : null);
    } else if (effectiveRole === 'MANAGER') {
      managerName = assignedUserName || explicitMgr || cleanStr(input.previousManager);
    } else if (effectiveRole === 'SALES') {
      salesAgentName = assignedUserName;
      teamLeaderName =
        explicitTL ||
        (sup1Role === 'TEAM_LEADER'
          ? sup1Name
          : legacyMgrRole === 'TEAM_LEADER'
          ? legacyMgrName || directSupName
          : null);
      managerName =
        explicitMgr ||
        (sup2Role === 'MANAGER'
          ? sup2Name
          : sup1Role === 'MANAGER'
          ? sup1Name
          : legacyMgrRole !== 'TEAM_LEADER' &&
            legacyMgrName &&
            legacyMgrName !== teamLeaderName
          ? legacyMgrName
          : !teamLeaderName && !sup1Role && sup1Name
          ? sup1Name
          : cleanStr(input.previousManager) &&
            cleanStr(input.previousManager) !== teamLeaderName
          ? cleanStr(input.previousManager)
          : null);
    }
  }

  const segments: LeadHierarchySegment[] = [];
  if (salesAgentName) {
    segments.push({
      key: 'SALES',
      shortLabel: 'Sales',
      fullLabel: 'Assigned Sales Agent',
      name: salesAgentName,
    });
  }
  if (teamLeaderName) {
    segments.push({
      key: 'TEAM_LEADER',
      shortLabel: 'TL',
      fullLabel:
        assignedUserRole === 'TEAM_LEADER' ? 'Assigned Team Leader' : 'Team Leader',
      name: teamLeaderName,
    });
  }
  if (managerName) {
    segments.push({
      key: 'MANAGER',
      shortLabel: 'Manager',
      fullLabel:
        assignedUserRole === 'MANAGER' ? 'Assigned Manager' : 'Reporting Manager',
      name: managerName,
    });
  }
  if (segments.length === 0 && assignedUserRole === 'ADMIN' && assignedUserName) {
    segments.push({
      key: 'ADMIN',
      shortLabel: 'Admin',
      fullLabel: 'Assigned Admin',
      name: assignedUserName,
    });
  } else if (segments.length === 0 && assignedUserName) {
    segments.push({
      key: 'SALES',
      shortLabel: 'Assigned',
      fullLabel: 'Assigned Employee',
      name: assignedUserName,
    });
  }

  const primarySegment = segments[0] || null;
  const supervisorSegments = segments.slice(1);
  const formattedTitle = segments.map((s) => `${s.fullLabel}: ${s.name}`).join(' • ');

  return {
    isAssigned: segments.length > 0,
    assignedUserName,
    assignedUserRole,
    salesAgentName,
    teamLeaderName,
    managerName,
    primaryOwnerLabel: primarySegment?.fullLabel || null,
    primaryOwnerName: primarySegment?.name || null,
    primarySegment,
    supervisorSegments,
    segments,
    formattedTitle,
  };
};

export const ASSIGNMENT_LOCKED_MESSAGE =
  'This lead is already assigned and cannot be reassigned.';

interface AssignmentUserLike {
  id?: string | null;
  role?: string | null;
}

interface AssignmentLeadLike {
  assignedTo?:
    | string
    | {
        id?: string;
        _id?: string;
        role?: string;
      }
    | null;
  isAssignmentLocked?: boolean;
  assignedBy?:
    | string
    | {
        id?: string;
        _id?: string;
      }
    | null;
  createdById?:
    | string
    | {
        id?: string;
        _id?: string;
      }
    | null;
  createdBy?:
    | string
    | {
        id?: string;
        _id?: string;
      }
    | null;
}

export const extractLeadIdValue = (raw: unknown): string => {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'object') {
    const obj = raw as { id?: unknown; _id?: unknown };
    const candidate = obj.id ?? obj._id;
    if (typeof candidate === 'string') return candidate.trim();
    if (candidate && typeof (candidate as { toString?: () => string }).toString === 'function') {
      const str = (candidate as { toString: () => string }).toString().trim();
      return str === '[object Object]' ? '' : str;
    }
  }
  return '';
};

/**
 * Returns true when a Manager or Team Leader must be blocked from (re)assigning a lead
 * because it has already received a locked employee assignment.
 * Admin retains full override permissions.
 */
export const isLeadAssignmentLockedForSupervisor = (
  lead: AssignmentLeadLike | null | undefined,
  currentUser?: AssignmentUserLike | null
): boolean => {
  if (!lead || !currentUser) return false;
  const role = currentUser.role;
  if (role !== 'MANAGER' && role !== 'TEAM_LEADER') {
    return false;
  }

  if (lead.isAssignmentLocked === true) {
    return true;
  }

  if (extractLeadIdValue(lead.assignedBy)) {
    return true;
  }

  const ownerId = extractLeadIdValue(lead.assignedTo);
  if (!ownerId) {
    return false;
  }

  const currentUserId = (currentUser.id || '').toString().trim();
  if (!currentUserId || ownerId !== currentUserId) {
    return true;
  }

  const creatorId =
    extractLeadIdValue(lead.createdById) || extractLeadIdValue(lead.createdBy);
  if (creatorId && creatorId !== currentUserId) {
    return true;
  }

  return false;
};

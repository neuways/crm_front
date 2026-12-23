import { enquiryService } from '../services/enquiry.service.js';
import { NewLeadItem } from '../features/sales-dashboard/types/dashboard.types.js';
import { IEnquiry } from '../types/enquiry.types.js';

/**
 * Resolves the full IEnquiry record needed by AssignLeadModal from an already-fetched row cache
 * or via getEnquiryById, falling back safely to the summary row fields if unavailable.
 */
export async function resolveEnquiryForAssignment(
  lead: NewLeadItem,
  cachedMap?: Map<string, IEnquiry>
): Promise<IEnquiry> {
  const cached = cachedMap?.get(lead.id);
  if (cached) {
    return cached;
  }

  try {
    const res = await enquiryService.getEnquiryById(lead.id);
    if (res.success && res.data?.enquiry) {
      cachedMap?.set(lead.id, res.data.enquiry);
      return res.data.enquiry;
    }
  } catch {
    // Fall back safely to summary fields below
  }

  return {
    id: lead.id,
    _id: lead.id,
    name: lead.name,
    mobile: lead.mobile,
    normalizedMobile: lead.mobile,
    projectName: lead.projectName,
    status: lead.status || 'ACTIVE',
    isActive: true,
    currentStage: lead.currentStage as IEnquiry['currentStage'],
    assignedTo: lead.assignedTo
      ? {
          id: lead.assignedTo.id,
          name: lead.assignedTo.name,
          email: '',
          role: 'SALES',
        }
      : undefined,
    createdAt: lead.createdAt || new Date().toISOString(),
    updatedAt: lead.updatedAt || new Date().toISOString(),
  };
}

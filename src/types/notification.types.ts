export type NotificationType =
  | 'NEW_LEAD_ASSIGNED'
  | 'LEAD_ASSIGNED'
  | 'LEAD_REASSIGNED'
  | 'NEW_ACTIVITY'
  | 'NEW_FOLLOW_UP'
  | 'MEETING_SCHEDULED'
  | 'MEETING_CANCELLED'
  | 'SITE_VISIT_SCHEDULED'
  | 'SITE_VISIT_CANCELLED'
  | 'WORKFLOW_UPDATE'
  | 'SYSTEM_ALERT'
  | 'RETURNING_CUSTOMER_RE_ENQUIRY'
  | 'DUPLICATE_ENQUIRY'
  | 'FOLLOW_UP_REMINDER'
  | 'FOLLOW_UP_DUE'
  | 'FOLLOW_UP_OVERDUE'
  | 'CALLBACK_REMINDER'
  | 'MEETING_DUE'
  | 'TASK_ASSIGNED'
  | 'TASK_DEADLINE_APPROACHING'
  | 'TASK_OVERDUE'
  | 'TASK_COMPLETED'
  | 'SITE_VISIT_REQUESTED'
  | 'SITE_VISIT_APPROVAL_REQUIRED'
  | 'SITE_VISIT_CONFIRMED'
  | 'SITE_VISIT_DUE'
  | 'SITE_VISIT_COMPLETED'
  | 'PERSONAL_REMINDER'
  | 'PERSONAL_REMINDER_DUE'
  | 'DEAL_COMPLETED'
  | 'DEAL_LOST'
  | 'LEAD_REJECTED'
  | 'SLA_BREACH'
  | 'MANAGER_ESCALATION'
  | 'WORK_REPORT_SUBMITTED'
  | 'DAILY_WORK_REPORT_REMINDER'
  | 'TEST_NOTIFICATION';

export type NotificationDeliveryStage =
  | 'CREATED'
  | 'SCHEDULED'
  | 'PROCESSING'
  | 'FCM_ACCEPTED'
  | 'DEVICE_RECEIVED'
  | 'DISPLAY_REQUESTED'
  | 'READ'
  | 'SKIPPED'
  | 'RETRY_PENDING'
  | 'FAILED'
  | 'CANCELLED';

export type DevicePlatform = 'web' | 'android' | 'ios';
export type NotificationPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type NotificationEntityType =
  | 'ENQUIRY'
  | 'FOLLOW_UP_TASK'
  | 'PERSONAL_REMINDER'
  | 'BULK_IMPORT'
  | 'DAILY_WORK_REPORT'
  | 'USER'
  | 'SYSTEM';

export interface LeadNotificationMetadata {
  leadId: string;
  customerName: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  projectName?: string;
  propertyType?: string;
  configuration?: string;
  preferredLocation?: string;
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetRange?: string;
  requirement?: string;
  description?: string;
  remarks?: string;
  enquirySource?: string;
  preferredContactMethod?: string;
  preferredContactTiming?: string;
  enquiryDate?: string;
  status?: string;
  currentStage?: string;
  assignedBy?: string;
  assignedByRole?: string;
  assignedToName?: string;
  assignedToId?: string;
  assignmentDate?: string;
  assignmentType?: 'INITIAL_ASSIGNMENT' | 'REASSIGNMENT' | 'ROUND_ROBIN';
  previousAssigneeName?: string;
  leadOwner?: string;
  [key: string]: any;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  recipient: string;
  sender?: string | null;
  senderName: string;
  type: NotificationType;
  title: string;
  message: string;
  body?: string;
  relatedEnquiryId?: string | null;
  relatedCustomerName?: string | null;
  relatedStage?: string | null;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  priority?: NotificationPriority;
  deliveryStage?: NotificationDeliveryStage;
  link?: string | null;
  isRead: boolean;
  readAt?: string | null;
  metadata?: LeadNotificationMetadata | Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface GetNotificationsResponse {
  success: boolean;
  data: {
    notifications: NotificationItem[];
    unreadCount: number;
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      hasMore: boolean;
    };
  };
}

export interface UnreadCountResponse {
  success: boolean;
  data: {
    unreadCount: number;
  };
}

export interface MarkReadResponse {
  success: boolean;
  data: {
    notification: NotificationItem;
  };
}

export interface MarkAllReadResponse {
  success: boolean;
  data: {
    markedCount: number;
  };
}

export interface RegisterDeviceInput {
  token: string;
  platform: DevicePlatform;
  deviceId?: string;
  deviceName?: string;
  browser?: string;
  origin?: string;
}

export interface NotificationDeviceSummary {
  id: string;
  platform: DevicePlatform;
  deviceId: string | null;
  deviceName: string | null;
  browser: string | null;
  origin?: string | null;
  environment?: 'production' | 'development' | 'unknown';
  isActive: boolean;
  lastSeenAt: string;
  lastSuccessfulDeliveryAt?: string | null;
}

export interface RegisterDeviceResponseData {
  device?: NotificationDeviceSummary;
}

export interface NotificationPreferenceData {
  pushEnabled: boolean;
  leadAssigned: boolean;
  leadReassigned: boolean;
  followUpReminder: boolean;
  dueTimeReminder: boolean;
  callbackReminder: boolean;
  taskReminder: boolean;
  taskOverdue: boolean;
  siteVisit: boolean;
  personalReminder: boolean;
  dealUpdates: boolean;
  slaEscalation: boolean;
  defaultReminderOffsetMinutes: number;
  updatedAt?: string;
}

export type UpdateNotificationPreferenceInput = Partial<
  Omit<NotificationPreferenceData, 'updatedAt'>
>;

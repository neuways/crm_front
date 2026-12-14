import { api } from './api.js';

export type PersonalReminderType =
  | 'GENERAL'
  | 'CALLBACK'
  | 'MEETING'
  | 'SITE_VISIT'
  | 'FOLLOW_UP';

export type PersonalReminderRepeat = 'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type PersonalReminderPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type PersonalReminderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'MISSED';

export interface PersonalReminderItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  reminderDate: string;
  reminderTime: string;
  reminderAt: string;
  relatedEnquiryId?: string | null;
  relatedCustomerName?: string | null;
  reminderType: PersonalReminderType;
  notifyBeforeMinutes: number;
  repeatFrequency: PersonalReminderRepeat;
  priority: PersonalReminderPriority;
  status: PersonalReminderStatus;
  scheduleVersion: number;
  completedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePersonalReminderInput {
  title: string;
  description?: string;
  reminderDate: string;
  reminderTime: string;
  relatedEnquiryId?: string | null;
  reminderType?: PersonalReminderType;
  notifyBeforeMinutes?: number;
  repeatFrequency?: PersonalReminderRepeat;
  priority?: PersonalReminderPriority;
}

export type UpdatePersonalReminderInput = Partial<CreatePersonalReminderInput>;

class PersonalReminderClientService {
  async listReminders(params?: {
    status?: PersonalReminderStatus | 'ALL';
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    reminders: PersonalReminderItem[];
    pendingCount: number;
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      hasMore: boolean;
    };
  }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    qs.set('page', String(params?.page || 1));
    qs.set('limit', String(params?.limit || 20));

    const res = await api.get<{
      reminders?: PersonalReminderItem[];
      pendingCount?: number;
      pagination?: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        hasMore: boolean;
      };
    }>(`/reminders?${qs.toString()}`);

    const payload = (res.data as any)?.data ?? res.data;
    return {
      reminders: Array.isArray(payload?.reminders) ? payload.reminders : [],
      pendingCount: typeof payload?.pendingCount === 'number' ? payload.pendingCount : 0,
      pagination: payload?.pagination || {
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 1,
        hasMore: false
      }
    };
  }

  async createReminder(
    input: CreatePersonalReminderInput
  ): Promise<{ success: boolean; message: string; reminder?: PersonalReminderItem }> {
    const res = await api.post<{ reminder?: PersonalReminderItem }, CreatePersonalReminderInput>(
      '/reminders',
      input
    );
    const payload = (res.data as any)?.data ?? res.data;
    return {
      success: Boolean(res.success),
      message: res.message || 'Personal reminder saved.',
      reminder: payload?.reminder
    };
  }

  async updateReminder(
    id: string,
    input: UpdatePersonalReminderInput
  ): Promise<{ success: boolean; message: string; reminder?: PersonalReminderItem }> {
    const res = await api.patch<{ reminder?: PersonalReminderItem }, UpdatePersonalReminderInput>(
      `/reminders/${id}`,
      input
    );
    const payload = (res.data as any)?.data ?? res.data;
    return {
      success: Boolean(res.success),
      message: res.message || 'Reminder updated.',
      reminder: payload?.reminder
    };
  }

  async completeReminder(id: string): Promise<boolean> {
    const res = await api.patch<{ reminder?: PersonalReminderItem }>(
      `/reminders/${id}/complete`,
      {}
    );
    return Boolean(res.success);
  }

  async cancelReminder(id: string): Promise<boolean> {
    const res = await api.patch<{ reminder?: PersonalReminderItem }>(
      `/reminders/${id}/cancel`,
      {}
    );
    return Boolean(res.success);
  }

  async deleteReminder(id: string): Promise<boolean> {
    const res = await api.delete<{ success?: boolean }>(`/reminders/${id}`);
    return Boolean(res.success);
  }
}

export const personalReminderService = new PersonalReminderClientService();

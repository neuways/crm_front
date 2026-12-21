import React, { useCallback, useEffect, useState } from 'react';
import {
  AlarmClock,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  XCircle
} from 'lucide-react';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import { api } from '../../services/api.js';
import {
  CreatePersonalReminderInput,
  PersonalReminderItem,
  PersonalReminderPriority,
  PersonalReminderRepeat,
  personalReminderService,
  PersonalReminderStatus,
  PersonalReminderType
} from '../../services/personal-reminder.service.js';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';

interface SimpleLeadOption {
  _id: string;
  name: string;
  projectName?: string;
}

const NOTIFY_BEFORE_OPTIONS = [
  { value: 0, label: 'At scheduled time' },
  { value: 5, label: '5 minutes before (Default)' },
  { value: 10, label: '10 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' }
];

const getTodayIstDateKey = (): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const formatIstTimestamp = (iso: string): string => {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

const getLeadBaseRoute = (role?: string): string => {
  switch (role) {
    case 'ADMIN':
      return '/admin/leads';
    case 'MANAGER':
      return '/manager/leads';
    case 'TEAM_LEADER':
      return '/team-leader/leads';
    default:
      return '/sales/leads';
  }
};

const PRIORITY_STYLES: Record<PersonalReminderPriority, string> = {
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  NORMAL: 'bg-blue-50 text-blue-700 border-blue-200',
  HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
  URGENT: 'bg-red-50 text-red-700 border-red-200'
};

const STATUS_STYLES: Record<PersonalReminderStatus, string> = {
  PENDING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  MISSED: 'bg-rose-50 text-rose-700 border-rose-200'
};

export const PersonalRemindersPage: React.FC = () => {
  const { user } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const restored = getViewState<{
    statusFilter?: PersonalReminderStatus | 'ALL';
    search?: string;
    page?: number;
  }>('personal-reminders');
  const [reminders, setReminders] = useState<PersonalReminderItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<PersonalReminderStatus | 'ALL'>(
    () => restored?.statusFilter || 'PENDING'
  );
  const [search, setSearch] = useState(() => restored?.search || '');
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(() => Math.max(1, Number(restored?.page) || 1));
  const [totalPages, setTotalPages] = useState(1);
  const prevStatusFilterRef = React.useRef(statusFilter);

  useEffect(() => {
    saveViewState('personal-reminders', { statusFilter, search, page });
  }, [saveViewState, statusFilter, search, page]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<CreatePersonalReminderInput>({
    title: '',
    description: '',
    reminderDate: getTodayIstDateKey(),
    reminderTime: '10:30',
    relatedEnquiryId: null,
    reminderType: 'GENERAL',
    notifyBeforeMinutes: 5,
    repeatFrequency: 'ONCE',
    priority: 'NORMAL'
  });
  const [leadOptions, setLeadOptions] = useState<SimpleLeadOption[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const fetchReminders = useCallback(
    async (targetPage = page) => {
      setIsLoading(true);
      const res = await personalReminderService.listReminders({
        status: statusFilter,
        search: search.trim() || undefined,
        page: targetPage,
        limit: 15
      });
      setReminders(res.reminders);
      setPendingCount(res.pendingCount);
      setTotalPages(res.pagination.totalPages || 1);
      setPage(res.pagination.page || 1);
      setIsLoading(false);
    },
    [page, search, statusFilter]
  );

  useEffect(() => {
    const changed = prevStatusFilterRef.current !== statusFilter;
    prevStatusFilterRef.current = statusFilter;
    void fetchReminders(changed ? 1 : page);
  }, [statusFilter]);

  useEffect(() => {
    const loadLeads = async () => {
      try {
        const res = await api.get<{ enquiries?: SimpleLeadOption[] }>(
          '/enquiries?page=1&limit=30&status=ACTIVE'
        );
        const list =
          (res.data as any)?.data?.enquiries || (res.data as any)?.enquiries || [];
        if (Array.isArray(list)) {
          setLeadOptions(
            list.map((e: any) => ({
              _id: String(e._id || e.id),
              name: String(e.name || 'Unnamed Lead'),
              projectName: e.projectName
            }))
          );
        }
      } catch {
        // Optional helper dropdown
      }
    };
    void loadLeads();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setFormState({
      title: '',
      description: '',
      reminderDate: getTodayIstDateKey(),
      reminderTime: '10:30',
      relatedEnquiryId: null,
      reminderType: 'GENERAL',
      notifyBeforeMinutes: 5,
      repeatFrequency: 'ONCE',
      priority: 'NORMAL'
    });
    setFeedback(null);
    setIsModalOpen(true);
  };

  const openEditModal = (rem: PersonalReminderItem) => {
    setEditingId(rem.id);
    setFormState({
      title: rem.title,
      description: rem.description || '',
      reminderDate: rem.reminderDate,
      reminderTime: rem.reminderTime,
      relatedEnquiryId: rem.relatedEnquiryId || null,
      reminderType: rem.reminderType,
      notifyBeforeMinutes: rem.notifyBeforeMinutes ?? 5,
      repeatFrequency: rem.repeatFrequency,
      priority: rem.priority
    });
    setFeedback(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a reminder title.' });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    const payload: CreatePersonalReminderInput = {
      ...formState,
      title: formState.title.trim(),
      description: formState.description?.trim() || '',
      relatedEnquiryId: formState.relatedEnquiryId || null
    };

    const res = editingId
      ? await personalReminderService.updateReminder(editingId, payload)
      : await personalReminderService.createReminder(payload);

    setIsSaving(false);
    if (!res.success) {
      setFeedback({ type: 'error', text: res.message || 'Unable to save reminder.' });
      return;
    }

    setIsModalOpen(false);
    setFeedback({
      type: 'success',
      text: editingId
        ? 'Reminder updated and advance push jobs rescheduled.'
        : 'Reminder created! Automatic push alerts will fire ahead of time (IST).'
    });
    await fetchReminders(1);
  };

  const handleComplete = async (id: string) => {
    if (await personalReminderService.completeReminder(id)) {
      await fetchReminders(page);
    }
  };

  const handleCancel = async (id: string) => {
    if (await personalReminderService.cancelReminder(id)) {
      await fetchReminders(page);
    }
  };

  const handleDelete = async (id: string) => {
    if (await personalReminderService.deleteReminder(id)) {
      await fetchReminders(page);
    }
  };

  const leadRouteBase = getLeadBaseRoute(user?.role);

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <BackButton className="mb-2" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>Personal Reminders</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Personal Reminders
          </h1>
          <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl">
            Schedule personal alerts for callbacks, meetings, site visits, and tasks in Asia/Kolkata (IST). Five-minute advance reminders run automatically on the backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={() => void fetchReminders(page)}
            className="min-h-[40px] flex-1 sm:flex-initial justify-center"
          >
            Refresh
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={openCreateModal}
            className="min-h-[40px] flex-1 sm:flex-initial justify-center"
          >
            Set Reminder
          </Button>
        </div>
      </div>

      {feedback && !isModalOpen && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs sm:text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filters */}
      <div className="bg-surface-card border border-edge rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {(
            [
              ['PENDING', `Active (${pendingCount})`],
              ['COMPLETED', 'Completed'],
              ['CANCELLED', 'Cancelled'],
              ['ALL', 'All Reminders']
            ] as Array<[PersonalReminderStatus | 'ALL', string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] ${
                statusFilter === key
                  ? 'bg-brand-primary text-white'
                  : 'bg-surface-subtle text-content-secondary hover:text-content-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchReminders(1);
          }}
          className="flex items-center gap-2 w-full sm:w-72"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-content-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, note, lead..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-edge bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/30 min-h-[38px]"
            />
          </div>
          <Button type="submit" size="sm" variant="outline" className="min-h-[38px]">
            Go
          </Button>
        </form>
      </div>

      {/* Reminders List */}
      {isLoading ? (
        <div className="bg-surface-card border border-edge rounded-xl p-10 text-center text-xs text-content-muted">
          Loading personal reminders...
        </div>
      ) : reminders.length === 0 ? (
        <div className="bg-surface-card border border-edge rounded-xl p-10 text-center space-y-3">
          <AlarmClock className="h-10 w-10 text-content-subtle mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-content-primary">No reminders found</p>
            <p className="text-xs text-content-muted">
              Create a personal reminder to get pushed 5 minutes ahead of your next callback, meeting, or site visit.
            </p>
          </div>
          <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={openCreateModal}>
            Set Your First Reminder
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {reminders.map((rem) => (
            <div
              key={rem.id}
              className="bg-surface-card border border-edge rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_STYLES[rem.status]}`}
                  >
                    {rem.status}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${PRIORITY_STYLES[rem.priority]}`}
                  >
                    {rem.priority}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                    <Bell className="h-3 w-3" />
                    {rem.notifyBeforeMinutes === 0
                      ? 'Notify at due time'
                      : `${rem.notifyBeforeMinutes} min advance`}
                  </span>
                  {rem.repeatFrequency !== 'ONCE' && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                      Repeats {rem.repeatFrequency.toLowerCase()}
                    </span>
                  )}
                </div>

                <h3 className="text-sm sm:text-base font-bold text-content-primary break-words">
                  {rem.title}
                </h3>

                {rem.description && (
                  <p className="text-xs text-content-secondary leading-relaxed break-words">
                    {rem.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-muted pt-1">
                  <span className="inline-flex items-center gap-1 font-medium text-content-primary">
                    <Calendar className="h-3.5 w-3.5 text-brand-primary" />
                    {formatIstTimestamp(rem.reminderAt)} IST
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {rem.reminderType.replace('_', ' ')}
                  </span>
                  {rem.relatedEnquiryId && (
                    <Link
                      to={`${leadRouteBase}/${rem.relatedEnquiryId}/workflow`}
                      className="text-brand-primary font-semibold hover:underline"
                    >
                      Lead: {rem.relatedCustomerName || rem.relatedEnquiryId}
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {rem.status === 'PENDING' && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => void handleComplete(rem.id)}
                      className="min-h-[38px]"
                    >
                      Complete
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => openEditModal(rem)}
                      className="min-h-[38px]"
                    >
                      Reschedule
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<XCircle className="h-3.5 w-3.5" />}
                      onClick={() => void handleCancel(rem.id)}
                      className="min-h-[38px]"
                    >
                      Cancel
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                  onClick={() => void handleDelete(rem.id)}
                  className="min-h-[38px]"
                  aria-label="Delete reminder"
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 pt-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => void fetchReminders(page - 1)}
          >
            Previous
          </Button>
          <span className="text-xs text-content-muted font-medium">
            Page {page} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => void fetchReminders(page + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Create / Reschedule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-edge shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-edge">
              <div>
                <h2 className="text-base font-bold text-content-primary">
                  {editingId ? 'Edit / Reschedule Reminder' : 'Set Personal Reminder'}
                </h2>
                <p className="text-xs text-content-muted mt-0.5">
                  All dates &amp; times are scheduled in IST (Asia/Kolkata).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-content-muted hover:text-content-primary p-1 rounded"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            {feedback && (
              <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-content-primary mb-1">
                  Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  placeholder="e.g. Call client for booking confirmation"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-edge focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-primary mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={formState.description || ''}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  placeholder="Optional details for this reminder"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-edge focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Reminder Date (IST) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.reminderDate}
                    onChange={(e) => setFormState({ ...formState, reminderDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Reminder Time (IST) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={formState.reminderTime}
                    onChange={(e) => setFormState({ ...formState, reminderTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Notify Before
                  </label>
                  <select
                    value={formState.notifyBeforeMinutes ?? 5}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        notifyBeforeMinutes: Number(e.target.value)
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge bg-white"
                  >
                    {NOTIFY_BEFORE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Reminder Type
                  </label>
                  <select
                    value={formState.reminderType || 'GENERAL'}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        reminderType: e.target.value as PersonalReminderType
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge bg-white"
                  >
                    <option value="GENERAL">General Task</option>
                    <option value="CALLBACK">Callback</option>
                    <option value="FOLLOW_UP">Follow-up</option>
                    <option value="MEETING">Meeting</option>
                    <option value="SITE_VISIT">Site Visit</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Repeat
                  </label>
                  <select
                    value={formState.repeatFrequency || 'ONCE'}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        repeatFrequency: e.target.value as PersonalReminderRepeat
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge bg-white"
                  >
                    <option value="ONCE">Once</option>
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Priority
                  </label>
                  <select
                    value={formState.priority || 'NORMAL'}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        priority: e.target.value as PersonalReminderPriority
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              {leadOptions.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-content-primary mb-1">
                    Related Lead (Optional)
                  </label>
                  <select
                    value={formState.relatedEnquiryId || ''}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        relatedEnquiryId: e.target.value ? e.target.value : null
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-edge bg-white"
                  >
                    <option value="">No specific lead linked</option>
                    {leadOptions.map((lead) => (
                      <option key={lead._id} value={lead._id}>
                        {lead.name}
                        {lead.projectName ? ` (${lead.projectName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-edge">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" variant="primary" disabled={isSaving}>
                  {isSaving ? 'Saving...' : editingId ? 'Save & Reschedule' : 'Create Reminder'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

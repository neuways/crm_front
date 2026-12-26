import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Inbox,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Plus,
  Trash2,
  UserPlus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import {
  marketingManagerService,
  MmHierarchyOption,
  MmHierarchyOptionsResponse,
  MmLeadPool,
  MmUnassignedLeadsResponse,
} from '../../services/marketing-manager.service.js';

interface AllocationDraft {
  id: string;
  recipientId: string;
  quantity: string;
}

const makeIdempotencyKey = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const formatIst = (iso: string | null) => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const MarketingManagerUnassignedLeadsPage: React.FC = () => {
  const [pool, setPool] = useState<MmLeadPool>('MANUAL');
  const [customerName, setCustomerName] = useState('');
  const [leadIdFilter, setLeadIdFilter] = useState('');
  const [leadSource, setLeadSource] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<10 | 25 | 50>(10);

  const [data, setData] = useState<MmUnassignedLeadsResponse | null>(null);
  const [hierarchy, setHierarchy] = useState<MmHierarchyOptionsResponse>({
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selection & assignment state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRecipientId, setBulkRecipientId] = useState('');
  const [singleTargetLeadId, setSingleTargetLeadId] = useState<string | null>(null);
  const [singleRecipientId, setSingleRecipientId] = useState('');

  // Quantity-wise distribution form
  const [allocations, setAllocations] = useState<AllocationDraft[]>([
    { id: 'row-1', recipientId: '', quantity: '' },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void marketingManagerService.getHierarchyOptions().then((res) => {
      if (res.success && res.data) setHierarchy(res.data);
    });
  }, []);

  const allRecipients = useMemo<MmHierarchyOption[]>(
    () => [
      ...hierarchy.managers,
      ...hierarchy.teamLeaders,
      ...hierarchy.salesAgents,
    ],
    [hierarchy]
  );

  const fetchLeads = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await marketingManagerService.listUnassignedLeads({
        pool,
        customerName: customerName.trim() || undefined,
        leadId: leadIdFilter.trim() || undefined,
        leadSource: leadSource.trim() || undefined,
        startDate: startDate && endDate ? startDate : undefined,
        endDate: startDate && endDate ? endDate : undefined,
        page,
        limit,
      });
      if (!res.success || !res.data) {
        setData(null);
        setError(res.message || 'Failed to load unassigned leads.');
        return;
      }
      setData(res.data);
      setSelectedIds(new Set());
    } catch (err: unknown) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to fetch unassigned leads.');
    } finally {
      setIsLoading(false);
    }
  }, [pool, customerName, leadIdFilter, leadSource, startDate, endDate, page, limit]);

  useEffect(() => {
    void fetchLeads();
  }, [fetchLeads]);

  const availableInPool =
    pool === 'BULK_UPLOADED' ? data?.counts.bulkUploaded || 0 : data?.counts.manual || 0;

  const totalRequestedQty = useMemo(
    () =>
      allocations.reduce((sum, r) => {
        const n = Number(r.quantity);
        return sum + (Number.isInteger(n) && n > 0 ? n : 0);
      }, 0),
    [allocations]
  );

  const remainingAfterDist = availableInPool - totalRequestedQty;

  const handleToggleAll = () => {
    if (!data?.rows.length) return;
    if (selectedIds.size === data.rows.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(data.rows.map((r) => r.id)));
    }
  };

  const handleSingleAssign = async () => {
    if (!singleTargetLeadId || !singleRecipientId) return;
    setIsSubmitting(true);
    setBanner(null);
    try {
      const res = await marketingManagerService.assignSingle({
        leadId: singleTargetLeadId,
        recipientId: singleRecipientId,
        idempotencyKey: makeIdempotencyKey('single'),
      });
      if (!res.success) {
        setBanner({ type: 'error', text: res.message || 'Assignment failed.' });
        return;
      }
      setBanner({ type: 'success', text: res.message || 'Lead assigned successfully.' });
      setSingleTargetLeadId(null);
      setSingleRecipientId('');
      await fetchLeads();
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Assignment error.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectedAssign = async () => {
    if (selectedIds.size === 0 || !bulkRecipientId) return;
    setIsSubmitting(true);
    setBanner(null);
    try {
      const res = await marketingManagerService.assignSelected({
        leadIds: Array.from(selectedIds),
        recipientId: bulkRecipientId,
        pool,
        idempotencyKey: makeIdempotencyKey('sel'),
      });
      if (!res.success || !res.data) {
        setBanner({ type: 'error', text: res.message || 'Bulk assignment failed.' });
        return;
      }
      setBanner({
        type: 'success',
        text: `Assigned ${res.data.assignedCount} lead(s) to ${res.data.recipientName}. Skipped: ${res.data.skippedCount}, Failed: ${res.data.failedCount}.`,
      });
      setBulkRecipientId('');
      await fetchLeads();
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Bulk assignment error.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuantityDistribute = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const cleaned = allocations.map((r) => ({
      recipientId: r.recipientId,
      quantity: Number(r.quantity),
    }));
    const seen = new Set<string>();
    for (const r of cleaned) {
      if (!r.recipientId) {
        setBanner({ type: 'error', text: 'Select an employee for every row.' });
        return;
      }
      if (seen.has(r.recipientId)) {
        setBanner({ type: 'error', text: 'Duplicate employee rows are not allowed.' });
        return;
      }
      seen.add(r.recipientId);
      if (!Number.isInteger(r.quantity) || r.quantity <= 0) {
        setBanner({ type: 'error', text: 'Quantities must be positive whole numbers.' });
        return;
      }
    }
    if (totalRequestedQty > availableInPool) {
      setBanner({ type: 'error', text: 'Total requested exceeds available eligible leads.' });
      return;
    }

    const confirmed =
      typeof window !== 'undefined'
        ? window.confirm(
            `Distribute ${totalRequestedQty} ${pool === 'BULK_UPLOADED' ? 'Bulk Uploaded' : 'Manual'} lead(s) across ${cleaned.length} employee(s)?`
          )
        : true;
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      const res = await marketingManagerService.assignByQuantity({
        pool,
        allocations: cleaned,
        idempotencyKey: makeIdempotencyKey('qty'),
      });
      if (!res.success || !res.data) {
        setBanner({ type: 'error', text: res.message || 'Quantity distribution failed.' });
        return;
      }
      const breakdown = res.data.allocations
        .map((a) => `${a.recipientName}: ${a.assigned}/${a.requested}`)
        .join(', ');
      setBanner({
        type: 'success',
        text: `Distributed ${res.data.assignedCount} lead(s) (${breakdown}). Remaining: ${res.data.remainingAvailable}. Skipped: ${res.data.skippedCount}.`,
      });
      setAllocations([{ id: `row-${Date.now()}`, recipientId: '', quantity: '' }]);
      await fetchLeads();
    } catch (err: unknown) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Distribution failed.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderRecipientOptions = () => (
    <>
      <option value="">Select Employee...</option>
      {hierarchy.managers.length > 0 && (
        <optgroup label="Managers">
          {hierarchy.managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — Manager
            </option>
          ))}
        </optgroup>
      )}
      {hierarchy.teamLeaders.length > 0 && (
        <optgroup label="Team Leaders">
          {hierarchy.teamLeaders.map((tl) => (
            <option key={tl.id} value={tl.id}>
              {tl.name} — Team Leader
            </option>
          ))}
        </optgroup>
      )}
      {hierarchy.salesAgents.length > 0 && (
        <optgroup label="Sales Agents">
          {hierarchy.salesAgents.map((sa) => (
            <option key={sa.id} value={sa.id}>
              {sa.name} — Sales Agent
            </option>
          ))}
        </optgroup>
      )}
    </>
  );

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-edge">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
            Unassigned Leads Distribution
          </h1>
          <p className="text-xs text-content-muted mt-0.5">
            Eligible Manual and Bulk Uploaded unassigned leads only (AI Automation strictly excluded). Reassignment is disabled.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
          onClick={() => void fetchLeads()}
        >
          Refresh
        </Button>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Pool Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setPool('MANUAL');
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
            pool === 'MANUAL'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle'
          }`}
        >
          <Inbox className="h-4 w-4" />
          Manual Leads ({data?.counts.manual ?? 0})
        </button>
        <button
          type="button"
          onClick={() => {
            setPool('BULK_UPLOADED');
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
            pool === 'BULK_UPLOADED'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" />
          Bulk Uploaded Leads ({data?.counts.bulkUploaded ?? 0})
        </button>
        <span className="ml-auto text-xs font-semibold text-content-muted">
          Total Available: <strong className="text-content-primary">{data?.counts.totalAvailable ?? 0}</strong>
        </span>
      </div>

      {/* Quantity-wise Distribution Form */}
      <Card className="p-4">
        <form onSubmit={handleQuantityDistribute} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-content-primary">
                Quantity-Wise Distribution ({pool === 'BULK_UPLOADED' ? 'Bulk Uploaded' : 'Manual'} Pool)
              </h2>
              <p className="text-[11px] text-content-muted">
                Leads are allocated FIFO by server upload order. Available: <strong>{availableInPool}</strong> | Requested:{' '}
                <strong>{totalRequestedQty}</strong> | Remaining:{' '}
                <strong className={remainingAfterDist < 0 ? 'text-status-danger' : 'text-emerald-700'}>
                  {remainingAfterDist}
                </strong>
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setAllocations((prev) => [
                  ...prev,
                  { id: `row-${Date.now()}-${prev.length}`, recipientId: '', quantity: '' },
                ])
              }
            >
              Add Row
            </Button>
          </div>

          <div className="space-y-2">
            {allocations.map((row) => (
              <div key={row.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <select
                  value={row.recipientId}
                  onChange={(e) =>
                    setAllocations((prev) =>
                      prev.map((r) => (r.id === row.id ? { ...r, recipientId: e.target.value } : r))
                    )
                  }
                  className="flex-1 min-w-[200px] px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
                >
                  {renderRecipientOptions()}
                </select>
                <input
                  type="number"
                  min={1}
                  step={1}
                  placeholder="Qty"
                  value={row.quantity}
                  onChange={(e) =>
                    setAllocations((prev) =>
                      prev.map((r) => (r.id === row.id ? { ...r, quantity: e.target.value } : r))
                    )
                  }
                  className="w-28 px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
                />
                {allocations.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove allocation row"
                    onClick={() => setAllocations((prev) => prev.filter((r) => r.id !== row.id))}
                    className="p-2 text-status-danger hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={totalRequestedQty <= 0 || remainingAfterDist < 0 || allRecipients.length === 0}
              icon={<UserPlus className="h-3.5 w-3.5" />}
            >
              Distribute Leads
            </Button>
          </div>
        </form>
      </Card>

      {/* Filters (NO phone or email search) */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Customer Name"
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          />
          <input
            type="text"
            value={leadIdFilter}
            onChange={(e) => {
              setLeadIdFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Lead ID"
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          />
          <input
            type="text"
            value={leadSource}
            onChange={(e) => {
              setLeadSource(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Lead Source"
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          />
          <input
            type="date"
            aria-label="Upload Start Date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
          />
          <div className="flex gap-2">
            <input
              type="date"
              aria-label="Upload End Date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="flex-1 min-w-0 px-3 py-2 border border-edge rounded-lg text-xs bg-surface-card"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCustomerName('');
                setLeadIdFilter('');
                setLeadSource('');
                setStartDate('');
                setEndDate('');
                setPage(1);
              }}
              title="Reset Filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Selected Checkbox Assignment Bar */}
      {selectedIds.size > 0 && (
        <Card className="p-3 bg-blue-50 border-blue-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-brand-primary">
            {selectedIds.size} lead(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkRecipientId}
              onChange={(e) => setBulkRecipientId(e.target.value)}
              className="px-3 py-1.5 border border-blue-200 rounded-lg text-xs bg-white"
            >
              {renderRecipientOptions()}
            </select>
            <Button
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={!bulkRecipientId}
              onClick={() => void handleSelectedAssign()}
            >
              Assign Selected
            </Button>
          </div>
        </Card>
      )}

      {/* Unassigned Leads Table */}
      {isLoading ? (
        <LoadingState message="Loading eligible unassigned leads..." />
      ) : error ? (
        <ErrorState title="Unable to Load Unassigned Leads" message={error} onRetry={() => void fetchLeads()} />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                <tr>
                  <th className="px-3 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all visible leads"
                      checked={Boolean(data?.rows.length && selectedIds.size === data.rows.length)}
                      onChange={handleToggleAll}
                    />
                  </th>
                  <th className="px-3 py-3">Lead ID</th>
                  <th className="px-3 py-3">Customer Name</th>
                  <th className="px-3 py-3">Masked Mobile</th>
                  <th className="px-3 py-3">Masked Email</th>
                  <th className="px-3 py-3">Lead Source</th>
                  <th className="px-3 py-3">Created Date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Assign</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {!data?.rows.length ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-content-muted">
                      No eligible unassigned leads found in this pool.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-subtle/50">
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.leadId}`}
                          checked={selectedIds.has(r.id)}
                          onChange={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(r.id)) next.delete(r.id);
                              else next.add(r.id);
                              return next;
                            })
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold">{r.leadId}</td>
                      <td className="px-3 py-2.5 font-medium">{r.customerName}</td>
                      <td className="px-3 py-2.5 font-mono text-content-muted">**********</td>
                      <td className="px-3 py-2.5 font-mono text-content-muted">****</td>
                      <td className="px-3 py-2.5">{r.leadSource}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatIst(r.createdDate)}</td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                          UNASSIGNED
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {singleTargetLeadId === r.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <select
                              value={singleRecipientId}
                              onChange={(e) => setSingleRecipientId(e.target.value)}
                              className="px-2 py-1 border border-edge rounded text-xs bg-white max-w-[160px]"
                            >
                              {renderRecipientOptions()}
                            </select>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={!singleRecipientId || isSubmitting}
                              onClick={() => void handleSingleAssign()}
                            >
                              Confirm
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSingleTargetLeadId(null);
                                setSingleRecipientId('');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSingleTargetLeadId(r.id);
                              setSingleRecipientId('');
                            }}
                          >
                            Assign
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data && data.total > 0 && (
            <div className="px-4 py-3 border-t border-edge flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-content-muted">
                <span>
                  Page {data.page} of {data.totalPages} ({data.total} total)
                </span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value) as 10 | 25 | 50);
                    setPage(1);
                  }}
                  className="px-2 py-1 border border-edge rounded bg-surface-card"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

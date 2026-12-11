import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Eye,
  RefreshCw,
  XCircle,
  CalendarClock,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  addDaysPreview,
  formatDate,
  formatDateTime,
  formatMoney,
  todayISO,
} from '../utils/format.js';
import {
  Button,
  ConfirmDialog,
  DataTable,
  DetailDrawer,
  ErrorAlert,
  FilterToolbar,
  FormField,
  FormModal,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/index.js';

const STATUS_TABS = ['', 'Active', 'Expiring Soon', 'Expired', 'Cancelled'];

export default function SubscriptionsPage() {
  const { isAdmin, gymSettings } = useAuth();
  const { showToast } = useToast();
  const currency = gymSettings?.currency_symbol || '$';

  const [subscriptions, setSubscriptions] = useState([]);
  const [plans, setPlans] = useState([]);
  const [activeMembers, setActiveMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');

  // Create / Renew Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [renewTarget, setRenewTarget] = useState(null);
  const [form, setForm] = useState({
    member_id: '',
    plan_id: '',
    start_date: todayISO(),
    record_payment: true,
    payment_amount: '',
    payment_method: 'Cash',
    reference_number: '',
    notes: '',
  });
  const [formError, setFormError] = useState('');
  const [formDetails, setFormDetails] = useState(null);
  const [saving, setSaving] = useState(false);

  // Admin Edit End Date Modal
  const [editDateTarget, setEditDateTarget] = useState(null);
  const [newEndDate, setNewEndDate] = useState('');
  const [editDateError, setEditDateError] = useState('');
  const [editDateSaving, setEditDateSaving] = useState(false);

  // Cancel Confirm
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  // Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);

  const fetchLookups = useCallback(async () => {
    try {
      const [plansRes, membersRes] = await Promise.all([
        api.get('/plans'),
        api.get('/members', { status: 'Active' }),
      ]);
      setPlans(plansRes.plans || []);
      setActiveMembers(membersRes.members || []);
    } catch {
      // Non-blocking; page fetch shows main error
    }
  }, []);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await api.get('/subscriptions', {
        search: search.trim(),
        status: statusFilter,
        plan_id: planFilter,
      });
      setSubscriptions(res.subscriptions || []);
    } catch (err) {
      setPageError(err.message || 'Failed to load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, planFilter]);

  useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  useEffect(() => {
    const timer = setTimeout(fetchSubscriptions, 150);
    return () => clearTimeout(timer);
  }, [fetchSubscriptions]);

  const activePlans = useMemo(() => plans.filter((p) => p.is_active), [plans]);
  const selectedPlan = useMemo(
    () => activePlans.find((p) => String(p.plan_id) === String(form.plan_id)),
    [activePlans, form.plan_id]
  );

  function openCreate() {
    setRenewTarget(null);
    const defaultPlan = activePlans[0];
    setForm({
      member_id: activeMembers[0] ? String(activeMembers[0].member_id) : '',
      plan_id: defaultPlan ? String(defaultPlan.plan_id) : '',
      start_date: todayISO(),
      record_payment: true,
      payment_amount: defaultPlan ? String(defaultPlan.price) : '',
      payment_method: 'Cash',
      reference_number: '',
      notes: '',
    });
    setFormError('');
    setFormDetails(null);
    setModalOpen(true);
  }

  function openRenew(sub) {
    setRenewTarget(sub);
    const matchingActivePlan =
      activePlans.find((p) => p.plan_id === sub.plan_id) || activePlans[0];
    const defaultStart =
      sub.status === 'Active' && sub.end_date >= todayISO()
        ? addDaysPreview(sub.end_date, 1)
        : todayISO();

    setForm({
      member_id: String(sub.member_id),
      plan_id: matchingActivePlan ? String(matchingActivePlan.plan_id) : '',
      start_date: defaultStart,
      record_payment: true,
      payment_amount: matchingActivePlan ? String(matchingActivePlan.price) : '',
      payment_method: 'Cash',
      reference_number: '',
      notes: '',
    });
    setFormError('');
    setFormDetails(null);
    setModalOpen(true);
  }

  function handlePlanSelect(planId) {
    const p = activePlans.find((item) => String(item.plan_id) === String(planId));
    setForm((prev) => ({
      ...prev,
      plan_id: planId,
      payment_amount: p ? String(p.price) : prev.payment_amount,
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setFormDetails(null);

    if (!form.plan_id || (!renewTarget && !form.member_id)) {
      setFormError('Please select both a member and an active membership plan.');
      return;
    }

    const paymentPayload = form.record_payment
      ? {
          amount: Number(form.payment_amount),
          payment_method: form.payment_method,
          reference_number: form.reference_number.trim() || null,
          notes: form.notes.trim() || null,
        }
      : undefined;

    setSaving(true);
    try {
      if (renewTarget) {
        await api.post(`/subscriptions/${renewTarget.subscription_id}/renew`, {
          plan_id: Number(form.plan_id),
          start_date: form.start_date,
          payment: paymentPayload,
        });
        showToast(
          `Subscription renewed for ${renewTarget.member_name}.`,
          'success'
        );
      } else {
        await api.post('/subscriptions', {
          member_id: Number(form.member_id),
          plan_id: Number(form.plan_id),
          start_date: form.start_date,
          payment: paymentPayload,
        });
        showToast('Subscription created successfully.', 'success');
      }
      setModalOpen(false);
      fetchSubscriptions();
    } catch (err) {
      setFormError(err.message || 'Unable to save subscription.');
      setFormDetails(err.details || null);
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    setCancelLoading(true);
    try {
      await api.patch(`/subscriptions/${cancelTarget.subscription_id}/cancel`);
      showToast('Subscription cancelled.', 'info');
      setCancelTarget(null);
      fetchSubscriptions();
    } catch (err) {
      showToast(err.message || 'Unable to cancel subscription.', 'error');
    } finally {
      setCancelLoading(false);
    }
  }

  async function handleAdjustEndDate(e) {
    e.preventDefault();
    if (!editDateTarget) return;
    setEditDateError('');
    setEditDateSaving(true);
    try {
      await api.put(`/subscriptions/${editDateTarget.subscription_id}`, {
        end_date: newEndDate,
      });
      showToast('Subscription end date updated.', 'success');
      setEditDateTarget(null);
      fetchSubscriptions();
    } catch (err) {
      setEditDateError(err.message || 'Failed to update end date.');
    } finally {
      setEditDateSaving(false);
    }
  }

  async function openDetail(subscriptionId) {
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api.get(`/subscriptions/${subscriptionId}`);
      setDetailData(res);
    } catch (err) {
      showToast(err.message || 'Failed to load subscription details.', 'error');
      setDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  const columns = [
    {
      key: 'member_name',
      header: 'Member',
      sortable: true,
      render: (s) => (
        <div>
          <p className="font-medium text-[#0F172A]">{s.member_name}</p>
          <p className="text-xs text-[#64748B] tabular-nums">{s.member_phone}</p>
        </div>
      ),
    },
    {
      key: 'plan_name',
      header: 'Plan',
      sortable: true,
      render: (s) => (
        <div>
          <p className="font-medium text-[#0F172A]">{s.plan_name}</p>
          <p className="text-xs text-[#64748B] tabular-nums">
            Sub #{s.subscription_id}
          </p>
        </div>
      ),
    },
    {
      key: 'end_date',
      header: 'Period',
      sortable: true,
      render: (s) => (
        <div className="space-y-0.5 tabular-nums">
          <p className="text-sm text-[#0F172A]">
            {formatDate(s.start_date)} → {formatDate(s.end_date)}
          </p>
          {s.is_expiring_soon && (
            <p className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
              <AlertTriangle className="h-3 w-3" />
              Expires in {s.days_remaining} day{s.days_remaining === 1 ? '' : 's'}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'price_snapshot',
      header: 'Price / Balance',
      sortable: true,
      render: (s) => (
        <div className="tabular-nums">
          <p className="text-sm font-semibold text-[#0F172A]">
            {formatMoney(s.price_snapshot, currency)}
          </p>
          <p className="text-xs text-[#64748B]">
            Bal: {formatMoney(s.outstanding_balance, currency)}
          </p>
        </div>
      ),
    },
    {
      key: 'payment_state',
      header: 'Payment',
      render: (s) => <StatusBadge status={s.payment_state} />,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (s) => (
        <StatusBadge
          status={s.is_expiring_soon ? 'Expiring Soon' : s.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (s) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDetail(s.subscription_id)}
            title="View details & payments"
          >
            <Eye className="h-4 w-4" />
          </Button>
          {s.status !== 'Cancelled' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openRenew(s)}
              title="Renew subscription"
            >
              <RefreshCw className="h-4 w-4 text-[#2563EB]" />
            </Button>
          )}
          {isAdmin && s.status !== 'Cancelled' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditDateTarget(s);
                setNewEndDate(formatDate(s.end_date));
                setEditDateError('');
              }}
              title="Adjust end date (Admin)"
            >
              <CalendarClock className="h-4 w-4 text-[#475569]" />
            </Button>
          )}
          {s.status === 'Active' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCancelTarget(s)}
              title="Cancel subscription"
            >
              <XCircle className="h-4 w-4 text-[#B91C1C]" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(search || statusFilter || planFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions"
        subtitle="Enroll members into plans, track expiry alerts, and process renewals"
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Subscription
          </Button>
        }
      />

      {/* Status Segmented Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab;
          return (
            <button
              key={tab || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              {tab || 'All'}
            </button>
          );
        })}
      </div>

      <FilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by member name, phone, or plan..."
        showReset={hasFilters}
        onReset={() => {
          setSearch('');
          setStatusFilter('');
          setPlanFilter('');
        }}
      >
        <Select
          aria-label="Filter by plan"
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value)}
          className="w-48"
        >
          <option value="">All Plans</option>
          {plans.map((p) => (
            <option key={p.plan_id} value={p.plan_id}>
              {p.plan_name}
            </option>
          ))}
        </Select>
      </FilterToolbar>

      <ErrorAlert message={pageError} />

      <DataTable
        columns={columns}
        data={subscriptions}
        rowKey={(s) => s.subscription_id}
        loading={loading}
        emptyTitle="No subscriptions found"
        emptyDescription={
          hasFilters
            ? 'No subscriptions match your current filters.'
            : 'Enroll an active member in a membership plan to begin.'
        }
      />

      {/* Create / Renew Subscription Modal */}
      <FormModal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={
          renewTarget
            ? `Renew Subscription — ${renewTarget.member_name}`
            : 'New Subscription'
        }
        subtitle={
          renewTarget
            ? 'Creates a new subscription record and preserves previous history'
            : 'Assign an active plan to an active member'
        }
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" form="subscription-form" loading={saving}>
              {renewTarget ? 'Confirm Renewal' : 'Create Subscription'}
            </Button>
          </>
        }
      >
        <form id="subscription-form" onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} details={formDetails} />

          <div className="grid gap-4 sm:grid-cols-2">
            {!renewTarget && (
              <FormField label="Active Member" htmlFor="sub-member" required>
                <Select
                  id="sub-member"
                  value={form.member_id}
                  onChange={(e) =>
                    setForm({ ...form, member_id: e.target.value })
                  }
                >
                  <option value="">Select member...</option>
                  {activeMembers.map((m) => (
                    <option key={m.member_id} value={m.member_id}>
                      {m.full_name} ({m.phone})
                    </option>
                  ))}
                </Select>
              </FormField>
            )}

            <FormField label="Active Membership Plan" htmlFor="sub-plan" required>
              <Select
                id="sub-plan"
                value={form.plan_id}
                onChange={(e) => handlePlanSelect(e.target.value)}
              >
                <option value="">Select plan...</option>
                {activePlans.map((p) => (
                  <option key={p.plan_id} value={p.plan_id}>
                    {p.plan_name} ({p.duration_days}d ·{' '}
                    {formatMoney(p.price, currency)})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Start Date" htmlFor="sub-start" required>
              <Input
                id="sub-start"
                type="date"
                value={form.start_date}
                onChange={(e) =>
                  setForm({ ...form, start_date: e.target.value })
                }
              />
            </FormField>
          </div>

          {/* Live Read-Only Preview Box */}
          {selectedPlan && (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Calculated Summary (Authoritative values locked by server)
              </p>
              <div className="mt-2 grid grid-cols-3 gap-3 tabular-nums">
                <div>
                  <span className="text-xs text-[#64748B]">Duration</span>
                  <p className="font-semibold text-[#0F172A]">
                    {selectedPlan.duration_days} days
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#64748B]">Estimated End Date</span>
                  <p className="font-semibold text-[#0F172A]">
                    {addDaysPreview(form.start_date, selectedPlan.duration_days)}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#64748B]">Price Snapshot</span>
                  <p className="font-semibold text-[#0F172A]">
                    {formatMoney(selectedPlan.price, currency)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Optional Atomic Payment Section */}
          <div className="rounded-md border border-[#E2E8F0] p-4 space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={form.record_payment}
                onChange={(e) =>
                  setForm({ ...form, record_payment: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB]"
              />
              Record payment now (full or partial — atomic transaction)
            </label>

            {form.record_payment && (
              <div className="grid gap-3 sm:grid-cols-3 pt-1">
                <FormField label={`Amount (${currency})`} htmlFor="sub-pay-amt" required>
                  <Input
                    id="sub-pay-amt"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.payment_amount}
                    onChange={(e) =>
                      setForm({ ...form, payment_amount: e.target.value })
                    }
                  />
                </FormField>

                <FormField label="Method" htmlFor="sub-pay-method" required>
                  <Select
                    id="sub-pay-method"
                    value={form.payment_method}
                    onChange={(e) =>
                      setForm({ ...form, payment_method: e.target.value })
                    }
                  >
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </Select>
                </FormField>

                <FormField label="Reference #" htmlFor="sub-pay-ref">
                  <Input
                    id="sub-pay-ref"
                    value={form.reference_number}
                    onChange={(e) =>
                      setForm({ ...form, reference_number: e.target.value })
                    }
                    placeholder="Optional"
                  />
                </FormField>
              </div>
            )}
          </div>
        </form>
      </FormModal>

      {/* Admin Adjust End Date Modal */}
      <FormModal
        open={Boolean(editDateTarget)}
        onClose={() => !editDateSaving && setEditDateTarget(null)}
        title="Adjust Subscription End Date"
        subtitle={
          editDateTarget
            ? `${editDateTarget.member_name} — ${editDateTarget.plan_name}`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditDateTarget(null)}
              disabled={editDateSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="adjust-date-form"
              loading={editDateSaving}
            >
              Update End Date
            </Button>
          </>
        }
      >
        <form id="adjust-date-form" onSubmit={handleAdjustEndDate} className="space-y-4">
          <ErrorAlert message={editDateError} />
          <FormField
            label="New End Date"
            htmlFor="adj-end-date"
            required
            helper={`Must be after start date (${formatDate(
              editDateTarget?.start_date
            )})`}
          >
            <Input
              id="adj-end-date"
              type="date"
              value={newEndDate}
              onChange={(e) => setNewEndDate(e.target.value)}
            />
          </FormField>
        </form>
      </FormModal>

      {/* Cancel Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => !cancelLoading && setCancelTarget(null)}
        onConfirm={handleCancel}
        loading={cancelLoading}
        variant="danger"
        title="Cancel Subscription"
        confirmLabel="Cancel Subscription"
        message={`Cancel ${cancelTarget?.member_name}'s ${cancelTarget?.plan_name} subscription? The record and any completed payments will remain in history for auditability.`}
      />

      {/* Subscription Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          detailData?.subscription
            ? `Subscription #${detailData.subscription.subscription_id}`
            : 'Subscription Details'
        }
        subtitle={
          detailData?.subscription
            ? `${detailData.subscription.member_name} · ${detailData.subscription.plan_name}`
            : ''
        }
      >
        {detailLoading ? (
          <LoadingState message="Loading subscription details..." />
        ) : detailData?.subscription ? (
          <div className="space-y-6">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <StatusBadge
                  status={
                    detailData.subscription.is_expiring_soon
                      ? 'Expiring Soon'
                      : detailData.subscription.status
                  }
                />
                <StatusBadge status={detailData.subscription.payment_state} />
              </div>
              <div className="grid grid-cols-2 gap-3 tabular-nums pt-1">
                <div>
                  <p className="text-xs text-[#64748B]">Start Date</p>
                  <p className="font-medium text-[#0F172A]">
                    {formatDate(detailData.subscription.start_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">End Date</p>
                  <p className="font-medium text-[#0F172A]">
                    {formatDate(detailData.subscription.end_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Price Snapshot</p>
                  <p className="font-semibold text-[#0F172A]">
                    {formatMoney(detailData.subscription.price_snapshot, currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Paid / Outstanding</p>
                  <p className="font-semibold text-[#0F172A]">
                    {formatMoney(detailData.subscription.paid_amount, currency)} /{' '}
                    {formatMoney(
                      detailData.subscription.outstanding_balance,
                      currency
                    )}
                  </p>
                </div>
              </div>
              <p className="text-xs text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                Created by {detailData.subscription.created_by_name}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                Linked Payments ({detailData.payments.length})
              </h3>
              {detailData.payments.length ? (
                <div className="space-y-2.5">
                  {detailData.payments.map((pay) => (
                    <div
                      key={pay.payment_id}
                      className="rounded-md border border-[#E2E8F0] p-3.5 text-sm space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold tabular-nums">
                          {formatMoney(pay.amount, currency)}
                        </span>
                        <StatusBadge status={pay.payment_status} />
                      </div>
                      <p className="text-xs text-[#475569]">
                        Receipt #{pay.payment_id} · {pay.payment_method}
                        {pay.reference_number ? ` · Ref: ${pay.reference_number}` : ''}
                      </p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {formatDateTime(pay.payment_date)} · By {pay.recorded_by_name}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#64748B] py-4 text-center border border-dashed border-[#E2E8F0] rounded-md">
                  No payments recorded for this subscription yet.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}

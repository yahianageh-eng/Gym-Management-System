import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Receipt,
  RotateCcw,
  Printer,
  CheckCircle2,
  Ban,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  todayISO,
} from '../utils/format.js';
import {
  Button,
  DataTable,
  ErrorAlert,
  FilterToolbar,
  FormField,
  FormModal,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatCard,
  StatusBadge,
  Textarea,
} from '../components/ui/index.js';

export default function PaymentsPage() {
  const { isAdmin, gymSettings } = useAuth();
  const { showToast } = useToast();
  const currency = gymSettings?.currency_symbol || '$';

  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({
    total_collected: 0,
    completed_count: 0,
    refunded_count: 0,
    voided_count: 0,
  });
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Record Payment Modal
  const [recordOpen, setRecordOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    subscription_id: '',
    amount: '',
    payment_method: 'Cash',
    payment_date: todayISO(),
    reference_number: '',
    notes: '',
  });
  const [payError, setPayError] = useState('');
  const [payDetails, setPayDetails] = useState(null);
  const [paySaving, setPaySaving] = useState(false);

  // Receipt Modal
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptData, setReceiptData] = useState(null);

  // Admin Refund / Void Modal
  const [statusTarget, setStatusTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('Refunded');
  const [statusNotes, setStatusNotes] = useState('');
  const [statusError, setStatusError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await api.get('/payments', {
        search: search.trim(),
        payment_method: methodFilter,
        payment_status: statusFilter,
        start_date: startDate,
        end_date: endDate,
      });
      setPayments(res.payments || []);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      setPageError(err.message || 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }, [search, methodFilter, statusFilter, startDate, endDate]);

  const fetchPayableSubscriptions = useCallback(async () => {
    try {
      const res = await api.get('/subscriptions');
      const unpaid = (res.subscriptions || []).filter(
        (s) => s.status !== 'Cancelled' && s.outstanding_balance > 0
      );
      setSubscriptions(unpaid);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchPayments, 150);
    return () => clearTimeout(timer);
  }, [fetchPayments]);

  const selectedSub = useMemo(
    () =>
      subscriptions.find(
        (s) => String(s.subscription_id) === String(payForm.subscription_id)
      ),
    [subscriptions, payForm.subscription_id]
  );

  async function openRecordModal() {
    await fetchPayableSubscriptions();
    setPayError('');
    setPayDetails(null);
    setPayForm({
      subscription_id: '',
      amount: '',
      payment_method: 'Cash',
      payment_date: todayISO(),
      reference_number: '',
      notes: '',
    });
    setRecordOpen(true);
  }

  function handleSelectSubscription(subId) {
    const found = subscriptions.find(
      (s) => String(s.subscription_id) === String(subId)
    );
    setPayForm((prev) => ({
      ...prev,
      subscription_id: subId,
      amount: found ? String(found.outstanding_balance) : '',
    }));
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    setPayError('');
    setPayDetails(null);

    if (!payForm.subscription_id || !payForm.amount) {
      setPayError('Please select a subscription and enter a valid payment amount.');
      return;
    }

    setPaySaving(true);
    try {
      const res = await api.post('/payments', {
        subscription_id: Number(payForm.subscription_id),
        amount: Number(payForm.amount),
        payment_method: payForm.payment_method,
        payment_date: payForm.payment_date
          ? `${payForm.payment_date} ${new Date().toTimeString().slice(0, 8)}`
          : undefined,
        reference_number: payForm.reference_number.trim() || null,
        notes: payForm.notes.trim() || null,
      });
      setRecordOpen(false);
      showToast('Payment recorded successfully.', 'success');
      fetchPayments();
      if (res.receipt) {
        setReceiptData(res.receipt);
        setReceiptOpen(true);
      }
    } catch (err) {
      setPayError(err.message || 'Unable to record payment.');
      setPayDetails(err.details || null);
    } finally {
      setPaySaving(false);
    }
  }

  async function openReceipt(paymentId) {
    setReceiptOpen(true);
    setReceiptLoading(true);
    setReceiptData(null);
    try {
      const res = await api.get(`/payments/${paymentId}/receipt`);
      setReceiptData(res.receipt);
    } catch (err) {
      showToast(err.message || 'Unable to load receipt.', 'error');
      setReceiptOpen(false);
    } finally {
      setReceiptLoading(false);
    }
  }

  function openStatusModal(payment) {
    setStatusTarget(payment);
    setNextStatus('Refunded');
    setStatusNotes('');
    setStatusError('');
  }

  async function handleUpdatePaymentStatus(e) {
    e.preventDefault();
    if (!statusTarget) return;
    setStatusError('');

    if (statusNotes.trim().length < 3) {
      setStatusError('Please enter a brief reason (at least 3 characters).');
      return;
    }

    setStatusSaving(true);
    try {
      await api.patch(`/payments/${statusTarget.payment_id}/status`, {
        payment_status: nextStatus,
        notes: statusNotes.trim(),
      });
      showToast(`Payment #${statusTarget.payment_id} marked as ${nextStatus}.`, 'info');
      setStatusTarget(null);
      fetchPayments();
    } catch (err) {
      setStatusError(err.message || 'Failed to update payment status.');
    } finally {
      setStatusSaving(false);
    }
  }

  const columns = [
    {
      key: 'payment_id',
      header: 'Receipt #',
      sortable: true,
      render: (p) => (
        <span className="font-mono text-xs font-semibold text-[#0F172A]">
          #{p.payment_id}
        </span>
      ),
    },
    {
      key: 'member_name',
      header: 'Member',
      sortable: true,
      render: (p) => (
        <div>
          <p className="font-medium text-[#0F172A]">{p.member_name}</p>
          <p className="text-xs text-[#64748B]">
            {p.plan_name} (Sub #{p.subscription_id})
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      render: (p) => (
        <span className="font-semibold tabular-nums text-[#0F172A]">
          {formatMoney(p.amount, currency)}
        </span>
      ),
    },
    {
      key: 'payment_method',
      header: 'Method',
      render: (p) => (
        <div>
          <p className="text-sm text-[#0F172A]">{p.payment_method}</p>
          {p.reference_number && (
            <p className="text-xs text-[#64748B] font-mono">{p.reference_number}</p>
          )}
        </div>
      ),
    },
    {
      key: 'payment_date',
      header: 'Date',
      sortable: true,
      render: (p) => (
        <span className="text-sm tabular-nums text-[#475569]">
          {formatDateTime(p.payment_date)}
        </span>
      ),
    },
    {
      key: 'payment_status',
      header: 'Status',
      sortable: true,
      render: (p) => <StatusBadge status={p.payment_status} />,
    },
    {
      key: 'recorded_by_name',
      header: 'Recorded By',
      render: (p) => (
        <span className="text-sm text-[#475569]">{p.recorded_by_name}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openReceipt(p.payment_id)}
            title="View printable receipt"
          >
            <Receipt className="h-4 w-4 text-[#2563EB]" />
          </Button>
          {isAdmin && p.payment_status === 'Completed' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openStatusModal(p)}
              title="Refund or Void payment (Admin)"
            >
              <RotateCcw className="h-4 w-4 text-[#B91C1C]" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(
    search || methodFilter || statusFilter || startDate || endDate
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        subtitle="Record full or partial subscription payments, print receipts, and audit billing history"
        actions={
          <Button onClick={openRecordModal}>
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        }
      />

      {/* Live Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Collected (Filtered)"
          value={formatMoney(summary.total_collected, currency)}
          subtext="Excludes refunded and voided payments"
          icon={Wallet}
          tone="success"
        />
        <StatCard
          label="Completed Payments"
          value={summary.completed_count}
          subtext="Verified transactions"
          icon={CheckCircle2}
          tone="brand"
        />
        <StatCard
          label="Refunded / Voided"
          value={`${summary.refunded_count} / ${summary.voided_count}`}
          subtext="Audit-preserved reversals"
          icon={Ban}
          tone="default"
        />
      </div>

      <FilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by member, plan, or reference #..."
        showReset={hasFilters}
        onReset={() => {
          setSearch('');
          setMethodFilter('');
          setStatusFilter('');
          setStartDate('');
          setEndDate('');
        }}
      >
        <Select
          aria-label="Filter by payment method"
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="w-36"
        >
          <option value="">All Methods</option>
          <option value="Cash">Cash</option>
          <option value="Card">Card</option>
          <option value="Bank Transfer">Bank Transfer</option>
        </Select>

        <Select
          aria-label="Filter by payment status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-36"
        >
          <option value="">All Statuses</option>
          <option value="Completed">Completed</option>
          <option value="Refunded">Refunded</option>
          <option value="Voided">Voided</option>
        </Select>

        <Input
          type="date"
          aria-label="Start date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="w-36"
        />
        <Input
          type="date"
          aria-label="End date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="w-36"
        />
      </FilterToolbar>

      <ErrorAlert message={pageError} />

      <DataTable
        columns={columns}
        data={payments}
        rowKey={(p) => p.payment_id}
        loading={loading}
        emptyTitle="No payment records found"
        emptyDescription={
          hasFilters
            ? 'No payments match your selected filters.'
            : 'Record a payment against an active or pending subscription.'
        }
      />

      {/* Record Payment Modal */}
      <FormModal
        open={recordOpen}
        onClose={() => !paySaving && setRecordOpen(false)}
        title="Record Payment"
        subtitle="Record a full or partial payment against an unpaid subscription balance"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setRecordOpen(false)}
              disabled={paySaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="record-payment-form"
              loading={paySaving}
              disabled={!subscriptions.length}
            >
              Record Payment
            </Button>
          </>
        }
      >
        <form id="record-payment-form" onSubmit={handleRecordPayment} className="space-y-4">
          <ErrorAlert message={payError} details={payDetails} />

          {!subscriptions.length ? (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#475569]">
              All non-cancelled subscriptions are currently fully paid. Create or renew
              a subscription first to record a new payment.
            </div>
          ) : (
            <>
              <FormField label="Subscription (With Balance)" htmlFor="pay-sub" required>
                <Select
                  id="pay-sub"
                  value={payForm.subscription_id}
                  onChange={(e) => handleSelectSubscription(e.target.value)}
                >
                  <option value="">Select subscription...</option>
                  {subscriptions.map((s) => (
                    <option key={s.subscription_id} value={s.subscription_id}>
                      #{s.subscription_id} · {s.member_name} — {s.plan_name} (Bal:{' '}
                      {formatMoney(s.outstanding_balance, currency)})
                    </option>
                  ))}
                </Select>
              </FormField>

              {selectedSub && (
                <div className="grid grid-cols-3 gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs tabular-nums">
                  <div>
                    <span className="text-[#64748B]">Total Price</span>
                    <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                      {formatMoney(selectedSub.price_snapshot, currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Paid So Far</span>
                    <p className="mt-0.5 text-sm font-semibold text-[#15803D]">
                      {formatMoney(selectedSub.paid_amount, currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Remaining Balance</span>
                    <p className="mt-0.5 text-sm font-semibold text-[#B45309]">
                      {formatMoney(selectedSub.outstanding_balance, currency)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={`Amount (${currency})`} htmlFor="pay-amount" required>
                  <Input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={payForm.amount}
                    onChange={(e) =>
                      setPayForm({ ...payForm, amount: e.target.value })
                    }
                  />
                </FormField>

                <FormField label="Payment Method" htmlFor="pay-method" required>
                  <Select
                    id="pay-method"
                    value={payForm.payment_method}
                    onChange={(e) =>
                      setPayForm({ ...payForm, payment_method: e.target.value })
                    }
                  >
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </Select>
                </FormField>

                <FormField label="Payment Date" htmlFor="pay-date" required>
                  <Input
                    id="pay-date"
                    type="date"
                    max={todayISO()}
                    value={payForm.payment_date}
                    onChange={(e) =>
                      setPayForm({ ...payForm, payment_date: e.target.value })
                    }
                  />
                </FormField>

                <FormField label="Reference #" htmlFor="pay-ref">
                  <Input
                    id="pay-ref"
                    value={payForm.reference_number}
                    onChange={(e) =>
                      setPayForm({ ...payForm, reference_number: e.target.value })
                    }
                    placeholder="Card / transfer ref"
                  />
                </FormField>
              </div>

              <FormField label="Notes" htmlFor="pay-notes">
                <Textarea
                  id="pay-notes"
                  rows={2}
                  value={payForm.notes}
                  onChange={(e) =>
                    setPayForm({ ...payForm, notes: e.target.value })
                  }
                  placeholder="Optional payment remarks"
                />
              </FormField>
            </>
          )}
        </form>
      </FormModal>

      {/* Printable Payment Receipt Modal */}
      <FormModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title="Payment Receipt"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReceiptOpen(false)}>
              Close
            </Button>
            {receiptData && (
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print Receipt
              </Button>
            )}
          </>
        }
      >
        {receiptLoading ? (
          <LoadingState message="Loading receipt..." />
        ) : receiptData ? (
          <div className="space-y-4 text-sm">
            <div className="border-b border-[#E2E8F0] pb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A]">
                  {receiptData.gym?.gym_name || 'Gym MIS'}
                </h3>
                {receiptData.gym?.gym_address && (
                  <p className="text-xs text-[#475569]">{receiptData.gym.gym_address}</p>
                )}
                {receiptData.gym?.gym_phone && (
                  <p className="text-xs text-[#475569] tabular-nums">
                    {receiptData.gym.gym_phone}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="font-mono text-xs font-semibold text-[#64748B]">
                  RECEIPT #{receiptData.payment_id}
                </p>
                <div className="mt-1">
                  <StatusBadge status={receiptData.payment_status} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[#64748B]">Member</p>
                <p className="font-semibold text-[#0F172A] text-sm">
                  {receiptData.member_name}
                </p>
                <p className="text-[#475569] tabular-nums">{receiptData.member_phone}</p>
              </div>
              <div className="text-right">
                <p className="text-[#64748B]">Payment Date</p>
                <p className="font-medium text-[#0F172A] tabular-nums">
                  {formatDateTime(receiptData.payment_date)}
                </p>
                <p className="text-[#475569]">By {receiptData.recorded_by_name}</p>
              </div>
            </div>

            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#475569]">Plan</span>
                <span className="font-medium text-[#0F172A]">
                  {receiptData.plan_name} (Sub #{receiptData.subscription_id})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Period</span>
                <span className="text-[#0F172A]">
                  {formatDate(receiptData.start_date)} → {formatDate(receiptData.end_date)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Method</span>
                <span className="text-[#0F172A]">
                  {receiptData.payment_method}
                  {receiptData.reference_number ? ` (${receiptData.reference_number})` : ''}
                </span>
              </div>
              <div className="border-t border-[#E2E8F0] pt-2 flex justify-between text-base font-bold text-[#0F172A]">
                <span>Amount Paid</span>
                <span>
                  {formatMoney(
                    receiptData.amount,
                    receiptData.gym?.currency_symbol || currency
                  )}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Total Paid / Remaining Balance</span>
                <span>
                  {formatMoney(
                    receiptData.total_paid_for_subscription,
                    receiptData.gym?.currency_symbol || currency
                  )}{' '}
                  /{' '}
                  {formatMoney(
                    receiptData.outstanding_balance,
                    receiptData.gym?.currency_symbol || currency
                  )}
                </span>
              </div>
            </div>

            {receiptData.notes && (
              <p className="text-xs text-[#64748B]">
                <span className="font-semibold">Notes:</span> {receiptData.notes}
              </p>
            )}
          </div>
        ) : null}
      </FormModal>

      {/* Admin Refund / Void Modal */}
      <FormModal
        open={Boolean(statusTarget)}
        onClose={() => !statusSaving && setStatusTarget(null)}
        title={`Reverse Payment #${statusTarget?.payment_id}`}
        subtitle="Payment records are never deleted; mark as Refunded or Voided for auditability"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setStatusTarget(null)}
              disabled={statusSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="payment-status-form"
              variant="danger"
              loading={statusSaving}
            >
              Confirm {nextStatus}
            </Button>
          </>
        }
      >
        <form
          id="payment-status-form"
          onSubmit={handleUpdatePaymentStatus}
          className="space-y-4"
        >
          <ErrorAlert message={statusError} />

          <FormField label="New Status" htmlFor="rev-status" required>
            <Select
              id="rev-status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
            >
              <option value="Refunded">Refunded</option>
              <option value="Voided">Voided</option>
            </Select>
          </FormField>

          <FormField label="Audit Reason" htmlFor="rev-notes" required>
            <Textarea
              id="rev-notes"
              rows={3}
              value={statusNotes}
              onChange={(e) => setStatusNotes(e.target.value)}
              placeholder="Explain why this payment is being refunded or voided..."
            />
          </FormField>
        </form>
      </FormModal>
    </div>
  );
}

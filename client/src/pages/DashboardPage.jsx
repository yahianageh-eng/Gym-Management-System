import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Repeat,
  AlertTriangle,
  Wallet,
  Receipt,
  CalendarX2,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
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
  Card,
  EmptyState,
  ErrorAlert,
  FormField,
  FormModal,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatCard,
  StatusBadge,
} from '../components/ui/index.js';

const PIE_COLORS = ['#2563EB', '#0EA5E9', '#15803D', '#F59E0B', '#64748B'];

export default function DashboardPage() {
  const { isAdmin, gymSettings } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick Renewal Modal state
  const [activePlans, setActivePlans] = useState([]);
  const [renewTarget, setRenewTarget] = useState(null);
  const [renewForm, setRenewForm] = useState({
    plan_id: '',
    start_date: todayISO(),
    payment_amount: '',
    payment_method: 'Cash',
    reference_number: '',
  });
  const [renewError, setRenewError] = useState('');
  const [renewSaving, setRenewSaving] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  async function openQuickRenew(sub) {
    setRenewError('');
    try {
      const res = await api.get('/plans', { is_active: 'true' });
      const plans = res.plans || [];
      setActivePlans(plans);
      const matched = plans.find((p) => p.plan_id === sub.plan_id) || plans[0];
      const defaultStart =
        sub.status === 'Active' && sub.end_date >= todayISO()
          ? addDaysPreview(sub.end_date, 1)
          : todayISO();

      setRenewTarget(sub);
      setRenewForm({
        plan_id: matched ? String(matched.plan_id) : '',
        start_date: defaultStart,
        payment_amount: matched ? String(matched.price) : '',
        payment_method: 'Cash',
        reference_number: '',
      });
    } catch (err) {
      showToast(err.message || 'Failed to load active plans.', 'error');
    }
  }

  async function handleQuickRenew(e) {
    e.preventDefault();
    if (!renewTarget) return;
    setRenewError('');
    setRenewSaving(true);
    try {
      await api.post(`/subscriptions/${renewTarget.subscription_id}/renew`, {
        plan_id: Number(renewForm.plan_id),
        start_date: renewForm.start_date,
        payment: {
          amount: Number(renewForm.payment_amount),
          payment_method: renewForm.payment_method,
          reference_number: renewForm.reference_number.trim() || null,
        },
      });
      setRenewTarget(null);
      showToast(`Subscription renewed for ${renewTarget.member_name}.`, 'success');
      fetchDashboard();
    } catch (err) {
      setRenewError(err.message || 'Renewal failed.');
    } finally {
      setRenewSaving(false);
    }
  }

  const currency = data?.currency_symbol || gymSettings?.currency_symbol || '$';

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard"
          subtitle="Real-time overview of gym operations, memberships, and billing"
        />
        <Card>
          <LoadingState message="Loading dashboard statistics..." />
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard"
          subtitle="Real-time overview of gym operations, memberships, and billing"
          actions={
            <Button variant="secondary" onClick={fetchDashboard}>
              Retry
            </Button>
          }
        />
        <ErrorAlert message={error || 'Unable to load dashboard.'} />
      </div>
    );
  }

  const { kpis } = data;
  const nonZeroPlans = (data.plan_distribution || []).filter(
    (p) => p.active_count > 0
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={`Live operational summary for ${
          gymSettings?.gym_name || 'your gym'
        }`}
        actions={
          <Button variant="secondary" size="sm" onClick={fetchDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {/* Primary KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Members"
          value={kpis.active_members}
          subtext={`${kpis.total_members} total registered`}
          icon={Users}
          tone="brand"
          onClick={() => navigate('/members')}
        />
        <StatCard
          label="Active Subscriptions"
          value={kpis.active_subscriptions}
          subtext={`${kpis.expired_subscriptions} expired`}
          icon={Repeat}
          tone="success"
          onClick={() => navigate('/subscriptions')}
        />
        <StatCard
          label={`Expiring Within ${data.expiry_warning_days} Days`}
          value={kpis.expiring_soon_count}
          subtext={
            kpis.expiring_soon_count > 0
              ? 'Needs renewal outreach'
              : 'All active plans healthy'
          }
          icon={AlertTriangle}
          tone={kpis.expiring_soon_count > 0 ? 'warning' : 'default'}
          onClick={() => navigate('/subscriptions')}
        />
        {isAdmin ? (
          <StatCard
            label="Monthly Revenue"
            value={formatMoney(kpis.monthly_revenue, currency)}
            subtext={`All-time: ${formatMoney(kpis.total_revenue, currency)}`}
            icon={Wallet}
            tone="success"
            onClick={() => navigate('/reports')}
          />
        ) : (
          <StatCard
            label="Payments Today"
            value={kpis.payments_today_count}
            subtext="Completed transactions today"
            icon={Receipt}
            tone="brand"
            onClick={() => navigate('/payments')}
          />
        )}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {isAdmin ? (
          <Card
            title="Monthly Revenue (Last 6 Months)"
            subtitle="Completed payments only — excludes refunded and voided entries"
            className="lg:col-span-7"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.monthly_revenue_series}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${currency}${v}`}
                  />
                  <Tooltip
                    formatter={(val) => [formatMoney(val, currency), 'Revenue']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        ) : (
          <Card
            title="Subscription Status Overview"
            subtitle="Current active vs. expiring and expired memberships"
            className="lg:col-span-7"
          >
            <div className="grid gap-4 sm:grid-cols-3 pt-2">
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Active
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#15803D]">
                  {kpis.active_subscriptions}
                </p>
              </div>
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Expiring Soon
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#B45309]">
                  {kpis.expiring_soon_count}
                </p>
              </div>
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Expired
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#B91C1C]">
                  {kpis.expired_subscriptions}
                </p>
              </div>
            </div>
          </Card>
        )}

        <Card
          title="Active Subscriptions by Plan"
          subtitle="Current plan distribution"
          className="lg:col-span-5"
        >
          {nonZeroPlans.length ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroPlans}
                    dataKey="active_count"
                    nameKey="plan_name"
                    cx="50%"
                    cy="46%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {nonZeroPlans.map((entry, idx) => (
                      <Cell
                        key={entry.plan_id}
                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [`${val} active`, 'Subscribers']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No active plans yet"
              description="Enroll members into plans to see plan distribution."
            />
          )}
        </Card>
      </div>

      {/* Expiring Soon & Expired Alerts Table */}
      <Card
        title="Subscription Alerts — Expiring Soon & Expired"
        subtitle={`Active plans ending within ${data.expiry_warning_days} days and expired active members`}
        bodyClassName="p-0"
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/subscriptions')}
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      >
        {data.expiring_soon.length ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F1F5F9]">
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Member
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Plan
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    End Date
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Status
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {data.expiring_soon.map((sub) => (
                  <tr key={sub.subscription_id} className="h-12 hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3">
                      <p className="font-medium text-[#0F172A]">{sub.member_name}</p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {sub.member_phone}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-[#0F172A]">{sub.plan_name}</td>
                    <td className="px-5 py-3 tabular-nums text-[#475569]">
                      {formatDate(sub.end_date)}
                    </td>
                    <td className="px-5 py-3">
                      {sub.status === 'Active' ? (
                        <StatusBadge
                          status="Expiring Soon"
                          label={`Expires in ${sub.days_remaining}d`}
                        />
                      ) : (
                        <StatusBadge status="Expired" />
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openQuickRenew(sub)}
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#2563EB]" />
                        Renew
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={CalendarX2}
            title="No urgent subscription alerts"
            description="No active subscriptions are expiring within the configured warning window."
          />
        )}
      </Card>

      {/* Recent Payments & Recent Members */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Recent Payments"
          subtitle="Latest 5 recorded transactions"
          bodyClassName="p-0"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate('/payments')}>
              All payments
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        >
          {data.recent_payments.length ? (
            <div className="divide-y divide-[#E2E8F0]">
              {data.recent_payments.map((pay) => (
                <div
                  key={pay.payment_id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#0F172A]">
                      {pay.member_name}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {pay.plan_name} · {pay.payment_method} ·{' '}
                      {formatDateTime(pay.payment_date)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="font-semibold tabular-nums text-[#0F172A]">
                      {formatMoney(pay.amount, currency)}
                    </p>
                    <StatusBadge status={pay.payment_status} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No payments recorded"
              description="Recorded payments will appear here."
            />
          )}
        </Card>

        <Card
          title="Recent Members"
          subtitle="Latest 5 registered members"
          bodyClassName="p-0"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate('/members')}>
              All members
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        >
          {data.recent_members.length ? (
            <div className="divide-y divide-[#E2E8F0]">
              {data.recent_members.map((m) => (
                <div
                  key={m.member_id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#0F172A]">
                      {m.full_name}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {m.phone} · Joined {formatDate(m.join_date)}
                    </p>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No members yet"
              description="Newly registered members will appear here."
            />
          )}
        </Card>
      </div>

      {/* Quick Renewal Modal */}
      <FormModal
        open={Boolean(renewTarget)}
        onClose={() => !renewSaving && setRenewTarget(null)}
        title={`Renew Subscription — ${renewTarget?.member_name || ''}`}
        subtitle="Creates a renewed subscription and records payment atomically"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setRenewTarget(null)}
              disabled={renewSaving}
            >
              Cancel
            </Button>
            <Button type="submit" form="quick-renew-form" loading={renewSaving}>
              Confirm Renewal
            </Button>
          </>
        }
      >
        <form id="quick-renew-form" onSubmit={handleQuickRenew} className="space-y-4">
          <ErrorAlert message={renewError} />

          <FormField label="Membership Plan" htmlFor="qr-plan" required>
            <Select
              id="qr-plan"
              value={renewForm.plan_id}
              onChange={(e) => {
                const p = activePlans.find(
                  (item) => String(item.plan_id) === e.target.value
                );
                setRenewForm((prev) => ({
                  ...prev,
                  plan_id: e.target.value,
                  payment_amount: p ? String(p.price) : prev.payment_amount,
                }));
              }}
            >
              {activePlans.map((p) => (
                <option key={p.plan_id} value={p.plan_id}>
                  {p.plan_name} ({p.duration_days}d ·{' '}
                  {formatMoney(p.price, currency)})
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Start Date" htmlFor="qr-start" required>
              <Input
                id="qr-start"
                type="date"
                value={renewForm.start_date}
                onChange={(e) =>
                  setRenewForm({ ...renewForm, start_date: e.target.value })
                }
              />
            </FormField>

            <FormField label={`Payment (${currency})`} htmlFor="qr-amt" required>
              <Input
                id="qr-amt"
                type="number"
                step="0.01"
                min="0.01"
                value={renewForm.payment_amount}
                onChange={(e) =>
                  setRenewForm({ ...renewForm, payment_amount: e.target.value })
                }
              />
            </FormField>

            <FormField label="Payment Method" htmlFor="qr-method" required>
              <Select
                id="qr-method"
                value={renewForm.payment_method}
                onChange={(e) =>
                  setRenewForm({ ...renewForm, payment_method: e.target.value })
                }
              >
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </Select>
            </FormField>

            <FormField label="Reference #" htmlFor="qr-ref">
              <Input
                id="qr-ref"
                value={renewForm.reference_number}
                onChange={(e) =>
                  setRenewForm({
                    ...renewForm,
                    reference_number: e.target.value,
                  })
                }
                placeholder="Optional"
              />
            </FormField>
          </div>
        </form>
      </FormModal>
    </div>
  );
}

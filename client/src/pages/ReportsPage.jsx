import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Printer,
  Wallet,
  RotateCcw,
  CheckCircle2,
  Ban,
  Repeat,
  AlertTriangle,
  Dumbbell,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatDateTime, formatMoney } from '../utils/format.js';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorAlert,
  FilterToolbar,
  Input,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../components/ui/index.js';

function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val == null ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { gymSettings } = useAuth();
  const { showToast } = useToast();
  const currency = gymSettings?.currency_symbol || '$';

  const [activeTab, setActiveTab] = useState('revenue'); // 'revenue' | 'subscriptions' | 'trainers'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [revenueData, setRevenueData] = useState(null);
  const [subsData, setSubsData] = useState(null);
  const [trainersData, setTrainersData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      };
      if (activeTab === 'revenue') {
        const res = await api.get('/reports/revenue', params);
        setRevenueData(res);
      } else if (activeTab === 'subscriptions') {
        const res = await api.get('/reports/subscriptions', params);
        setSubsData(res);
      } else {
        const res = await api.get('/reports/trainers');
        setTrainersData(res);
      }
    } catch (err) {
      setError(err.message || 'Failed to load report.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, startDate, endDate]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  function handleExportCsv() {
    if (activeTab === 'revenue' && revenueData) {
      downloadCsv(
        'gym-revenue-report.csv',
        ['Receipt #', 'Member', 'Plan', 'Amount', 'Method', 'Status', 'Date', 'Recorded By'],
        revenueData.payments.map((p) => [
          p.payment_id,
          p.member_name,
          p.plan_name,
          p.amount,
          p.payment_method,
          p.payment_status,
          p.payment_date,
          p.recorded_by_name,
        ])
      );
      showToast('Revenue report exported to CSV.', 'success');
    } else if (activeTab === 'subscriptions' && subsData) {
      downloadCsv(
        'gym-subscriptions-report.csv',
        ['Sub #', 'Member', 'Phone', 'Plan', 'Start Date', 'End Date', 'Status'],
        subsData.expiring_and_expired.map((s) => [
          s.subscription_id,
          s.member_name,
          s.member_phone,
          s.plan_name,
          s.start_date,
          s.end_date,
          s.status,
        ])
      );
      showToast('Subscriptions report exported to CSV.', 'success');
    } else if (activeTab === 'trainers' && trainersData) {
      downloadCsv(
        'gym-trainer-workload-report.csv',
        ['Trainer', 'Specialization', 'Phone', 'Status', 'Active Clients', 'Total Clients'],
        trainersData.trainers.map((t) => [
          t.full_name,
          t.specialization,
          t.phone,
          t.status,
          t.active_clients,
          t.total_clients,
        ])
      );
      showToast('Trainer workload report exported to CSV.', 'success');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Management reports aggregated directly from SQLite operational records"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print
            </Button>
          </>
        }
      />

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0]">
        {[
          { id: 'revenue', label: 'Revenue Report' },
          { id: 'subscriptions', label: 'Subscriptions & Plans' },
          { id: 'trainers', label: 'Trainer Workload' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`pb-2.5 px-1 text-sm font-medium border-b-2 -mb-px cursor-pointer ${
              activeTab === tab.id
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Date Range Filter (for Revenue & Subscriptions) */}
      {activeTab !== 'trainers' && (
        <FilterToolbar
          showReset={Boolean(startDate || endDate)}
          onReset={() => {
            setStartDate('');
            setEndDate('');
          }}
        >
          <div className="flex items-center gap-2">
            <label htmlFor="rep-start" className="text-xs font-medium text-[#475569]">
              From
            </label>
            <Input
              id="rep-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-40"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="rep-end" className="text-xs font-medium text-[#475569]">
              To
            </label>
            <Input
              id="rep-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-40"
            />
          </div>
        </FilterToolbar>
      )}

      <ErrorAlert message={error} />

      {loading ? (
        <Card>
          <LoadingState message="Generating report..." />
        </Card>
      ) : activeTab === 'revenue' && revenueData ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Net Revenue"
              value={formatMoney(revenueData.summary.net_revenue, currency)}
              subtext={`${revenueData.summary.completed_count} completed payments`}
              icon={Wallet}
              tone="success"
            />
            <StatCard
              label="Refunded"
              value={formatMoney(revenueData.summary.refunded_total, currency)}
              subtext={`${revenueData.summary.refunded_count} refunded`}
              icon={RotateCcw}
              tone="warning"
            />
            <StatCard
              label="Voided"
              value={formatMoney(revenueData.summary.voided_total, currency)}
              subtext={`${revenueData.summary.voided_count} voided`}
              icon={Ban}
              tone="danger"
            />
            <StatCard
              label="Completed Count"
              value={revenueData.summary.completed_count}
              subtext="Verified collections"
              icon={CheckCircle2}
              tone="brand"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card
              title="Monthly Revenue Trend"
              subtitle="Completed payments grouped by month"
              className="lg:col-span-7"
            >
              {revenueData.monthly_revenue.length ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueData.monthly_revenue}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: '#475569', fontSize: 12 }} />
                      <YAxis
                        tick={{ fill: '#475569', fontSize: 12 }}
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
                        dataKey="total_amount"
                        name="Revenue"
                        fill="#2563EB"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={44}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  title="No revenue in selected range"
                  description="Adjust the date filters to view monthly totals."
                />
              )}
            </Card>

            <Card
              title="Breakdown by Payment Method & Plan"
              subtitle="Completed collections"
              className="lg:col-span-5"
            >
              <div className="space-y-5 text-sm">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                    By Payment Method
                  </p>
                  {revenueData.by_method.length ? (
                    <div className="space-y-2">
                      {revenueData.by_method.map((m) => (
                        <div
                          key={m.payment_method}
                          className="flex items-center justify-between rounded-md border border-[#E2E8F0] px-3 py-2"
                        >
                          <span className="font-medium text-[#0F172A]">
                            {m.payment_method}{' '}
                            <span className="text-xs text-[#64748B]">
                              ({m.payment_count})
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatMoney(m.total_amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#94A3B8]">No records</p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                    By Membership Plan
                  </p>
                  {revenueData.by_plan.length ? (
                    <div className="space-y-2">
                      {revenueData.by_plan.map((p) => (
                        <div
                          key={p.plan_id}
                          className="flex items-center justify-between rounded-md border border-[#E2E8F0] px-3 py-2"
                        >
                          <span className="font-medium text-[#0F172A]">
                            {p.plan_name}{' '}
                            <span className="text-xs text-[#64748B]">
                              ({p.payment_count})
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatMoney(p.total_amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#94A3B8]">No records</p>
                  )}
                </div>
              </div>
            </Card>
          </div>

          <Card title="Payment History (Filtered)" bodyClassName="p-0">
            <DataTable
              data={revenueData.payments}
              rowKey={(p) => p.payment_id}
              columns={[
                {
                  key: 'payment_id',
                  header: 'Receipt #',
                  render: (p) => <span className="font-mono text-xs">#{p.payment_id}</span>,
                },
                { key: 'member_name', header: 'Member', sortable: true },
                { key: 'plan_name', header: 'Plan' },
                {
                  key: 'amount',
                  header: 'Amount',
                  sortable: true,
                  render: (p) => (
                    <span className="font-semibold tabular-nums">
                      {formatMoney(p.amount, currency)}
                    </span>
                  ),
                },
                { key: 'payment_method', header: 'Method' },
                {
                  key: 'payment_date',
                  header: 'Date',
                  render: (p) => (
                    <span className="tabular-nums text-[#475569]">
                      {formatDateTime(p.payment_date)}
                    </span>
                  ),
                },
                {
                  key: 'payment_status',
                  header: 'Status',
                  render: (p) => <StatusBadge status={p.payment_status} />,
                },
              ]}
            />
          </Card>
        </div>
      ) : activeTab === 'subscriptions' && subsData ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Subscriptions"
              value={subsData.stats.total}
              icon={Repeat}
              tone="brand"
            />
            <StatCard
              label="Active"
              value={subsData.stats.active}
              icon={CheckCircle2}
              tone="success"
            />
            <StatCard
              label={`Expiring (≤ ${subsData.expiry_warning_days}d)`}
              value={subsData.stats.expiring_soon}
              icon={AlertTriangle}
              tone="warning"
            />
            <StatCard
              label="Expired / Cancelled"
              value={`${subsData.stats.expired} / ${subsData.stats.cancelled}`}
              icon={Ban}
              tone="danger"
            />
          </div>

          <Card
            title="Membership Plan Distribution"
            subtitle="Active vs. total subscriptions per plan"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subsData.plan_distribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="plan_name" tick={{ fill: '#475569', fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="active_subscriptions"
                    name="Active"
                    fill="#15803D"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="total_subscriptions"
                    name="Total Historical"
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card
            title="Expiring & Expired Memberships (Renewal Outreach)"
            bodyClassName="p-0"
          >
            <DataTable
              data={subsData.expiring_and_expired}
              rowKey={(s) => s.subscription_id}
              columns={[
                { key: 'member_name', header: 'Member', sortable: true },
                {
                  key: 'member_phone',
                  header: 'Phone',
                  render: (s) => <span className="tabular-nums">{s.member_phone}</span>,
                },
                { key: 'plan_name', header: 'Plan' },
                {
                  key: 'end_date',
                  header: 'End Date',
                  sortable: true,
                  render: (s) => (
                    <span className="tabular-nums">{formatDate(s.end_date)}</span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (s) => (
                    <StatusBadge
                      status={s.status === 'Active' ? 'Expiring Soon' : s.status}
                    />
                  ),
                },
              ]}
            />
          </Card>
        </div>
      ) : activeTab === 'trainers' && trainersData ? (
        <div className="space-y-6">
          <Card
            title="Trainer Workload Comparison"
            subtitle="Active assigned clients vs. total historical assignments"
          >
            {trainersData.trainers.length ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trainersData.trainers}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="full_name" tick={{ fill: '#475569', fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="active_clients"
                      name="Active Clients"
                      fill="#2563EB"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={38}
                    />
                    <Bar
                      dataKey="total_clients"
                      name="Total Historical"
                      fill="#94A3B8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={38}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={Dumbbell}
                title="No trainers found"
                description="Add trainers to monitor coaching workloads."
              />
            )}
          </Card>

          <Card title="Trainer Workload Breakdown" bodyClassName="p-0">
            <DataTable
              data={trainersData.trainers}
              rowKey={(t) => t.trainer_id}
              columns={[
                { key: 'full_name', header: 'Trainer', sortable: true },
                { key: 'specialization', header: 'Specialization' },
                {
                  key: 'phone',
                  header: 'Phone',
                  render: (t) => <span className="tabular-nums">{t.phone}</span>,
                },
                {
                  key: 'active_clients',
                  header: 'Active Clients',
                  sortable: true,
                  render: (t) => (
                    <span className="font-semibold tabular-nums">{t.active_clients}</span>
                  ),
                },
                {
                  key: 'total_clients',
                  header: 'Total Clients',
                  sortable: true,
                  render: (t) => <span className="tabular-nums">{t.total_clients}</span>,
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (t) => <StatusBadge status={t.status} />,
                },
              ]}
            />
          </Card>
        </div>
      ) : null}
    </div>
  );
}

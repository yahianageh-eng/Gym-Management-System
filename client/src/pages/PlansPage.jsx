import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Archive, RotateCcw, Info } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatMoney } from '../utils/format.js';
import {
  Button,
  ConfirmDialog,
  DataTable,
  ErrorAlert,
  FilterToolbar,
  FormField,
  FormModal,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/index.js';

const EMPTY_FORM = {
  plan_name: '',
  duration_days: '30',
  price: '',
  description: '',
};

export default function PlansPage() {
  const { isAdmin, gymSettings } = useAuth();
  const { showToast } = useToast();
  const currency = gymSettings?.currency_symbol || '$';

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [formDetails, setFormDetails] = useState(null);
  const [saving, setSaving] = useState(false);

  // Confirm Deactivate / Reactivate
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await api.get('/plans', {
        search: search.trim(),
        is_active: activeFilter,
      });
      setPlans(res.plans || []);
    } catch (err) {
      setPageError(err.message || 'Failed to load membership plans.');
    } finally {
      setLoading(false);
    }
  }, [search, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchPlans, 150);
    return () => clearTimeout(timer);
  }, [fetchPlans]);

  function openCreate() {
    setEditingPlan(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormDetails(null);
    setModalOpen(true);
  }

  function openEdit(plan) {
    setEditingPlan(plan);
    setForm({
      plan_name: plan.plan_name || '',
      duration_days: String(plan.duration_days ?? ''),
      price: String(plan.price ?? ''),
      description: plan.description || '',
    });
    setFormError('');
    setFormDetails(null);
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setFormDetails(null);

    if (!form.plan_name.trim() || !form.duration_days || form.price === '') {
      setFormError('Plan name, duration in days, and price are required.');
      return;
    }

    const payload = {
      plan_name: form.plan_name.trim(),
      duration_days: Number(form.duration_days),
      price: Number(form.price),
      description: form.description.trim() || null,
    };

    setSaving(true);
    try {
      if (editingPlan) {
        await api.put(`/plans/${editingPlan.plan_id}`, payload);
        showToast('Membership plan updated.', 'success');
      } else {
        await api.post('/plans', payload);
        showToast('Membership plan created.', 'success');
      }
      setModalOpen(false);
      fetchPlans();
    } catch (err) {
      setFormError(err.message || 'Unable to save membership plan.');
      setFormDetails(err.details || null);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive() {
    if (!confirmTarget) return;
    setConfirmLoading(true);
    try {
      if (confirmTarget.is_active) {
        await api.delete(`/plans/${confirmTarget.plan_id}`);
        showToast(`"${confirmTarget.plan_name}" has been deactivated.`, 'info');
      } else {
        await api.put(`/plans/${confirmTarget.plan_id}`, { is_active: true });
        showToast(`"${confirmTarget.plan_name}" has been reactivated.`, 'success');
      }
      setConfirmTarget(null);
      fetchPlans();
    } catch (err) {
      showToast(err.message || 'Action failed.', 'error');
    } finally {
      setConfirmLoading(false);
    }
  }

  const columns = [
    {
      key: 'plan_name',
      header: 'Plan Name',
      sortable: true,
      render: (p) => (
        <div>
          <p className="font-medium text-[#0F172A]">{p.plan_name}</p>
          <p className="text-xs text-[#64748B] line-clamp-1">
            {p.description || 'No description'}
          </p>
        </div>
      ),
    },
    {
      key: 'duration_days',
      header: 'Duration',
      sortable: true,
      render: (p) => (
        <span className="tabular-nums text-[#0F172A]">{p.duration_days} days</span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      sortable: true,
      render: (p) => (
        <span className="font-semibold tabular-nums text-[#0F172A]">
          {formatMoney(p.price, currency)}
        </span>
      ),
    },
    {
      key: 'active_subscribers',
      header: 'Active Subscribers',
      sortable: true,
      render: (p) => (
        <div className="tabular-nums">
          <span className="font-medium text-[#0F172A]">{p.active_subscribers}</span>
          <span className="ml-1.5 text-xs text-[#64748B]">
            ({p.total_subscriptions} total)
          </span>
        </div>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      render: (p) => (
        <StatusBadge status={p.is_active ? 'Active' : 'Inactive'} />
      ),
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            render: (p) => (
              <div className="inline-flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEdit(p)}
                  title="Edit plan"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmTarget(p)}
                  title={p.is_active ? 'Deactivate plan' : 'Reactivate plan'}
                >
                  {p.is_active ? (
                    <Archive className="h-4 w-4 text-[#B91C1C]" />
                  ) : (
                    <RotateCcw className="h-4 w-4 text-[#15803D]" />
                  )}
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const hasFilters = Boolean(search || activeFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership Plans"
        subtitle={
          isAdmin
            ? 'Configure gym membership packages, durations, and pricing'
            : 'View available gym membership packages and pricing'
        }
        actions={
          isAdmin ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Plan
            </Button>
          ) : null
        }
      />

      <FilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search plans by name or description..."
        showReset={hasFilters}
        onReset={() => {
          setSearch('');
          setActiveFilter('');
        }}
      >
        <Select
          aria-label="Filter plans by status"
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          className="w-40"
        >
          <option value="">All Plans</option>
          <option value="true">Active Plans</option>
          <option value="false">Archived Plans</option>
        </Select>
      </FilterToolbar>

      <ErrorAlert message={pageError} />

      <DataTable
        columns={columns}
        data={plans}
        rowKey={(p) => p.plan_id}
        loading={loading}
        emptyTitle="No membership plans found"
        emptyDescription={
          hasFilters
            ? 'Try adjusting your search or filter.'
            : 'Create your first membership plan to enroll members.'
        }
        emptyAction={
          isAdmin && !hasFilters ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Plan
            </Button>
          ) : null
        }
      />

      {/* Add / Edit Plan Modal (Admin only) */}
      <FormModal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingPlan ? 'Edit Membership Plan' : 'Create Membership Plan'}
        subtitle={
          editingPlan
            ? `Updating "${editingPlan.plan_name}"`
            : 'Define package duration and current fee'
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" form="plan-form" loading={saving}>
              {editingPlan ? 'Save Changes' : 'Create Plan'}
            </Button>
          </>
        }
      >
        <form id="plan-form" onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} details={formDetails} />

          {editingPlan && (
            <div className="flex items-start gap-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs text-[#1D4ED8]">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Price changes apply only to future subscriptions. Historical
                subscriptions retain their original price snapshot.
              </span>
            </div>
          )}

          <FormField label="Plan Name" htmlFor="plan-name" required>
            <Input
              id="plan-name"
              value={form.plan_name}
              onChange={(e) => setForm({ ...form, plan_name: e.target.value })}
              placeholder="e.g. Monthly Standard"
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Duration (Days)" htmlFor="plan-days" required>
              <Input
                id="plan-days"
                type="number"
                min="1"
                max="3650"
                value={form.duration_days}
                onChange={(e) =>
                  setForm({ ...form, duration_days: e.target.value })
                }
              />
            </FormField>

            <FormField label={`Price (${currency})`} htmlFor="plan-price" required>
              <Input
                id="plan-price"
                type="number"
                step="0.01"
                min="0"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="45.00"
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="plan-desc">
            <Textarea
              id="plan-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Included gym access, classes, or amenities..."
            />
          </FormField>
        </form>
      </FormModal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => !confirmLoading && setConfirmTarget(null)}
        onConfirm={handleToggleActive}
        loading={confirmLoading}
        variant={confirmTarget?.is_active ? 'danger' : 'primary'}
        title={
          confirmTarget?.is_active
            ? 'Deactivate Membership Plan'
            : 'Reactivate Membership Plan'
        }
        confirmLabel={confirmTarget?.is_active ? 'Deactivate Plan' : 'Reactivate'}
        message={
          confirmTarget?.is_active
            ? `Deactivating "${confirmTarget?.plan_name}" hides it from new enrollments while keeping all ${confirmTarget?.total_subscriptions} existing subscription record(s) intact.`
            : `Make "${confirmTarget?.plan_name}" available for new member enrollments again?`
        }
      />
    </div>
  );
}

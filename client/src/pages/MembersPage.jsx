import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Eye,
  Pencil,
  UserX,
  UserCheck,
  Phone,
  Mail,
  Calendar,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatDateTime, formatMoney } from '../utils/format.js';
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
  Textarea,
} from '../components/ui/index.js';

const EMPTY_FORM = {
  full_name: '',
  gender: '',
  date_of_birth: '',
  phone: '',
  email: '',
  address: '',
  emergency_contact: '',
};

export default function MembersPage() {
  const { gymSettings } = useAuth();
  const { showToast } = useToast();
  const currency = gymSettings?.currency_symbol || '$';

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [formDetails, setFormDetails] = useState(null);
  const [saving, setSaving] = useState(false);

  // Confirm Deactivate / Reactivate
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailTab, setDetailTab] = useState('subscriptions');

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await api.get('/members', {
        search: search.trim(),
        status: statusFilter,
      });
      setMembers(res.members || []);
    } catch (err) {
      setPageError(err.message || 'Failed to load members.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchMembers, 150);
    return () => clearTimeout(timer);
  }, [fetchMembers]);

  function openCreate() {
    setEditingMember(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormDetails(null);
    setModalOpen(true);
  }

  function openEdit(member) {
    setEditingMember(member);
    setForm({
      full_name: member.full_name || '',
      gender: member.gender || '',
      date_of_birth: member.date_of_birth || '',
      phone: member.phone || '',
      email: member.email || '',
      address: member.address || '',
      emergency_contact: member.emergency_contact || '',
    });
    setFormError('');
    setFormDetails(null);
    setModalOpen(true);
  }

  async function openDetail(memberId) {
    setDrawerOpen(true);
    setDetailTab('subscriptions');
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api.get(`/members/${memberId}`);
      setDetailData(res);
    } catch (err) {
      showToast(err.message || 'Failed to load member details.', 'error');
      setDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setFormDetails(null);

    if (!form.full_name.trim() || !form.phone.trim() || !form.emergency_contact.trim()) {
      setFormError('Full name, phone number, and emergency contact are required.');
      return;
    }

    const payload = {
      full_name: form.full_name.trim(),
      gender: form.gender || null,
      date_of_birth: form.date_of_birth || null,
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      emergency_contact: form.emergency_contact.trim(),
    };

    setSaving(true);
    try {
      if (editingMember) {
        await api.put(`/members/${editingMember.member_id}`, payload);
        showToast('Member updated successfully.', 'success');
      } else {
        await api.post('/members', payload);
        showToast('Member registered successfully.', 'success');
      }
      setModalOpen(false);
      fetchMembers();
      if (drawerOpen && detailData?.member?.member_id === editingMember?.member_id) {
        openDetail(editingMember.member_id);
      }
    } catch (err) {
      setFormError(err.message || 'Unable to save member.');
      setFormDetails(err.details || null);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus() {
    if (!confirmTarget) return;
    setConfirmLoading(true);
    try {
      if (confirmTarget.status === 'Active') {
        await api.delete(`/members/${confirmTarget.member_id}`);
        showToast(`${confirmTarget.full_name} has been deactivated.`, 'info');
      } else {
        await api.put(`/members/${confirmTarget.member_id}`, { status: 'Active' });
        showToast(`${confirmTarget.full_name} has been reactivated.`, 'success');
      }
      setConfirmTarget(null);
      fetchMembers();
    } catch (err) {
      showToast(err.message || 'Status update failed.', 'error');
    } finally {
      setConfirmLoading(false);
    }
  }

  const columns = [
    {
      key: 'full_name',
      header: 'Member',
      sortable: true,
      render: (m) => (
        <div>
          <p className="font-medium text-[#0F172A]">{m.full_name}</p>
          <p className="text-xs text-[#64748B] tabular-nums">ID #{m.member_id}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Contact',
      render: (m) => (
        <div className="space-y-0.5">
          <p className="text-sm tabular-nums text-[#0F172A]">{m.phone}</p>
          <p className="text-xs text-[#64748B]">{m.email || 'No email'}</p>
        </div>
      ),
    },
    {
      key: 'active_plan_name',
      header: 'Current Plan',
      render: (m) =>
        m.active_plan_name ? (
          <div>
            <p className="text-sm font-medium text-[#0F172A]">{m.active_plan_name}</p>
            <p className="text-xs text-[#64748B] tabular-nums">
              Ends {formatDate(m.active_subscription_end_date)}
            </p>
          </div>
        ) : (
          <span className="text-xs text-[#94A3B8]">No active plan</span>
        ),
    },
    {
      key: 'active_trainer_name',
      header: 'Trainer',
      render: (m) =>
        m.active_trainer_name ? (
          <span className="text-sm text-[#0F172A]">{m.active_trainer_name}</span>
        ) : (
          <span className="text-xs text-[#94A3B8]">Unassigned</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (m) => <StatusBadge status={m.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (m) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDetail(m.member_id)}
            title="View member profile"
          >
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openEdit(m)}
            title="Edit member"
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmTarget(m)}
            title={m.status === 'Active' ? 'Deactivate member' : 'Reactivate member'}
          >
            {m.status === 'Active' ? (
              <UserX className="h-4 w-4 text-[#B91C1C]" />
            ) : (
              <UserCheck className="h-4 w-4 text-[#15803D]" />
            )}
          </Button>
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(search || statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members Management"
        subtitle="Register gym members, manage profiles, and inspect subscription & payment history"
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Member
          </Button>
        }
      />

      <FilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, phone, or email..."
        showReset={hasFilters}
        onReset={() => {
          setSearch('');
          setStatusFilter('');
        }}
      >
        <Select
          aria-label="Filter by member status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-36"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>
      </FilterToolbar>

      <ErrorAlert message={pageError} />

      <DataTable
        columns={columns}
        data={members}
        rowKey={(m) => m.member_id}
        loading={loading}
        emptyTitle="No members found"
        emptyDescription={
          hasFilters
            ? 'No members match your current search or status filter.'
            : 'Register your first gym member to get started.'
        }
        emptyAction={
          !hasFilters ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Member
            </Button>
          ) : null
        }
      />

      {/* Add / Edit Member Modal */}
      <FormModal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingMember ? 'Edit Member' : 'Register New Member'}
        subtitle={
          editingMember
            ? `Updating profile for ${editingMember.full_name}`
            : 'Enter member personal and emergency contact information'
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
            <Button type="submit" form="member-form" loading={saving}>
              {editingMember ? 'Save Changes' : 'Register Member'}
            </Button>
          </>
        }
      >
        <form id="member-form" onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} details={formDetails} />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="m-name" required>
              <Input
                id="m-name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Alex Rivera"
              />
            </FormField>

            <FormField label="Phone Number" htmlFor="m-phone" required>
              <Input
                id="m-phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1-555-0101"
              />
            </FormField>

            <FormField label="Email" htmlFor="m-email">
              <Input
                id="m-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="member@example.com"
              />
            </FormField>

            <FormField label="Gender" htmlFor="m-gender">
              <Select
                id="m-gender"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="">Not specified</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </FormField>

            <FormField label="Date of Birth" htmlFor="m-dob">
              <Input
                id="m-dob"
                type="date"
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              />
            </FormField>

            <FormField label="Emergency Contact" htmlFor="m-emergency" required>
              <Input
                id="m-emergency"
                value={form.emergency_contact}
                onChange={(e) =>
                  setForm({ ...form, emergency_contact: e.target.value })
                }
                placeholder="Name & phone number"
              />
            </FormField>
          </div>

          <FormField label="Address" htmlFor="m-address">
            <Textarea
              id="m-address"
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street address"
            />
          </FormField>
        </form>
      </FormModal>

      {/* Deactivate / Reactivate Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => !confirmLoading && setConfirmTarget(null)}
        onConfirm={handleToggleStatus}
        loading={confirmLoading}
        variant={confirmTarget?.status === 'Active' ? 'danger' : 'primary'}
        title={
          confirmTarget?.status === 'Active'
            ? 'Deactivate Member'
            : 'Reactivate Member'
        }
        confirmLabel={
          confirmTarget?.status === 'Active' ? 'Deactivate' : 'Reactivate'
        }
        message={
          confirmTarget?.status === 'Active'
            ? `Are you sure you want to deactivate ${confirmTarget?.full_name}? Their historical subscriptions, payments, and trainer records will be preserved, and they cannot be enrolled in new plans while inactive.`
            : `Reactivate ${confirmTarget?.full_name} so they can be enrolled in plans and assigned trainers again?`
        }
      />

      {/* 360-Degree Member Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={detailData?.member?.full_name || 'Member Profile'}
        subtitle={
          detailData?.member
            ? `Member #${detailData.member.member_id} · Joined ${formatDate(
                detailData.member.join_date
              )}`
            : ''
        }
        headerActions={
          detailData?.member && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openEdit(detailData.member)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          )
        }
      >
        {detailLoading ? (
          <LoadingState message="Loading member profile..." />
        ) : detailData ? (
          <div className="space-y-6">
            {/* Profile Summary */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Profile Summary
                </span>
                <StatusBadge status={detailData.member.status} />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 text-sm">
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <Phone className="h-4 w-4 text-[#64748B]" />
                  <span className="tabular-nums">{detailData.member.phone}</span>
                </div>
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <Mail className="h-4 w-4 text-[#64748B]" />
                  <span className="truncate">{detailData.member.email || '—'}</span>
                </div>
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <Calendar className="h-4 w-4 text-[#64748B]" />
                  <span className="tabular-nums">
                    DOB: {formatDate(detailData.member.date_of_birth)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <ShieldAlert className="h-4 w-4 text-[#64748B]" />
                  <span className="truncate">
                    {detailData.member.emergency_contact}
                  </span>
                </div>
              </div>
              {detailData.member.address && (
                <div className="flex items-start gap-2 text-sm text-[#475569] pt-1 border-t border-[#E2E8F0]">
                  <MapPin className="h-4 w-4 text-[#64748B] mt-0.5 shrink-0" />
                  <span>{detailData.member.address}</span>
                </div>
              )}
            </div>

            {/* History Tabs */}
            <div>
              <div className="flex border-b border-[#E2E8F0] gap-4">
                {[
                  {
                    id: 'subscriptions',
                    label: `Subscriptions (${detailData.subscriptions.length})`,
                  },
                  {
                    id: 'payments',
                    label: `Payments (${detailData.payments.length})`,
                  },
                  {
                    id: 'trainers',
                    label: `Trainers (${detailData.trainer_assignments.length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className={`pb-2.5 text-sm font-medium border-b-2 -mb-px cursor-pointer ${
                      detailTab === tab.id
                        ? 'border-[#2563EB] text-[#2563EB]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-3">
                {detailTab === 'subscriptions' &&
                  (detailData.subscriptions.length ? (
                    detailData.subscriptions.map((sub) => (
                      <div
                        key={sub.subscription_id}
                        className="rounded-md border border-[#E2E8F0] p-3.5 text-sm space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0F172A]">
                            {sub.plan_name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={sub.payment_state} />
                            <StatusBadge status={sub.status} />
                          </div>
                        </div>
                        <p className="text-xs text-[#475569] tabular-nums">
                          {formatDate(sub.start_date)} → {formatDate(sub.end_date)}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#475569] tabular-nums pt-1">
                          <span>Price: {formatMoney(sub.price_snapshot, currency)}</span>
                          <span>Paid: {formatMoney(sub.paid_amount, currency)}</span>
                          <span>
                            Balance: {formatMoney(sub.outstanding_balance, currency)}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-[#64748B] py-4 text-center">
                      No subscription history yet.
                    </p>
                  ))}

                {detailTab === 'payments' &&
                  (detailData.payments.length ? (
                    detailData.payments.map((pay) => (
                      <div
                        key={pay.payment_id}
                        className="rounded-md border border-[#E2E8F0] p-3.5 text-sm space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold tabular-nums text-[#0F172A]">
                            {formatMoney(pay.amount, currency)}
                          </span>
                          <StatusBadge status={pay.payment_status} />
                        </div>
                        <p className="text-xs text-[#475569]">
                          {pay.plan_name} · {pay.payment_method}
                          {pay.reference_number ? ` · Ref: ${pay.reference_number}` : ''}
                        </p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {formatDateTime(pay.payment_date)} · By {pay.recorded_by_name}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-[#64748B] py-4 text-center">
                      No payment records yet.
                    </p>
                  ))}

                {detailTab === 'trainers' &&
                  (detailData.trainer_assignments.length ? (
                    detailData.trainer_assignments.map((ta) => (
                      <div
                        key={ta.assignment_id}
                        className="rounded-md border border-[#E2E8F0] p-3.5 text-sm space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#0F172A]">
                            {ta.trainer_name}
                          </span>
                          <StatusBadge status={ta.status} />
                        </div>
                        <p className="text-xs text-[#475569]">{ta.specialization}</p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {formatDate(ta.start_date)} →{' '}
                          {ta.end_date ? formatDate(ta.end_date) : 'Present'}
                        </p>
                        {ta.notes && (
                          <p className="text-xs text-[#64748B] italic">{ta.notes}</p>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-[#64748B] py-4 text-center">
                      No trainer assignment history.
                    </p>
                  ))}
              </div>
            </div>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}

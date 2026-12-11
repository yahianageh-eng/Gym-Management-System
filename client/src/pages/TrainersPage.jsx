import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  UserPlus,
  Eye,
  Pencil,
  UserX,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, todayISO } from '../utils/format.js';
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

const EMPTY_TRAINER = {
  full_name: '',
  phone: '',
  email: '',
  specialization: '',
  hire_date: todayISO(),
};

export default function TrainersPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('trainers'); // 'trainers' | 'assignments'

  const [trainers, setTrainers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [activeMembers, setActiveMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assignmentStatusFilter, setAssignmentStatusFilter] = useState('');

  // Add / Edit Trainer Modal (Admin)
  const [trainerModalOpen, setTrainerModalOpen] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState(null);
  const [trainerForm, setTrainerForm] = useState(EMPTY_TRAINER);
  const [trainerError, setTrainerError] = useState('');
  const [trainerDetails, setTrainerDetails] = useState(null);
  const [trainerSaving, setTrainerSaving] = useState(false);

  // Confirm Deactivate / Reactivate Trainer
  const [confirmTrainer, setConfirmTrainer] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Assign Trainer Modal (Staff & Admin)
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    member_id: '',
    trainer_id: '',
    start_date: todayISO(),
    notes: '',
    replace_existing: false,
  });
  const [assignError, setAssignError] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  // End Assignment Confirm
  const [endTarget, setEndTarget] = useState(null);
  const [endLoading, setEndLoading] = useState(false);

  // Trainer Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);

  const fetchTrainers = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await api.get('/trainers', {
        search: search.trim(),
        status: statusFilter,
      });
      setTrainers(res.trainers || []);
    } catch (err) {
      setPageError(err.message || 'Failed to load trainers.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  const fetchAssignments = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await api.get('/trainers/assignments', {
        status: assignmentStatusFilter,
      });
      setAssignments(res.assignments || []);
    } catch (err) {
      setPageError(err.message || 'Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  }, [assignmentStatusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (activeTab === 'trainers') fetchTrainers();
      else fetchAssignments();
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, fetchTrainers, fetchAssignments]);

  const activeTrainers = useMemo(
    () => trainers.filter((t) => t.status === 'Active'),
    [trainers]
  );

  const selectedMember = useMemo(
    () =>
      activeMembers.find(
        (m) => String(m.member_id) === String(assignForm.member_id)
      ),
    [activeMembers, assignForm.member_id]
  );

  function openCreateTrainer() {
    setEditingTrainer(null);
    setTrainerForm({ ...EMPTY_TRAINER, hire_date: todayISO() });
    setTrainerError('');
    setTrainerDetails(null);
    setTrainerModalOpen(true);
  }

  function openEditTrainer(t) {
    setEditingTrainer(t);
    setTrainerForm({
      full_name: t.full_name || '',
      phone: t.phone || '',
      email: t.email || '',
      specialization: t.specialization || '',
      hire_date: formatDate(t.hire_date) === '—' ? todayISO() : formatDate(t.hire_date),
    });
    setTrainerError('');
    setTrainerDetails(null);
    setTrainerModalOpen(true);
  }

  async function handleSaveTrainer(e) {
    e.preventDefault();
    setTrainerError('');
    setTrainerDetails(null);

    if (
      !trainerForm.full_name.trim() ||
      !trainerForm.phone.trim() ||
      !trainerForm.specialization.trim()
    ) {
      setTrainerError('Full name, phone number, and specialization are required.');
      return;
    }

    const payload = {
      full_name: trainerForm.full_name.trim(),
      phone: trainerForm.phone.trim(),
      email: trainerForm.email.trim() || null,
      specialization: trainerForm.specialization.trim(),
      hire_date: trainerForm.hire_date || todayISO(),
    };

    setTrainerSaving(true);
    try {
      if (editingTrainer) {
        await api.put(`/trainers/${editingTrainer.trainer_id}`, payload);
        showToast('Trainer updated successfully.', 'success');
      } else {
        await api.post('/trainers', payload);
        showToast('Trainer added successfully.', 'success');
      }
      setTrainerModalOpen(false);
      fetchTrainers();
    } catch (err) {
      setTrainerError(err.message || 'Unable to save trainer.');
      setTrainerDetails(err.details || null);
    } finally {
      setTrainerSaving(false);
    }
  }

  async function handleToggleTrainerStatus() {
    if (!confirmTrainer) return;
    setConfirmLoading(true);
    try {
      if (confirmTrainer.status === 'Active') {
        await api.delete(`/trainers/${confirmTrainer.trainer_id}`);
        showToast(`${confirmTrainer.full_name} deactivated.`, 'info');
      } else {
        await api.put(`/trainers/${confirmTrainer.trainer_id}`, {
          status: 'Active',
        });
        showToast(`${confirmTrainer.full_name} reactivated.`, 'success');
      }
      setConfirmTrainer(null);
      fetchTrainers();
    } catch (err) {
      showToast(err.message || 'Unable to update trainer status.', 'error');
      setConfirmTrainer(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  async function openAssignModal(preselectedTrainerId = '') {
    setAssignError('');
    try {
      const [membersRes, trainersRes] = await Promise.all([
        api.get('/members', { status: 'Active' }),
        api.get('/trainers', { status: 'Active' }),
      ]);
      setActiveMembers(membersRes.members || []);
      const liveTrainers = trainersRes.trainers || [];
      if (trainers.length === 0) setTrainers(liveTrainers);

      setAssignForm({
        member_id: '',
        trainer_id: preselectedTrainerId
          ? String(preselectedTrainerId)
          : liveTrainers[0]
          ? String(liveTrainers[0].trainer_id)
          : '',
        start_date: todayISO(),
        notes: '',
        replace_existing: false,
      });
      setAssignOpen(true);
    } catch (err) {
      showToast(err.message || 'Failed to load members/trainers.', 'error');
    }
  }

  async function handleAssignTrainer(e) {
    e.preventDefault();
    setAssignError('');

    if (!assignForm.member_id || !assignForm.trainer_id) {
      setAssignError('Please select both an active member and an active trainer.');
      return;
    }

    setAssignSaving(true);
    try {
      await api.post('/trainers/assignments', {
        member_id: Number(assignForm.member_id),
        trainer_id: Number(assignForm.trainer_id),
        start_date: assignForm.start_date,
        notes: assignForm.notes.trim() || null,
        replace_existing: assignForm.replace_existing,
      });
      setAssignOpen(false);
      showToast('Trainer assigned successfully.', 'success');
      fetchTrainers();
      if (activeTab === 'assignments') fetchAssignments();
      if (drawerOpen && detailData?.trainer?.trainer_id) {
        openDetail(detailData.trainer.trainer_id);
      }
    } catch (err) {
      setAssignError(err.message || 'Unable to assign trainer.');
    } finally {
      setAssignSaving(false);
    }
  }

  async function openDetail(trainerId) {
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api.get(`/trainers/${trainerId}`);
      setDetailData(res);
    } catch (err) {
      showToast(err.message || 'Failed to load trainer details.', 'error');
      setDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleEndAssignment() {
    if (!endTarget) return;
    setEndLoading(true);
    try {
      await api.patch(`/trainers/assignments/${endTarget.assignment_id}/end`);
      showToast('Trainer assignment ended.', 'info');
      setEndTarget(null);
      fetchTrainers();
      if (activeTab === 'assignments') fetchAssignments();
      if (drawerOpen && detailData?.trainer?.trainer_id) {
        openDetail(detailData.trainer.trainer_id);
      }
    } catch (err) {
      showToast(err.message || 'Unable to end assignment.', 'error');
    } finally {
      setEndLoading(false);
    }
  }

  const trainerColumns = [
    {
      key: 'full_name',
      header: 'Trainer',
      sortable: true,
      render: (t) => (
        <div>
          <p className="font-medium text-[#0F172A]">{t.full_name}</p>
          <p className="text-xs text-[#64748B] tabular-nums">ID #{t.trainer_id}</p>
        </div>
      ),
    },
    {
      key: 'specialization',
      header: 'Specialization',
      sortable: true,
      render: (t) => <span className="text-sm text-[#0F172A]">{t.specialization}</span>,
    },
    {
      key: 'phone',
      header: 'Contact',
      render: (t) => (
        <div className="space-y-0.5">
          <p className="text-sm tabular-nums text-[#0F172A]">{t.phone}</p>
          <p className="text-xs text-[#64748B]">{t.email || 'No email'}</p>
        </div>
      ),
    },
    {
      key: 'hire_date',
      header: 'Hire Date',
      sortable: true,
      render: (t) => (
        <span className="text-sm tabular-nums text-[#475569]">
          {formatDate(t.hire_date)}
        </span>
      ),
    },
    {
      key: 'active_clients',
      header: 'Active Clients',
      sortable: true,
      render: (t) => (
        <div className="tabular-nums">
          <span className="font-semibold text-[#0F172A]">{t.active_clients}</span>
          <span className="ml-1.5 text-xs text-[#64748B]">
            ({t.total_assignments} total)
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (t) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDetail(t.trainer_id)}
            title="View assigned clients"
          >
            <Eye className="h-4 w-4" />
          </Button>
          {isAdmin && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEditTrainer(t)}
                title="Edit trainer"
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmTrainer(t)}
                title={t.status === 'Active' ? 'Deactivate trainer' : 'Reactivate trainer'}
              >
                {t.status === 'Active' ? (
                  <UserX className="h-4 w-4 text-[#B91C1C]" />
                ) : (
                  <UserCheck className="h-4 w-4 text-[#15803D]" />
                )}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const assignmentColumns = [
    {
      key: 'member_name',
      header: 'Member',
      sortable: true,
      render: (a) => (
        <div>
          <p className="font-medium text-[#0F172A]">{a.member_name}</p>
          <p className="text-xs text-[#64748B] tabular-nums">{a.member_phone}</p>
        </div>
      ),
    },
    {
      key: 'trainer_name',
      header: 'Trainer',
      sortable: true,
      render: (a) => (
        <div>
          <p className="font-medium text-[#0F172A]">{a.trainer_name}</p>
          <p className="text-xs text-[#64748B]">{a.specialization}</p>
        </div>
      ),
    },
    {
      key: 'start_date',
      header: 'Period',
      sortable: true,
      render: (a) => (
        <span className="text-sm tabular-nums text-[#475569]">
          {formatDate(a.start_date)} → {a.end_date ? formatDate(a.end_date) : 'Present'}
        </span>
      ),
    },
    {
      key: 'notes',
      header: 'Notes',
      render: (a) => (
        <span className="text-xs text-[#475569]">{a.notes || '—'}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (a) => <StatusBadge status={a.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (a) =>
        a.status === 'Active' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEndTarget(a)}
          >
            End
          </Button>
        ) : (
          <span className="text-xs text-[#94A3B8]">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trainers & Assignments"
        subtitle="Manage gym coaches, monitor active workloads, and assign trainers to active members"
        actions={
          <>
            <Button variant="secondary" onClick={() => openAssignModal()}>
              <UserPlus className="h-4 w-4" />
              Assign Trainer
            </Button>
            {isAdmin && (
              <Button onClick={openCreateTrainer}>
                <Plus className="h-4 w-4" />
                Add Trainer
              </Button>
            )}
          </>
        }
      />

      {/* View Switch Tabs */}
      <div className="flex gap-2 border-b border-[#E2E8F0]">
        {[
          { id: 'trainers', label: 'Trainers Directory' },
          { id: 'assignments', label: 'Assignment History' },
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

      {activeTab === 'trainers' ? (
        <>
          <FilterToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search trainers by name, specialization, or phone..."
            showReset={Boolean(search || statusFilter)}
            onReset={() => {
              setSearch('');
              setStatusFilter('');
            }}
          >
            <Select
              aria-label="Filter trainers by status"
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
            columns={trainerColumns}
            data={trainers}
            rowKey={(t) => t.trainer_id}
            loading={loading}
            emptyTitle="No trainers found"
            emptyDescription="Add a trainer or adjust your filters."
          />
        </>
      ) : (
        <>
          <FilterToolbar
            showReset={Boolean(assignmentStatusFilter)}
            onReset={() => setAssignmentStatusFilter('')}
          >
            <Select
              aria-label="Filter assignments by status"
              value={assignmentStatusFilter}
              onChange={(e) => setAssignmentStatusFilter(e.target.value)}
              className="w-40"
            >
              <option value="">All Assignments</option>
              <option value="Active">Active</option>
              <option value="Ended">Ended</option>
            </Select>
          </FilterToolbar>

          <ErrorAlert message={pageError} />

          <DataTable
            columns={assignmentColumns}
            data={assignments}
            rowKey={(a) => a.assignment_id}
            loading={loading}
            emptyTitle="No trainer assignments found"
            emptyDescription="Assign an active trainer to an active member to track coaching history."
          />
        </>
      )}

      {/* Add / Edit Trainer Modal (Admin only) */}
      <FormModal
        open={trainerModalOpen}
        onClose={() => !trainerSaving && setTrainerModalOpen(false)}
        title={editingTrainer ? 'Edit Trainer' : 'Add Trainer'}
        subtitle={
          editingTrainer
            ? `Updating profile for ${editingTrainer.full_name}`
            : 'Add a gym coach to the directory'
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setTrainerModalOpen(false)}
              disabled={trainerSaving}
            >
              Cancel
            </Button>
            <Button type="submit" form="trainer-form" loading={trainerSaving}>
              {editingTrainer ? 'Save Changes' : 'Add Trainer'}
            </Button>
          </>
        }
      >
        <form id="trainer-form" onSubmit={handleSaveTrainer} className="space-y-4">
          <ErrorAlert message={trainerError} details={trainerDetails} />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="tr-name" required>
              <Input
                id="tr-name"
                value={trainerForm.full_name}
                onChange={(e) =>
                  setTrainerForm({ ...trainerForm, full_name: e.target.value })
                }
                placeholder="e.g. Coach David Vance"
              />
            </FormField>

            <FormField label="Specialization" htmlFor="tr-spec" required>
              <Input
                id="tr-spec"
                value={trainerForm.specialization}
                onChange={(e) =>
                  setTrainerForm({
                    ...trainerForm,
                    specialization: e.target.value,
                  })
                }
                placeholder="e.g. Strength & Conditioning"
              />
            </FormField>

            <FormField label="Phone" htmlFor="tr-phone" required>
              <Input
                id="tr-phone"
                value={trainerForm.phone}
                onChange={(e) =>
                  setTrainerForm({ ...trainerForm, phone: e.target.value })
                }
                placeholder="+1-555-0201"
              />
            </FormField>

            <FormField label="Email" htmlFor="tr-email">
              <Input
                id="tr-email"
                type="email"
                value={trainerForm.email}
                onChange={(e) =>
                  setTrainerForm({ ...trainerForm, email: e.target.value })
                }
                placeholder="coach@gym.com"
              />
            </FormField>

            <FormField label="Hire Date" htmlFor="tr-hire">
              <Input
                id="tr-hire"
                type="date"
                value={trainerForm.hire_date}
                onChange={(e) =>
                  setTrainerForm({ ...trainerForm, hire_date: e.target.value })
                }
              />
            </FormField>
          </div>
        </form>
      </FormModal>

      {/* Assign Trainer Modal */}
      <FormModal
        open={assignOpen}
        onClose={() => !assignSaving && setAssignOpen(false)}
        title="Assign Trainer to Member"
        subtitle="Member must be active with an active subscription"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setAssignOpen(false)}
              disabled={assignSaving}
            >
              Cancel
            </Button>
            <Button type="submit" form="assign-form" loading={assignSaving}>
              Confirm Assignment
            </Button>
          </>
        }
      >
        <form id="assign-form" onSubmit={handleAssignTrainer} className="space-y-4">
          <ErrorAlert message={assignError} />

          <FormField label="Active Member" htmlFor="as-member" required>
            <Select
              id="as-member"
              value={assignForm.member_id}
              onChange={(e) =>
                setAssignForm({
                  ...assignForm,
                  member_id: e.target.value,
                  replace_existing: false,
                })
              }
            >
              <option value="">Select member...</option>
              {activeMembers.map((m) => (
                <option key={m.member_id} value={m.member_id}>
                  {m.full_name}
                  {m.active_trainer_name
                    ? ` (Current: ${m.active_trainer_name})`
                    : ''}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Active Trainer" htmlFor="as-trainer" required>
            <Select
              id="as-trainer"
              value={assignForm.trainer_id}
              onChange={(e) =>
                setAssignForm({ ...assignForm, trainer_id: e.target.value })
              }
            >
              <option value="">Select trainer...</option>
              {activeTrainers.map((t) => (
                <option key={t.trainer_id} value={t.trainer_id}>
                  {t.full_name} — {t.specialization}
                </option>
              ))}
            </Select>
          </FormField>

          {selectedMember?.active_trainer_name && (
            <div className="rounded-md border border-[#FDE68A] bg-[#FEF3C7] p-3 text-xs text-[#92400E] space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#B45309]" />
                <span>
                  {selectedMember.full_name} is currently assigned to{' '}
                  <strong>{selectedMember.active_trainer_name}</strong>. To
                  reassign, confirm ending the previous assignment below.
                </span>
              </div>
              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignForm.replace_existing}
                  onChange={(e) =>
                    setAssignForm({
                      ...assignForm,
                      replace_existing: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-[#D97706]"
                />
                End previous assignment and reassign automatically
              </label>
            </div>
          )}

          <FormField label="Start Date" htmlFor="as-start" required>
            <Input
              id="as-start"
              type="date"
              value={assignForm.start_date}
              onChange={(e) =>
                setAssignForm({ ...assignForm, start_date: e.target.value })
              }
            />
          </FormField>

          <FormField label="Training Notes" htmlFor="as-notes">
            <Textarea
              id="as-notes"
              rows={2}
              value={assignForm.notes}
              onChange={(e) =>
                setAssignForm({ ...assignForm, notes: e.target.value })
              }
              placeholder="Optional fitness goals or schedule notes"
            />
          </FormField>
        </form>
      </FormModal>

      {/* Deactivate / Reactivate Trainer Confirm */}
      <ConfirmDialog
        open={Boolean(confirmTrainer)}
        onClose={() => !confirmLoading && setConfirmTrainer(null)}
        onConfirm={handleToggleTrainerStatus}
        loading={confirmLoading}
        variant={confirmTrainer?.status === 'Active' ? 'danger' : 'primary'}
        title={
          confirmTrainer?.status === 'Active'
            ? 'Deactivate Trainer'
            : 'Reactivate Trainer'
        }
        confirmLabel={
          confirmTrainer?.status === 'Active' ? 'Deactivate' : 'Reactivate'
        }
        message={
          confirmTrainer?.status === 'Active'
            ? `Deactivate ${confirmTrainer?.full_name}? Note: trainers with active client assignments cannot be deactivated until those assignments are ended.`
            : `Reactivate ${confirmTrainer?.full_name} so they can be assigned to members again?`
        }
      />

      {/* End Assignment Confirm */}
      <ConfirmDialog
        open={Boolean(endTarget)}
        onClose={() => !endLoading && setEndTarget(null)}
        onConfirm={handleEndAssignment}
        loading={endLoading}
        variant="danger"
        title="End Trainer Assignment"
        confirmLabel="End Assignment"
        message={`End the active coaching assignment for ${endTarget?.member_name}? The record will be preserved in assignment history.`}
      />

      {/* Trainer Detail Drawer */}
      <DetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={detailData?.trainer?.full_name || 'Trainer Profile'}
        subtitle={
          detailData?.trainer
            ? `${detailData.trainer.specialization} · Hired ${formatDate(
                detailData.trainer.hire_date
              )}`
            : ''
        }
        headerActions={
          detailData?.trainer?.status === 'Active' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openAssignModal(detailData.trainer.trainer_id)}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Assign
            </Button>
          )
        }
      >
        {detailLoading ? (
          <LoadingState message="Loading trainer assignments..." />
        ) : detailData ? (
          <div className="space-y-6">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center justify-between text-sm">
              <div>
                <p className="font-medium text-[#0F172A] tabular-nums">
                  {detailData.trainer.phone}
                </p>
                <p className="text-xs text-[#64748B]">
                  {detailData.trainer.email || 'No email'}
                </p>
              </div>
              <StatusBadge status={detailData.trainer.status} />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                Active Clients ({detailData.active_assignments.length})
              </h3>
              {detailData.active_assignments.length ? (
                <div className="space-y-2.5">
                  {detailData.active_assignments.map((a) => (
                    <div
                      key={a.assignment_id}
                      className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] p-3.5 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-[#0F172A]">
                          {a.member_name}
                        </p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          Since {formatDate(a.start_date)}
                          {a.notes ? ` · ${a.notes}` : ''}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEndTarget(a)}
                      >
                        End
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#64748B] py-4 text-center border border-dashed border-[#E2E8F0] rounded-md">
                  No active clients assigned.
                </p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                Past Assignments ({detailData.past_assignments.length})
              </h3>
              {detailData.past_assignments.length ? (
                <div className="space-y-2.5">
                  {detailData.past_assignments.map((a) => (
                    <div
                      key={a.assignment_id}
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#0F172A]">
                          {a.member_name}
                        </span>
                        <StatusBadge status={a.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                        {formatDate(a.start_date)} → {formatDate(a.end_date)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#94A3B8]">No ended assignments.</p>
              )}
            </div>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  Save,
  Plus,
  Pencil,
  UserX,
  UserCheck,
  Lock,
  Info,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate } from '../utils/format.js';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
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

const EMPTY_STAFF = {
  full_name: '',
  username: '',
  password: '',
  role: 'Staff',
};

export default function SettingsPage() {
  const { user, isAdmin, refreshSettings } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'users' | 'password'

  // Gym Profile state
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileForm, setProfileForm] = useState({
    gym_name: '',
    gym_phone: '',
    gym_address: '',
    currency_symbol: '$',
    expiry_warning_days: '7',
  });
  const [profileError, setProfileError] = useState('');
  const [profileDetails, setProfileDetails] = useState(null);
  const [profileSaving, setProfileSaving] = useState(false);

  // Staff Accounts state (Admin only)
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState(EMPTY_STAFF);
  const [userFormError, setUserFormError] = useState('');
  const [userFormDetails, setUserFormDetails] = useState(null);
  const [userSaving, setUserSaving] = useState(false);
  const [confirmUser, setConfirmUser] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Change Password state
  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwdError, setPwdError] = useState('');
  const [pwdDetails, setPwdDetails] = useState(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  const loadGymSettings = useCallback(async () => {
    setProfileLoading(true);
    setProfileError('');
    try {
      const res = await api.get('/settings');
      const s = res.settings;
      setProfileForm({
        gym_name: s.gym_name || '',
        gym_phone: s.gym_phone || '',
        gym_address: s.gym_address || '',
        currency_symbol: s.currency_symbol || '$',
        expiry_warning_days: String(s.expiry_warning_days ?? 7),
      });
    } catch (err) {
      setProfileError(err.message || 'Failed to load gym settings.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    setUsersError('');
    try {
      const res = await api.get('/users', {
        search: userSearch.trim(),
        role: userRoleFilter,
      });
      setUsers(res.users || []);
    } catch (err) {
      setUsersError(err.message || 'Failed to load staff accounts.');
    } finally {
      setUsersLoading(false);
    }
  }, [isAdmin, userSearch, userRoleFilter]);

  useEffect(() => {
    loadGymSettings();
  }, [loadGymSettings]);

  useEffect(() => {
    if (activeTab === 'users' && isAdmin) {
      const timer = setTimeout(loadUsers, 150);
      return () => clearTimeout(timer);
    }
  }, [activeTab, isAdmin, loadUsers]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!isAdmin) return;
    setProfileError('');
    setProfileDetails(null);

    if (!profileForm.gym_name.trim() || !profileForm.currency_symbol.trim()) {
      setProfileError('Gym name and currency symbol are required.');
      return;
    }

    setProfileSaving(true);
    try {
      await api.put('/settings', {
        gym_name: profileForm.gym_name.trim(),
        gym_phone: profileForm.gym_phone.trim() || null,
        gym_address: profileForm.gym_address.trim() || null,
        currency_symbol: profileForm.currency_symbol.trim(),
        expiry_warning_days: Number(profileForm.expiry_warning_days),
      });
      await refreshSettings();
      await loadGymSettings();
      showToast('Gym settings updated successfully.', 'success');
    } catch (err) {
      setProfileError(err.message || 'Unable to update settings.');
      setProfileDetails(err.details || null);
    } finally {
      setProfileSaving(false);
    }
  }

  function openCreateUser() {
    setEditingUser(null);
    setUserForm(EMPTY_STAFF);
    setUserFormError('');
    setUserFormDetails(null);
    setUserModalOpen(true);
  }

  function openEditUser(u) {
    setEditingUser(u);
    setUserForm({
      full_name: u.full_name || '',
      username: u.username || '',
      password: '',
      role: u.role || 'Staff',
    });
    setUserFormError('');
    setUserFormDetails(null);
    setUserModalOpen(true);
  }

  async function handleSaveUser(e) {
    e.preventDefault();
    setUserFormError('');
    setUserFormDetails(null);

    if (!userForm.full_name.trim() || !userForm.username.trim()) {
      setUserFormError('Full name and username are required.');
      return;
    }
    if (!editingUser && userForm.password.length < 8) {
      setUserFormError('Password must be at least 8 characters long.');
      return;
    }

    setUserSaving(true);
    try {
      if (editingUser) {
        const payload = {
          full_name: userForm.full_name.trim(),
          username: userForm.username.trim(),
          role: userForm.role,
        };
        if (userForm.password) payload.password = userForm.password;
        await api.put(`/users/${editingUser.user_id}`, payload);
        showToast('Staff account updated.', 'success');
      } else {
        await api.post('/users', {
          full_name: userForm.full_name.trim(),
          username: userForm.username.trim(),
          password: userForm.password,
          role: userForm.role,
        });
        showToast('Staff account created.', 'success');
      }
      setUserModalOpen(false);
      loadUsers();
    } catch (err) {
      setUserFormError(err.message || 'Unable to save staff account.');
      setUserFormDetails(err.details || null);
    } finally {
      setUserSaving(false);
    }
  }

  async function handleToggleUserStatus() {
    if (!confirmUser) return;
    setConfirmLoading(true);
    try {
      if (confirmUser.is_active) {
        await api.delete(`/users/${confirmUser.user_id}`);
        showToast(`${confirmUser.full_name} deactivated.`, 'info');
      } else {
        await api.put(`/users/${confirmUser.user_id}`, { is_active: true });
        showToast(`${confirmUser.full_name} reactivated.`, 'success');
      }
      setConfirmUser(null);
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Unable to update staff status.', 'error');
      setConfirmUser(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwdError('');
    setPwdDetails(null);

    if (!pwdForm.current_password || !pwdForm.new_password) {
      setPwdError('Please fill out all password fields.');
      return;
    }
    if (pwdForm.new_password.length < 8) {
      setPwdError('New password must be at least 8 characters long.');
      return;
    }
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      setPwdError('New password and confirmation do not match.');
      return;
    }

    setPwdSaving(true);
    try {
      await api.put('/auth/change-password', {
        current_password: pwdForm.current_password,
        new_password: pwdForm.new_password,
      });
      setPwdForm({ current_password: '', new_password: '', confirm_password: '' });
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setPwdError(err.message || 'Failed to update password.');
      setPwdDetails(err.details || null);
    } finally {
      setPwdSaving(false);
    }
  }

  const tabs = [
    { id: 'profile', label: 'Gym Profile' },
    ...(isAdmin ? [{ id: 'users', label: 'Staff Accounts' }] : []),
    { id: 'password', label: 'Change Password' },
  ];

  const userColumns = [
    {
      key: 'full_name',
      header: 'Staff Member',
      sortable: true,
      render: (u) => (
        <div>
          <p className="font-medium text-[#0F172A]">
            {u.full_name}
            {u.user_id === user?.user_id && (
              <span className="ml-1.5 text-xs text-[#2563EB]">(You)</span>
            )}
          </p>
          <p className="text-xs text-[#64748B] font-mono">@{u.username}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortable: true,
      render: (u) => <StatusBadge status={u.role} />,
    },
    {
      key: 'is_active',
      header: 'Status',
      render: (u) => (
        <StatusBadge status={u.is_active ? 'Active' : 'Inactive'} />
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      render: (u) => (
        <span className="text-sm tabular-nums text-[#475569]">
          {formatDate(u.created_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => {
        const isSelf = u.user_id === user?.user_id;
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditUser(u)}
              title="Edit account"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isSelf}
              onClick={() => setConfirmUser(u)}
              title={
                isSelf
                  ? 'Cannot deactivate your own account'
                  : u.is_active
                  ? 'Deactivate account'
                  : 'Reactivate account'
              }
            >
              {u.is_active ? (
                <UserX className="h-4 w-4 text-[#B91C1C]" />
              ) : (
                <UserCheck className="h-4 w-4 text-[#15803D]" />
              )}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle={
          isAdmin
            ? 'Configure gym profile, manage staff accounts, and update your password'
            : 'View gym information and manage your account password'
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0]">
        {tabs.map((tab) => (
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

      {/* Tab 1: Gym Profile */}
      {activeTab === 'profile' && (
        <Card
          title="Gym Profile & Operational Settings"
          subtitle="Displayed across receipts, dashboard alerts, and management reports"
        >
          {profileLoading ? (
            <LoadingState message="Loading gym settings..." />
          ) : (
            <form onSubmit={handleSaveProfile} className="max-w-2xl space-y-4">
              <ErrorAlert message={profileError} details={profileDetails} />

              {!isAdmin && (
                <div className="flex items-start gap-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs text-[#1D4ED8]">
                  <Info className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Read-only view. Only Administrators can modify gym profile
                    settings.
                  </span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Gym Name" htmlFor="set-name" required>
                  <Input
                    id="set-name"
                    disabled={!isAdmin}
                    value={profileForm.gym_name}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, gym_name: e.target.value })
                    }
                  />
                </FormField>

                <FormField label="Gym Phone" htmlFor="set-phone">
                  <Input
                    id="set-phone"
                    disabled={!isAdmin}
                    value={profileForm.gym_phone}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, gym_phone: e.target.value })
                    }
                  />
                </FormField>

                <FormField label="Currency Symbol" htmlFor="set-curr" required>
                  <Input
                    id="set-curr"
                    disabled={!isAdmin}
                    value={profileForm.currency_symbol}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        currency_symbol: e.target.value,
                      })
                    }
                  />
                </FormField>

                <FormField
                  label="Expiry Warning Window (Days)"
                  htmlFor="set-warn"
                  required
                  helper="Flags active subscriptions expiring within 1–90 days"
                >
                  <Input
                    id="set-warn"
                    type="number"
                    min="1"
                    max="90"
                    disabled={!isAdmin}
                    value={profileForm.expiry_warning_days}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        expiry_warning_days: e.target.value,
                      })
                    }
                  />
                </FormField>
              </div>

              <FormField label="Gym Address" htmlFor="set-addr">
                <Input
                  id="set-addr"
                  disabled={!isAdmin}
                  value={profileForm.gym_address}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      gym_address: e.target.value,
                    })
                  }
                />
              </FormField>

              {isAdmin && (
                <div className="pt-2">
                  <Button type="submit" loading={profileSaving}>
                    <Save className="h-4 w-4" />
                    Save Settings
                  </Button>
                </div>
              )}
            </form>
          )}
        </Card>
      )}

      {/* Tab 2: Staff Accounts (Admin Only) */}
      {activeTab === 'users' && isAdmin && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={openCreateUser}>
              <Plus className="h-4 w-4" />
              Add Staff Account
            </Button>
          </div>

          <FilterToolbar
            searchValue={userSearch}
            onSearchChange={setUserSearch}
            searchPlaceholder="Search staff by name or username..."
            showReset={Boolean(userSearch || userRoleFilter)}
            onReset={() => {
              setUserSearch('');
              setUserRoleFilter('');
            }}
          >
            <Select
              aria-label="Filter by role"
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value)}
              className="w-36"
            >
              <option value="">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Staff">Staff</option>
            </Select>
          </FilterToolbar>

          <ErrorAlert message={usersError} />

          <DataTable
            columns={userColumns}
            data={users}
            rowKey={(u) => u.user_id}
            loading={usersLoading}
            emptyTitle="No staff accounts found"
            emptyDescription="Create a staff account or adjust your filters."
          />
        </div>
      )}

      {/* Tab 3: Change Password */}
      {activeTab === 'password' && (
        <Card
          title="Change Account Password"
          subtitle={`Signed in as ${user?.full_name} (@${user?.username})`}
        >
          <form
            onSubmit={handleChangePassword}
            className="max-w-md space-y-4"
            noValidate
          >
            <ErrorAlert message={pwdError} details={pwdDetails} />

            <FormField label="Current Password" htmlFor="pwd-current" required>
              <Input
                id="pwd-current"
                type="password"
                autoComplete="current-password"
                value={pwdForm.current_password}
                onChange={(e) =>
                  setPwdForm({ ...pwdForm, current_password: e.target.value })
                }
              />
            </FormField>

            <FormField
              label="New Password"
              htmlFor="pwd-new"
              required
              helper="Minimum 8 characters"
            >
              <Input
                id="pwd-new"
                type="password"
                autoComplete="new-password"
                value={pwdForm.new_password}
                onChange={(e) =>
                  setPwdForm({ ...pwdForm, new_password: e.target.value })
                }
              />
            </FormField>

            <FormField
              label="Confirm New Password"
              htmlFor="pwd-confirm"
              required
            >
              <Input
                id="pwd-confirm"
                type="password"
                autoComplete="new-password"
                value={pwdForm.confirm_password}
                onChange={(e) =>
                  setPwdForm({ ...pwdForm, confirm_password: e.target.value })
                }
              />
            </FormField>

            <Button type="submit" loading={pwdSaving}>
              <Lock className="h-4 w-4" />
              Update Password
            </Button>
          </form>
        </Card>
      )}

      {/* Add / Edit Staff Account Modal (Admin only) */}
      <FormModal
        open={userModalOpen}
        onClose={() => !userSaving && setUserModalOpen(false)}
        title={editingUser ? 'Edit Staff Account' : 'Create Staff Account'}
        subtitle={
          editingUser
            ? `Updating @${editingUser.username}`
            : 'Grant Admin or Staff console access'
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setUserModalOpen(false)}
              disabled={userSaving}
            >
              Cancel
            </Button>
            <Button type="submit" form="staff-user-form" loading={userSaving}>
              {editingUser ? 'Save Changes' : 'Create Account'}
            </Button>
          </>
        }
      >
        <form id="staff-user-form" onSubmit={handleSaveUser} className="space-y-4">
          <ErrorAlert message={userFormError} details={userFormDetails} />

          <FormField label="Full Name" htmlFor="u-name" required>
            <Input
              id="u-name"
              value={userForm.full_name}
              onChange={(e) =>
                setUserForm({ ...userForm, full_name: e.target.value })
              }
              placeholder="e.g. Tariq Mansour"
            />
          </FormField>

          <FormField label="Username" htmlFor="u-username" required>
            <Input
              id="u-username"
              value={userForm.username}
              onChange={(e) =>
                setUserForm({ ...userForm, username: e.target.value })
              }
              placeholder="e.g. staff_tariq"
            />
          </FormField>

          <FormField label="Role" htmlFor="u-role" required>
            <Select
              id="u-role"
              value={userForm.role}
              disabled={editingUser?.user_id === user?.user_id}
              onChange={(e) =>
                setUserForm({ ...userForm, role: e.target.value })
              }
            >
              <option value="Staff">Staff</option>
              <option value="Admin">Admin</option>
            </Select>
          </FormField>

          <FormField
            label={editingUser ? 'Reset Password (Optional)' : 'Password'}
            htmlFor="u-password"
            required={!editingUser}
            helper={
              editingUser
                ? 'Leave blank to keep existing password (min 8 chars if changing)'
                : 'Minimum 8 characters'
            }
          >
            <Input
              id="u-password"
              type="password"
              value={userForm.password}
              onChange={(e) =>
                setUserForm({ ...userForm, password: e.target.value })
              }
            />
          </FormField>
        </form>
      </FormModal>

      {/* Deactivate / Reactivate Staff Confirm */}
      <ConfirmDialog
        open={Boolean(confirmUser)}
        onClose={() => !confirmLoading && setConfirmUser(null)}
        onConfirm={handleToggleUserStatus}
        loading={confirmLoading}
        variant={confirmUser?.is_active ? 'danger' : 'primary'}
        title={
          confirmUser?.is_active
            ? 'Deactivate Staff Account'
            : 'Reactivate Staff Account'
        }
        confirmLabel={confirmUser?.is_active ? 'Deactivate' : 'Reactivate'}
        message={
          confirmUser?.is_active
            ? `Deactivate ${confirmUser?.full_name} (@${confirmUser?.username})? They will immediately lose access to the system, while all historical records they created remain preserved.`
            : `Reactivate ${confirmUser?.full_name} (@${confirmUser?.username}) so they can sign in again?`
        }
      />
    </div>
  );
}

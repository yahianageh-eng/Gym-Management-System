import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Repeat,
  Receipt,
  Dumbbell,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from './ui/index.js';

const CORE_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/plans', label: 'Membership Plans', icon: CreditCard },
  { to: '/subscriptions', label: 'Subscriptions', icon: Repeat },
  { to: '/payments', label: 'Payments', icon: Receipt },
  { to: '/trainers', label: 'Trainers', icon: Dumbbell },
];

const SYSTEM_NAV = [
  { to: '/reports', label: 'Reports', icon: BarChart3, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings, adminOnly: false },
];

const ROUTE_TITLES = {
  '/dashboard': 'Dashboard',
  '/members': 'Members Management',
  '/plans': 'Membership Plans',
  '/subscriptions': 'Subscriptions',
  '/payments': 'Payments',
  '/trainers': 'Trainers',
  '/reports': 'Reports & Analytics',
  '/settings': 'Settings',
};

export function AppShell() {
  const { user, gymSettings, isAdmin, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Gym MIS';
  const visibleSystemNav = SYSTEM_NAV.filter((item) => !item.adminOnly || isAdmin);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    showToast('Signed out successfully.', 'info');
    navigate('/login', { replace: true });
  }

  function renderNavLink(item) {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={() => setSidebarOpen(false)}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
            isActive
              ? 'bg-[#EFF6FF] text-[#2563EB]'
              : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
          }`
        }
      >
        <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
        <span>{item.label}</span>
      </NavLink>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#2563EB] text-white">
            <Dumbbell className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#0F172A]">
              {gymSettings?.gym_name || 'Gym MIS'}
            </p>
            <p className="text-[11px] font-medium text-[#64748B]">Admin Console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Operations
          </p>
          {CORE_NAV.map(renderNavLink)}
        </div>

        <div className="space-y-1 border-t border-[#E2E8F0] pt-4">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            {isAdmin ? 'Administration' : 'Account'}
          </p>
          {visibleSystemNav.map(renderNavLink)}
        </div>
      </nav>

      <div className="border-t border-[#E2E8F0] p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#475569] hover:bg-[#FEE2E2] hover:text-[#B91C1C] transition-colors cursor-pointer"
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop persistent sidebar (240px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col border-r border-[#E2E8F0] bg-white z-20">
        {sidebarContent}
      </aside>

      {/* Mobile responsive drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 flex w-60 max-w-[80vw] flex-col border-r border-[#E2E8F0] bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex flex-1 flex-col lg:pl-60 min-w-0">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-1.5 text-[#475569] hover:bg-[#F1F5F9] lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-[#0F172A]">
              {pageTitle}
            </span>
          </div>

          <div className="relative flex items-center gap-3">
            <StatusBadge status={user?.role} />
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <UserCircle2 className="h-4 w-4 text-[#64748B]" />
              <span className="hidden sm:inline font-medium">{user?.full_name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-11 z-20 w-52 rounded-lg border border-[#E2E8F0] bg-white py-1.5 shadow-lg">
                  <div className="border-b border-[#E2E8F0] px-3.5 py-2">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {user?.full_name}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      @{user?.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    Settings
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-[#B91C1C] hover:bg-[#FEE2E2]/50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

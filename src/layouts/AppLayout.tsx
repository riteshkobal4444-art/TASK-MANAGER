import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  Settings,
  Users,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/validation';

interface NavItem {
  to: string;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  matchPaths?: string[];
}

interface AppLayoutProps {
  children: React.ReactNode;
  maxWidthClass?: string;
  mobileBackTo?: { to: string; label: string };
  mobileHeaderAction?: React.ReactNode;
}

export function AppLayout({
  children,
  maxWidthClass = 'max-w-6xl',
  mobileBackTo,
  mobileHeaderAction,
}: AppLayoutProps) {
  const { profile, isAdmin } = useAuth();
  const location = useLocation();

  const adminNav: NavItem[] = [
    { to: '/dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
    {
      to: '/tasks',
      label: 'All Tasks',
      mobileLabel: 'Tasks',
      icon: ClipboardCheck,
      matchPaths: ['/tasks'],
    },
    { to: '/calendar', label: 'Calendar', mobileLabel: 'Cal', icon: CalendarDays },
    { to: '/my-tasks', label: 'My Tasks', mobileLabel: 'Mine', icon: CheckCircle2 },
    { to: '/volunteers', label: 'Volunteers', mobileLabel: 'Team', icon: Users },
    { to: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
  ];

  const volunteerNav: NavItem[] = [
    {
      to: '/my-tasks',
      label: 'My Tasks',
      mobileLabel: 'My Tasks',
      icon: CheckCircle2,
      matchPaths: ['/tasks/'],
    },
    { to: '/calendar', label: 'Calendar', mobileLabel: 'Calendar', icon: CalendarDays },
    { to: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
  ];

  const navItems = isAdmin ? adminNav : volunteerNav;
  const initials = getInitials(profile?.name || 'GF');
  const avatarBg = isAdmin ? 'bg-primary text-on-primary' : 'bg-secondary text-on-secondary';

  const isItemActive = (item: NavItem) => {
    if (location.pathname === item.to) return true;
    if (item.matchPaths) {
      return item.matchPaths.some((prefix) => location.pathname.startsWith(prefix));
    }
    return false;
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[244px] lg:shrink-0 lg:flex-col lg:justify-between chrome-sidebar min-h-screen sticky top-0 h-screen p-gutter-md">
        <div className="flex flex-col gap-gutter-lg">
          <Link
            to={isAdmin ? '/dashboard' : '/my-tasks'}
            className="btn-press flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm hover:bg-surface-container-low/75 group"
          >
            <div className="group-hover:scale-[1.04] transition-transform duration-200">
              <BrandMark size="md" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md text-on-surface leading-tight whitespace-nowrap truncate">
                Garad Foundation
              </span>
              <span className="font-label text-label-sm text-on-surface-variant whitespace-nowrap">
                Task Workspace
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`btn-press flex items-center gap-gutter-sm min-h-[42px] px-gutter-sm py-gutter-xs rounded-sm font-label text-label-lg whitespace-nowrap shrink-0 transition-all duration-150 ${
                    active
                      ? 'nav-item-active'
                      : 'text-on-surface-variant hover:bg-surface-container-low/80 hover:text-on-surface hover:translate-x-[2px]'
                  }`}
                >
                  <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <Link
          to="/settings"
          className="surface-card surface-card-interactive flex items-center gap-gutter-sm p-gutter-sm rounded-sm"
        >
          <div
            className={`w-9 h-9 rounded-full ${avatarBg} flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_6px_-2px_rgba(0,53,110,0.3)]`}
          >
            <span className="font-label text-label-md">{initials}</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-md text-on-surface truncate">
              {profile?.name || 'Team Member'}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {isAdmin ? 'Admin' : 'Volunteer'}
            </span>
          </div>
        </Link>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 chrome-topbar px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm min-h-[56px]">
        {mobileBackTo ? (
          <Link
            to={mobileBackTo.to}
            className="btn-press inline-flex items-center gap-gutter-xs text-on-surface-variant hover:text-on-surface min-h-[40px] whitespace-nowrap shrink-0"
          >
            <ArrowLeft size={20} aria-hidden="true" />
            <span className="font-label text-label-lg">{mobileBackTo.label}</span>
          </Link>
        ) : (
          <Link
            to={isAdmin ? '/dashboard' : '/my-tasks'}
            className="btn-press flex items-center gap-gutter-sm min-w-0"
          >
            <BrandMark size="sm" />
            <span className="font-title text-title-md text-on-surface truncate">
              Garad Foundation
            </span>
          </Link>
        )}

        {mobileHeaderAction ?? (
          <Link
            to="/settings"
            aria-label="Account settings"
            className={`btn-press w-9 h-9 rounded-full ${avatarBg} flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_6px_-2px_rgba(0,53,110,0.3)]`}
          >
            <span className="font-label text-label-sm">{initials}</span>
          </Link>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-gutter-md py-gutter-lg lg:px-gutter-xl lg:py-gutter-xl pb-24 lg:pb-gutter-xl">
        <div
          key={location.pathname}
          className={`${maxWidthClass} mx-auto flex flex-col gap-gutter-lg animate-page-enter`}
        >
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 chrome-bottombar px-1 py-gutter-xs grid ${
          isAdmin ? 'grid-cols-6' : 'grid-cols-3'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={`btn-press flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-0 px-0.5 rounded-sm whitespace-nowrap ${
                active ? 'text-primary bg-primary-container/65' : 'text-on-surface-variant'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span
                className={`font-label truncate max-w-full ${
                  isAdmin ? 'text-[10px] leading-tight sm:text-label-sm' : 'text-label-sm'
                }`}
              >
                {item.mobileLabel}
              </span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

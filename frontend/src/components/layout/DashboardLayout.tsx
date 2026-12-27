import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Briefcase,
  ChevronDown,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { cn, getInitials } from '@/lib/utils';
import { Logo } from '@/components/shared/Logo';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  phaseBadge?: string;
}

const mainNavItems: NavItem[] = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Find Jobs', to: '/dashboard/jobs', icon: Search },
  { label: 'My Resumes', to: '/dashboard/resumes', icon: FileText },
  { label: 'AI Matching', to: '/dashboard/matching', icon: Sparkles },
  { label: 'AI Observability', to: '/dashboard/ai-observability', icon: Activity },
  { label: 'Applications', to: '/dashboard/applications', icon: Briefcase, phaseBadge: 'Soon' },
  { label: 'Notifications', to: '/dashboard/notifications', icon: Bell },
];

const accountNavItems: NavItem[] = [
  { label: 'Profile', to: '/dashboard/profile', icon: User },
  { label: 'Settings', to: '/dashboard/settings', icon: Settings },
];

export function DashboardLayout() {
  const { user, tenant, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out successfully');
    navigate('/login', { replace: true });
  };

  const renderNavLink = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={() => setMobileMenuOpen(false)}
        className={({ isActive }) =>
          cn(
            'group flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150',
            isActive
              ? 'bg-indigo-50 text-indigo-700 shadow-xs ring-1 ring-inset ring-indigo-100'
              : 'text-navy-600 hover:bg-navy-100/80 hover:text-navy-900'
          )
        }
      >
        {({ isActive }) => (
          <>
            <span className="flex items-center gap-2.5">
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0 transition-colors',
                  isActive ? 'text-indigo-600' : 'text-navy-400 group-hover:text-navy-700'
                )}
              />
              <span>{item.label}</span>
            </span>
            {item.phaseBadge && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                  isActive
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-navy-100 text-navy-500'
                )}
              >
                {item.phaseBadge}
              </span>
            )}
          </>
        )}
      </NavLink>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-navy-200/70 px-5">
        <Logo to="/dashboard" size="sm" />
        <button
          type="button"
          className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-100 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Active Workspace Chip */}
      <div className="px-4 pt-4">
        <div className="rounded-xl border border-navy-200/80 bg-navy-50/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-navy-900">
              {tenant?.name ?? 'Personal Workspace'}
            </span>
            <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
              {tenant?.role ?? 'OWNER'}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-navy-500">
            {tenant?.isPersonal ? 'Personal workspace' : 'Team workspace'}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">
            Workspace
          </p>
          {mainNavItems.map(renderNavLink)}
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-navy-400">
            Account
          </p>
          {accountNavItems.map(renderNavLink)}
        </div>
      </nav>

      {/* Sidebar footer */}
      <div className="border-t border-navy-200/70 p-4">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            <span>Phase 8 Active</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-indigo-700/80">
            Live Greenhouse job board sync, AI matching, and resume generation are live.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-navy-200/80 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/40 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[82vw] border-r border-navy-200 shadow-elevated">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-navy-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-2 text-navy-600 hover:bg-navy-100 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-sm text-navy-500 sm:flex">
              <span className="font-medium text-navy-900">{tenant?.name}</span>
              <span className="text-navy-300">/</span>
              <span>Dashboard</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="icon" asChild aria-label="Notifications">
              <Link to="/dashboard/notifications">
                <Bell className="h-4.5 w-4.5 text-navy-600" />
              </Link>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-full border border-navy-200/80 bg-white py-1 pl-1 pr-2.5 text-left transition-colors hover:bg-navy-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                >
                  <Avatar className="h-7 w-7">
                    <AvatarFallback>{getInitials(user?.name ?? 'JP')}</AvatarFallback>
                  </Avatar>
                  <div className="hidden sm:block">
                    <p className="max-w-[140px] truncate text-xs font-semibold text-navy-900">
                      {user?.name}
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-navy-400" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-semibold text-navy-900">{user?.name}</p>
                    <p className="truncate text-xs text-navy-500">{user?.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/dashboard/profile">
                    <User className="h-4 w-4 text-navy-400" />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/dashboard/settings">
                    <Settings className="h-4 w-4 text-navy-400" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => void handleLogout()}
                  className="text-destructive focus:bg-red-50 focus:text-destructive"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Container */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

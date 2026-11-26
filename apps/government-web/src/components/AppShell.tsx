import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity, BadgeCheck, BarChart3, Bell, BookOpen, Building2, CalendarCheck, ClipboardList,
  Factory, FileText, LayoutDashboard, LogOut, MapPin, Menu, Search, Settings, ShieldAlert, Truck,
  Users, type LucideIcon,
} from 'lucide-react';
import type { Locale, Permission } from '@wtp/shared-types';
import { Button } from '@wtp/ui';
import { fetchMe, logout } from '../lib/api';
import { useAppStore } from '../store/app-store';

interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  permission?: Permission;
}

const navItems: NavItem[] = [
  { to: '/', labelKey: 'dashboard', icon: LayoutDashboard },
  { to: '/organizations', labelKey: 'organizations', icon: Building2, permission: 'organization:read' },
  { to: '/establishments', labelKey: 'establishments', icon: MapPin, permission: 'establishment:read' },
  { to: '/users', labelKey: 'users', icon: Users, permission: 'user:manage' },
  { to: '/catalog', labelKey: 'catalog', icon: BookOpen, permission: 'catalog:read' },
  { to: '/manifests', labelKey: 'manifests', icon: ClipboardList, permission: 'manifest:read' },
  { to: '/collections', labelKey: 'collections', icon: CalendarCheck, permission: 'collection:read' },
  { to: '/transport', labelKey: 'transport', icon: Truck, permission: 'transport:read' },
  { to: '/facilities', labelKey: 'facilities', icon: Factory, permission: 'treatment:read' },
  { to: '/treatments', labelKey: 'treatments', icon: Activity, permission: 'treatment:read' },
  { to: '/inspections', labelKey: 'inspections', icon: Search, permission: 'inspection:read' },
  { to: '/findings', labelKey: 'findings', icon: ShieldAlert, permission: 'inspection:read' },
  { to: '/authorizations', labelKey: 'authorizations', icon: BadgeCheck, permission: 'organization:read' },
  { to: '/documents', labelKey: 'documents', icon: FileText, permission: 'document:read' },
  { to: '/notifications', labelKey: 'notifications', icon: Bell },
  { to: '/audit', labelKey: 'audit', icon: FileText, permission: 'audit:read' },
  { to: '/reports', labelKey: 'reports', icon: BarChart3, permission: 'report:read' },
  { to: '/regulatory', labelKey: 'regulatory', icon: BookOpen, permission: 'regulatory:manage' },
  { to: '/settings', labelKey: 'settings', icon: Settings, permission: 'system:manage' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const locale = useAppStore((state) => state.locale);
  const setLocale = useAppStore((state) => state.setLocale);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, retry: false });
  const permissions = new Set(me.data?.permissions ?? []);
  const visibleNavItems = navItems.filter((item) => !item.permission || permissions.has(item.permission));

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <button
        type="button"
        aria-label="Toggle navigation"
        className="fixed start-3 top-3 z-20 rounded-md bg-navy-900 p-2 text-white lg:hidden"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <Menu className="h-5 w-5" />
      </button>

      <aside className={`${menuOpen ? 'block' : 'hidden'} w-64 shrink-0 overflow-y-auto bg-navy-900 p-4 pt-16 text-slate-100 lg:block lg:pt-6`}>
        <div className="mb-6 px-2">
          <div className="text-sm font-semibold tracking-wide">WASTE TRACEABILITY</div>
          <div className="text-xs text-slate-400">Government Administration</div>
        </div>
        <nav aria-label="Main navigation" className="space-y-0.5">
          {visibleNavItems.map(({ to, labelKey, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-blue-700 text-white' : 'text-slate-300 hover:bg-navy-800 hover:text-white'}`
              }
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {t(labelKey)}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 ps-16 lg:ps-6">
          <span className="text-sm text-slate-500">Tunisia · National Platform</span>
          <div className="flex items-center gap-4">
            {me.data ? <span className="hidden text-sm text-slate-600 sm:inline">{me.data.user.email}</span> : null}
            <label className="flex items-center gap-2 text-sm text-slate-600">
              {t('language')}
              <select
                aria-label={t('language')}
                className="rounded-md border border-slate-300 px-2 py-1"
                value={locale}
                onChange={(event) => setLocale(event.target.value as Locale)}
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </label>
            <Button
              aria-label={t('logout')}
              variant="ghost"
              onClick={async () => {
                await logout();
                queryClient.removeQueries({ queryKey: ['me'] });
                navigate('/login', { replace: true });
              }}
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}

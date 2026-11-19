import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  Bell,
  BookCopy,
  Compass,
  FlaskConical,
  LayoutDashboard,
  MapIcon,
  Menu,
  Code2,
  PanelLeftClose,
  PanelLeftOpen,
  PencilRuler,
  ScanHeart,
  ScrollText,
  Search,
  Sparkles,
  Waypoints,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { LICENSE_NAME, SOURCE_URL } from '@/lib/source';
import { StatusDot } from '@/components/ui/status-dot';
import { useAuth } from '@/hooks/useAuth';
import { useIsMobile } from '@/hooks/use-mobile';
import { CommandPalette, useCommandPalette } from '@/components/CommandPalette';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/app', icon: LayoutDashboard, end: true },
      { label: 'Insights', to: '/app/insights', icon: Sparkles },
      { label: 'Field Guide', to: '/app/guide', icon: Compass },
      { label: 'Landscape', to: '/app/landscape', icon: MapIcon },
    ],
  },
  {
    title: 'Model',
    items: [
      { label: 'Module Library', to: '/app/library', icon: BookCopy },
      { label: 'Ontology Studio', to: '/app/studio', icon: PencilRuler },
      { label: 'Ontology Sandbox', to: '/app/sandbox', icon: FlaskConical },
    ],
  },
  {
    title: 'Data',
    items: [
      { label: 'Graph Explorer', to: '/app/explorer', icon: Waypoints },
      { label: 'Twin Explorer', to: '/app/twins', icon: ScanHeart },
    ],
  },
  {
    title: 'Governance',
    items: [
      { label: 'Audit Chain', to: '/app/audit', icon: ScrollText },
    ],
  },
];

const CRUMB_NAMES: Record<string, string> = {
  library: 'Module Library',
  studio: 'Ontology Studio',
  sandbox: 'Ontology Sandbox',
  explorer: 'Graph Explorer',
  twins: 'Twin Explorer',
  insights: 'Insights',
  audit: 'Audit Chain',
  guide: 'Field Guide',
  landscape: 'Landscape',
};

function initials(name?: string | null) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

function ShellStatus() {
  return (
    <Link
      to="/app/audit"
      title="Read-only demonstration build — open Audit Chain"
      className="hidden items-center gap-2 rounded-md font-mono text-[11px] text-text-secondary transition-colors hover:text-text-primary lg:flex"
    >
      <StatusDot status="ok" pulse={false} />
      read-only demo · snapshot v48
    </Link>
  );
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const cmdPalette = useCommandPalette();
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const seg = location.pathname.split('/').filter(Boolean)[1];
  const crumb = seg ? (CRUMB_NAMES[seg] ?? seg) : 'Dashboard';

  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [navKey, setNavKey] = useState(location.key);
  if (navKey !== location.key) {
    setNavKey(location.key);
    setDrawerOpen(false);
  }
  if (drawerOpen && !isMobile) setDrawerOpen(false);
  const rail = collapsed && !drawerOpen;

  useEffect(() => {
    if (!drawerOpen) return;
    const aside = asideRef.current;
    const menuButton = menuButtonRef.current;
    const focusables = () =>
      aside
        ? [...aside.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        : [];
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (aside?.querySelector<HTMLElement>('[data-drawer-close]') ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrawerOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const f = focusables();
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      const inside = aside?.contains(document.activeElement) ?? false;
      if (!inside || (e.shiftKey && document.activeElement === first)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      menuButton?.focus();
    };
  }, [drawerOpen]);

  return (
    <div className="flex min-h-[100dvh] bg-bg-base text-text-primary">
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-bg-void/70 backdrop-blur-sm animate-in fade-in-0 md:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden
        />
      )}

      <aside
        ref={asideRef}
        id="app-sidebar"
        aria-label="Sidebar"
        role={drawerOpen ? 'dialog' : undefined}
        aria-modal={drawerOpen ? true : undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border-hairline bg-bg-panel duration-200 ease-out-expo',
          rail ? 'w-16' : 'w-60',
          drawerOpen
            ? 'translate-x-0 shadow-2xl transition-[width,transform]'
            : 'transition-[width,transform,visibility] max-md:invisible max-md:-translate-x-full',
        )}
      >
        <div className={cn('flex h-16 items-center border-b border-border-hairline', rail ? 'justify-center px-2' : 'px-4')}>
          {rail ? (
            <Link to="/app" aria-label="Ontos dashboard">
              <img src="/logo.svg" alt="" className="size-7" />
            </Link>
          ) : (
            <Link
              to="/app"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 py-1 text-left transition-colors hover:bg-bg-panel-raised"
            >
              <img src="/logo.svg" alt="" className="size-7 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-text-primary">Acme Corp — Production</span>
                <span className="block truncate font-mono text-[10.5px] text-text-muted">workspace · acme-prod</span>
              </span>
            </Link>
          )}
          {drawerOpen && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              data-drawer-close
              className="ml-2 shrink-0 rounded-lg p-2 text-text-secondary transition-colors hover:bg-bg-panel-raised hover:text-text-primary"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="App navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              {!rail && (
                <div className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-text-muted">
                  {section.title}
                </div>
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const [path, hash] = item.to.split('#');
                  return (
                    <li key={item.label}>
                      <NavLink
                        to={path}
                        end={item.end}
                        onClick={() => {
                          setDrawerOpen(false);
                          if (hash) {
                            requestAnimationFrame(() =>
                              document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' }),
                            );
                          }
                        }}
                        title={rail ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'relative flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[14px] transition-colors duration-150',
                            rail && 'justify-center px-0',
                            isActive
                              ? 'bg-bg-panel-raised text-text-accent'
                              : 'text-text-secondary hover:bg-bg-panel-raised/60 hover:text-text-primary',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && (
                              <span className="absolute left-[-12px] top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-iris" />
                            )}
                            <item.icon className="size-4 shrink-0" />
                            {!rail && <span className="truncate">{item.label}</span>}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-border-hairline p-3">
          {!rail && (
            <div className="flex items-center gap-2 rounded-full border border-border-hairline bg-bg-inset px-2.5 py-1.5">
              <StatusDot status="ok" pulse={false} />
              <span className="truncate font-mono text-[10.5px] text-text-secondary">Oxigraph · OWL-RL · No LLM</span>
            </div>
          )}
          <div className={cn('flex items-center gap-2.5 rounded-lg p-1.5', !rail && 'hover:bg-bg-panel-raised')}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-iris-deep to-iris font-display text-[12px] font-semibold text-white">
              {isAuthenticated ? initials(user?.name) : 'DV'}
            </span>
            {!rail && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-text-primary">
                  {user?.name ?? 'Demo Viewer'}
                </span>
                <span className="mt-0.5 inline-block rounded-full border border-iris/30 bg-iris/15 px-1.5 py-0 text-[9.5px] font-medium uppercase tracking-[0.08em] text-text-accent">
                  Read-Only Viewer
                </span>
              </span>
            )}
          </div>
          <a
            href={SOURCE_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={`Source code (${LICENSE_NAME})`}
            title={rail ? `Source code (${LICENSE_NAME})` : undefined}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2 py-1 text-text-muted transition-colors hover:bg-bg-panel-raised hover:text-text-primary',
              rail && 'justify-center px-0',
            )}
          >
            <Code2 className="size-3.5" />
            {!rail && <span className="text-[11.5px]">Source code · {LICENSE_NAME}</span>}
          </a>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text-muted transition-colors hover:bg-bg-panel-raised hover:text-text-primary max-md:hidden',
              collapsed && 'justify-center px-0',
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && <span className="text-[12px]">Collapse</span>}
          </button>
        </div>
      </aside>

      <div className={cn('flex min-w-0 flex-1 flex-col transition-[margin] duration-200 ease-out-expo', collapsed ? 'md:ml-16' : 'md:ml-60')}>
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border-hairline bg-bg-base/85 px-4 backdrop-blur-md md:gap-4 md:px-6">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            aria-controls="app-sidebar"
            aria-expanded={drawerOpen}
            className="-ml-1 shrink-0 rounded-lg p-2 text-text-secondary transition-colors hover:bg-bg-panel-raised hover:text-text-primary md:hidden"
          >
            <Menu className="size-4" />
          </button>
          <nav className="flex min-w-0 items-center gap-1.5 text-[13px]" aria-label="Breadcrumb">
            <span className="hidden text-text-muted sm:inline">Workspace</span>
            <span className="hidden text-text-muted sm:inline">/</span>
            <span className="truncate font-medium text-text-primary">{crumb}</span>
          </nav>

          <button
            type="button"
            onClick={() => cmdPalette.setOpen(true)}
            className="mx-auto hidden w-full max-w-md items-center gap-2 rounded-lg border border-border-hairline bg-bg-inset px-3 py-1.5 text-left transition-colors hover:border-border-glow sm:flex"
          >
            <Search className="size-3.5 text-text-muted" />
            <span className="flex-1 truncate font-mono text-[12px] text-text-muted">
              Search classes, instances, insights…
            </span>
            <kbd className="rounded border border-border-hairline bg-bg-panel px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
              ⌘K
            </kbd>
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <ShellStatus />
            <Link
              to="/app/insights"
              aria-label="Open insights"
              className="relative rounded-lg p-2 text-text-secondary transition-colors hover:bg-bg-panel-raised hover:text-text-primary"
            >
              <Bell className="size-4" />
              <span className="absolute right-1 top-1 flex size-3.5 items-center justify-center rounded-full bg-risk font-mono text-[8.5px] font-bold text-white">
                4
              </span>
            </Link>
            <span className="hidden rounded-full border border-border-hairline bg-bg-panel px-2.5 py-1 font-mono text-[10.5px] text-text-secondary md:inline-block">
              acme-prod
            </span>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={cmdPalette.open} onOpenChange={cmdPalette.setOpen} />
    </div>
  );
}

export default AppShell;

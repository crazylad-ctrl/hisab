import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  Target,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { useFinance } from './data';
import { AuthModal, EntryModal } from './forms';
import {
  budgetLevel,
  categoryTotals,
  formatMonthLabel,
  money,
  shiftMonth,
  summary,
} from './model';

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/meals', label: 'Meal Tracker', icon: Utensils },
  { to: '/transactions', label: 'Ledger', icon: ArrowLeftRight },
  { to: '/income', label: 'Income', icon: ArrowDownLeft },
  { to: '/expenses', label: 'Expenses', icon: ArrowUpRight },
  { to: '/accounts', label: 'Accounts', icon: Wallet },
  { to: '/budgets', label: 'Budgets', icon: Target },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
] as const;

export function FinanceShell({ children }: { children: ReactNode }) {
  const {
    user,
    demo,
    setDemo,
    month,
    setMonth,
    setAuthOpen,
    loading,
    error,
    name,
    data,
    prefs,
    dark,
    setDark,
    signOut,
    refresh,
  } = useFinance();

  const { pathname } = useLocation();
  const [mobileNav, setMobileNav] = useState(false);
  const [quickAdd, setQuickAdd] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const s = summary(data, month, prefs.receivables);
  const catTotals = categoryTotals(data, month);

  const alerts: Array<{ tone: 'warn' | 'danger' | 'info'; text: string }> = [];
  if (prefs.meals && s.debt > 0) {
    alerts.push({
      tone: 'warn',
      text: `${money(s.debt)} unpaid across ${s.unpaidMeals} meals.`,
    });
  }
  if (prefs.monthEnd && s.debtThroughMonth > 0) {
    const today = new Date();
    if (today.getDate() >= 26) {
      alerts.push({
        tone: 'warn',
        text: `Month-end is close — settle ${money(s.debtThroughMonth)} when ready.`,
      });
    }
  }
  if (prefs.budgets) {
    data.budgets
      .filter((b) => b.month === month && !['Total', 'Savings'].includes(b.category))
      .forEach((b) => {
        const lvl = budgetLevel(catTotals[b.category] ?? 0, b.amount);
        if (lvl !== 'On track') {
          alerts.push({
            tone: lvl === 'Exceeded' ? 'danger' : 'warn',
            text: `${b.category} budget: ${lvl}.`,
          });
        }
      });
  }
  if (prefs.lowBalance && s.balance < 100000) {
    alerts.push({
      tone: 'danger',
      text: `Available cash is low (${money(s.balance)}).`,
    });
  }

  return (
    <div className={`app-shell ${dark ? 'dark' : ''}`}>
      {mobileNav && (
        <div className="mobile-overlay" onClick={() => setMobileNav(false)} aria-hidden="true" />
      )}

      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="sidebar-top">
          <Link to="/" className="brand-lockup" onClick={() => setMobileNav(false)}>
            <span className="brand-crest">रु</span>
            <span className="brand-copy">
              <strong>Hisab</strong>
              <small>Student Ledger · NPR</small>
            </span>
          </Link>
          <button type="button" className="mobile-close-btn" onClick={() => setMobileNav(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-pill">
          <span className={`status-dot ${demo ? 'dot-demo' : 'dot-live'}`} />
          <div>
            <strong>{demo ? 'Demo Ledger' : 'Personal Ledger'}</strong>
            <small>{demo ? 'Sample data · Oct–Dec 2026' : 'Synced with Supabase'}</small>
          </div>
          {!demo && user ? null : (
            <button type="button" className="pill-action" onClick={() => (user ? setDemo(false) : setAuthOpen(true))}>
              {user ? 'Live' : 'Sign in'}
            </button>
          )}
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          <span className="nav-section-label">Ledger</span>
          {navItems.map((item) => {
            const active = pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileNav(false)}
                className={`nav-item ${active ? 'nav-item-active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.to === '/meals' && s.unpaidMeals > 0 && (
                  <span className="nav-badge">{s.unpaidMeals}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <Link
            to="/settings"
            onClick={() => setMobileNav(false)}
            className={`nav-item ${pathname === '/settings' ? 'nav-item-active' : ''}`}
          >
            <Settings size={17} />
            <span>Settings & Tests</span>
          </Link>

          <div className="user-card">
            <span className="user-monogram">
              {(name || user?.email || 'H').slice(0, 1).toUpperCase()}
            </span>
            <div className="user-meta">
              <strong>{name || (user ? user.email?.split('@')[0] : 'Guest')}</strong>
              <small>{user ? user.email : 'Explore or sign in'}</small>
            </div>
            {user ? (
              <button type="button" className="icon-btn" title="Sign out" aria-label="Sign out" onClick={() => void signOut()}>
                <LogOut size={16} />
              </button>
            ) : (
              <button type="button" className="icon-btn" title="Sign in" aria-label="Sign in" onClick={() => setAuthOpen(true)}>
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn mobile-menu-btn" onClick={() => setMobileNav(true)} aria-label="Open menu">
              <Menu size={19} />
            </button>

            <div className="month-stepper">
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
                <ChevronLeft size={16} />
              </button>
              <span className="month-label">{formatMonthLabel(month)}</span>
              <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setDark(!dark)}
              aria-label={dark ? 'Switch to parchment light mode' : 'Switch to mahogany dark mode'}
              title={dark ? 'Parchment light mode' : 'Mahogany dark mode'}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <div className="bell-wrap">
              <button type="button" className="icon-btn" onClick={() => setBellOpen((o) => !o)} aria-label="Notifications">
                <Bell size={17} />
                {alerts.length > 0 && <span className="bell-dot">{alerts.length}</span>}
              </button>
              {bellOpen && (
                <div className="bell-popover">
                  <div className="row-between mb-2">
                    <strong>Reminders</strong>
                    <button type="button" className="text-link" onClick={() => setBellOpen(false)}>Close</button>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="text-muted text-sm">All quiet for now.</p>
                  ) : (
                    <ul className="alert-list">
                      {alerts.map((a, idx) => (
                        <li key={idx} className={`alert-item alert-${a.tone}`}>{a.text}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Button size="sm" onClick={() => setQuickAdd(true)}>
              <Plus size={15} /> Record
            </Button>
          </div>
        </header>

        {demo && (
          <div className="demo-strip">
            <span>
              Viewing sample records for <strong>Oct–Dec 2026</strong>. Nothing here touches your personal account.
            </span>
            <button type="button" className="text-link" onClick={() => (user ? setDemo(false) : setAuthOpen(true))}>
              {user ? 'Switch to my ledger' : 'Sign in to start your own ->'}
            </button>
          </div>
        )}

        {error && (
          <div className="error-strip">
            <span>Could not load records: {error.message}</span>
            <button type="button" className="text-link" onClick={() => void refresh()}>Retry</button>
          </div>
        )}

        <main className="page-container">
          {loading ? <div className="loading-state">Loading your ledger…</div> : children}
        </main>
      </div>

      <AuthModal />
      <EntryModal open={quickAdd} onClose={() => setQuickAdd(false)} initialKind="meal" />
    </div>
  );
}

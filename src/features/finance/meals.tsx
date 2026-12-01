import { useState } from 'react';
import {
  ArrowRight,
  Coffee,
  Flame,
  Plus,
  Sun,
  Sunset,
  Utensils,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { useFinance } from './data';
import { EntryModal, SettlementModal } from './forms';
import {
  activeTransactions,
  formatMonthLabel,
  mealCategories,
  mealPresets,
  mealStatus,
  money,
  outstanding,
} from './model';

const catIcons = [Coffee, Sun, Sunset, Flame, Utensils];

export function Meals() {
  const { data, month, mutate, demo } = useFinance();
  const [addCat, setAddCat] = useState('');
  const [settleOpen, setSettleOpen] = useState(false);
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [range, setRange] = useState<'month' | 'week' | 'day'>('month');
  const [anchorDay, setAnchorDay] = useState('');
  const [presetPaid, setPresetPaid] = useState(false);
  const [busyPreset, setBusyPreset] = useState('');

  const allMeals = activeTransactions(data).filter((t) => t.kind === 'meal');
  const monthly = allMeals.filter((t) => t.date.startsWith(month));

  const totalMonth = monthly.reduce((s, t) => s + t.amount, 0);
  const paidImmediately = monthly.filter((t) => t.paid).reduce((s, t) => s + t.amount, 0);
  const settledAlready = monthly.reduce((s, t) => (t.paid ? s : s + (t.amount - outstanding(t, data))), 0);

  const owedThroughMonth = allMeals
    .filter((t) => t.date.slice(0, 7) <= month)
    .reduce((s, t) => s + outstanding(t, data), 0);
  const unpaidCount = allMeals.filter((t) => t.date.slice(0, 7) <= month && outstanding(t, data) > 0).length;

  const [yr, mo] = month.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();

  const effectiveDay = anchorDay || (demo ? `${month}-14` : new Date().toISOString().slice(0, 10));
  const weekStartDate = new Date(`${effectiveDay}T00:00:00`);
  weekStartDate.setDate(weekStartDate.getDate() - 6);
  const weekStartStr = weekStartDate.toISOString().slice(0, 10);

  const visibleRows = monthly
    .filter((t) => {
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (statusFilter !== 'all' && mealStatus(t, data) !== statusFilter) return false;
      if (range === 'day') return t.date === effectiveDay;
      if (range === 'week') return t.date >= weekStartStr && t.date <= effectiveDay;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));

  async function logPreset(p: (typeof mealPresets)[number]) {
    if (!data.accounts[0]) return;
    setBusyPreset(p.title);
    try {
      await mutate({
        action: 'add',
        kind: 'meal',
        title: p.title,
        category: p.category,
        amount: p.npr * 100,
        date: demo ? `${month}-14` : new Date().toISOString().slice(0, 10),
        meal_time: new Date().toTimeString().slice(0, 5),
        account_id: data.accounts[0].id,
        paid: presetPaid,
        merchant: p.merchant,
        payment_method: 'Cash',
      });
    } finally {
      setBusyPreset('');
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">Daily Food Tab</span>
          <h1 className="page-title">Meal Tracker</h1>
          <p className="page-sub">
            Log unpaid canteen meals daily and clear the balance at month-end without double-counting.
          </p>
        </div>
        <div className="head-actions">
          <Button onClick={() => setAddCat('Lunch')}>
            <Plus size={15} /> Log Custom Meal
          </Button>
        </div>
      </div>

      <div className="meal-cat-strip">
        {mealCategories.map((cat, idx) => {
          const Icon = catIcons[idx] ?? Utensils;
          const catSum = monthly.filter((t) => t.category === cat).reduce((s, t) => s + t.amount, 0);
          return (
            <button key={cat} type="button" className="meal-cat-card" onClick={() => setAddCat(cat)}>
              <div className="row-between">
                <Icon size={18} className="tone-gold" />
                <Plus size={14} className="text-muted" />
              </div>
              <strong>{cat}</strong>
              <span className="mono">{money(catSum)}</span>
            </button>
          );
        })}
      </div>

      <section className="panel">
        <div className="panel-head">
          <div className="row-gap">
            <Zap size={16} className="tone-gold" />
            <div>
              <h2>One-Tap Meal Presets</h2>
              <p>Tap any item to add it immediately to today&apos;s log</p>
            </div>
          </div>
          <label className="preset-toggle">
            <input type="checkbox" checked={presetPaid} onChange={(e) => setPresetPaid(e.target.checked)} />
            <span>Mark tap as Paid now (unchecked = Unpaid tab)</span>
          </label>
        </div>
        <div className="preset-row">
          {mealPresets.map((p) => (
            <button
              key={p.title}
              type="button"
              className="preset-chip"
              disabled={busyPreset === p.title || !data.accounts.length}
              onClick={() => void logPreset(p)}
            >
              <span>{p.title}</span>
              <strong className="mono">Rs. {p.npr}</strong>
              <small>{p.category}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="overview-two-col">
        <section className="panel">
          <div className="panel-head">
            <h2>{formatMonthLabel(month)} Food Summary</h2>
            <span className="pill-tag">{monthly.length} meals</span>
          </div>
          <dl className="stat-list">
            <div><dt>Total food consumption</dt><dd className="mono">{money(totalMonth)}</dd></div>
            <div><dt>Paid immediately</dt><dd className="mono">{money(paidImmediately)}</dd></div>
            <div><dt>Settled via bill payment</dt><dd className="mono tone-green">{money(settledAlready)}</dd></div>
            <div><dt>Average daily food spend</dt><dd className="mono">{money(Math.round(totalMonth / daysInMonth))}</dd></div>
            <div><dt>Average meal cost</dt><dd className="mono">{money(monthly.length ? Math.round(totalMonth / monthly.length) : 0)}</dd></div>
            <div>
              <dt>Highest / cheapest meal</dt>
              <dd className="mono">
                {monthly.length
                  ? `${money(Math.max(...monthly.map((m) => m.amount)))} / ${money(Math.min(...monthly.map((m) => m.amount)))}`
                  : '—'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="panel settlement-hero">
          <span className="eyebrow">Month-End Settlement</span>
          <strong className="settlement-hero-amount mono tone-warn">{money(owedThroughMonth)}</strong>
          <p className="text-sm text-muted">
            {unpaidCount === 0
              ? 'All meals through this month are settled.'
              : `${unpaidCount} unpaid meals (including any unpaid carry-forward from earlier months).`}
          </p>
          <div className="settlement-hero-cats">
            {mealCategories.map((c) => {
              const due = allMeals
                .filter((m) => m.date.slice(0, 7) <= month && m.category === c)
                .reduce((s, m) => s + outstanding(m, data), 0);
              if (due === 0) return null;
              return <span key={c} className="pill-tag">{c}: {money(due)}</span>;
            })}
          </div>
          <Button onClick={() => setSettleOpen(true)} disabled={owedThroughMonth === 0}>
            Settle Monthly Bill <ArrowRight size={15} />
          </Button>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Meal History</h2>
          <span className="text-sm text-muted">{visibleRows.length} entries</span>
        </div>

        <div className="filter-strip">
          <select aria-label="Meal category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="all">All categories</option>
            {mealCategories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <select aria-label="Payment status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Paid">Paid</option>
            <option value="Settled">Settled</option>
          </select>

          <select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value as 'month' | 'week' | 'day')}>
            <option value="month">Full month</option>
            <option value="week">Last 7 days</option>
            <option value="day">Single day</option>
          </select>

          {range !== 'month' && (
            <input type="date" value={effectiveDay} onChange={(e) => setAnchorDay(e.target.value)} aria-label="Reference date" />
          )}
        </div>

        {visibleRows.length === 0 ? (
          <p className="empty-inline">No meals match the selected filters.</p>
        ) : (
          <div className="table-scroll">
            <table className="heritage-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Meal</th>
                  <th>Category</th>
                  <th>Shop / Canteen</th>
                  <th>Status</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((m) => {
                  const status = mealStatus(m, data);
                  const due = outstanding(m, data);
                  return (
                    <tr key={m.id}>
                      <td className="mono text-sm">{m.date}{m.meal_time ? ` · ${m.meal_time}` : ''}</td>
                      <td>
                        <strong>{m.title}</strong>
                        {m.notes && <small className="block text-muted">{m.notes}</small>}
                      </td>
                      <td>{m.category}</td>
                      <td className="text-muted">{m.merchant || '—'}</td>
                      <td>
                        <span className={`status-badge status-${status.toLowerCase()}`}>
                          {status}{status === 'Unpaid' && due < m.amount ? ` (${money(due)} left)` : ''}
                        </span>
                      </td>
                      <td className="num mono">{money(m.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EntryModal open={!!addCat} onClose={() => setAddCat('')} initialKind="meal" initialCategory={addCat} />
      <SettlementModal open={settleOpen} onClose={() => setSettleOpen(false)} />
    </div>
  );
}

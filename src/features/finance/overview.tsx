import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Coffee,
  Flame,
  Landmark,
  PiggyBank,
  Plus,
  Scale,
  Smartphone,
  Sun,
  Sunset,
  Utensils,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { useFinance } from './data';
import { CashflowChart } from './charts';
import { EntryModal, SettlementModal } from './forms';
import {
  accountBalance,
  activeTransactions,
  categoryTotals,
  formatMonthLabel,
  mealCategories,
  mealStatus,
  money,
  summary,
} from './model';

const mealIcons = [Coffee, Sun, Sunset, Flame];

export function Overview() {
  const { data, month, name, prefs } = useFinance();
  const [quickMeal, setQuickMeal] = useState('');
  const [quickEntry, setQuickEntry] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);

  const s = summary(data, month, prefs.receivables);
  const rows = activeTransactions(data)
    .filter((t) => t.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));

  const cats = Object.entries(categoryTotals(data, month))
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const cashTotal = data.accounts.filter((a) => a.type === 'cash').reduce((sum, a) => sum + accountBalance(a.id, data), 0);
  const bankTotal = data.accounts.filter((a) => a.type === 'bank').reduce((sum, a) => sum + accountBalance(a.id, data), 0);
  const digitalTotal = data.accounts.filter((a) => a.type === 'digital').reduce((sum, a) => sum + accountBalance(a.id, data), 0);

  const greetingName = name ? name.split(' ')[0] : '';

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">{formatMonthLabel(month)}</span>
          <h1 className="page-title">{greetingName ? `Good day, ${greetingName}` : 'Monthly Ledger'}</h1>
          <p className="page-sub">Cash on hand, unpaid canteen bills, and where every rupee went.</p>
        </div>
        <div className="head-actions">
          <Button variant="outline" onClick={() => setSettleOpen(true)} disabled={s.debtThroughMonth === 0}>
            Settle Meal Bill
          </Button>
          <Button onClick={() => setQuickEntry(true)}>
            <Plus size={15} /> Add Entry
          </Button>
        </div>
      </div>

      <div className="kpi-grid">
        <article className="kpi-card kpi-featured">
          <div className="kpi-top">
            <span>Available Balance</span>
            <Wallet size={17} className="tone-green" />
          </div>
          <strong className="kpi-amount">{money(s.balance)}</strong>
          <div className="kpi-split">
            <span><Wallet size={12} /> {money(cashTotal)}</span>
            <span><Landmark size={12} /> {money(bankTotal)}</span>
            {digitalTotal !== 0 && <span><Smartphone size={12} /> {money(digitalTotal)}</span>}
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span>Money Received</span>
            <ArrowDownLeft size={17} className="tone-green" />
          </div>
          <strong className="kpi-amount tone-green">{money(s.income)}</strong>
          <p className="kpi-note">Parents {money(s.parentIncome)} · Other {money(s.otherIncome)}</p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span>Total Expenses</span>
            <ArrowUpRight size={17} className="tone-red" />
          </div>
          <strong className="kpi-amount tone-red">{money(s.expenses)}</strong>
          <p className="kpi-note">{money(s.paidExpenses)} paid immediately this month</p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span>Outstanding Meal Debt</span>
            <Utensils size={17} className="tone-warn" />
          </div>
          <strong className="kpi-amount tone-warn">{money(s.debt)}</strong>
          <p className="kpi-note">
            {s.unpaidMeals === 0
              ? 'No unpaid meals'
              : `${s.unpaidMeals} unpaid meal${s.unpaidMeals === 1 ? '' : 's'} due at month-end`}
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span>Monthly Savings</span>
            <PiggyBank size={17} className="tone-blue" />
          </div>
          <strong className={`kpi-amount ${s.savings >= 0 ? 'tone-blue' : 'tone-red'}`}>
            {money(s.savings)}
          </strong>
          <p className="kpi-note">
            {s.income > 0 ? `${s.savingsRate}% of this month's income` : 'Record income to see rate'}
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span>Net Financial Position</span>
            <Scale size={17} className="tone-gold" />
          </div>
          <strong className="kpi-amount">{money(s.net)}</strong>
          <p className="kpi-note">
            Assets {money(s.balance)} {s.receivables > 0 ? `+ Rec. ${money(s.receivables)}` : ''} − Debt {money(s.debt)}
          </p>
        </article>
      </div>

      <div className="overview-two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Daily Cash Flow</h2>
              <p>Income vs consumption expenses in {formatMonthLabel(month)}</p>
            </div>
            <Link to="/analytics" className="text-link">Full report <ArrowRight size={14} /></Link>
          </div>
          <CashflowChart data={data} month={month} />
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Quick Meal Log</h2>
              <p>Record a meal in under 10 seconds</p>
            </div>
            <Link to="/meals" className="text-link">All meals <ArrowRight size={14} /></Link>
          </div>

          <div className="quick-meal-grid">
            {mealCategories.slice(0, 4).map((cat, idx) => {
              const Icon = mealIcons[idx] ?? Coffee;
              return (
                <button key={cat} type="button" className="quick-meal-tile" onClick={() => setQuickMeal(cat)}>
                  <Icon size={20} />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>

          <div className="settlement-mini">
            <div>
              <small>Unpaid tab through {formatMonthLabel(month)}</small>
              <strong className="mono tone-warn">{money(s.debtThroughMonth)}</strong>
            </div>
            <Button size="sm" onClick={() => setSettleOpen(true)} disabled={s.debtThroughMonth === 0}>
              Settle Bill
            </Button>
          </div>
        </section>
      </div>

      <div className="overview-two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Top Categories</h2>
              <p>Where money went this month</p>
            </div>
            <Link to="/budgets" className="text-link">Budgets <ArrowRight size={14} /></Link>
          </div>
          {cats.length === 0 ? (
            <p className="empty-inline">No expenses recorded in this month yet.</p>
          ) : (
            <div className="stack-sm">
              {cats.map(([cat, amt]) => {
                const pct = s.expenses > 0 ? Math.min(100, Math.round((amt / s.expenses) * 100)) : 0;
                return (
                  <div key={cat} className="bar-row">
                    <div className="row-between text-sm">
                      <span>{cat}</span>
                      <strong className="mono">{money(amt)} <small className="text-muted">({pct}%)</small></strong>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Recent Activity</h2>
              <p>Latest entries in {formatMonthLabel(month)}</p>
            </div>
            <Link to="/transactions" className="text-link">All entries <ArrowRight size={14} /></Link>
          </div>

          {rows.length === 0 ? (
            <p className="empty-inline">No transactions in {formatMonthLabel(month)} yet.</p>
          ) : (
            <div className="recent-list">
              {rows.slice(0, 7).map((t) => {
                const positive = t.kind === 'income' || t.kind === 'refund';
                return (
                  <div key={t.id} className="recent-row">
                    <div>
                      <strong>{t.title}</strong>
                      <small>
                        {t.date} · {t.category}
                        {t.kind === 'meal' ? ` · ${mealStatus(t, data)}` : ''}
                      </small>
                    </div>
                    <strong className={`mono ${positive ? 'tone-green' : t.kind === 'transfer' ? 'tone-blue' : 'tone-red'}`}>
                      {positive ? '+' : t.kind === 'transfer' ? '' : '-'}{money(t.amount)}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <EntryModal open={!!quickMeal} onClose={() => setQuickMeal('')} initialKind="meal" initialCategory={quickMeal} />
      <EntryModal open={quickEntry} onClose={() => setQuickEntry(false)} />
      <SettlementModal open={settleOpen} onClose={() => setSettleOpen(false)} />
    </div>
  );
}

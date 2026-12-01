import { useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Landmark,
  Plus,
  Smartphone,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import { Button, Field, Modal } from '@/components/ui';
import { useFinance } from './data';
import { EntryModal } from './forms';
import {
  accountBalance,
  activeTransactions,
  budgetLevel,
  categoryTotals,
  formatMonthLabel,
  money,
  summary,
  toPaisa,
} from './model';

export function Accounts() {
  const { data, mutate } = useFinance();
  const [addOpen, setAddOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [historyId, setHistoryId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function addAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      await mutate({
        action: 'account',
        name: String(f.get('name') ?? '').trim(),
        type: String(f.get('type') ?? 'cash'),
      });
      setAddOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setBusy(false);
    }
  }

  const totalAssets = data.accounts.reduce((s, a) => s + accountBalance(a.id, data), 0);
  const selectedAccount = data.accounts.find((a) => a.id === historyId);

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">Wallets & Banks</span>
          <h1 className="page-title">Accounts</h1>
          <p className="page-sub">
            Balances are calculated strictly from recorded transactions. Total available: <strong className="mono">{money(totalAssets)}</strong>
          </p>
        </div>
        <div className="head-actions">
          <Button variant="outline" onClick={() => setTransferOpen(true)} disabled={data.accounts.length < 2}>
            <ArrowLeftRight size={15} /> Transfer
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus size={15} /> Add Account
          </Button>
        </div>
      </div>

      {data.accounts.length === 0 ? (
        <section className="panel empty-panel">
          <Wallet size={28} className="tone-gold" />
          <h2>No accounts yet</h2>
          <p>Add your Cash Wallet, Bank Account, or eSewa/Khalti wallet to begin.</p>
          <Button onClick={() => setAddOpen(true)}><Plus size={15} /> Add Account</Button>
        </section>
      ) : (
        <div className="account-grid">
          {data.accounts.map((acc) => {
            const Icon = acc.type === 'bank' ? Landmark : acc.type === 'digital' ? Smartphone : Wallet;
            const rows = activeTransactions(data).filter((t) => t.account_id === acc.id || t.to_account_id === acc.id);
            const received = rows
              .filter(
                (t) =>
                  (t.account_id === acc.id && (t.kind === 'income' || t.kind === 'refund')) ||
                  (t.to_account_id === acc.id && t.kind === 'transfer'),
              )
              .reduce((s, t) => s + t.amount, 0);
            const spent = rows
              .filter(
                (t) =>
                  t.account_id === acc.id &&
                  t.paid &&
                  ['expense', 'meal', 'settlement', 'transfer'].includes(t.kind),
              )
              .reduce((s, t) => s + t.amount, 0);

            return (
              <article key={acc.id} className="panel account-card">
                <div className="row-between">
                  <span className="account-icon-box"><Icon size={20} /></span>
                  <span className="pill-tag capitalize">{acc.type}</span>
                </div>
                <h2 className="account-name">{acc.name}</h2>
                <span className="eyebrow">Current Balance</span>
                <strong className="account-bal mono">{money(accountBalance(acc.id, data))}</strong>
                <div className="account-flows">
                  <div><small>Inflow</small><strong className="mono tone-green">{money(received)}</strong></div>
                  <div><small>Outflow</small><strong className="mono tone-red">{money(spent)}</strong></div>
                </div>
                <Button variant="ghost" className="w-full justify-between" onClick={() => setHistoryId(acc.id)}>
                  <span>History ({rows.length})</span>
                  <ArrowRight size={15} />
                </Button>
              </article>
            );
          })}
        </div>
      )}

      <p className="inline-hint">
        <ArrowLeftRight size={15} /> Transfers between accounts move balances cleanly without affecting income, expenses, or net worth.
      </p>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Account" description="New accounts start at Rs. 0 and update automatically as you record transactions.">
        <form onSubmit={addAccount} className="stack-md">
          <Field label="Account name">
            <input name="name" required maxLength={100} placeholder="e.g. NBL Bank, Khalti" />
          </Field>
          <Field label="Account type">
            <select name="type" defaultValue="cash">
              <option value="cash">Cash Wallet</option>
              <option value="bank">Bank Account</option>
              <option value="digital">Digital Wallet (eSewa / Khalti)</option>
              <option value="other">Other</option>
            </select>
          </Field>
          {error && <p className="form-error">{error}</p>}
          <div className="row-end">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create Account'}</Button>
          </div>
        </form>
      </Modal>

      <EntryModal open={transferOpen} onClose={() => setTransferOpen(false)} initialKind="transfer" />

      <Modal open={!!selectedAccount} onClose={() => setHistoryId('')} title={selectedAccount?.name ?? 'Account History'} description="Chronological movements touching this account" wide>
        {selectedAccount && (
          <div className="recent-list">
            {activeTransactions(data)
              .filter((t) => t.account_id === selectedAccount.id || t.to_account_id === selectedAccount.id)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((t) => (
                <div key={t.id} className="recent-row">
                  <div>
                    <strong>{t.title}</strong>
                    <small>{t.date} · {t.kind}{t.kind === 'meal' && !t.paid ? ' · unpaid (no cash deducted)' : ''}</small>
                  </div>
                  <strong className="mono">{money(t.amount)}</strong>
                </div>
              ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function Budgets() {
  const { data, month, saveBudget, deleteBudget, prefs } = useFinance();
  const [open, setOpen] = useState(false);
  const [editCat, setEditCat] = useState('');
  const [editAmt, setEditAmt] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const totals = categoryTotals(data, month);
  const s = summary(data, month, prefs.receivables);
  const monthBudgets = data.budgets.filter((b) => b.month === month);

  const totalBudget = monthBudgets.find((b) => b.category === 'Total')?.amount ?? 0;
  const savingsTarget = monthBudgets.find((b) => b.category === 'Savings')?.amount ?? 0;

  function openForm(cat = '', amountPaisa = 0) {
    setEditCat(cat);
    setEditAmt(amountPaisa > 0 ? String(amountPaisa / 100) : '');
    setError('');
    setOpen(true);
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const cat = editCat.trim();
      if (!cat) throw new Error('Pick or enter a budget category.');
      const amount = toPaisa(editAmt);
      await saveBudget(cat, amount, month);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save budget.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">{formatMonthLabel(month)}</span>
          <h1 className="page-title">Monthly Budgets</h1>
          <p className="page-sub">Set limits per month with automatic warnings at 70%, 90%, and over budget.</p>
        </div>
        <Button onClick={() => openForm()}><Plus size={15} /> Set Budget</Button>
      </div>

      <div className="stat-trio">
        <article className="kpi-card">
          <span className="text-sm text-muted">Total Monthly Budget</span>
          <strong className="kpi-amount">{money(totalBudget)}</strong>
        </article>
        <article className="kpi-card">
          <span className="text-sm text-muted">Consumed This Month</span>
          <strong className="kpi-amount tone-red">{money(s.expenses)}</strong>
        </article>
        <article className="kpi-card">
          <span className="text-sm text-muted">Savings Target</span>
          <strong className="kpi-amount tone-blue">{money(savingsTarget)}</strong>
        </article>
      </div>

      {monthBudgets.length === 0 ? (
        <section className="panel empty-panel">
          <Target size={28} className="tone-gold" />
          <h2>No budgets set for {formatMonthLabel(month)}</h2>
          <p>Add a Total cap, Food budget, Transportation cap, or Savings target.</p>
          <Button onClick={() => openForm('Food')}><Plus size={15} /> Create First Budget</Button>
        </section>
      ) : (
        <div className="budget-grid">
          {monthBudgets.map((b) => {
            const isSavings = b.category === 'Savings';
            const spent = b.category === 'Total' ? s.expenses : isSavings ? Math.max(0, s.savings) : totals[b.category] ?? 0;
            const pct = b.amount > 0 ? Math.round((spent / b.amount) * 100) : 0;
            const lvl = budgetLevel(spent, b.amount);
            const barClass = isSavings ? 'fill-blue' : pct >= 100 ? 'fill-red' : pct >= 70 ? 'fill-warn' : 'fill-green';

            return (
              <article key={b.id} className="panel budget-card">
                <div className="row-between">
                  <h2>{isSavings ? 'Savings Target' : b.category}</h2>
                  <div className="row-actions">
                    <span
                      className={`status-badge ${
                        isSavings
                          ? pct >= 100 ? 'status-paid' : 'status-settled'
                          : pct >= 100 ? 'status-danger' : pct >= 70 ? 'status-unpaid' : 'status-paid'
                      }`}
                    >
                      {isSavings ? (pct >= 100 ? 'Reached' : `${pct}%`) : lvl}
                    </span>
                    <button type="button" className="icon-btn" aria-label="Remove budget" onClick={() => void deleteBudget(b.id)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="budget-nums">
                  <strong className="mono">{money(spent)}</strong>
                  <span className="text-muted">of {money(b.amount)}</span>
                </div>

                <div className="progress-track">
                  <div className={`progress-fill ${barClass}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                </div>

                <div className="row-between text-sm text-muted">
                  <span>{pct}% {isSavings ? 'saved' : 'used'}</span>
                  <span className="mono">
                    {isSavings
                      ? `${money(Math.max(0, b.amount - spent))} to go`
                      : spent > b.amount
                        ? `${money(spent - b.amount)} over`
                        : `${money(b.amount - spent)} left`}
                  </span>
                </div>

                <Button variant="outline" size="sm" className="w-full" onClick={() => openForm(b.category, b.amount)}>
                  Edit limit
                </Button>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Set Monthly Budget" description={`Applies to ${formatMonthLabel(month)}.`}>
        <form onSubmit={handleSave} className="stack-md">
          <Field label="Category">
            <input list="budget-cat-list" required value={editCat} onChange={(e) => setEditCat(e.target.value)} placeholder="e.g. Food, Total, Savings" />
            <datalist id="budget-cat-list">
              {['Total', 'Food', 'Transportation', 'Education', 'College', 'Personal Care', 'Entertainment', 'Savings', ...Object.keys(totals)].map((c, idx) => (
                <option key={idx} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Amount (NPR)">
            <input inputMode="decimal" required value={editAmt} onChange={(e) => setEditAmt(e.target.value)} placeholder="e.g. 9000" />
          </Field>
          {error && <p className="form-error">{error}</p>}
          <div className="row-end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Budget'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

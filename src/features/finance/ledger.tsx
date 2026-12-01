import { useState, type FormEvent } from 'react';
import {
  Download,
  Eye,
  History,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Modal } from '@/components/ui';
import { useFinance } from './data';
import { EntryModal } from './forms';
import {
  activeTransactions,
  formatMonthLabel,
  mealStatus,
  money,
  summary,
  type Transaction,
} from './model';
import { exportCSV } from './reports';

export function Ledger({ mode }: { mode?: 'income' | 'expense' }) {
  const { data, month, mutate, prefs, updatePrefs, allExpenseCategories, demo } = useFinance();

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'amount'>('newest');
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [tab, setTab] = useState<'entries' | 'audit'>('entries');

  const [addOpen, setAddOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [customCatOpen, setCustomCatOpen] = useState(false);
  const [editItem, setEditItem] = useState<Transaction | undefined>();
  const [detailItem, setDetailItem] = useState<Transaction | undefined>();
  const [deleteItem, setDeleteItem] = useState<Transaction | undefined>();
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);

  const yearPrefix = month.slice(0, 4);
  const periodRows = activeTransactions(data).filter((t) => {
    const inPeriod =
      mode === 'income' && scope === 'year'
        ? t.date.startsWith(yearPrefix)
        : t.date.startsWith(month);
    if (!inPeriod) return false;
    if (mode === 'income') return t.kind === 'income';
    if (mode === 'expense') return t.kind === 'expense' || t.kind === 'meal' || t.kind === 'refund';
    return true;
  });

  const rows = periodRows
    .filter((t) => {
      if (!mode && kindFilter !== 'all' && t.kind !== kindFilter) return false;
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (search.trim()) {
        const hay = `${t.title} ${t.category} ${t.merchant} ${t.notes} ${t.kind}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sort === 'amount') return b.amount - a.amount;
      if (sort === 'oldest') return a.date.localeCompare(b.date);
      return b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at);
    });

  const accountMap = new Map(data.accounts.map((a) => [a.id, a.name]));
  const monthSummary = summary(data, month);
  const totalValue =
    mode === 'expense'
      ? monthSummary.expenses
      : periodRows.reduce((s, t) => s + t.amount, 0);
  const refundTotal = periodRows
    .filter((t) => t.kind === 'refund')
    .reduce((s, t) => s + t.amount, 0);
  const parentTotal = periodRows
    .filter((t) => ['Father', 'Mother', 'Both parents'].includes(t.category))
    .reduce((s, t) => s + t.amount, 0);
  const mealTotal = periodRows.filter((t) => t.kind === 'meal').reduce((s, t) => s + t.amount, 0);
  const generalExpTotal = periodRows.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);

  async function handleConfirmDelete() {
    if (!deleteItem) return;
    setBusy(true);
    setDeleteError('');
    try {
      await mutate({ action: 'delete', id: deleteItem.id });
      setDeleteItem(undefined);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete entry.');
    } finally {
      setBusy(false);
    }
  }

  async function relogRecurring(t: Transaction) {
    try {
      await mutate({
        action: 'add',
        kind: t.kind,
        title: t.title,
        category: t.category,
        amount: t.amount,
        date: demo ? `${month}-14` : new Date().toISOString().slice(0, 10),
        account_id: t.account_id ?? data.accounts[0]?.id ?? '',
        paid: true,
        merchant: t.merchant,
        payment_method: t.payment_method,
        notes: t.notes,
        recurring: true,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to re-log.');
    }
  }

  async function addCustomCategory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const val = String(new FormData(e.currentTarget).get('cat') ?? '').trim();
    if (!val) return;
    if (allExpenseCategories.some((c) => c.toLowerCase() === val.toLowerCase())) {
      toast.error('Category already exists.');
      return;
    }
    await updatePrefs({ customCategories: [...(prefs.customCategories ?? []), val] });
    setCustomCatOpen(false);
    toast.success(`Added category "${val}"`);
  }

  const title = mode === 'income' ? 'Income' : mode === 'expense' ? 'Expenses' : 'Transaction Ledger';
  const subtitle =
    mode === 'income'
      ? 'Money received from parents and other sources.'
      : mode === 'expense'
        ? 'Meals integrate here automatically without duplicate counting.'
        : 'Every income, expense, meal, settlement, refund, and transfer in order.';

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">
            {mode === 'income' && scope === 'year' ? `Year ${yearPrefix}` : formatMonthLabel(month)}
          </span>
          <h1 className="page-title">{title}</h1>
          <p className="page-sub">{subtitle}</p>
        </div>
        <div className="head-actions">
          {mode === 'expense' && (
            <>
              <Button variant="outline" onClick={() => setCustomCatOpen(true)}>
                <Tag size={15} /> Custom Category
              </Button>
              <Button variant="outline" onClick={() => setRefundOpen(true)}>
                <RotateCcw size={15} /> Record Refund
              </Button>
            </>
          )}
          <Button variant="outline" onClick={() => exportCSV(rows, data, month)}>
            <Download size={15} /> CSV
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus size={15} /> Add {mode ?? 'Entry'}
          </Button>
        </div>
      </div>

      {mode && (
        <div className="stat-trio">
          <article className="kpi-card">
            <span className="text-sm text-muted">
              {mode === 'income' ? 'Total received' : 'Net expenses (after refunds)'}
            </span>
            <strong className={`kpi-amount ${mode === 'income' ? 'tone-green' : 'tone-red'}`}>
              {money(totalValue)}
            </strong>
            {mode === 'expense' && refundTotal > 0 && (
              <small className="text-muted">Refunds received: +{money(refundTotal)}</small>
            )}
          </article>
          <article className="kpi-card">
            <span className="text-sm text-muted">
              {mode === 'income' ? 'From parents' : 'Meals (from Meal Tracker)'}
            </span>
            <strong className="kpi-amount">{money(mode === 'income' ? parentTotal : mealTotal)}</strong>
          </article>
          <article className="kpi-card">
            <span className="text-sm text-muted">
              {mode === 'income' ? 'Other income' : 'General expenses'}
            </span>
            <strong className="kpi-amount">
              {money(mode === 'income' ? totalValue - parentTotal : generalExpTotal)}
            </strong>
          </article>
        </div>
      )}

      {!mode && (
        <div className="segmented-tabs">
          <button type="button" className={tab === 'entries' ? 'seg-active' : ''} onClick={() => setTab('entries')}>
            Transactions ({rows.length})
          </button>
          <button type="button" className={tab === 'audit' ? 'seg-active' : ''} onClick={() => setTab('audit')}>
            <History size={14} /> Audit Trail ({(data.auditLogs ?? []).length})
          </button>
        </div>
      )}

      {tab === 'audit' && !mode ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Audit Trail</h2>
            <span className="text-sm text-muted">Recorded financial operations</span>
          </div>
          {!(data.auditLogs ?? []).length ? (
            <p className="empty-inline">No audit entries recorded yet.</p>
          ) : (
            <div className="table-scroll">
              <table className="heritage-table">
                <thead>
                  <tr><th>Timestamp</th><th>Action</th><th>Record ID</th><th>Summary</th></tr>
                </thead>
                <tbody>
                  {(data.auditLogs ?? []).map((log) => (
                    <tr key={log.id}>
                      <td className="mono text-sm">{log.created_at.slice(0, 19).replace('T', ' ')}</td>
                      <td><span className="pill-tag">{log.action}</span></td>
                      <td className="mono text-sm text-muted">{log.record_id ? log.record_id.slice(0, 8) : '—'}</td>
                      <td className="text-sm text-muted">
                        {log.new_data
                          ? String(log.new_data.title ?? log.new_data.name ?? log.new_data.note ?? JSON.stringify(log.new_data).slice(0, 70))
                          : 'Deleted record'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="panel">
          <div className="filter-strip">
            <label className="search-box">
              <Search size={15} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search description, category, notes…" />
            </label>

            {mode === 'income' && (
              <select value={scope} onChange={(e) => setScope(e.target.value as 'month' | 'year')} aria-label="Period scope">
                <option value="month">This month</option>
                <option value="year">Full year ({yearPrefix})</option>
              </select>
            )}

            {!mode && (
              <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} aria-label="Type filter">
                <option value="all">All types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
                <option value="meal">Meal</option>
                <option value="settlement">Settlement</option>
                <option value="transfer">Transfer</option>
                <option value="refund">Refund</option>
              </select>
            )}

            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category filter">
              <option value="all">All categories</option>
              {[...new Set(periodRows.map((r) => r.category))].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            <select value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest' | 'amount')} aria-label="Sort order">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="amount">Highest amount</option>
            </select>
          </div>

          {rows.length === 0 ? (
            <p className="empty-inline">No entries found for this filter.</p>
          ) : (
            <div className="table-scroll">
              <table className="heritage-table">
                <thead>
                  <tr><th>Date</th><th>Description</th><th>Type</th><th>Account</th><th className="num">Amount</th><th className="num">Actions</th></tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const positive = t.kind === 'income' || t.kind === 'refund';
                    return (
                      <tr key={t.id}>
                        <td className="mono text-sm">{t.date}</td>
                        <td>
                          <strong>{t.title}</strong>
                          <small className="block text-muted">
                            {t.category}
                            {t.kind === 'meal' ? ` · ${mealStatus(t, data)}` : ''}
                            {t.recurring ? ' · Recurring' : ''}
                          </small>
                        </td>
                        <td><span className="pill-tag capitalize">{t.kind}</span></td>
                        <td className="text-sm text-muted">
                          {accountMap.get(t.account_id ?? '') ?? '—'}
                          {t.kind === 'transfer' && t.to_account_id ? ` -> ${accountMap.get(t.to_account_id) ?? ''}` : ''}
                        </td>
                        <td className={`num mono ${positive ? 'tone-green' : t.kind === 'transfer' ? 'tone-blue' : 'tone-red'}`}>
                          {positive ? '+' : t.kind === 'transfer' ? '' : '-'}{money(t.amount)}
                        </td>
                        <td className="num">
                          <div className="row-actions">
                            {t.recurring && (
                              <button type="button" className="icon-btn" title="Log recurring expense again today" onClick={() => void relogRecurring(t)}>
                                <RefreshCw size={14} />
                              </button>
                            )}
                            <button type="button" className="icon-btn" title="View details" onClick={() => setDetailItem(t)}>
                              <Eye size={14} />
                            </button>
                            {t.kind !== 'settlement' && (
                              <button type="button" className="icon-btn" title="Edit" onClick={() => setEditItem(t)}>
                                <Pencil size={14} />
                              </button>
                            )}
                            <button type="button" className="icon-btn tone-red" title="Delete" onClick={() => { setDeleteError(''); setDeleteItem(t); }}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <EntryModal open={addOpen} onClose={() => setAddOpen(false)} initialKind={mode ?? 'expense'} />
      <EntryModal open={refundOpen} onClose={() => setRefundOpen(false)} initialKind="refund" />
      <EntryModal open={!!editItem} onClose={() => setEditItem(undefined)} edit={editItem} />

      <Modal open={!!detailItem} onClose={() => setDetailItem(undefined)} title={detailItem?.title ?? 'Transaction details'}>
        {detailItem && (
          <dl className="stat-list">
            <div><dt>Entry ID</dt><dd className="mono text-sm">{detailItem.id}</dd></div>
            <div><dt>Date</dt><dd className="mono">{detailItem.date} {detailItem.meal_time}</dd></div>
            <div><dt>Type</dt><dd className="capitalize">{detailItem.kind}</dd></div>
            <div><dt>Category</dt><dd>{detailItem.category}</dd></div>
            <div><dt>Amount</dt><dd className="mono">{money(detailItem.amount)}</dd></div>
            <div><dt>Account</dt><dd>{accountMap.get(detailItem.account_id ?? '') ?? '—'}</dd></div>
            <div><dt>Payment method</dt><dd>{detailItem.payment_method}</dd></div>
            <div><dt>Merchant / Shop</dt><dd>{detailItem.merchant || '—'}</dd></div>
            <div><dt>Notes</dt><dd>{detailItem.notes || '—'}</dd></div>
          </dl>
        )}
      </Modal>

      <Modal open={!!deleteItem} onClose={() => setDeleteItem(undefined)} title="Delete entry?" description="Deleting updates your balances and monthly totals automatically.">
        <div className="stack-md">
          {deleteItem && (
            <p className="text-sm">
              Remove <strong>{deleteItem.title}</strong> ({money(deleteItem.amount)} on {deleteItem.date})?
            </p>
          )}
          {deleteError && <p className="form-error">{deleteError}</p>}
          <div className="row-end">
            <Button variant="ghost" onClick={() => setDeleteItem(undefined)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={() => void handleConfirmDelete()}>
              {busy ? 'Deleting…' : 'Delete entry'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={customCatOpen} onClose={() => setCustomCatOpen(false)} title="Add Custom Expense Category">
        <form onSubmit={addCustomCategory} className="stack-md">
          <Field label="Category name">
            <input name="cat" required maxLength={40} placeholder="e.g. Hostel Rent, Gym" />
          </Field>
          <div className="row-end">
            <Button type="button" variant="ghost" onClick={() => setCustomCatOpen(false)}>Cancel</Button>
            <Button type="submit">Add Category</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

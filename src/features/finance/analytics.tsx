import { useState } from 'react';
import { Download, FileText, TrendingUp, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { useFinance } from './data';
import { CashflowChart, CategoryDonut } from './charts';
import {
  activeTransactions,
  categoryTotals,
  formatMonthLabel,
  mealCategories,
  money,
  summary,
} from './model';
import { exportCSV, exportPDF } from './reports';

export function Analytics() {
  const { data, month, name, prefs } = useFinance();
  const [comparison, setComparison] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);

  const s = summary(data, month, prefs.receivables);
  const rows = activeTransactions(data).filter((t) => t.date.startsWith(month));
  const meals = rows.filter((t) => t.kind === 'meal');
  const totalMealSpend = meals.reduce((acc, m) => acc + m.amount, 0);

  const donutItems = Object.entries(categoryTotals(data, month))
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ name: label, value }));

  const dailyTotals = new Map<string, number>();
  rows
    .filter((t) => t.kind === 'meal' || t.kind === 'expense')
    .forEach((t) => dailyTotals.set(t.date, (dailyTotals.get(t.date) ?? 0) + t.amount));
  const rankedDays = [...dailyTotals.entries()].sort((a, b) => b[1] - a[1]);

  const [yr, mo] = month.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();

  const incomeBySource = [...new Set(rows.filter((t) => t.kind === 'income').map((t) => t.category))]
    .map((src) => ({
      src,
      amount: rows.filter((t) => t.kind === 'income' && t.category === src).reduce((acc, t) => acc + t.amount, 0),
    }))
    .sort((a, b) => b.amount - a.amount);

  async function handlePDF() {
    setPdfBusy(true);
    try {
      await exportPDF(data, month, name || 'Student Ledger');
    } catch {
      toast.error('Could not generate PDF statement.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">Monthly Statement & Trends</span>
          <h1 className="page-title">Analytics & Reports</h1>
          <p className="page-sub">Spending patterns, meal habits, and exportable statements for {formatMonthLabel(month)}.</p>
        </div>
        <div className="head-actions">
          <Button variant="outline" onClick={() => exportCSV(rows, data, month)}>
            <Download size={15} /> Export CSV
          </Button>
          <Button onClick={() => void handlePDF()} disabled={pdfBusy}>
            <FileText size={15} /> {pdfBusy ? 'Creating PDF…' : 'Download PDF'}
          </Button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <article className="kpi-card">
          <span className="text-sm text-muted">Total Income</span>
          <strong className="kpi-amount tone-green">{money(s.income)}</strong>
        </article>
        <article className="kpi-card">
          <span className="text-sm text-muted">Total Expenses</span>
          <strong className="kpi-amount tone-red">{money(s.expenses)}</strong>
        </article>
        <article className="kpi-card">
          <span className="text-sm text-muted">Net Savings</span>
          <strong className="kpi-amount tone-blue">{money(s.savings)}</strong>
        </article>
        <article className="kpi-card">
          <span className="text-sm text-muted">Outstanding Debt</span>
          <strong className="kpi-amount tone-warn">{money(s.debt)}</strong>
        </article>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{comparison ? '6-Month Comparison' : 'Daily Expenditure'}</h2>
            <p>{comparison ? 'Income vs consumption expenses across the past six months' : `Day-by-day movement in ${formatMonthLabel(month)}`}</p>
          </div>
          <div className="segmented-tabs">
            <button type="button" className={comparison ? 'seg-active' : ''} onClick={() => setComparison(true)}>6 Months</button>
            <button type="button" className={!comparison ? 'seg-active' : ''} onClick={() => setComparison(false)}>Daily</button>
          </div>
        </div>
        <CashflowChart data={data} month={month} comparison={comparison} />
      </section>

      <div className="overview-two-col">
        <section className="panel">
          <div className="panel-head"><h2>Spending by Category</h2></div>
          <CategoryDonut items={donutItems} total={s.expenses} />
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Meal Breakdown</h2>
            <Utensils size={16} className="tone-gold" />
          </div>
          <div className="stack-sm">
            {mealCategories.map((cat) => {
              const amt = meals.filter((m) => m.category === cat).reduce((acc, m) => acc + m.amount, 0);
              const pct = totalMealSpend > 0 ? Math.round((amt / totalMealSpend) * 100) : 0;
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
        </section>
      </div>

      <div className="overview-two-col">
        <section className="panel">
          <div className="panel-head">
            <h2>Financial Habits</h2>
            <TrendingUp size={16} className="tone-gold" />
          </div>
          <dl className="stat-list">
            <div><dt>Average daily expenditure</dt><dd className="mono">{money(Math.round(s.expenses / daysInMonth))}</dd></div>
            <div><dt>Average weekly expenditure</dt><dd className="mono">{money(Math.round((s.expenses / daysInMonth) * 7))}</dd></div>
            <div><dt>Highest spending day</dt><dd className="mono">{rankedDays[0] ? `${rankedDays[0][0]} · ${money(rankedDays[0][1])}` : '—'}</dd></div>
            <div><dt>Lowest recorded spending day</dt><dd className="mono">{rankedDays.at(-1) ? `${rankedDays.at(-1)![0]} · ${money(rankedDays.at(-1)![1])}` : '—'}</dd></div>
            <div><dt>Average meal cost</dt><dd className="mono">{money(meals.length ? Math.round(totalMealSpend / meals.length) : 0)}</dd></div>
            <div><dt>Percentage of income spent</dt><dd className="mono">{s.income > 0 ? `${Math.round((s.expenses / s.income) * 100)}%` : '—'}</dd></div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Income Sources</h2></div>
          <dl className="stat-list">
            <div><dt>From Parents (Combined)</dt><dd className="mono tone-green">{money(s.parentIncome)}</dd></div>
            <div><dt>Other Sources</dt><dd className="mono">{money(s.otherIncome)}</dd></div>
            {incomeBySource.map((item) => (
              <div key={item.src}><dt>{item.src}</dt><dd className="mono tone-green">{money(item.amount)}</dd></div>
            ))}
            <div><dt>Current Net Financial Position</dt><dd className="mono">{money(s.net)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}

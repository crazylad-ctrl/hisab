import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { activeTransactions, money, type FinanceData } from './model';

export function CashflowChart({
  data,
  month,
  comparison = false,
}: {
  data: FinanceData;
  month: string;
  comparison?: boolean;
}) {
  const rows = activeTransactions(data);
  const [yr, mo] = month.split('-').map(Number);
  const days = new Date(yr, mo, 0).getDate();

  const values = comparison
    ? Array.from({ length: 6 }, (_, i) => {
        const d = new Date(yr, mo - 6 + i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const mRows = rows.filter((t) => t.date.startsWith(key));
        return {
          name: d.toLocaleDateString('en-US', { month: 'short' }),
          income: mRows
            .filter((t) => t.kind === 'income')
            .reduce((s, t) => s + t.amount / 100, 0),
          expenses: Math.max(
            0,
            mRows
              .filter((t) => t.kind === 'meal' || t.kind === 'expense')
              .reduce((s, t) => s + t.amount / 100, 0) -
              mRows
                .filter((t) => t.kind === 'refund')
                .reduce((s, t) => s + t.amount / 100, 0),
          ),
        };
      })
    : Array.from({ length: days }, (_, i) => {
        const day = String(i + 1).padStart(2, '0');
        const daily = rows.filter((t) => t.date === `${month}-${day}`);
        return {
          name: day,
          income: daily
            .filter((t) => t.kind === 'income')
            .reduce((s, t) => s + t.amount / 100, 0),
          expenses: daily
            .filter((t) => t.kind === 'meal' || t.kind === 'expense')
            .reduce((s, t) => s + t.amount / 100, 0),
        };
      });

  const tooltipStyle = {
    background: 'var(--surface-elevated)',
    border: '1px solid var(--border-strong)',
    borderRadius: '8px',
    color: 'var(--ink)',
    fontFamily: 'var(--font-mono)',
    fontSize: '12px',
  };

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        {comparison ? (
          <BarChart data={values} barGap={6}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
            <YAxis axisLine={false} tickLine={false} width={48} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(Math.round(v * 100))} />
            <Bar dataKey="income" name="Income" fill="var(--tone-green)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Expenses" fill="var(--tone-red)" radius={[4, 4, 0, 0]} />
          </BarChart>
        ) : (
          <AreaChart data={values} margin={{ top: 12, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="heritageIncome" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--tone-green)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--tone-green)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="heritageExpense" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--tone-red)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--tone-red)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="name" interval={4} axisLine={false} tickLine={false} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
            <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(Math.round(v * 100))} />
            <Area type="monotone" dataKey="income" name="Income" stroke="var(--tone-green)" fill="url(#heritageIncome)" strokeWidth={2} />
            <Area type="monotone" dataKey="expenses" name="Expenses" stroke="var(--tone-red)" fill="url(#heritageExpense)" strokeWidth={2} />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

const DONUT_PALETTE = [
  '#3E2518',
  '#B08B4F',
  '#23533A',
  '#8C2F2B',
  '#264466',
  '#B46B2A',
  '#6E5644',
];

export function CategoryDonut({
  items,
  total,
}: {
  items: Array<{ name: string; value: number }>;
  total: number;
}) {
  if (!items.length) {
    return (
      <p className="empty-inline">
        Category shares appear once you record an expense or meal.
      </p>
    );
  }
  return (
    <div className="donut-wrap">
      <div className="donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={items} dataKey="value" innerRadius={58} outerRadius={82} paddingAngle={2.5} stroke="none">
              {items.map((item, idx) => (
                <Cell key={item.name} fill={DONUT_PALETTE[idx % DONUT_PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: number) => money(v)}
              contentStyle={{
                background: 'var(--surface-elevated)',
                border: '1px solid var(--border-strong)',
                borderRadius: '8px',
                color: 'var(--ink)',
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <small>Total</small>
          <strong>{money(total)}</strong>
        </div>
      </div>
      <div className="donut-legend">
        {items.map((item, idx) => (
          <div key={item.name} className="donut-legend-row">
            <span>
              <i className="legend-swatch" style={{ background: DONUT_PALETTE[idx % DONUT_PALETTE.length] }} />
              {item.name}
            </span>
            <strong className="mono">{money(item.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

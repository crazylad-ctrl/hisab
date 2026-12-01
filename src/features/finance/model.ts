export type Kind =
  | 'income'
  | 'expense'
  | 'meal'
  | 'settlement'
  | 'transfer'
  | 'refund'
  | 'adjustment';

export type Transaction = {
  id: string;
  kind: Kind;
  title: string;
  category: string;
  amount: number; // integer paisa (1 NPR = 100 paisa)
  date: string; // YYYY-MM-DD
  meal_time?: string; // HH:MM
  account_id: string | null;
  to_account_id: string | null;
  paid: boolean;
  notes: string;
  merchant: string;
  payment_method: string;
  recurring: boolean;
  created_at: string;
  deleted_at: string | null;
};

export type Account = {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'digital' | 'other' | string;
};

export type Allocation = {
  id: string;
  settlement_id: string;
  meal_id: string;
  amount: number;
};

export type Budget = {
  id: string;
  month: string; // YYYY-MM
  category: string;
  amount: number; // integer paisa
};

export type AuditLog = {
  id: string;
  action: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
};

export type FinanceData = {
  transactions: Transaction[];
  accounts: Account[];
  allocations: Allocation[];
  budgets: Budget[];
  auditLogs?: AuditLog[];
};

export type UserPreferences = {
  daily: boolean;
  meals: boolean;
  monthEnd: boolean;
  budgets: boolean;
  lowBalance: boolean;
  customCategories: string[];
  receivables: number; // integer paisa owed to the student
};

export const defaultPreferences: UserPreferences = {
  daily: true,
  meals: true,
  monthEnd: true,
  budgets: true,
  lowBalance: true,
  customCategories: [],
  receivables: 0,
};

export const mealCategories = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Khaja',
  'Other Food',
] as const;

export const mealPresets: Array<{
  title: string;
  category: (typeof mealCategories)[number];
  npr: number;
  merchant: string;
}> = [
  { title: 'Chiya & Biscuit', category: 'Breakfast', npr: 50, merchant: 'Hostel Canteen' },
  { title: 'Breakfast Set', category: 'Breakfast', npr: 90, merchant: 'Campus Canteen' },
  { title: 'Dal Bhat', category: 'Lunch', npr: 150, merchant: 'Campus Mess' },
  { title: 'Chicken Dal Bhat', category: 'Dinner', npr: 220, merchant: 'Campus Mess' },
  { title: 'Veg Dal Bhat', category: 'Dinner', npr: 170, merchant: 'Campus Mess' },
  { title: 'Buff / Veg Momo', category: 'Khaja', npr: 120, merchant: 'Gate Canteen' },
  { title: 'Chowmein & Chiya', category: 'Khaja', npr: 140, merchant: 'Gate Canteen' },
];

export const defaultExpenseCategories = [
  'Transportation',
  'Education',
  'College',
  'Stationery',
  'Mobile and Internet',
  'Clothing',
  'Entertainment',
  'Shopping',
  'Healthcare',
  'Personal Care',
  'Subscriptions',
  'Miscellaneous',
];

export const incomeSources = [
  'Father',
  'Mother',
  'Both parents',
  'Scholarship',
  'Gift',
  'Freelance',
  'Other income',
];

export const paymentMethods = [
  'Cash',
  'Bank Transfer',
  'eSewa',
  'Khalti',
  'Fonepay QR',
  'Card',
];

export function money(paisa: number): string {
  const negative = paisa < 0;
  const abs = Math.abs(paisa);
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: abs % 100 === 0 ? 0 : 2,
    minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
  }).format(abs / 100);
  return `${negative ? '-' : ''}Rs. ${formatted}`;
}

export function moneyNumber(paisa: number): string {
  const abs = Math.abs(paisa);
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: abs % 100 === 0 ? 0 : 2,
    minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
  }).format(abs / 100);
}

export function toPaisa(value: string): number {
  const cleaned = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a valid amount (up to 2 decimal places).');
  }
  const [whole = '0', fraction = ''] = cleaned.split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(result) || result <= 0 || result > 100000000000) {
    throw new Error('Enter a positive NPR amount.');
  }
  return result;
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const activeTransactions = (data: FinanceData): Transaction[] =>
  data.transactions.filter((t) => !t.deleted_at);

export function outstanding(t: Transaction, data: FinanceData): number {
  if (t.kind !== 'meal' || t.paid || t.deleted_at) return 0;
  const activeIds = new Set(activeTransactions(data).map((x) => x.id));
  const settled = data.allocations
    .filter((a) => a.meal_id === t.id && activeIds.has(a.settlement_id))
    .reduce((sum, a) => sum + a.amount, 0);
  return Math.max(0, t.amount - settled);
}

export function mealStatus(
  t: Transaction,
  data: FinanceData,
): 'Paid' | 'Settled' | 'Unpaid' {
  if (t.paid) return 'Paid';
  return outstanding(t, data) === 0 ? 'Settled' : 'Unpaid';
}

export function accountBalance(accountId: string, data: FinanceData): number {
  return activeTransactions(data).reduce((sum, t) => {
    if (t.to_account_id === accountId && t.kind === 'transfer') {
      sum += t.amount;
    }
    if (t.account_id !== accountId) return sum;
    if (t.kind === 'income' || t.kind === 'refund' || t.kind === 'adjustment') {
      return sum + t.amount;
    }
    if (
      t.paid &&
      (t.kind === 'expense' ||
        t.kind === 'meal' ||
        t.kind === 'settlement' ||
        t.kind === 'transfer')
    ) {
      return sum - t.amount;
    }
    return sum;
  }, 0);
}

export function summary(data: FinanceData, month: string, receivables = 0) {
  const all = activeTransactions(data);
  const rows = all.filter((t) => t.date.startsWith(month));

  const income = rows
    .filter((t) => t.kind === 'income')
    .reduce((s, t) => s + t.amount, 0);

  const parentIncome = rows
    .filter(
      (t) =>
        t.kind === 'income' &&
        ['Father', 'Mother', 'Both parents'].includes(t.category),
    )
    .reduce((s, t) => s + t.amount, 0);

  const refunds = rows
    .filter((t) => t.kind === 'refund')
    .reduce((s, t) => s + t.amount, 0);

  const catTotals = categoryTotals(data, month);
  const expenses = Object.values(catTotals).reduce((s, v) => s + v, 0);

  const balance = data.accounts.reduce(
    (s, a) => s + accountBalance(a.id, data),
    0,
  );

  const debt = all.reduce((s, t) => s + outstanding(t, data), 0);
  const debtThroughMonth = all
    .filter((t) => t.date.slice(0, 7) <= month)
    .reduce((s, t) => s + outstanding(t, data), 0);

  const paidExpenses = rows
    .filter((t) => t.paid && (t.kind === 'expense' || t.kind === 'meal'))
    .reduce((s, t) => s + t.amount, 0);

  const savings = income - expenses;
  const savingsRate = income > 0 ? Math.round((savings / income) * 100) : 0;

  return {
    income,
    parentIncome,
    otherIncome: income - parentIncome,
    expenses,
    refunds,
    balance,
    debt,
    debtThroughMonth,
    savings,
    savingsRate,
    receivables,
    net: balance + receivables - debt,
    paidExpenses,
    unpaidMeals: all.filter((t) => outstanding(t, data) > 0).length,
    unpaidMealsThroughMonth: all.filter(
      (t) => t.date.slice(0, 7) <= month && outstanding(t, data) > 0,
    ).length,
  };
}

export function categoryTotals(
  data: FinanceData,
  month: string,
): Record<string, number> {
  const result: Record<string, number> = {};
  activeTransactions(data)
    .filter(
      (t) =>
        t.date.startsWith(month) &&
        (t.kind === 'expense' || t.kind === 'meal' || t.kind === 'refund'),
    )
    .forEach((t) => {
      const cat = t.kind === 'meal' ? 'Food' : t.category;
      result[cat] = (result[cat] ?? 0) + t.amount * (t.kind === 'refund' ? -1 : 1);
    });
  for (const cat of Object.keys(result)) {
    result[cat] = Math.max(0, result[cat]);
  }
  return result;
}

export function budgetLevel(
  spent: number,
  allocated: number,
): 'On track' | '70% used' | '90% used' | 'Exceeded' {
  if (allocated <= 0) return 'On track';
  const ratio = spent / allocated;
  if (ratio >= 1) return 'Exceeded';
  if (ratio >= 0.9) return '90% used';
  if (ratio >= 0.7) return '70% used';
  return 'On track';
}

export function settleLocal(
  data: FinanceData,
  amount: number,
  accountId: string,
  month: string,
  date: string,
  notes = '',
): FinanceData {
  const owed = activeTransactions(data)
    .filter((t) => t.date.slice(0, 7) <= month)
    .reduce((s, t) => s + outstanding(t, data), 0);

  if (amount <= 0) throw new Error('Enter a valid settlement amount.');
  if (amount > owed) throw new Error('Payment exceeds outstanding meal debt.');
  if (amount > accountBalance(accountId, data)) {
    throw new Error('Not enough balance in the selected account.');
  }

  const settlementId = crypto.randomUUID();
  let remaining = amount;
  const allocations = [...data.allocations];

  activeTransactions(data)
    .filter((t) => t.date.slice(0, 7) <= month)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at),
    )
    .forEach((t) => {
      const due = outstanding(t, data);
      const alloc = Math.min(remaining, due);
      if (alloc > 0) {
        allocations.push({
          id: crypto.randomUUID(),
          settlement_id: settlementId,
          meal_id: t.id,
          amount: alloc,
        });
        remaining -= alloc;
      }
    });

  const settlementTx: Transaction = {
    id: settlementId,
    kind: 'settlement',
    title: `Meal settlement (${formatMonthLabel(month)})`,
    category: 'Food',
    amount,
    date,
    account_id: accountId,
    to_account_id: null,
    paid: true,
    notes,
    merchant: 'Monthly Bill',
    payment_method: 'Cash',
    recurring: false,
    created_at: new Date().toISOString(),
    deleted_at: null,
  };

  return {
    ...data,
    allocations,
    transactions: [...data.transactions, settlementTx],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        action: 'settle',
        record_id: settlementId,
        old_data: null,
        new_data: { amount, month, accountId },
        created_at: new Date().toISOString(),
      },
      ...(data.auditLogs ?? []),
    ],
  };
}

export type AcceptanceTestResult = {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
};

export function runAcceptanceTests(): AcceptanceTestResult[] {
  const mk = (
    id: string,
    kind: Kind,
    amount: number,
    date: string,
    paid = true,
    account = 'cash',
    to: string | null = null,
  ): Transaction => ({
    id,
    kind,
    title: id,
    category: kind === 'meal' ? 'Lunch' : kind === 'income' ? 'Father' : 'Education',
    amount,
    date,
    account_id: account,
    to_account_id: to,
    paid,
    notes: '',
    merchant: '',
    payment_method: 'Cash',
    recurring: false,
    created_at: `${date}T12:00:00Z`,
    deleted_at: null,
  });

  const base = (transactions: Transaction[]): FinanceData => ({
    transactions,
    allocations: [],
    budgets: [],
    accounts: [
      { id: 'cash', name: 'Cash Wallet', type: 'cash' },
      { id: 'bank', name: 'Bank Account', type: 'bank' },
    ],
  });

  const s1 = summary(base([mk('t1', 'income', 500000, '2026-12-01')]), '2026-12');
  const r1: AcceptanceTestResult = {
    id: 1,
    name: 'Receiving money from parents (+Rs. 5,000)',
    passed: s1.balance === 500000 && s1.income === 500000,
    detail: `Balance ${money(s1.balance)}, Income ${money(s1.income)}`,
  };

  const s2 = summary(
    base([
      mk('t1', 'income', 500000, '2026-12-01'),
      mk('t2', 'meal', 15000, '2026-12-02', false),
    ]),
    '2026-12',
  );
  const r2: AcceptanceTestResult = {
    id: 2,
    name: 'Unpaid lunch (Rs. 150 raises debt, cash untouched)',
    passed: s2.expenses === 15000 && s2.debt === 15000 && s2.balance === 500000,
    detail: `Food ${money(s2.expenses)}, Debt ${money(s2.debt)}, Cash ${money(s2.balance)}`,
  };

  const s3 = summary(
    base([
      mk('t1', 'income', 500000, '2026-12-01'),
      mk('t3', 'meal', 20000, '2026-12-02', true),
    ]),
    '2026-12',
  );
  const r3: AcceptanceTestResult = {
    id: 3,
    name: 'Paid dinner (Rs. 200 deducts cash, debt stays 0)',
    passed: s3.expenses === 20000 && s3.balance === 480000 && s3.debt === 0,
    detail: `Food ${money(s3.expenses)}, Cash ${money(s3.balance)}, Debt ${money(s3.debt)}`,
  };

  const d4Base = base([
    mk('t1', 'income', 500000, '2026-12-01'),
    mk('m1', 'meal', 150000, '2026-12-05', false),
    mk('m2', 'meal', 150000, '2026-12-10', false),
  ]);
  const d4Settled = settleLocal(d4Base, 300000, 'cash', '2026-12', '2026-12-31');
  const s4 = summary(d4Settled, '2026-12');
  const allMarkedSettled = d4Settled.transactions
    .filter((t) => t.kind === 'meal')
    .every((m) => mealStatus(m, d4Settled) === 'Settled');
  const r4: AcceptanceTestResult = {
    id: 4,
    name: 'Full settlement (Rs. 3,000 clears debt, no double expense)',
    passed:
      s4.balance === 200000 &&
      s4.debt === 0 &&
      s4.expenses === 300000 &&
      allMarkedSettled,
    detail: `Cash ${money(s4.balance)}, Debt ${money(s4.debt)}, Food Expense ${money(s4.expenses)}`,
  };

  const d5 = settleLocal(d4Base, 200000, 'cash', '2026-12', '2026-12-31');
  const s5 = summary(d5, '2026-12');
  const r5: AcceptanceTestResult = {
    id: 5,
    name: 'Partial settlement (Rs. 2,000 paid leaves Rs. 1,000 owed)',
    passed: s5.debt === 100000 && s5.balance === 300000 && s5.expenses === 300000,
    detail: `Remaining Debt ${money(s5.debt)}, Cash ${money(s5.balance)}`,
  };

  const d6 = base([
    mk('t1', 'income', 500000, '2026-12-01', true, 'cash'),
    mk('tr1', 'transfer', 50000, '2026-12-04', true, 'cash', 'bank'),
  ]);
  const cBal = accountBalance('cash', d6);
  const bBal = accountBalance('bank', d6);
  const s6 = summary(d6, '2026-12');
  const r6: AcceptanceTestResult = {
    id: 6,
    name: 'Account transfer (Rs. 500 Cash -> Bank, net worth unchanged)',
    passed: cBal === 450000 && bBal === 50000 && s6.balance === 500000 && s6.expenses === 0,
    detail: `Cash ${money(cBal)}, Bank ${money(bBal)}, Total ${money(s6.balance)}`,
  };

  const d7Base = base([
    mk('i-oct', 'income', 1000000, '2026-10-01'),
    mk('e-oct', 'meal', 180000, '2026-10-12', false),
    mk('i-nov', 'income', 1200000, '2026-11-01'),
    mk('e-nov', 'meal', 240000, '2026-11-15', false),
    mk('i-dec', 'income', 1500000, '2026-12-01'),
    mk('e-dec', 'meal', 310000, '2026-12-10', false),
  ]);
  const d7 = settleLocal(d7Base, 180000, 'cash', '2026-10', '2026-10-31');
  const oct = summary(d7, '2026-10').expenses;
  const nov = summary(d7, '2026-11').expenses;
  const dec = summary(d7, '2026-12').expenses;
  const r7: AcceptanceTestResult = {
    id: 7,
    name: 'Historical reporting (Oct / Nov / Dec stay independent)',
    passed: oct === 180000 && nov === 240000 && dec === 310000,
    detail: `Oct ${money(oct)} · Nov ${money(nov)} · Dec ${money(dec)}`,
  };

  return [r1, r2, r3, r4, r5, r6, r7];
}

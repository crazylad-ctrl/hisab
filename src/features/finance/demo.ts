import { settleLocal, type FinanceData, type Kind, type Transaction } from './model';

export const DEMO_MONTH = '2026-12';

function tx(
  id: string,
  kind: Kind,
  title: string,
  category: string,
  rupees: number,
  date: string,
  opts: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    kind,
    title,
    category,
    amount: Math.round(rupees * 100),
    date,
    meal_time: opts.meal_time ?? (kind === 'meal' ? '12:30' : ''),
    account_id: opts.account_id ?? 'cash',
    to_account_id: opts.to_account_id ?? null,
    paid: opts.paid ?? true,
    notes: opts.notes ?? '',
    merchant: opts.merchant ?? (kind === 'meal' ? 'Campus Canteen' : ''),
    payment_method:
      opts.payment_method ??
      (opts.account_id === 'bank'
        ? 'Bank Transfer'
        : opts.account_id === 'digital'
          ? 'eSewa'
          : 'Cash'),
    recurring: opts.recurring ?? false,
    created_at: `${date}T12:00:00Z`,
    deleted_at: null,
  };
}

export function createDemoData(): FinanceData {
  const list: Transaction[] = [
    tx('oct-i1', 'income', 'Monthly allowance from Father', 'Father', 14000, '2026-10-01', { account_id: 'bank' }),
    tx('oct-i2', 'income', 'Dashain pocket money', 'Mother', 4000, '2026-10-05', { account_id: 'cash' }),
    tx('oct-tr1', 'transfer', 'ATM withdrawal for monthly cash', 'Transfer', 6000, '2026-10-02', { account_id: 'bank', to_account_id: 'cash' }),
    tx('oct-m1', 'meal', 'Dal Bhat (Oct Mess)', 'Lunch', 3200, '2026-10-15', { paid: false, meal_time: '13:00', merchant: 'Campus Mess' }),
    tx('oct-m2', 'meal', 'Dinner Mess Tab', 'Dinner', 2800, '2026-10-20', { paid: false, meal_time: '20:15', merchant: 'Campus Mess' }),
    tx('oct-m3', 'meal', 'Momo & Chiya', 'Khaja', 950, '2026-10-18', { paid: true, meal_time: '16:30', merchant: 'Gate Canteen' }),
    tx('oct-e1', 'expense', 'College lab manual & prints', 'College', 1100, '2026-10-08', { account_id: 'cash' }),
    tx('oct-e2', 'expense', 'Local bus pass', 'Transportation', 850, '2026-10-04', { account_id: 'cash' }),
    tx('oct-e3', 'expense', 'NTC / Ncell data pack', 'Mobile and Internet', 499, '2026-10-11', { account_id: 'digital', recurring: true }),

    tx('nov-i1', 'income', 'Monthly allowance from Father', 'Father', 15000, '2026-11-01', { account_id: 'bank' }),
    tx('nov-i2', 'income', 'From Mother', 'Mother', 3500, '2026-11-04', { account_id: 'cash' }),
    tx('nov-tr1', 'transfer', 'ATM cash withdrawal', 'Transfer', 7000, '2026-11-02', { account_id: 'bank', to_account_id: 'cash' }),
    tx('nov-m1', 'meal', 'November Lunch Mess', 'Lunch', 3450, '2026-11-14', { paid: false, meal_time: '13:05', merchant: 'Campus Mess' }),
    tx('nov-m2', 'meal', 'November Dinner Mess', 'Dinner', 2950, '2026-11-22', { paid: false, meal_time: '20:00', merchant: 'Campus Mess' }),
    tx('nov-m3', 'meal', 'Morning Chiya & Sel Roti', 'Breakfast', 1100, '2026-11-18', { paid: true, meal_time: '08:15', merchant: 'Hostel Canteen' }),
    tx('nov-e1', 'expense', 'Semester exam form fee', 'College', 2200, '2026-11-10', { account_id: 'bank' }),
    tx('nov-e2', 'expense', 'Bus & micro fares', 'Transportation', 900, '2026-11-12', { account_id: 'cash' }),
    tx('nov-e3', 'expense', 'Mobile data pack', 'Mobile and Internet', 499, '2026-11-11', { account_id: 'digital', recurring: true }),
    tx('nov-e4', 'expense', 'Winter hoodie', 'Clothing', 1950, '2026-11-24', { account_id: 'bank' }),

    tx('dec-i1', 'income', 'Monthly allowance from Father', 'Father', 15000, '2026-12-01', { account_id: 'bank' }),
    tx('dec-i2', 'income', 'Pocket money from Mother', 'Mother', 5000, '2026-12-02', { account_id: 'cash' }),
    tx('dec-i3', 'income', 'UI design freelance task', 'Freelance', 2800, '2026-12-07', { account_id: 'digital' }),
    tx('dec-tr1', 'transfer', 'Top up eSewa from Bank', 'Transfer', 2000, '2026-12-03', { account_id: 'bank', to_account_id: 'digital' }),
  ];

  for (let d = 1; d <= 14; d++) {
    const date = `2026-12-${String(d).padStart(2, '0')}`;
    list.push(
      tx(`dec-b${d}`, 'meal', d % 2 === 0 ? 'Chiya & Toast' : 'Chiya & Biscuit', 'Breakfast', d % 2 === 0 ? 80 : 60, date, {
        paid: d % 3 === 0,
        meal_time: '08:20',
        merchant: 'Hostel Canteen',
      }),
    );
    list.push(
      tx(`dec-l${d}`, 'meal', 'Dal Bhat', 'Lunch', 150, date, {
        paid: d % 5 === 0,
        meal_time: '13:10',
        merchant: 'Campus Mess',
      }),
    );
    list.push(
      tx(`dec-d${d}`, 'meal', d % 4 === 0 ? 'Chicken Dal Bhat' : 'Dal Bhat & Tarkari', 'Dinner', d % 4 === 0 ? 220 : 170, date, {
        paid: d % 4 === 0,
        meal_time: '20:05',
        merchant: 'Campus Mess',
      }),
    );
    if (d % 2 === 0) {
      list.push(
        tx(`dec-k${d}`, 'meal', d % 4 === 0 ? 'Momo & Chiya' : 'Chowmein', 'Khaja', 125, date, {
          paid: true,
          meal_time: '16:40',
          merchant: 'Gate Canteen',
        }),
      );
    }
  }

  list.push(
    tx('dec-e1', 'expense', 'College bus & local fares', 'Transportation', 520, '2026-12-04', { account_id: 'cash' }),
    tx('dec-e2', 'expense', 'Engineering notebooks & graph sheets', 'Stationery', 680, '2026-12-05', { account_id: 'cash' }),
    tx('dec-e3', 'expense', 'Monthly mobile data pack', 'Mobile and Internet', 499, '2026-12-06', { account_id: 'digital', recurring: true }),
    tx('dec-e4', 'expense', 'Lab report printing & binding', 'College', 340, '2026-12-09', { account_id: 'cash' }),
    tx('dec-e5', 'expense', 'Lakeside coffee with friends', 'Entertainment', 750, '2026-12-10', { account_id: 'digital' }),
    tx('dec-e6', 'expense', 'New backpack strap & zip repair', 'Shopping', 450, '2026-12-11', { account_id: 'cash' }),
    tx('dec-r1', 'refund', 'Split bill returned by roommate', 'Entertainment', 250, '2026-12-11', { account_id: 'digital' }),
  );

  let data: FinanceData = {
    transactions: list,
    allocations: [],
    accounts: [
      { id: 'cash', name: 'Cash Wallet', type: 'cash' },
      { id: 'bank', name: 'Bank Account', type: 'bank' },
      { id: 'digital', name: 'Digital Wallet (eSewa)', type: 'digital' },
    ],
    budgets: [
      { id: 'b-total', month: DEMO_MONTH, category: 'Total', amount: 1800000 },
      { id: 'b-food', month: DEMO_MONTH, category: 'Food', amount: 900000 },
      { id: 'b-trans', month: DEMO_MONTH, category: 'Transportation', amount: 200000 },
      { id: 'b-edu', month: DEMO_MONTH, category: 'Education', amount: 250000 },
      { id: 'b-pers', month: DEMO_MONTH, category: 'Personal Care', amount: 150000 },
      { id: 'b-sav', month: DEMO_MONTH, category: 'Savings', amount: 600000 },
    ],
    auditLogs: [
      {
        id: 'audit-init',
        action: 'demo_loaded',
        record_id: null,
        old_data: null,
        new_data: { note: 'Sample Oct–Dec 2026 student ledger initialized' },
        created_at: '2026-12-14T08:00:00Z',
      },
    ],
  };

  data = settleLocal(data, 600000, 'cash', '2026-10', '2026-10-31', 'Settled October mess bill');
  data = settleLocal(data, 640000, 'cash', '2026-11', '2026-11-30', 'Settled November mess bill');

  return data;
}

import {
  activeTransactions,
  formatMonthLabel,
  mealStatus,
  money,
  summary,
  type FinanceData,
  type Transaction,
} from './model';

export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCSV(rows: Transaction[], data: FinanceData, month: string) {
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const accountMap = new Map(data.accounts.map((a) => [a.id, a.name]));

  const lines = [
    [
      'ID',
      'Date',
      'Time',
      'Type',
      'Description',
      'Category',
      'Amount (NPR)',
      'Account',
      'Status',
      'Merchant',
      'Payment Method',
      'Notes',
    ],
    ...rows.map((t) => [
      t.id,
      t.date,
      t.meal_time ?? '',
      t.kind,
      t.title,
      t.category,
      (t.amount / 100).toFixed(2),
      accountMap.get(t.account_id ?? '') ?? '',
      t.kind === 'meal' ? mealStatus(t, data) : t.paid ? 'Paid' : 'Unpaid',
      t.merchant,
      t.payment_method,
      t.notes,
    ]),
  ]
    .map((r) => r.map(q).join(','))
    .join('\r\n');

  downloadFile(lines, `hisab-${month}.csv`, 'text/csv;charset=utf-8');
}

export async function exportPDF(
  data: FinanceData,
  month: string,
  ownerName = 'Personal Ledger',
) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const s = summary(data, month);
  const label = formatMonthLabel(month);

  doc.setFillColor(62, 37, 24);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setDrawColor(194, 155, 87);
  doc.setLineWidth(0.6);
  doc.line(14, 30, 196, 30);

  doc.setTextColor(245, 239, 230);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text('HISAB', 14, 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Monthly Statement  ·  ${label}  ·  NPR (Nepalese Rupees)`, 14, 24);
  doc.text(ownerName, 196, 17, { align: 'right' });

  doc.setTextColor(44, 29, 20);
  let y = 44;
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.text('Monthly Summary', 14, y);
  y += 7;

  const summaryRows: Array<[string, string]> = [
    ['Total Money Received', money(s.income)],
    ['  From Parents', money(s.parentIncome)],
    ['  Other Sources', money(s.otherIncome)],
    ['Total Consumption Expenses', money(s.expenses)],
    ['Net Monthly Savings', `${money(s.savings)} (${s.savingsRate}%)`],
    ['Available Balance (All Accounts)', money(s.balance)],
    ['Outstanding Meal Debt', `${money(s.debt)} (${s.unpaidMeals} unpaid meals)`],
    ['Net Financial Position', money(s.net)],
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  for (const [k, v] of summaryRows) {
    doc.text(k, 16, y);
    doc.setFont('courier', 'bold');
    doc.text(v, 194, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 6.5;
  }

  y += 6;
  doc.setDrawColor(216, 203, 184);
  doc.line(14, y, 196, y);
  y += 7;

  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.text('Transactions', 14, y);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 86, 68);
  doc.text('DATE', 14, y);
  doc.text('TYPE', 36, y);
  doc.text('DESCRIPTION', 58, y);
  doc.text('CATEGORY', 124, y);
  doc.text('AMOUNT', 196, y, { align: 'right' });
  y += 5;

  const rows = activeTransactions(data)
    .filter((t) => t.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date));

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(44, 29, 20);
  for (const t of rows) {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    doc.text(t.date, 14, y);
    doc.text(t.kind.toUpperCase(), 36, y);
    doc.text(t.title.slice(0, 34), 58, y);
    doc.text(t.category.slice(0, 20), 124, y);
    doc.setFont('courier', 'normal');
    doc.text(money(t.amount), 196, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 6;
  }

  doc.save(`hisab-statement-${month}.pdf`);
}

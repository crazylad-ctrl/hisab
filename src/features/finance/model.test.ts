import { describe, expect, it } from 'vitest';
import { accountBalance, runAcceptanceTests, summary, toPaisa } from './model';

describe('Hisab accounting rules', () => {
  const results = runAcceptanceTests();
  for (const testCase of results) {
    it(`Test ${testCase.id}: ${testCase.name}`, () => {
      expect(testCase.passed).toBe(true);
    });
  }

  it('converts NPR strings cleanly into integer paisa', () => {
    expect(toPaisa('150')).toBe(15000);
    expect(toPaisa('150.25')).toBe(15025);
    expect(toPaisa('1,250.5')).toBe(125050);
  });

  it('keeps refunds scoped per category and never creates negative expenses', () => {
    const data = {
      accounts: [
        { id: 'bank', name: 'Bank Account', type: 'bank' },
        { id: 'digital', name: 'Digital Wallet', type: 'digital' },
      ],
      allocations: [],
      budgets: [],
      transactions: [
        {
          id: 'inc1',
          kind: 'income' as const,
          title: 'Allowance',
          category: 'Father',
          amount: 200000,
          date: '2026-12-01',
          account_id: 'bank',
          to_account_id: null,
          paid: true,
          notes: '',
          merchant: '',
          payment_method: 'Bank Transfer',
          recurring: false,
          created_at: '2026-12-01T10:00:00Z',
          deleted_at: null,
        },
        {
          id: 'ref1',
          kind: 'refund' as const,
          title: 'Previous order refund',
          category: 'Shopping',
          amount: 100000,
          date: '2026-12-02',
          account_id: 'digital',
          to_account_id: null,
          paid: true,
          notes: '',
          merchant: '',
          payment_method: 'eSewa',
          recurring: false,
          created_at: '2026-12-02T10:00:00Z',
          deleted_at: null,
        },
        {
          id: 'meal1',
          kind: 'meal' as const,
          title: 'Khaja',
          category: 'Khaja',
          amount: 15000,
          date: '2026-12-03',
          account_id: 'digital',
          to_account_id: null,
          paid: true,
          notes: '',
          merchant: '',
          payment_method: 'eSewa',
          recurring: false,
          created_at: '2026-12-03T10:00:00Z',
          deleted_at: null,
        },
      ],
    };

    const s = summary(data, '2026-12');
    expect(s.expenses).toBe(15000); // Rs. 150 meal is NOT wiped out by Rs. 1,000 Shopping refund
    expect(s.refunds).toBe(100000);
    expect(accountBalance('bank', data)).toBe(200000);
    expect(accountBalance('digital', data)).toBe(85000); // Rs. 1,000 - Rs. 150
    expect(s.balance).toBe(285000);
  });
});

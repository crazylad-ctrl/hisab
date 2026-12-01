import { describe, expect, it } from 'vitest';
import { runAcceptanceTests, toPaisa } from './model';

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
});

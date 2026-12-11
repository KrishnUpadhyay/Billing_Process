import { describe, expect, it } from 'vitest';
import {
  calcBoxAndKg,
  calcLineTotal,
  convertToBaseUnit,
  formatDateIST,
  formatINR,
  formatTimeIST,
  getIndianFinancialYear,
  roundMoney,
  roundQty
} from './format';

describe('Monetary & Stock Arithmetic', () => {
  it('avoids floating point drift in line totals', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(calcLineTotal(1.75, 145.5, 10)).toBe(244.63);
  });

  it('supports decimal kg quantities like 0.250 kg and 1.750 kg', () => {
    expect(roundQty(0.25 + 1.5)).toBe(1.75);
  });

  it('converts box/gram/kg to base unit accurately without double deduction', () => {
    expect(convertToBaseUnit(2, 'box', 'kg', 10)).toBe(20);
    expect(convertToBaseUnit(500, 'gram', 'kg', 10)).toBe(0.5);
    expect(convertToBaseUnit(5, 'kg', 'box', 10)).toBe(0.5);
  });

  it('calculates display Box and Kg columns independently of base deduction', () => {
    expect(calcBoxAndKg(2, 'box', 10)).toEqual({ boxCount: 2, kgWeight: 20 });
    expect(calcBoxAndKg(15, 'kg', 10)).toEqual({ boxCount: 1.5, kgWeight: 15 });
  });
});

describe('Indian Date, Time, Currency & Financial Year', () => {
  it('formats UTC timestamp to IST DD/MM/YYYY and HH:MM AM/PM', () => {
    const utc = '2026-12-01T17:38:00.000Z'; // 23:08 IST on 01/12/2026
    expect(formatDateIST(utc)).toBe('01/12/2026');
    expect(formatTimeIST(utc)).toBe('11:08 PM');
  });

  it('formats Indian Rupee with Indian numbering', () => {
    expect(formatINR(125450)).toContain('1,25,450.00');
  });

  it('calculates April-March Indian Financial Year', () => {
    expect(getIndianFinancialYear(new Date('2026-04-01T00:00:00Z'))).toBe('2026-27');
    expect(getIndianFinancialYear(new Date('2026-03-31T10:00:00Z'))).toBe('2025-26');
  });
});

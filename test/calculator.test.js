import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateCashflow,
  estimateProgressiveIncomeTax,
  parseLedgerCsv,
} from '../src/calculator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.resolve(__dirname, '../bin/cashflow.js');
const SAMPLE_CSV_PATH = path.resolve(__dirname, '../examples/sample-ledger.csv');

test('freelancer mode: zero VAT, progressive income tax >= 3.3% withholding', () => {
  const result = calculateCashflow({
    grossIncome: 5_000_000,
    expenses: 1_000_000,
    mode: 'freelancer',
  });

  assert.equal(result.mode, 'freelancer');
  assert.equal(result.grossIncome, 5_000_000);
  assert.equal(result.expenses, 1_000_000);
  assert.equal(result.vatReserve, 0);
  // Net profit 4,000,000 * 6.6% = 264,000 (> 3.3% of 5,000,000 = 165,000)
  assert.equal(result.withholdingReference, 165_000);
  assert.equal(result.incomeTaxReserve, 264_000);
  assert.equal(result.safeToSpend, 3_736_000);
});

test('freelancer mode: high-expense scenario floors incomeTaxReserve at 3.3% withholding', () => {
  const result = calculateCashflow({
    grossIncome: 10_000_000,
    expenses: 8_000_000,
    mode: 'freelancer',
  });

  // Net profit 2,000,000 * 6.6% = 132,000, but 3.3% withholding on gross is 330,000
  assert.equal(result.vatReserve, 0);
  assert.equal(result.incomeTaxReserve, 330_000);
  assert.equal(result.safeToSpend, 1_670_000);
});

test('general mode: computes 10% VAT (1/11 of VAT-inclusive net) and income tax on remaining profit', () => {
  const result = calculateCashflow({
    grossIncome: 11_000_000,
    expenses: 0,
    mode: 'general',
  });

  assert.equal(result.vatReserve, 1_000_000);
  assert.equal(result.incomeTaxReserve, 660_000); // 10,000,000 * 6.6%
  assert.equal(result.safeToSpend, 9_340_000);
});

test('simplified mode: computes simplified VAT (~3% gross - 0.5% expense) and progressive income tax', () => {
  const result = calculateCashflow({
    grossIncome: 20_000_000,
    expenses: 4_000_000,
    mode: 'simplified',
  });

  // VAT = 20,000,000 * 0.03 - 4,000,000 * 0.005 = 600,000 - 20,000 = 580,000
  assert.equal(result.vatReserve, 580_000);
  // Taxable profit = 16,000,000 - 580,000 = 15,420,000
  // Bracket 1: 14,000,000 * 0.066 = 924,000
  // Bracket 2: 1,420,000 * 0.165 = 234,300
  // Total = 1,158,300
  assert.equal(result.incomeTaxReserve, estimateProgressiveIncomeTax(15_420_000));
  assert.equal(result.incomeTaxReserve, 1_158_300);
  assert.equal(result.safeToSpend, 20_000_000 - 4_000_000 - 580_000 - 1_158_300);
});

test('deficit scenario: expenses exceed grossIncome -> zero tax reserves and negative safeToSpend', () => {
  const result = calculateCashflow({
    grossIncome: 1_500_000,
    expenses: 2_500_000,
    mode: 'general',
  });

  assert.equal(result.vatReserve, 0);
  assert.equal(result.incomeTaxReserve, 0);
  assert.equal(result.safeToSpend, -1_000_000);
});

test('parseLedgerCsv parses quoted fields, commas, Korean headers, and aggregates totals', () => {
  const csv = [
    '\uFEFF일자,구분,항목,금액,비고',
    '2026-01-01,수입,외주,"3,500,000","디자인, 퍼블리싱"',
    '2026-01-05,지출,장비,"500,000원","키보드"',
    '# comment line ignored',
    '',
  ].join('\r\n');

  const parsed = parseLedgerCsv(csv);
  assert.equal(parsed.rowCount, 2);
  assert.equal(parsed.grossIncome, 3_500_000);
  assert.equal(parsed.expenses, 500_000);
  assert.equal(parsed.entries[0].memo, '디자인, 퍼블리싱');
});

test('CLI integration: --income --expense --mode --json returns expected JSON schema', () => {
  const stdout = execFileSync(
    process.execPath,
    [CLI_PATH, '--income', '5,000,000', '--expense', '1,000,000', '--mode', 'freelancer', '--json'],
    { encoding: 'utf8' }
  );

  const data = JSON.parse(stdout);
  assert.equal(data.grossIncome, 5_000_000);
  assert.equal(data.expenses, 1_000_000);
  assert.equal(data.vatReserve, 0);
  assert.equal(data.incomeTaxReserve, 264_000);
  assert.equal(data.safeToSpend, 3_736_000);
});

test('CLI integration: --csv examples/sample-ledger.csv --mode general --json computes ledger totals', () => {
  const stdout = execFileSync(
    process.execPath,
    [CLI_PATH, '--csv', SAMPLE_CSV_PATH, '--mode', 'general', '--json'],
    { encoding: 'utf8' }
  );

  const data = JSON.parse(stdout);
  // Sample ledger income: 3,500,000 + 1,200,000 + 4,800,000 + 2,500,000 = 12,000,000
  // Sample ledger expense: 89,000 + 450,000 + 620,000 + 340,000 = 1,499,000
  assert.equal(data.grossIncome, 12_000_000);
  assert.equal(data.expenses, 1_499_000);
  assert.equal(data.csv.rowCount, 8);
  assert.equal(data.vatReserve, Math.round((12_000_000 - 1_499_000) / 11));
  assert.equal(
    data.safeToSpend,
    data.grossIncome - data.expenses - data.vatReserve - data.incomeTaxReserve
  );
});

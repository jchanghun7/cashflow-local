#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  SUPPORTED_MODES,
  calculateCashflow,
  parseAmount,
  parseLedgerCsv,
} from '../src/calculator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODE_LABELS = {
  freelancer: '프리랜서 (3.3% 원천징수 · 부가세 면세)',
  simplified: '간이과세자 (부가세 약 3% · 종소세 누진)',
  general: '일반과세자 (부가세 10% · 종소세 누진)',
};

function readVersion() {
  try {
    const pkgPath = path.resolve(__dirname, '../package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function printHelp() {
  console.log(`
cashflow-local v${readVersion()}
Zero-dependency local-first cashflow & tax reserve CLI for Korean freelancers and solo businesses.

Usage:
  cashflow-local --income <KRW> [--expense <KRW>] [--mode <mode>] [--json]
  cashflow-local --csv <path/to/ledger.csv> [--mode <mode>] [--json]

Options:
  --income <number>   Total gross income in KRW (e.g. 5000000 or 5,000,000)
  --expense <number>  Total business expenses in KRW (default: 0)
  --mode <mode>       Tax mode: ${SUPPORTED_MODES.join(' | ')} (default: freelancer)
  --csv <file>        Path to CSV ledger (columns: date,type,category,amount,memo)
  --json              Output result as machine-readable JSON
  -v, --version       Show version number
  -h, --help          Show this help message

Examples:
  cashflow-local --income 6500000 --expense 1200000 --mode freelancer
  cashflow-local --csv examples/sample-ledger.csv --mode general
  cashflow-local --csv examples/sample-ledger.csv --mode simplified --json
`.trim());
}

function parseArgs(argv) {
  const opts = {
    income: 0,
    expense: 0,
    mode: 'freelancer',
    csv: null,
    json: false,
    help: false,
    version: false,
    hasInput: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '-v' || arg === '--version') {
      opts.version = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--income') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --income');
      opts.income = parseAmount(next, '--income');
      opts.hasInput = true;
    } else if (arg.startsWith('--income=')) {
      opts.income = parseAmount(arg.slice('--income='.length), '--income');
      opts.hasInput = true;
    } else if (arg === '--expense') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --expense');
      opts.expense = parseAmount(next, '--expense');
      opts.hasInput = true;
    } else if (arg.startsWith('--expense=')) {
      opts.expense = parseAmount(arg.slice('--expense='.length), '--expense');
      opts.hasInput = true;
    } else if (arg === '--mode') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --mode');
      opts.mode = next;
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.slice('--mode='.length);
    } else if (arg === '--csv') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --csv');
      opts.csv = next;
      opts.hasInput = true;
    } else if (arg.startsWith('--csv=')) {
      opts.csv = arg.slice('--csv='.length);
      opts.hasInput = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function formatKrw(value) {
  const sign = value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toLocaleString('ko-KR')}원`;
}

function renderReport(result, csvMeta) {
  const lines = [
    '============================================================',
    '  CashFlow Local — 세금 적립 & 안전 가용 현금 리포트',
    '============================================================',
    `  과세 유형 (Mode)      : ${MODE_LABELS[result.mode] || result.mode}`,
  ];

  if (csvMeta) {
    lines.push(`  장부 파일 (CSV)       : ${csvMeta.file} (${csvMeta.rowCount}건)`);
  }

  lines.push(
    '------------------------------------------------------------',
    `  총 수입 (Gross)       : ${formatKrw(result.grossIncome)}`,
    `  총 지출 (Expenses)    : ${formatKrw(result.expenses)}`,
    `  순이익 (Net Profit)   : ${formatKrw(result.netProfit)}`,
    '------------------------------------------------------------',
    `  부가세 적립 (VAT)     : ${formatKrw(result.vatReserve)}`,
    `  종소세 적립 (Income)  : ${formatKrw(result.incomeTaxReserve)}`
  );

  if (result.mode === 'freelancer' && result.withholdingReference > 0) {
    lines.push(`    └ 3.3% 원천징수 참고 : ${formatKrw(result.withholdingReference)}`);
  }

  lines.push(
    `  총 세금 적립 합계     : ${formatKrw(result.totalTaxReserve)} (${result.effectiveReserveRate}%)`,
    '============================================================',
    `  ▶ 안전 가용 현금 (Safe to Spend) : ${formatKrw(result.safeToSpend)}`,
    '============================================================',
    '  ※ 본 계산 결과는 현금흐름 예산 참고용이며 법적 세무 자문이 아닙니다.',
    '  ※ 100% 로컬 실행 — 어떤 금융 데이터도 외부 서버로 전송되지 않습니다.'
  );

  return lines.join('\n');
}

function main() {
  try {
    const opts = parseArgs(process.argv.slice(2));

    if (opts.help) {
      printHelp();
      process.exit(0);
    }

    if (opts.version) {
      console.log(readVersion());
      process.exit(0);
    }

    if (!opts.hasInput) {
      printHelp();
      process.exit(1);
    }

    let totalIncome = opts.income;
    let totalExpenses = opts.expense;
    let csvMeta = null;

    if (opts.csv) {
      const resolvedPath = path.resolve(process.cwd(), opts.csv);
      if (!fs.existsSync(resolvedPath)) {
        throw new Error(`CSV file not found: ${resolvedPath}`);
      }
      const csvContent = fs.readFileSync(resolvedPath, 'utf8');
      const parsed = parseLedgerCsv(csvContent);
      totalIncome += parsed.grossIncome;
      totalExpenses += parsed.expenses;
      csvMeta = { file: opts.csv, rowCount: parsed.rowCount };
    }

    const result = calculateCashflow({
      grossIncome: totalIncome,
      expenses: totalExpenses,
      mode: opts.mode,
    });

    if (opts.json) {
      const payload = csvMeta ? { ...result, csv: csvMeta } : result;
      console.log(JSON.stringify(payload, null, 2));
    } else {
      console.log(renderReport(result, csvMeta));
    }
  } catch (err) {
    console.error(`[cashflow-local] Error: ${err.message}`);
    process.exit(1);
  }
}

main();

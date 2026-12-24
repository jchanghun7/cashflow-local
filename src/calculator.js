/**
 * cashflow-local — Pure local-first Korean freelancer & solo business
 * cashflow and tax reserve calculation engine.
 *
 * Zero external dependencies. All calculations run 100% locally.
 * Disclaimer: For budgeting and reference only; not certified tax advice.
 */

export const SUPPORTED_MODES = Object.freeze(['freelancer', 'simplified', 'general']);

/**
 * Korean Comprehensive Income Tax brackets (종합소득세 기본세율 + 지방소득세 10% 포함).
 * Thresholds are in KRW.
 */
const INCOME_TAX_BRACKETS = [
  { limit: 14_000_000, rate: 0.066 },
  { limit: 50_000_000, rate: 0.165 },
  { limit: 88_000_000, rate: 0.264 },
  { limit: 150_000_000, rate: 0.385 },
  { limit: 300_000_000, rate: 0.418 },
  { limit: 500_000_000, rate: 0.44 },
  { limit: 1_000_000_000, rate: 0.462 },
  { limit: Infinity, rate: 0.495 },
];

/**
 * Estimate Korean comprehensive income tax + local income tax (10% surtax)
 * using progressive brackets on a given taxable profit.
 *
 * @param {number} taxableProfit - Taxable net profit in KRW
 * @returns {number} Estimated tax in KRW (rounded to nearest won)
 */
export function estimateProgressiveIncomeTax(taxableProfit) {
  if (!Number.isFinite(taxableProfit) || taxableProfit <= 0) {
    return 0;
  }

  let remaining = taxableProfit;
  let prevLimit = 0;
  let totalTax = 0;

  for (const bracket of INCOME_TAX_BRACKETS) {
    const bandWidth = bracket.limit - prevLimit;
    const taxableInBand = Math.min(remaining, bandWidth);
    if (taxableInBand <= 0) break;

    totalTax += taxableInBand * bracket.rate;
    remaining -= taxableInBand;
    prevLimit = bracket.limit;
  }

  return Math.round(totalTax);
}

/**
 * Normalize and validate a numeric KRW amount.
 *
 * @param {number|string} value
 * @param {string} fieldName
 * @returns {number}
 */
export function parseAmount(value, fieldName = 'amount') {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid ${fieldName}: must be a finite number`);
    }
    return value;
  }

  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/,/g, '').replace(/원$/u, '').trim();
    if (cleaned === '') {
      throw new Error(`Invalid ${fieldName}: empty value`);
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Invalid ${fieldName}: "${value}" is not a valid number`);
    }
    return parsed;
  }

  throw new Error(`Invalid ${fieldName}: expected number or string`);
}

/**
 * Calculate cashflow breakdown and tax reserves for Korean tax modes:
 * - `freelancer`: 3.3% withholding freelancer (부가세 면세, 원천징수 3.3% 및 종소세 누진 예비적립)
 * - `simplified`: 간이과세자 (서비스/프리랜서 업종 기본 부가가치율 30% -> 매출 3% - 매입 0.5% 부가세 적립)
 * - `general`: 일반과세자 (공급대가 기준 부가세 10% = 1/11, 매출세액 - 매입세액)
 *
 * @param {object} input
 * @param {number} input.grossIncome - Total gross income in KRW (공급대가 / 총수입)
 * @param {number} [input.expenses=0] - Total business expenses in KRW (총지출 / 경비)
 * @param {'freelancer'|'simplified'|'general'} [input.mode='freelancer'] - Tax mode
 * @returns {{
 *   mode: string,
 *   grossIncome: number,
 *   expenses: number,
 *   netProfit: number,
 *   vatReserve: number,
 *   incomeTaxReserve: number,
 *   totalTaxReserve: number,
 *   safeToSpend: number,
 *   withholdingReference: number,
 *   effectiveReserveRate: number
 * }}
 */
export function calculateCashflow({ grossIncome = 0, expenses = 0, mode = 'freelancer' } = {}) {
  const normalizedMode = String(mode).trim().toLowerCase();
  if (!SUPPORTED_MODES.includes(normalizedMode)) {
    throw new Error(
      `Unsupported mode "${mode}". Expected one of: ${SUPPORTED_MODES.join(', ')}`
    );
  }

  const income = Math.round(parseAmount(grossIncome, 'grossIncome'));
  const expense = Math.round(parseAmount(expenses, 'expenses'));

  if (income < 0) {
    throw new Error('grossIncome must be non-negative');
  }
  if (expense < 0) {
    throw new Error('expenses must be non-negative');
  }

  const netProfit = income - expense;
  let vatReserve = 0;
  let incomeTaxReserve = 0;
  let withholdingReference = 0;

  if (normalizedMode === 'freelancer') {
    vatReserve = 0;
    withholdingReference = Math.round(income * 0.033);
    if (netProfit > 0) {
      const progressiveTax = estimateProgressiveIncomeTax(netProfit);
      incomeTaxReserve = Math.max(withholdingReference, progressiveTax);
    }
  } else if (normalizedMode === 'simplified') {
    if (netProfit > 0) {
      // Simplified VAT estimate: 30% value-added rate * 10% = 3% of gross, minus 0.5% of expenses
      vatReserve = Math.max(0, Math.round(income * 0.03 - expense * 0.005));
      const taxableProfit = Math.max(0, netProfit - vatReserve);
      incomeTaxReserve = estimateProgressiveIncomeTax(taxableProfit);
    }
  } else if (normalizedMode === 'general') {
    if (netProfit > 0) {
      // VAT-inclusive cashflow: VAT = (gross - expense) * (10 / 110) = (gross - expense) / 11
      vatReserve = Math.max(0, Math.round((income - expense) / 11));
      const taxableProfit = Math.max(0, netProfit - vatReserve);
      incomeTaxReserve = estimateProgressiveIncomeTax(taxableProfit);
    }
  }

  const totalTaxReserve = vatReserve + incomeTaxReserve;
  const safeToSpend = income - expense - totalTaxReserve;
  const effectiveReserveRate =
    income > 0 ? Number(((totalTaxReserve / income) * 100).toFixed(2)) : 0;

  return {
    mode: normalizedMode,
    grossIncome: income,
    expenses: expense,
    netProfit,
    vatReserve,
    incomeTaxReserve,
    totalTaxReserve,
    safeToSpend,
    withholdingReference,
    effectiveReserveRate,
  };
}

/**
 * Parse a single CSV line respecting RFC 4180 double-quoted fields.
 *
 * @param {string} line
 * @returns {string[]}
 */
export function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  fields.push(current.trim());
  return fields;
}

const INCOME_TYPES = new Set(['income', 'in', 'revenue', '수입', '매출', '입금']);
const EXPENSE_TYPES = new Set(['expense', 'out', 'cost', '지출', '경비', '출금']);

/**
 * Parse a ledger CSV string into entries and aggregated income/expense totals.
 *
 * Expected columns (case-insensitive):
 *   date,type,category,amount,memo
 * Minimum required column: `amount` (if `type` is omitted, positive = income, negative = expense).
 *
 * @param {string} csvText
 * @returns {{
 *   entries: Array<{ date: string, type: 'income'|'expense', category: string, amount: number, memo: string }>,
 *   grossIncome: number,
 *   expenses: number,
 *   rowCount: number
 * }}
 */
export function parseLedgerCsv(csvText) {
  if (typeof csvText !== 'string') {
    throw new Error('CSV content must be a string');
  }

  const sanitized = csvText.replace(/^\uFEFF/, '');
  const rawLines = sanitized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  if (rawLines.length === 0) {
    return { entries: [], grossIncome: 0, expenses: 0, rowCount: 0 };
  }

  const headers = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => ['date', '날짜', '일자'].includes(h));
  const typeIdx = headers.findIndex((h) => ['type', '구분', '유형'].includes(h));
  const categoryIdx = headers.findIndex((h) => ['category', '카테고리', '항목'].includes(h));
  const amountIdx = headers.findIndex((h) => ['amount', '금액'].includes(h));
  const memoIdx = headers.findIndex((h) => ['memo', 'note', 'description', '메모', '비고'].includes(h));

  if (amountIdx === -1) {
    throw new Error('CSV header must include an "amount" (or "금액") column');
  }

  const entries = [];
  let grossIncome = 0;
  let expenses = 0;

  for (let rowIdx = 1; rowIdx < rawLines.length; rowIdx += 1) {
    const cols = parseCsvLine(rawLines[rowIdx]);
    const rawAmount = cols[amountIdx];
    const parsedAmount = parseAmount(rawAmount, `row ${rowIdx + 1} amount`);

    let entryType;
    let absAmount = Math.abs(Math.round(parsedAmount));

    if (typeIdx !== -1 && cols[typeIdx]) {
      const rawType = cols[typeIdx].toLowerCase();
      if (INCOME_TYPES.has(rawType)) {
        entryType = 'income';
      } else if (EXPENSE_TYPES.has(rawType)) {
        entryType = 'expense';
      } else {
        throw new Error(
          `Row ${rowIdx + 1}: unknown type "${cols[typeIdx]}". Use income/expense (or 수입/지출).`
        );
      }
    } else {
      entryType = parsedAmount >= 0 ? 'income' : 'expense';
    }

    if (entryType === 'income') {
      grossIncome += absAmount;
    } else {
      expenses += absAmount;
    }

    entries.push({
      date: dateIdx !== -1 ? cols[dateIdx] || '' : '',
      type: entryType,
      category: categoryIdx !== -1 ? cols[categoryIdx] || '' : '',
      amount: absAmount,
      memo: memoIdx !== -1 ? cols[memoIdx] || '' : '',
    });
  }

  return {
    entries,
    grossIncome,
    expenses,
    rowCount: entries.length,
  };
}

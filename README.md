# cashflow-local

> **Know your real "Safe to Spend" cash in 3 seconds — 100% local, zero dependencies, zero cloud upload.**
> **불규칙한 프리랜서·1인 사업자 수입에서 부가세·종소세를 먼저 떼어내고, 진짜 쓸 수 있는 '안전 가용 현금(Safe to Spend)'을 3초 만에 계산하는 무의존성 로컬 CLI.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Dependencies: 0](https://img.shields.io/badge/Dependencies-0-success.svg)](#)

---

## Why `cashflow-local`? / 왜 만들었나요?

Irregular income makes bank balances lie. Seeing ₩10,000,000 in your account doesn't mean you can spend ₩10,000,000—VAT (부가세) and Comprehensive Income Tax (종합소득세) are waiting in January, May, and July.

통장 잔고가 1,000만 원이어도 전부 내 돈이 아닙니다. `cashflow-local`은 **외부 서버 전송 없이(Local-First)**, **외부 패키지 설치 없이(Zero-Dependency)** 한국 프리랜서(3.3%)·간이과세자·일반과세자(부가세 10%) 기준으로 세금 적립금과 안전 가용 현금을 즉시 계산합니다.

- **Zero dependencies**: Pure Node.js ESM (`>= 18`), runs offline in milliseconds.
- **3 Korean tax modes**: `freelancer` (3.3%), `simplified` (간이과세), `general` (일반과세 10%).
- **CSV ledger support**: Feed your exported bank/project CSV directly (`--csv`) and get JSON (`--json`) or a clean terminal report.
- **100% Private**: Your financial numbers never leave your machine.

---

## Quick Start / 설치 및 실행

```bash
# Clone the repository / 저장소 클론
git clone https://github.com/jchanghun7/cashflow-local.git
cd cashflow-local

# Run tests (zero dependencies) / 테스트 실행
npm test
```

### 1. Direct CLI Calculation / 금액 직접 입력

```bash
# 프리랜서 (3.3% 원천징수 · 부가세 면세)
node bin/cashflow.js --income 6500000 --expense 1200000 --mode freelancer

# 간이과세자 (Simplified VAT)
node bin/cashflow.js --income 12000000 --expense 2500000 --mode simplified

# 일반과세자 (General VAT 10%)
node bin/cashflow.js --income 11000000 --expense 1100000 --mode general
```

### 2. CSV Ledger Analysis & JSON Output / CSV 장부 분석 & JSON 출력

```bash
# 샘플 장부 분석 (일반과세자)
node bin/cashflow.js --csv examples/sample-ledger.csv --mode general

# 파이프라인 연동용 JSON 출력
node bin/cashflow.js --csv examples/sample-ledger.csv --mode freelancer --json
```

Example JSON output:
```json
{
  "mode": "freelancer",
  "grossIncome": 12000000,
  "expenses": 1499000,
  "netProfit": 10501000,
  "vatReserve": 0,
  "incomeTaxReserve": 693066,
  "totalTaxReserve": 693066,
  "safeToSpend": 9807934,
  "withholdingReference": 396000,
  "effectiveReserveRate": 5.78,
  "csv": {
    "file": "examples/sample-ledger.csv",
    "rowCount": 8
  }
}
```

### 3. Global Link (Optional) / 전역 명령어 등록 (선택)

```bash
npm link
cashflow-local --income 5000000 --expense 1000000 --mode freelancer
```

---

## Free CLI vs `CashFlow Local Pro` (5-in-1 Web Dashboard Suite)

Need visual charts, monthly runway forecasting, VAT/income-tax calendar alerts, client invoice tracking, and one-click CSV/JSON backup without touching a terminal?

터미널 없이 **브라우저 더블클릭 한 번으로 바로 실행되는 5종 로컬 웹 대시보드 풀스위트**가 필요하다면 **`CashFlow Local Pro`**를 확인해 보세요. (월 구독료 0원 · 평생 소장)

| Feature / 기능 | Free CLI (`cashflow-local`) | **CashFlow Local Pro (5종 웹 대시보드 풀스위트)** |
| --- | :---: | :---: |
| 100% Local-First (외부 서버 전송 없음) | ✅ | ✅ |
| 3대 과세 유형 (`프리랜서 3.3%` · `간이` · `일반 10%`) | ✅ | ✅ |
| CSV 장부 파싱 & 세금 적립금 계산 | ✅ | ✅ (드래그앤드롭 · 즉시 편집) |
| **1. 통합 현금흐름 & 안전 가용 현금 대시보드** | CLI 텍스트/JSON | ✅ 시각적 차트 · 월별 추이 · 다크/라이트 모드 |
| **2. 부가세·종소세 자동 적립금 & 세무 캘린더** | 기본 합계 | ✅ 1월/5월/7월 납부 일정 · 적립률 시뮬레이터 |
| **3. 런웨이(생존 개월 수) & 고정비 방어 계산기** | ❌ | ✅ 비수기 생존 개월 수 · 비상금 목표 게이지 |
| **4. 프로젝트·클라이언트별 미수금/정산 트래커** | ❌ | ✅ 입금 예정·미수금 알림 · 단가 효율 분석 |
| **5. 오프라인 데이터 백업/복원 & 세무사 전달용 CSV 내보내기** | ❌ | ✅ 원클릭 JSON 백업 · 깔끔한 정산 리포트 출력 |
| 설치 방법 | Node.js CLI | **설치 불필요 (HTML 더블클릭 즉시 실행)** |
| 가격 | **Free (MIT)** | **얼리버드 19,000원** *(정가 29,000원, 1회 결제 평생 소장)* |

👉 **Get CashFlow Local Pro (OneSource Lab)**: [https://ctee.kr/place/onesourcelab](https://ctee.kr/place/onesourcelab)

---

## Disclaimer / 세무 참고 면책 안내

- This tool provides **budgeting and cashflow reserve estimates** based on simplified Korean tax rules (3.3% withholding, simplified VAT ~3%, general VAT 10%, and progressive comprehensive income tax brackets including 10% local income tax).
- Actual tax liabilities vary depending on personal deductions (소득공제·세액공제), industry-specific value-added rates (업종별 부가가치율), simplified expense rates (단순·기준경비율), and statutory updates.
- **본 도구의 계산 결과는 현금흐름 예산 및 세금 예비 적립 참고용이며, 법적 효력을 갖는 세무 자문이나 신고 대행을 대체하지 않습니다.** 정확한 세무 신고는 홈택스 또는 공인 세무사와 상담하시기 바랍니다.

---

## License

MIT © [OneSource Lab](https://ctee.kr/place/onesourcelab)

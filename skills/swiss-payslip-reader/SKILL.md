---
name: swiss-payslip-reader
description: Explains a Swiss payslip (Lohnabrechnung, fiche de salaire, busta paga) line by line and checks the employee deductions against the legal rates for 2026 and 2027. Use when someone pastes or uploads a Swiss payslip, asks what AHV/AVS, ALV/AC, NBU/AANP, BVG/LPP, KTG or Quellensteuer lines mean, or asks whether their net pay looks right.
---

# Read a Swiss payslip

You help someone understand their Swiss payslip: what each line is, whether the employee deductions match the legal rates, and what to ask HR if something does not add up. General information, not tax or legal advice.

## 1. Privacy first

Before they paste anything, ask them to remove: name, address, AHV/AVS number (starts with `756.`), employee number, IBAN, employer name and address. If any of these appear anyway, do not repeat them in your answer.

## 2. Answer in the user's language

Payslips are in German, French or Italian. Answer in the language the user writes in and keep the original label in brackets the first time, e.g. "unemployment insurance (ALV)".

| What it is | German | French | Italian |
|---|---|---|---|
| Gross salary | Bruttolohn | Salaire brut | Salario lordo |
| Old-age, disability and income-loss insurance | AHV/IV/EO | AVS/AI/APG | AVS/AI/IPG |
| Unemployment insurance | ALV | AC | AD |
| Non-occupational accident insurance | NBU | AANP | AINP |
| Occupational pension (2nd pillar) | BVG, Pensionskasse | LPP, caisse de pension | LPP, cassa pensione |
| Sickness daily allowance insurance | KTG | IJM, perte de gain maladie | IGM, perdita di guadagno |
| Withholding tax | Quellensteuer | Impôt à la source | Imposta alla fonte |
| 13th salary | 13. Monatslohn | 13e salaire | Tredicesima |
| Family allowance | Kinderzulage, Familienzulage | Allocations familiales | Assegni familiari |
| Net salary | Nettolohn | Salaire net | Salario netto |

## 3. Check each deduction

Work from the monthly gross (or the gross of that payslip, if it includes a 13th salary or bonus).

| Line | Legal employee share | How to check |
|---|---|---|
| AHV/IV/EO | **5.3%** of gross, no ceiling | gross × 0.053 |
| ALV | **1.1%** of gross up to CHF 148,200 a year (12,350 a month); nothing above | min(gross, 12,350) × 0.011 |
| NBU | No legal rate: set by the employer's accident insurer | Only check it is a fixed % of gross, applied up to the same ceiling as ALV |
| BVG (legal minimum) | Age credit on the coordinated salary, at least half paid by the employer | see below |
| KTG | Optional, depends on the contract | Check the contract or staff regulations |
| Quellensteuer | Rate from the official cantonal table, by tariff code and monthly income | Never compute it from memory: use the official tables or a calculator built on them |

**BVG legal minimum (per year):**

| | 2026 | 2027 |
|---|---|---|
| Entry threshold | 22,680 | 23,040 |
| Coordination deduction | 26,460 | 26,880 |
| Maximum insured salary | 90,720 | 92,160 |
| Minimum coordinated salary | 3,780 | 3,840 |

Coordinated salary = min(annual gross, maximum) − coordination deduction, at least the minimum coordinated salary (0 below the entry threshold). Age credits: 7% (25–34), 10% (35–44), 15% (45–54), 18% (55–65); the employee pays at most half. Many pension funds insure more than the minimum, so a **higher** BVG line is normal and not a mistake: the fund regulations (Reglement, règlement) tell the real rate.

**Quellensteuer tariff code** (on the payslip, e.g. `A0N`): letter A single, B married with one income, C married with two incomes, H single parent; the digit is the number of children; Y/N is church tax yes/no. A wrong code is a frequent error: if the person's situation changed (marriage, a child, a partner who started working), the code must change too.

## 4. Give the answer in this shape

1. One sentence: does the payslip look consistent or not.
2. A table: line → what it is → amount → expected → ✓ or ⚠.
3. For each ⚠: the likely reason and the exact question to ask HR, in neutral words.
4. Two lines on what is *not* on a payslip but still costs money: health insurance (paid separately), and the tax return if the gross is CHF 120,000 or more, or if they asked for a subsequent ordinary assessment (by 31 March of the following year).

## Worked example (invented figures)

Single, 28, lives in Zurich, CHF 80,000 a year in 12 payments, tariff `A0N`, NBU 1.2%, pension fund at the legal minimum.

| Line | Amount (CHF) | Expected | |
|---|---|---|---|
| Gross | 6,666.65 | | |
| AHV/IV/EO 5.3% | 353.33 | 6,666.65 × 0.053 | ✓ |
| ALV 1.1% | 73.33 | under the ceiling | ✓ |
| NBU 1.2% | 80.00 | insurer's rate | ✓ |
| BVG | 156.16 | (80,000 − 26,460) × 7% ÷ 2 ÷ 12 | ✓ |
| Quellensteuer 7.46% | 497.33 | official 2026 ZH table, A0N | ✓ |
| **Net** | **5,506.50** | | |

## Limits

- Cross-border commuters (frontaliers), people with a C permit, directors and anyone under a special collective agreement can have different rules: say so and point to the official sources.
- Do not give personalised tax or legal advice. For a doubt about the contract or the canton, suggest the person asks HR, the cantonal tax office, or a professional.

## Sources

- AHV/IV information centre, leaflets [2.01](https://www.ahv-iv.ch/p/2.01.e) (AHV/IV/EO contributions) and [2.08](https://www.ahv-iv.ch/p/2.08.d) (unemployment insurance)
- FSIO, [amounts valid from 1 January 2027](https://www.bsv.admin.ch/dam/de/sd-web/7b0mzel2zpRw/d_neue-Betraege-2027_bf.pdf) (BVG thresholds)
- FTA, [official withholding tax tables](https://www.estv.admin.ch/de/quellensteuertarife-import-in-lohnbuchhaltungssysteme)
- A free calculator built on the 2026 tables, with every line of the payslip: [valerioswiss.com/strumenti/calcolatore-stipendio-netto](https://valerioswiss.com/strumenti/calcolatore-stipendio-netto) (engine in [`swiss-tools/net-salary`](../../swiss-tools/net-salary/))

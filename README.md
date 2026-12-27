# MarketScope

## Opportunity scanner · research preview

Open [scanner.html](FrontEnd/pages/scanner.html) from your extracted project in a browser. It runs without installing packages. Demo mode is fictional. The home and stock research pages also link to the scanner.

- Choose **Data sources** to download the CSV header, load a file, or fetch daily history from the local server. CSV and FINRA files are parsed in your browser. Results stay in this browser's local storage, which may be limited or disabled for file URLs. Use a consistent server origin to retain work.
- Click a ticker for the scoring breakdown. Stars save a separate watchlist per mode. Alert score controls both highlighting and the Outcomes report. Alerts are visual only. No broker integration or automatic trading.
- Export downloads the visible latest rows or filtered outcomes. Keep the original input files as backups. Clearing My data removes local research and its watchlist.
- This is a research prototype. No live feed rights, paid access, background polling, redistribution rights or predictive performance are implied. The earlier project notes below describe the original roadmap.

### Local data connection

From Backend with Node 22+ run `npm ci`, put `ALPHA_VANTAGE_API_KEY=your_key` in Backend/.env (ignored by Git), then `npm start`. Visit http://localhost:3000/pages/scanner.html. The existing research endpoint caches symbols daily, using two requests per uncached ticker. Manual refresh only. A single server process with persistent Backend/cache storage allows one refresh per ticker per Eastern calendar day and five distinct tickers total (at most ten provider calls). Requests are serialized, concurrent duplicates share the same response, and failures consume the reservation. Keep refresh-budget.json across restarts. Separate processes or hosts need a shared transactional limiter. Availability depends on key, data latency and quota. Use completed sessions. Raw daily prices can jump on splits. The app uses the previous 20 bars for relative volume and highest high, excluding today's bar. These alone can earn only 20 points. Lower the alert threshold for price-only exploration. No Level 2 order book required.

### Import contract

One row per symbol and date. Use the header in [the template](FrontEnd/data/scanner-template.csv). No quotes, thousands separators or percent signs. Required fields are symbol (uppercase), date (YYYY-MM-DD) and positive price. Other fields are optional. Use blank for unknown, 0 for a known negative flag, 1 for a positive flag. Values merge by ticker and date. Explicit CSV values override existing ones. Refresh from original files after corrections. Only include data publicly available at the snapshot date.

| Input | Rule | Points |
|---|---|---:|
| shortPct | ≥20 percent of float | 20 |
| cover | ≥5 days | 10 |
| rvol | ≥3 times normal volume | 15 |
| floatM | Under 50 million tradable shares | 10 |
| socialPct | ≥300 percent growth in mentions | 10 |
| calls | ≥3 times normal call volume | 10 |
| catalyst, insider | Manually verified flags | 10, 5 |
| borrow | ≥20 percent annualized | 5 |
| breakout | Close above prior 20 highs | 5 |

Use shortDate for the settlement date of shortPct or cover. Reports older than 30 calendar days at the observation are excluded. Dilution, distress and reverse split flags (dilution, distress, split) are independent manual warnings. Missing factors receive no points. Compare coverage before comparing ranks. Weights are hypotheses.

For [FINRA Consolidated Short Interest](https://developer.finra.org/docs), load price rows first, then import a JSON array from one settlement cycle with its actual publication date. The importer joins symbolCode, settlementDate, currentShortPositionQuantity and daysToCoverQuantity to eligible rows. Use floatM on each row to calculate shortPct. Without float only cover is available. The 999.99 sentinel is treated as unknown. Reload reports after adding new price rows. Do not substitute daily short volume.

Outcomes reconstruct every qualifying snapshot at the current threshold. They show simple price changes after 1, 3, 7, 14 and 30 subsequent observations, including overlapping signals. Large gaps are suppressed. Use contiguous sessions for interpretable horizons. Missing observations, delistings, selection bias and corporate actions can distort results. This is not a performance backtest.

Run `node --test Backend/scanner.test.js` from the repository root without installing dependencies.


> **Understand your financial position before making financial decisions.**

MarketScope is a financial education and planning platform designed to help individuals understand their financial health, organize their finances, and build a stronger financial foundation through education—not financial advice.

The platform focuses on helping users evaluate their current financial situation, track progress, and access educational resources that explain financial concepts in an approachable and structured way.

---

## Project Vision

MarketScope is built around a simple philosophy:

> **Know where you stand before deciding where to go.**

Rather than recommending specific financial products or investment strategies, MarketScope helps users:

- Understand their financial picture
- Organize important financial information
- Learn financial concepts
- Build healthy financial habits
- Track progress over time

The platform emphasizes education, transparency, and informed decision-making.

---

## Current Status

**Version:** v0.0.2

### Completed

- Project initialized
- Git repository configured
- GitHub repository created
- Initial application architecture
- HTML application shell
- Documentation structure
- Version control workflow

### In Progress

- UI Design System
- Dashboard Development
- Financial Snapshot
- Five Basics Framework

---

## Planned Features

### Dashboard

- Financial Health Overview
- Progress Tracking
- Monthly Cash Flow
- Net Worth Summary
- Emergency Fund Progress
- Educational Recommendations

### Financial Snapshot

- Income
- Expenses
- Assets
- Liabilities
- Net Worth
- Monthly Cash Flow

### Five Basics Framework

A structured educational roadmap that helps users establish a solid financial foundation before exploring more advanced financial topics.

### Learning Center

Educational resources covering:

- Budgeting
- Emergency Funds
- Debt Management
- Credit
- Insurance
- Investing Fundamentals
- Retirement Planning

### User Profile

- Financial Goals
- Preferences
- Progress
- Settings

---

## Technology Stack

### Frontend

- HTML5
- CSS3
- JavaScript

### Backend (Planned)

- Node.js

### Database (Planned)

- PostgreSQL

### Authentication (Planned)

- Supabase Auth

### Version Control

- Git
- GitHub

---

## Project Structure

```
MarketScope/
│
├── .github/
├── .gitignore
├── CHANGELOG.md
├── LICENSE
├── README.md
│
├── FrontEnd/
├── Backend/
├── Database/
└── Documentation/
```

---

## Development Philosophy

MarketScope is being developed using professional software engineering practices including:

- Version Control
- Incremental Releases
- Modular Architecture
- Documentation-Driven Development
- Responsive Design
- Scalable Application Structure

---

## Disclaimer

MarketScope provides educational information and organizational tools only.

The application does **not** provide personalized financial, legal, tax, investment, or credit advice.

Users should consult qualified professionals before making financial decisions.

---

## Roadmap

- ✅ Project Initialization
- ✅ Repository Setup
- 🔄 Design System
- 🔄 Dashboard UI
- ⏳ Interactive MVP
- ⏳ User Accounts
- ⏳ Database Integration
- ⏳ Public Beta

---

## Author

**Andrew Garason**

Bachelor of Science in Information Technology  
Application & Database Development

GitHub: https://github.com/Garason

---

© 2026 Andrew Garason. All Rights Reserved.
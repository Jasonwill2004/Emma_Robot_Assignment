# Kaggle to HubSpot Data Sync System

A production-style ETL pipeline that logs into Kaggle (via Playwright), downloads a baby names CSV, parses Name and Sex, stores rows in MySQL with Sequelize, and syncs contacts to HubSpot CRM.

## Table of Contents
- Overview
- Architecture
- Features
- Tech Stack
- Prerequisites
- Quick Start
- Configuration (.env)
- Database Model
- Usage (Expected Output)
- Expected Output (screenshot-style)
- Scripts
- Project Structure
- Troubleshooting
- Known Limitations
- Performance Notes
- Security
- Roadmap
- License
- Author

## Overview
This project demonstrates a practical ETL (Extract → Transform → Load) flow for marketing/CRM data:
1. Extract: Authenticate to Kaggle and retrieve a CSV (US Baby Names)
2. Transform: Parse the CSV, keep only Name and Sex
3. Load: Persist to MySQL using Sequelize (with migrations), then create HubSpot contacts

## Architecture
```
+-------------+      +----------------+      +----------------+
|  Playwright | ---> |  MySQL + ORM   | ---> |  HubSpot CRM   |
|  (Kaggle)   |      |  (Sequelize)   |      | (Contacts API) |
+-------------+      +----------------+      +----------------+
       ^                    ^                        ^
       |                    |                        |
       +-------- Orchestrated by Node.js + TypeScript --------+
```

## Features
- Headless browser automation for Kaggle login
- Streaming CSV parsing (efficient for large files)
- Sequelize ORM with migrations and validation
- Batched HubSpot contact creation with basic rate limiting
- Clear logs and summary statistics
- Environment-driven configuration

## Tech Stack
| Area | Choice |
|------|--------|
| Runtime | Node.js (v18+) |
| Language | TypeScript (v5+) |
| Automation | Playwright (Chromium) |
| Database | MySQL (v8+) |
| ORM | Sequelize |
| CSV | csv-parser |
| CRM API | HubSpot CRM v3 |
| Config | dotenv |

## Prerequisites
- Node.js 18 or newer
- MySQL 8 (local or remote)
- Kaggle account (email/password)
- HubSpot Private App token with contacts read/write

## Quick Start
Clone and install:
```bash
git clone https://github.com/Jasonwill2004/Emma_Robot_Assignment.git
cd Emma_Robot_Assignment
npm install
npx playwright install chromium
```

Create database and run migrations:
```bash
mysql -u root -p -e "CREATE DATABASE kaggle_baby_names;"
npx sequelize-cli db:migrate
```

## Configuration (.env)
Copy the example and fill your values:
```bash
cp .env.example .env
```
Example contents:
```env
# Kaggle
KAGGLE_EMAIL=your_kaggle_email@example.com
KAGGLE_PASSWORD=your_kaggle_password

# MySQL
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=kaggle_user
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=kaggle_baby_names

# HubSpot
HUBSPOT_ACCESS_TOKEN=pat-na2-your-token
```

Minimal `.env.example` (only required keys):
```env
KAGGLE_EMAIL=your_kaggle_email@example.com
KAGGLE_PASSWORD=your_kaggle_password
MYSQL_HOST=localhost
MYSQL_USER=kaggle_user
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=kaggle_baby_names
HUBSPOT_ACCESS_TOKEN=pat-na2-your-token
```

## Database Model
Table: `baby_names`

| Column | Type | Notes |
|--------|------|-------|
| id | INT (auto) | Primary key |
| name | VARCHAR(100) | Required |
| sex | VARCHAR(10) | M/F (or Male/Female) |
| createdAt | DATETIME | Managed by Sequelize |
| updatedAt | DATETIME | Managed by Sequelize |

## Usage (Expected Output)
Run the full pipeline:
```bash
npm start
```
Typical logs:
```
Step 1: Testing database connection... OK
Step 2: Syncing database schema... OK
Step 3: Testing HubSpot API connection... OK
Step 4: Logging into Kaggle and locating CSV... OK
Step 5: Parsing CSV... 1,858,689 rows detected
Step 6: Inserting into MySQL... 100 rows stored (sample)
Step 7: Syncing to HubSpot... 100 contacts created
Summary: parsed=1,858,689, stored=100, hubspotCreated=100
```

## Expected Output (screenshot-style)
```
===== Kaggle to HubSpot Data Sync =====
✔ DB connected   ✔ Schema synced   ✔ HubSpot OK
→ Kaggle login ... OK
→ CSV parse ... 1,858,689 rows
→ MySQL insert ... 100 rows
→ HubSpot sync ... 100 created, 0 failed
===== Done =====
```

## Scripts
```bash
# Run the pipeline
npm start

# Compile TypeScript (if applicable)
npm run build

# Run DB migrations
npx sequelize-cli db:migrate

# Undo last migration
npx sequelize-cli db:migrate:undo
```

## Project Structure
```
Emma_Robot_Assignment/
  src/
    main.ts
    automation/kaggleDownloader.ts
    services/hubspotService.ts
    utils/csvParser.ts
    db/
      index.ts
      config.js
      models/BabyName.ts
      migrations/20241017000000-create-baby-names.js
  downloads/
  .env(.example)
  package.json
  tsconfig.json
  README.md
```

## Troubleshooting
- HubSpot 401 Unauthorized: Ensure you use a Private App token (pat-...), scopes: contacts read/write
- Kaggle download blocked: Manually download the CSV once to `downloads/` and rerun
  - Smart fallback: if automated download fails, the app searches `downloads/` for an existing `.csv` and proceeds without Playwright
- MySQL access denied: Verify user/password, database exists, and `.env` values
- CSV not found: Ensure a `.csv` file exists under `downloads/`

## Known Limitations
- Automated Kaggle download may be blocked by anti-bot. Manual CSV placement is supported
- Duplicate HubSpot contacts can occur without a unique email field
- Default run may limit records (e.g., 100) for demo purposes
  - Adjust the processing limit in code if you need full dataset runs

## Performance Notes
- CSV processed via streaming to handle large files
- HubSpot requests are batched (e.g., 10 contacts per batch) with a short delay (≈1s) between batches to respect rate limits

Optional quick checks:
```bash
# Verify HubSpot token is valid (HTTP 200 indicates OK)
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $HUBSPOT_ACCESS_TOKEN" \
  "https://api.hubapi.com/crm/v3/objects/contacts?limit=1"
```

## Security
- Do not commit `.env`
- Use a dedicated MySQL user with limited privileges
- Restrict HubSpot token scopes to what’s required
- Rotate credentials periodically

## Roadmap
- Use Kaggle’s official API instead of browser automation
- Add upsert logic or synthetic email to avoid duplicates in HubSpot
- Containerize (Docker) and add CI/CD (GitHub Actions)
- Centralized logging and monitoring (Winston/Pino + Sentry/DataDog)
- Horizontal scaling: worker threads/queueing for parallel processing
- Configurable batch size and adaptive backoff for API rate limits


## Author
Jason William  
Email: jason.william@kalvium.community  
GitHub: https://github.com/Jasonwill2004

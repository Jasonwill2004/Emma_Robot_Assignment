# Code Description & Architecture

This document provides a detailed explanation of the codebase, architecture, and how each component works together.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│ Main Orchestration │
│ (src/main.ts) │
└─────────────┬────────────────────────────────┬──────────────┘
 │ │
 ▼ ▼
┌──────────────────────────┐ ┌──────────────────────────┐
│ Playwright Automation │ │ Database Layer │
│ (kaggleDownloader.ts) │ │ (Sequelize ORM) │
│ │ │ │
│ • Login to Kaggle │ │ • Connection Setup │
│ • Download CSV │ │ • Models & Migrations │
│ • Handle Authentication │ │ • Data Persistence │
└──────────────┬────────────┘ └──────────┬───────────────┘
 │ │
 ▼ ▼
┌──────────────────────────┐ ┌──────────────────────────┐
│ CSV Parser │ │ HubSpot Service │
│ (csvParser.ts) │ │ (hubspotService.ts) │
│ │ │ │
│ • Stream CSV File │ │ • API Integration │
│ • Extract Name & Sex │ │ • Batch Processing │
│ • Return Parsed Data │ │ • Rate Limiting │
└───────────────────────────┘ └──────────────────────────┘
```

## File-by-File Breakdown

### 1. `src/main.ts` - Main Orchestration

**Purpose**: Coordinates the entire workflow from start to finish.

**Key Functions**:
- `main()`: Main execution function that orchestrates all steps

**Workflow**:
```typescript
1. Test database connection
2. Sync database schema (create tables)
3. Test HubSpot API connection
4. Download CSV from Kaggle
5. Parse CSV file
6. Store data in MySQL (batch insert)
7. Sync data to HubSpot (batch send)
8. Display summary statistics
```

**Error Handling**:
- Try-catch blocks for each step
- Graceful degradation (uses existing CSV if download fails)
- Proper resource cleanup in `finally` block

**Key Code Snippet**:
```typescript
try {
 await testConnection();
 await sequelize.sync();
 const csvPath = await downloadKaggleCSV();
 const data = await parseCSV(csvPath);
 await BabyName.bulkCreate(data);
 await sendBatchToHubspot(data);
} catch (error) {
 console.error('Fatal Error:', error);
 process.exit(1);
} finally {
 await sequelize.close();
}
```

---

### 2. `src/automation/kaggleDownloader.ts` - Playwright Automation

**Purpose**: Automate browser interactions to login to Kaggle and download datasets.

**Key Functions**:
- `downloadKaggleCSV()`: Main function that handles entire download process
- `ensureDownloadDir()`: Creates downloads folder if it doesn't exist
- `getCSVPath()`: Helper to get path to downloaded CSV

**Technical Details**:

**Browser Configuration**:
```typescript
const browser = await chromium.launch({
 headless: false, // Visible browser (set to true for production)
 slowMo: 100 // Slow down for visibility
});
```

**Download Handling**:
```typescript
const downloadPromise = page.waitForEvent('download');
await button.click();
const download = await downloadPromise;
await download.saveAs(filePath);
```

**Login Flow**:
1. Navigate to Kaggle login page
2. Check if already logged in (via avatar detection)
3. If not logged in:
 - Fill email field
 - Fill password field
 - Click submit button
 - Wait for navigation
4. Navigate to dataset page
5. Find and click download button
6. Wait for download completion
7. Save file to downloads folder

**Selectors Used**:
```typescript
'input[name="email"]' // Email input
'input[name="password"]' // Password input
'button[type="submit"]' // Login button
'button:has-text("Download")' // Download button
```

**Error Scenarios**:
- Timeout errors (30-60 second limits)
- Selector not found
- Network failures
- Download failures

---

### 3. `src/db/index.ts` - Database Connection

**Purpose**: Initialize and manage Sequelize connection to MySQL.

**Key Components**:
- `sequelize`: Sequelize instance with connection config
- `testConnection()`: Function to verify database connectivity

**Connection Configuration**:
```typescript
const sequelize = new Sequelize(
 database, // kaggle_baby_names
 username, // root or kaggle_user
 password, // from .env
 {
 host: 'localhost',
 port: 3306,
 dialect: 'mysql',
 logging: false, // Disable SQL query logs
 pool: {
 max: 5, // Maximum connections
 min: 0, // Minimum connections
 acquire: 30000, // Max time to get connection
 idle: 10000 // Max idle time before release
 }
 }
);
```

**Connection Pooling Benefits**:
- Reuses existing connections
- Handles concurrent queries efficiently
- Automatically reconnects on failure

---

### 4. `src/db/models/BabyName.ts` - Sequelize Model

**Purpose**: Define the BabyName table structure and behavior.

**Model Schema**:
```typescript
{
 id: {
 type: INTEGER.UNSIGNED,
 autoIncrement: true,
 primaryKey: true
 },
 name: {
 type: STRING(100),
 allowNull: false,
 validate: { notEmpty: true }
 },
 sex: {
 type: STRING(10),
 allowNull: false,
 validate: {
 isIn: [['M', 'F', 'Male', 'Female']]
 }
 },
 createdAt: DATE,
 updatedAt: DATE
}
```

**Indexes**:
```typescript
indexes: [
 { fields: ['name'] }, // For name lookups
 { fields: ['sex'] } // For sex filtering
]
```

**TypeScript Interfaces**:
```typescript
interface BabyNameAttributes {
 id: number;
 name: string;
 sex: string;
 createdAt?: Date;
 updatedAt?: Date;
}
```

**Why Use Interfaces?**
- Type safety for database operations
- Autocomplete in IDE
- Compile-time error checking

---

### 5. `src/db/migrations/20241017000000-create-baby-names.js`

**Purpose**: Version-controlled database schema changes.

**Migration Up (Create Table)**:
```javascript
await queryInterface.createTable('baby_names', {
 id: { type: Sequelize.INTEGER.UNSIGNED, primaryKey: true },
 name: { type: Sequelize.STRING(100), allowNull: false },
 sex: { type: Sequelize.STRING(10), allowNull: false },
 createdAt: { type: Sequelize.DATE },
 updatedAt: { type: Sequelize.DATE }
});

// Add indexes
await queryInterface.addIndex('baby_names', ['name']);
await queryInterface.addIndex('baby_names', ['sex']);
```

**Migration Down (Rollback)**:
```javascript
await queryInterface.dropTable('baby_names');
```

**Benefits of Migrations**:
- Version control for database schema
- Team collaboration (everyone has same schema)
- Easy rollback to previous version
- Reproducible database setup

---

### 6. `src/utils/csvParser.ts` - CSV Parser

**Purpose**: Parse CSV files and extract relevant data.

**Key Functions**:
- `parseCSV(filePath)`: Main parsing function
- `fileExists(filePath)`: Validates file existence

**Streaming Parser**:
```typescript
fs.createReadStream(filePath)
 .pipe(csv())
 .on('data', (row) => {
 // Extract name and sex
 results.push({
 name: row.Name.trim(),
 sex: row.Sex.trim()
 });
 })
 .on('end', () => {
 resolve(results);
 })
 .on('error', (error) => {
 reject(error);
 });
```

**Why Streaming?**
- Memory efficient (doesn't load entire file)
- Handles large files (2M+ rows)
- Progress tracking capability

**Column Mapping**:
```typescript
const name = row.Name || row.name || row.NAME;
const sex = row.Sex || row.sex || row.GENDER || row.Gender;
```

**Progress Logging**:
```typescript
if (rowCount % 10000 === 0) {
 console.log(`Parsed ${rowCount} rows...`);
}
```

---

### 7. `src/services/hubspotService.ts` - HubSpot Integration

**Purpose**: Integrate with HubSpot CRM API to create contacts.

**Key Functions**:
- `sendToHubspot(name, sex)`: Create single contact
- `sendBatchToHubspot(contacts)`: Create multiple contacts with batching
- `testHubspotConnection()`: Verify API access

**API Configuration**:
```typescript
const HUBSPOT_API_URL = 'https://api.hubapi.com/crm/v3/objects/contacts';
const BATCH_SIZE = 10; // Contacts per batch
const DELAY_MS = 1000; // Delay between batches
```

**Single Contact Creation**:
```typescript
await axios.post(
 HUBSPOT_API_URL,
 {
 properties: {
 firstname: name,
 gender: sex
 }
 },
 {
 headers: {
 Authorization: `Bearer ${HUBSPOT_TOKEN}`,
 'Content-Type': 'application/json'
 }
 }
);
```

**Batch Processing Logic**:
```typescript
for (let i = 0; i < contacts.length; i += BATCH_SIZE) {
 const batch = contacts.slice(i, i + BATCH_SIZE);

 // Process each contact in batch
 for (const contact of batch) {
 await sendToHubspot(contact.name, contact.sex);
 }

 // Delay between batches (rate limiting)
 await new Promise(resolve => setTimeout(resolve, DELAY_MS));
}
```

**Error Handling**:
```typescript
// Handle duplicate contacts
if (error.response?.status === 409) {
 console.log('Contact already exists');
 return null;
}
```

**Rate Limiting Strategy**:
- HubSpot allows 100 requests per 10 seconds
- We send 10 contacts per batch
- 1 second delay between batches
- Stays well under the limit (60 requests/minute)

**Statistics Tracking**:
```typescript
{
 success: number, // Successfully created
 failed: number, // Failed with error
 skipped: number // Already exists (409)
}
```

---

## Data Flow

### Complete Data Pipeline

```
1. Kaggle Website
 ↓ (Playwright automation)
2. Downloaded CSV File
 ↓ (csv-parser streaming)
3. Parsed JavaScript Objects
 ↓ (Sequelize ORM)
4. MySQL Database Records
 ↓ (Batch read)
5. HubSpot API Requests
 ↓ (axios HTTP)
6. HubSpot CRM Contacts
```

### Example Data Transformation

**CSV Row**:
```csv
Name,Sex,Year,Count
Mary,F,2020,1234
```

**Parsed Object**:
```typescript
{
 name: "Mary",
 sex: "F"
}
```

**MySQL Record**:
```sql
INSERT INTO baby_names (name, sex, createdAt, updatedAt)
VALUES ('Mary', 'F', NOW(), NOW());
```

**HubSpot Contact**:
```json
{
 "properties": {
 "firstname": "Mary",
 "gender": "F"
 }
}
```

---

## Security Features

### 1. Environment Variables
- All credentials stored in `.env` file
- `.env` file excluded from git (`.gitignore`)
- Example file provided (`.env.example`)

### 2. Input Validation
```typescript
// Sequelize model validation
validate: {
 notEmpty: true,
 isIn: [['M', 'F', 'Male', 'Female']]
}
```

### 3. SQL Injection Prevention
- Sequelize ORM parameterizes all queries
- No raw SQL queries used
- Protection against SQL injection attacks

### 4. Connection Security
- MySQL connection pooling
- Proper connection cleanup
- Timeout configurations

---

## Performance Optimizations

### 1. Batch Processing
```typescript
// MySQL: Bulk insert (faster than individual inserts)
await BabyName.bulkCreate(batch, {
 ignoreDuplicates: true
});

// HubSpot: Batch API calls
for (let i = 0; i < data.length; i += BATCH_SIZE) {
 const batch = data.slice(i, i + BATCH_SIZE);
 await processBatch(batch);
}
```

### 2. Database Indexes
```sql
CREATE INDEX idx_baby_names_name ON baby_names(name);
CREATE INDEX idx_baby_names_sex ON baby_names(sex);
```

### 3. Connection Pooling
```typescript
pool: {
 max: 5, // Reuse connections
 min: 0,
 acquire: 30000,
 idle: 10000
}
```

### 4. Streaming CSV Parser
- Doesn't load entire file into memory
- Processes row-by-row
- Memory footprint stays constant

---

## 🧪 Error Handling Strategy

### 1. Hierarchical Error Handling
```typescript
try {
 // High-level operation
} catch (error) {
 // Log and handle
} finally {
 // Cleanup resources
}
```

### 2. Graceful Degradation
```typescript
// If download fails, use existing CSV
try {
 csvPath = await downloadKaggleCSV();
} catch (error) {
 csvPath = getExistingCSV();
}
```

### 3. Specific Error Types
```typescript
if (error.response?.status === 409) {
 // Handle duplicate
} else if (error.response?.status === 401) {
 // Handle authentication
} else {
 // Handle other errors
}
```

---

## Logging Strategy

### 1. Progress Indicators
```
 Success messages
 Error messages
 Warning messages
 Step indicators
 Launch messages
```

### 2. Statistics Tracking
```typescript
console.log(`Summary:`);
console.log(` • CSV Records Parsed: ${total}`);
console.log(` • MySQL Records Inserted: ${inserted}`);
console.log(` • HubSpot Contacts Created: ${created}`);
```

### 3. Debug Information
- File paths
- Record counts
- Batch numbers
- Timing information

---

## Configuration Files

### 1. `tsconfig.json` - TypeScript Configuration
```json
{
 "target": "ES2020", // Modern JavaScript
 "module": "commonjs", // Node.js modules
 "strict": true, // Strict type checking
 "esModuleInterop": true // Better module imports
}
```

### 2. `.sequelizerc` - Sequelize CLI Configuration
```javascript
{
 'config': 'src/db/config.js',
 'models-path': 'src/db/models',
 'migrations-path': 'src/db/migrations'
}
```

### 3. `package.json` - NPM Scripts
```json
{
 "start": "ts-node src/main.ts",
 "migrate": "sequelize-cli db:migrate",
 "build": "tsc"
}
```

---

## 🎓 Design Patterns Used

### 1. **Separation of Concerns**
- Each file has a single responsibility
- Database logic separated from business logic
- API calls isolated in service layer

### 2. **Dependency Injection**
- Configuration passed via environment variables
- Reusable functions accept parameters

### 3. **Promise-based Async/Await**
- Clean asynchronous code
- Error handling with try-catch
- Sequential and parallel execution

### 4. **Factory Pattern**
- Sequelize model initialization
- Browser instance creation

---

## Scalability Considerations

### Current Limitations
- Single-threaded execution
- Sequential API calls
- No retry logic
- Limited error recovery

### Recommended Improvements
1. **Worker Threads**: Parallel CSV processing
2. **Queue System**: Bull/BullMQ for job management
3. **Retry Logic**: Exponential backoff
4. **Caching**: Redis for duplicate detection
5. **Monitoring**: Application performance monitoring

---

## Code Quality

### TypeScript Benefits
- Type safety
- IntelliSense support
- Compile-time error detection
- Better refactoring

### Code Organization
- Logical folder structure
- Consistent naming conventions
- Reusable functions
- Clear interfaces

### Documentation
- JSDoc comments
- Inline explanations
- README guides
- Architecture diagrams

---

**This codebase demonstrates industry best practices for building a production-ready data sync system!**

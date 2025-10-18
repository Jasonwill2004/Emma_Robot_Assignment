import dotenv from 'dotenv';
import sequelize, { testConnection } from './db/index';
import BabyName from './db/models/BabyName';
import { downloadKaggleCSV } from './automation/kaggleDownloader';
import { parseCSV } from './utils/csvParser';
import { sendBatchToHubspot, testHubspotConnection } from './services/hubspotService';
import path from 'path';
import fs from 'fs';

dotenv.config();

/**
 * Main execution function
 */
async function main() {
  console.log('===== Kaggle to HubSpot Data Sync =====\n');

  try {
    // Step 1: Test database connection
    console.log('Step 1: Testing database connection...');
    await testConnection();
    
    // Step 2: Sync database schema (creates tables if they don't exist)
    console.log('\nStep 2: Syncing database schema...');
    await sequelize.sync();
    console.log('[SUCCESS] Database schema synchronized');

    // Step 3: Test HubSpot connection
    console.log('\nStep 3: Testing HubSpot API connection...');
    const hubspotConnected = await testHubspotConnection();
    if (!hubspotConnected) {
      console.log('[WARNING] HubSpot API connection failed. Continuing without HubSpot sync...');
      console.log('   (You can update HUBSPOT_ACCESS_TOKEN in .env and run again)');
    }

    // Step 4: Download CSV from Kaggle
    console.log('\nStep 4: Downloading CSV from Kaggle...');
    let csvPath: string;
    
    try {
      // Try to download the file
      csvPath = await downloadKaggleCSV();
      
      // If downloaded file is a ZIP, look for CSV inside downloads folder
      if (csvPath.endsWith('.zip')) {
        console.log('[WARNING] Downloaded file is a ZIP archive.');
        console.log('   Looking for CSV files in downloads folder...');
        
        const downloadDir = path.join(process.cwd(), 'downloads');
        const csvFiles = fs.readdirSync(downloadDir).filter(f => f.endsWith('.csv'));
        
        if (csvFiles.length > 0) {
          csvPath = path.join(downloadDir, csvFiles[0]);
          console.log(`   Found CSV file: ${csvPath}`);
        } else {
          throw new Error('No CSV file found. Please extract the ZIP file manually.');
        }
      }
    } catch (error) {
      console.log('[WARNING] Automatic download failed. Checking for existing CSV files...');
      
      // Fallback: Check if CSV already exists in downloads folder
      const downloadDir = path.join(process.cwd(), 'downloads');
      const csvFiles = fs.readdirSync(downloadDir).filter(f => f.endsWith('.csv'));
      
      if (csvFiles.length === 0) {
        throw new Error('No CSV files found. Please download manually or check Kaggle credentials.');
      }
      
      csvPath = path.join(downloadDir, csvFiles[0]);
      console.log(`[SUCCESS] Using existing CSV file: ${csvPath}`);
    }

    // Step 5: Parse CSV file
    console.log('\nStep 5: Parsing CSV file...');
    const allData = await parseCSV(csvPath);
    console.log(`[SUCCESS] Parsed ${allData.length} records from CSV`);

    // Limit data for testing (remove this in production or make it configurable)
    const LIMIT = 100; // Process only first 100 records for testing
    const data = allData.slice(0, LIMIT);
    console.log(`[INFO] Processing ${data.length} records (limited for testing)`);

    // Step 6: Store data in MySQL
    console.log('\nStep 6: Storing data in MySQL database...');
    
    let insertedCount = 0;
    const BATCH_SIZE = 100;
    
    for (let i = 0; i < data.length; i += BATCH_SIZE) {
      const batch = data.slice(i, i + BATCH_SIZE);
      
      try {
        await BabyName.bulkCreate(batch, {
          ignoreDuplicates: true // Skip duplicates
        });
        
        insertedCount += batch.length;
        console.log(`   [OK] Inserted batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} records)`);
      } catch (error) {
        console.error(`   [ERROR] Error inserting batch: ${error}`);
      }
    }
    
    console.log(`[SUCCESS] Successfully stored ${insertedCount} records in database`);

    // Step 7: Sync data to HubSpot
    let hubspotResult = { success: 0, failed: 0, skipped: 0 };
    
    if (hubspotConnected) {
      console.log('\nStep 7: Syncing data to HubSpot...');
      hubspotResult = await sendBatchToHubspot(data);
    } else {
      console.log('\nStep 7: Skipping HubSpot sync (API connection failed)');
      console.log('   Update HUBSPOT_ACCESS_TOKEN in .env to enable HubSpot sync');
    }

    // Step 8: Summary
    console.log('\n\n===== Sync Complete =====');
    console.log('Summary:');
    console.log(`   • CSV Records Parsed: ${allData.length}`);
    console.log(`   • Records Processed: ${data.length}`);
    console.log(`   • MySQL Records Inserted: ${insertedCount}`);
    console.log(`   • HubSpot Contacts Created: ${hubspotResult.success}`);
    console.log(`   • HubSpot Contacts Skipped: ${hubspotResult.skipped}`);
    console.log(`   • HubSpot Contacts Failed: ${hubspotResult.failed}`);
    console.log('\n[SUCCESS] All operations completed successfully!\n');

  } catch (error) {
    console.error('\n[ERROR] Fatal Error:', error);
    process.exit(1);
  } finally {
    // Close database connection
    await sequelize.close();
    console.log('Database connection closed');
  }
}

// Run the main function
main().catch((error) => {
  console.error('Unhandled error:', error);
  process.exit(1);
});

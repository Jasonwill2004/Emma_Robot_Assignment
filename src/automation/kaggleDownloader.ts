import { chromium, Browser, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const KAGGLE_EMAIL = process.env.KAGGLE_EMAIL;
const KAGGLE_PASSWORD = process.env.KAGGLE_PASSWORD;
const DATASET_URL = 'https://www.kaggle.com/datasets/thedevastator/us-baby-names-by-year-of-birth';
const DOWNLOAD_DIR = path.join(process.cwd(), 'downloads');

/**
 * Ensure downloads directory exists
 */
function ensureDownloadDir(): void {
  if (!fs.existsSync(DOWNLOAD_DIR)) {
    fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
    console.log(`Created downloads directory: ${DOWNLOAD_DIR}`);
  }
}

/**
 * Download CSV file from Kaggle using Playwright
 * @returns Promise with the path to the downloaded file
 */
export async function downloadKaggleCSV(): Promise<string> {
  let browser: Browser | null = null;

  try {
    console.log('\nStarting Playwright automation...');
    
    // Ensure download directory exists
    ensureDownloadDir();

    // Launch browser
    console.log('Launching browser...');
    browser = await chromium.launch({
      headless: false, // Set to true for production
      slowMo: 100 // Slow down actions for visibility
    });

    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1280, height: 720 }
    });

    const page: Page = await context.newPage();

    // Navigate to Kaggle login page
    console.log('Navigating to Kaggle login page...');
    await page.goto('https://www.kaggle.com/account/login', {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    // Check if already logged in
    const isLoggedIn = await page.locator('[data-testid="avatar-menu-button"]').count() > 0;

    if (!isLoggedIn) {
      console.log('Logging in to Kaggle...');

      // Wait for email input and fill it
      await page.waitForSelector('input[name="email"]', { timeout: 10000 });
      await page.fill('input[name="email"]', KAGGLE_EMAIL!);
      console.log('   [OK] Email entered');

      // Fill password
      await page.fill('input[name="password"]', KAGGLE_PASSWORD!);
      console.log('   [OK] Password entered');

      // Click login button
      await page.click('button[type="submit"]');
      console.log('   [OK] Login button clicked');

      // Wait for navigation after login
      await page.waitForURL('https://www.kaggle.com/**', {
        timeout: 30000,
        waitUntil: 'networkidle'
      });

      console.log('[SUCCESS] Successfully logged in to Kaggle');
    } else {
      console.log('[SUCCESS] Already logged in to Kaggle');
    }

    // Navigate to dataset page
    console.log(`Navigating to dataset: ${DATASET_URL}`);
    await page.goto(DATASET_URL, {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    // Wait for page to load
    await page.waitForTimeout(3000);

    // Find and click the download button
    console.log('Looking for download button...');
    
    // Try different selectors for the download button
    const downloadButtonSelectors = [
      'button:has-text("Download")',
      '[aria-label*="Download"]',
      'button[aria-label*="download"]',
      '.download-button',
      'a[href*="download"]'
    ];

    let downloadTriggered = false;
    for (const selector of downloadButtonSelectors) {
      const button = page.locator(selector).first();
      if (await button.count() > 0) {
        console.log(`   [OK] Found download button with selector: ${selector}`);
        
        // Setup download listener
        const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
        
        // Click the download button
        await button.click();
        console.log('   [OK] Download button clicked');
        
        // Wait for download to start
        const download = await downloadPromise;
        console.log(`Download started: ${download.suggestedFilename()}`);
        
        // Save the file
        const fileName = download.suggestedFilename();
        const filePath = path.join(DOWNLOAD_DIR, fileName);
        await download.saveAs(filePath);
        
        console.log(`[SUCCESS] File downloaded successfully: ${filePath}`);
        downloadTriggered = true;
        
        // If it's a zip file, we might need to extract it
        if (fileName.endsWith('.zip')) {
          console.log('Downloaded file is a ZIP archive');
          console.log('   [INFO] You may need to extract it manually to get the CSV file');
          // You can add unzip logic here if needed
        }
        
        await browser.close();
        
        // Return the path to the downloaded file
        return filePath;
      }
    }

    if (!downloadTriggered) {
      throw new Error('Could not find download button on the page');
    }

    throw new Error('Download failed');

  } catch (error) {
    console.error('[ERROR] Error during Kaggle download:', error);
    
    if (browser) {
      await browser.close();
    }
    
    throw error;
  }
}

/**
 * Get the path to the CSV file (assuming it's already downloaded)
 * This is a helper function for manual testing
 */
export function getCSVPath(): string {
  const csvFiles = fs.readdirSync(DOWNLOAD_DIR).filter(file => file.endsWith('.csv'));
  
  if (csvFiles.length === 0) {
    throw new Error('No CSV files found in downloads directory');
  }
  
  // Return the most recent CSV file
  const csvPath = path.join(DOWNLOAD_DIR, csvFiles[csvFiles.length - 1]);
  console.log(`Using CSV file: ${csvPath}`);
  
  return csvPath;
}

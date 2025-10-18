import fs from 'fs';
import csv from 'csv-parser';

/**
 * Interface for parsed baby name data
 */
export interface BabyNameData {
  name: string;
  sex: string;
}

/**
 * Parse CSV file and extract baby names
 * @param filePath - Absolute path to the CSV file
 * @returns Promise with array of baby name objects
 */
export async function parseCSV(filePath: string): Promise<BabyNameData[]> {
  return new Promise((resolve, reject) => {
    const results: BabyNameData[] = [];
    let rowCount = 0;

    console.log(`Starting CSV parsing: ${filePath}`);

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => {
        // Extract name and sex fields (adjust column names based on actual CSV)
        const name = row.Name || row.name || row.NAME;
        const sex = row.Sex || row.sex || row.GENDER || row.Gender;

        if (name && sex) {
          results.push({
            name: name.trim(),
            sex: sex.trim()
          });
          rowCount++;

          // Log progress every 10000 rows
          if (rowCount % 10000 === 0) {
            console.log(`   Parsed ${rowCount} rows...`);
          }
        }
      })
      .on('end', () => {
        console.log(`[SUCCESS] CSV parsing complete. Total rows parsed: ${rowCount}`);
        resolve(results);
      })
      .on('error', (error) => {
        console.error('[ERROR] Error parsing CSV:', error);
        reject(error);
      });
  });
}

/**
 * Validate if file exists
 * @param filePath - Path to validate
 * @returns true if file exists
 */
export function fileExists(filePath: string): boolean {
  return fs.existsSync(filePath);
}

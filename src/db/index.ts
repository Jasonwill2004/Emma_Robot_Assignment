import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Initialize Sequelize connection to MySQL database
 */
const sequelize = new Sequelize(
  process.env.MYSQL_DATABASE || 'kaggle_baby_names',
  process.env.MYSQL_USER || 'root',
  process.env.MYSQL_PASSWORD || '',
  {
    host: process.env.MYSQL_HOST || 'localhost',
    port: parseInt(process.env.MYSQL_PORT || '3306'),
    dialect: 'mysql',
    logging: false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

/**
 * Test database connection
 */
export async function testConnection(): Promise<void> {
  try {
    await sequelize.authenticate();
    console.log('[SUCCESS] Database connection established successfully.');
  } catch (error) {
    console.error('[ERROR] Unable to connect to the database:', error);
    throw error;
  }
}

export default sequelize;

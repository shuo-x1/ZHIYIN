import mysql from 'mysql2/promise.js';

let pool;

export function getPool() {
  if (process.env.MYSQL_ENABLED !== 'true') return null;
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT || 3306),
      database: process.env.MYSQL_DATABASE,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
      waitForConnections: true,
      charset: 'utf8mb4'
    });
  }
  return pool;
}

export async function checkRds() {
  const connection = getPool();
  if (!connection) return { enabled: false, connected: false };
  await connection.query('SELECT 1');
  return { enabled: true, connected: true };
}
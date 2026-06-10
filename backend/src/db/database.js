import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '../../data/billar.db');

// Ensure data directory exists
import fs from 'fs';
const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDB() {
  db.exec(`
    -- Users table
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'cashier' CHECK(role IN ('superadmin','admin','cashier')),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Tables (billiard tables)
    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price_per_hour REAL NOT NULL DEFAULT 5.0,
      status TEXT NOT NULL DEFAULT 'free' CHECK(status IN ('free','occupied')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Sessions (table usage sessions)
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id INTEGER NOT NULL REFERENCES tables(id),
      opened_by INTEGER NOT NULL REFERENCES users(id),
      start_time TEXT NOT NULL DEFAULT (datetime('now')),
      end_time TEXT,
      duration_minutes REAL,
      table_cost REAL DEFAULT 0,
      products_total REAL DEFAULT 0,
      total REAL DEFAULT 0,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
      FOREIGN KEY (table_id) REFERENCES tables(id),
      FOREIGN KEY (opened_by) REFERENCES users(id)
    );

    -- Products (inventory items)
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 5,
      category TEXT NOT NULL DEFAULT 'general',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Session products (consumptions during a session)
    CREATE TABLE IF NOT EXISTS session_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      added_by INTEGER REFERENCES users(id),
      added_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Direct sales (sales without a table)
    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      total REAL NOT NULL DEFAULT 0,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Sale items
    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL
    );

    -- Stock movements log
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      type TEXT NOT NULL CHECK(type IN ('in','out')),
      quantity INTEGER NOT NULL,
      reason TEXT,
      user_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- System configuration (key-value)
    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    -- Cash movements
    CREATE TABLE IF NOT EXISTS cash_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('in','out','sale','session')),
      amount REAL NOT NULL,
      description TEXT,
      reference_id INTEGER,
      user_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- White label clients
    CREATE TABLE IF NOT EXISTS whitelabel_clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      subdomain TEXT UNIQUE NOT NULL,
      primary_color TEXT DEFAULT '#00C853',
      secondary_color TEXT DEFAULT '#1B1B1B',
      currency_symbol TEXT DEFAULT '$',
      currency TEXT DEFAULT 'USD',
      logo TEXT,
      ticket_footer TEXT DEFAULT 'Gracias por su visita',
      active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed default config
  const configDefaults = [
    ['name', 'Billar System'],
    ['primary_color', '#00C853'],
    ['secondary_color', '#1B1B1B'],
    ['currency_symbol', '$'],
    ['currency', 'USD'],
    ['ticket_footer', 'Gracias por su visita'],
    ['billing_mode', 'hour'],
  ];
  const insertConfig = db.prepare(`INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)`);
  for (const [k, v] of configDefaults) insertConfig.run(k, v);

  // Seed superadmin if no users exist
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    const password = process.env.SUPERADMIN_PASSWORD || 'Admin1234!';
    const hash = bcrypt.hashSync(password, 10);
    db.prepare(`INSERT INTO users (name, username, password, role) VALUES (?, 'admin', ?, 'superadmin')`)
      .run(process.env.SUPERADMIN_NAME || 'Super Admin', hash);
    console.log(`\n✅ Usuario superadmin creado:`);
    console.log(`   Usuario: admin`);
    console.log(`   Contraseña: ${password}`);
    console.log(`   ⚠️  Cambia la contraseña después del primer login\n`);
  }
}

export default db;

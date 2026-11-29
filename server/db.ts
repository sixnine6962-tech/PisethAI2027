import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

function openWritableDatabase(): Database.Database {
  const primaryPath = path.resolve(process.cwd(), 'pisethai.db');
  try {
    fs.accessSync(process.cwd(), fs.constants.W_OK);
    const instance = new Database(primaryPath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('foreign_keys = ON');
    return instance;
  } catch {
    const tmpPath = path.join(os.tmpdir(), 'pisethai.db');
    const instance = new Database(tmpPath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('foreign_keys = ON');
    return instance;
  }
}

const db = openWritableDatabase();

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    age INTEGER NOT NULL,
    email TEXT UNIQUE NOT NULL,
    email_provider TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    phone TEXT,
    password_hash TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'km',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otp_challenges (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    target TEXT NOT NULL,
    provider TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    external_sid TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    verified_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_otp_target ON otp_challenges(channel, target);

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'chat',
    language TEXT NOT NULL DEFAULT 'km',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    sources_json TEXT,
    attachment_meta TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS creations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    prompt TEXT NOT NULL,
    model TEXT NOT NULL,
    aspect_ratio TEXT NOT NULL,
    data_url TEXT NOT NULL,
    interaction_id TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Migrate legacy users table if phone column was previously NOT NULL
const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{
  name: string;
  notnull: number;
}>;
const phoneCol = userColumns.find((c) => c.name === 'phone');
if (phoneCol && phoneCol.notnull === 1) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    CREATE TABLE users_new (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      email TEXT UNIQUE NOT NULL,
      email_provider TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      phone TEXT,
      password_hash TEXT NOT NULL,
      preferred_language TEXT NOT NULL DEFAULT 'km',
      created_at TEXT NOT NULL
    );
    INSERT INTO users_new (id, full_name, age, email, email_provider, email_verified, phone, password_hash, preferred_language, created_at)
    SELECT id, full_name, age, email, email_provider, email_verified, phone, password_hash, preferred_language, created_at FROM users;
    DROP TABLE users;
    ALTER TABLE users_new RENAME TO users;
    PRAGMA foreign_keys = ON;
  `);
}

export default db;

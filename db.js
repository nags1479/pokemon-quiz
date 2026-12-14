const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const dataFolder = path.join(__dirname, "data");
const databasePath = path.join(dataFolder, "pokemon-quiz.db");

fs.mkdirSync(dataFolder, { recursive: true });

const db = new DatabaseSync(databasePath);

db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    age INTEGER NOT NULL,
    age_group TEXT NOT NULL
      CHECK (age_group IN ('Child', 'Adult')),
    role TEXT NOT NULL DEFAULT 'Player'
      CHECK (role IN ('Owner', 'Admin', 'Player')),
    status TEXT NOT NULL DEFAULT 'Online',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS user_progress (
    user_id INTEGER PRIMARY KEY,
    score INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    coins INTEGER NOT NULL DEFAULT 0,
    daily_streak INTEGER NOT NULL DEFAULT 0,
    collection_json TEXT NOT NULL DEFAULT '[]',
    achievements_json TEXT NOT NULL DEFAULT '[]',
    settings_json TEXT NOT NULL DEFAULT '{}',

    FOREIGN KEY (user_id)
      REFERENCES users(id)
      ON DELETE CASCADE
  );
`);

try { db.exec("ALTER TABLE users ADD COLUMN security_question TEXT;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN security_answer_hash TEXT;"); } catch (e) {}

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    sess TEXT NOT NULL,
    expired INTEGER NOT NULL
  );
`);

console.log("✅ SQLite database ready.");

module.exports = db;

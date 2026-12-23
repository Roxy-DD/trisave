'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const runtime = require('./mode');

let database;
function open() {
  if (database) return database;
  const directory = runtime.dataDirectory();
  fs.mkdirSync(directory, { recursive: true });
  database = new DatabaseSync(path.join(directory, 'workbench.sqlite'));
  database.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events (revision INTEGER PRIMARY KEY, action TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL);`);
  if (runtime.mode === 'development') {
    database.exec('BEGIN IMMEDIATE');
    try {
      if (!database.prepare('SELECT id FROM workspace WHERE id=1').get()) {
        const seed = require('./demo').create();
        delete seed.isDemo;
        seed.revision = 1;
        database.prepare('INSERT INTO workspace(id,body,revision) VALUES(1,?,?)').run(JSON.stringify(seed), seed.revision);
        database.prepare('INSERT INTO events(revision,action,actor,at) VALUES(?,?,?,?)')
          .run(seed.revision, 'seed', 'development', new Date().toISOString());
      }
      database.exec('COMMIT');
    } catch (error) { database.exec('ROLLBACK'); throw error; }
  }
  return database;
}
function read(fallback) {
  const row = open().prepare('SELECT body FROM workspace WHERE id=1').get();
  return row ? JSON.parse(row.body) : fallback();
}
function update(fallback, action, actor, change) {
  const db = open();
  db.exec('BEGIN IMMEDIATE');
  try {
    const previous = read(fallback);
    const next = change(previous);
    next.revision = previous.revision + 1;
    db.prepare('INSERT INTO workspace(id,body,revision) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,revision=excluded.revision')
      .run(JSON.stringify(next), next.revision);
    db.prepare('INSERT INTO events(revision,action,actor,at) VALUES(?,?,?,?)')
      .run(next.revision, action, actor, new Date().toISOString());
    db.exec('COMMIT');
    return next;
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
function close() { if (database) { database.close(); database = undefined; } }
module.exports = { read, update, close };

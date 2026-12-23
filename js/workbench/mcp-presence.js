'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const mode = require('./mode');

const HEARTBEAT_MS = 3000;
const TTL_MS = 15000;

function directory() { return path.join(mode.dataDirectory(), '.mcp-sessions'); }
function unlink(file) { try { fs.unlinkSync(file); } catch {} }
function clean(value, max = 80) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

// One heartbeat file per live MCP server process. Files live beside the active
// workspace database, so a session is visible only to the workspace it serves.
function connect({ client = {}, protocolVersion = '', pid = process.pid, heartbeatMs = HEARTBEAT_MS } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) throw new Error('MCP 会话进程编号无效');
  const id = `${pid}-${crypto.randomUUID()}`;
  const folder = directory();
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, id + '.json'), temp = file + '.tmp';
  const startedAt = new Date().toISOString();
  const session = {
    id, pid, transport: 'stdio', protocolVersion: clean(protocolVersion, 40),
    clientName: clean(client?.name) || 'AI 客户端', clientVersion: clean(client?.version, 40),
    connectedAt: startedAt, lastSeenAt: startedAt, lastMethod: 'initialize', serverVersion: '2.1.0',
  };
  let closed = false;
  function persist() {
    if (closed) return;
    const body = JSON.stringify({ ...session, lastSeenAt: new Date().toISOString() });
    try {
      fs.writeFileSync(temp, body);
      fs.renameSync(temp, file);
    } catch {
      unlink(temp);
    }
  }
  persist();
  const timer = setInterval(persist, heartbeatMs);
  timer.unref?.();
  return {
    id, file,
    touch(method) {
      if (closed) return;
      if (typeof method === 'string' && method) session.lastMethod = clean(method, 60);
      persist();
    },
    close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      unlink(temp);
      unlink(file);
    },
  };
}

function status(now = Date.now()) {
  const folder = directory();
  let names = [];
  try { names = fs.readdirSync(folder).filter(name => name.endsWith('.json')); } catch {}
  const sessions = [];
  for (const name of names) {
    const file = path.join(folder, name);
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const seen = Date.parse(raw.lastSeenAt);
      if (!raw || typeof raw.id !== 'string' || !Number.isFinite(seen) || now - seen > TTL_MS) { unlink(file); continue; }
      sessions.push({ pid: raw.pid, clientName: clean(raw.clientName) || 'AI 客户端', clientVersion: clean(raw.clientVersion, 40),
        protocolVersion: clean(raw.protocolVersion, 40), transport: raw.transport || 'stdio', connectedAt: raw.connectedAt,
        lastSeenAt: raw.lastSeenAt, lastMethod: clean(raw.lastMethod, 60) });
    } catch {
      // A heartbeat being replaced is ignored until it is readable on the next poll.
    }
  }
  sessions.sort((a, b) => String(b.lastSeenAt).localeCompare(String(a.lastSeenAt)));
  return { connected: sessions.length > 0, activeSessions: sessions.length, ttlMs: TTL_MS, checkedAt: new Date(now).toISOString(),
    server: { name: 'trisave', version: '2.1.0', transport: 'stdio' }, sessions };
}

module.exports = { connect, status, HEARTBEAT_MS, TTL_MS };

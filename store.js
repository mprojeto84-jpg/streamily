const fs = require('fs').promises;
const path = require('path');
const config = require('./config');

const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const USE_KV = !!(KV_URL && KV_TOKEN);
const PREFIX = 'streamily:';

console.log('[store] USE_KV =', USE_KV);

async function kv(cmd) {
  // Upstash usa /pipeline
  const res = await fetch(KV_URL + '/pipeline', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + KV_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([cmd])
  });
  if (!res.ok) throw new Error('KV HTTP ' + res.status);
  const data = await res.json();
  return Array.isArray(data) && data[0] ? data[0].result : null;
}

async function readFileJson(p) {
  try {
    if (!p) return null;
    const d = await fs.readFile(p, 'utf8');
    if (d && d.trim()) return JSON.parse(d);
  } catch (e) {}
  return null;
}

async function readStore(name) {
  if (USE_KV) {
    try {
      const raw = await kv(['GET', PREFIX + name]);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error('[store] KV GET falhou:', e.message);
    }
  }
  try {
    const p = config.DATA_PATHS && config.DATA_PATHS[name];
    const local = await readFileJson(p);
    if (local) return local;
  } catch (e) {}
  return null;
}

async function writeStore(name, obj) {
  const raw = JSON.stringify(obj);
  if (USE_KV) {
    try {
      await kv(['SET', PREFIX + name, raw]);
      console.log('[store] KV SET ok:', PREFIX + name);
      return;
    } catch (e) {
      console.error('[store] KV SET falhou:', e.message);
    }
  }
  try {
    const p = config.DATA_PATHS && config.DATA_PATHS[name];
    if (p) {
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, raw);
      return;
    }
  } catch (e) {
    console.error('[store] FILE WRITE falhou:', e.message);
  }
  throw new Error('Nao foi possivel salvar ' + name);
}

module.exports = { readStore, writeStore, USE_KV };
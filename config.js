const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const isVercel = !!process.env.VERCEL;
const DEFAULT_DATA_DIR = isVercel ? '/tmp/.streamily' : path.join(require('os').homedir(), '.streamily');
const LEGACY_DATA_DIR = path.join(__dirname, 'data');
const DATA_DIR = process.env.DATA_DIR || DEFAULT_DATA_DIR;

try {
  if (DATA_DIR !== LEGACY_DATA_DIR) {
    if (!fs.existsSync(DATA_DIR) && fs.existsSync(LEGACY_DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
      for (const f of fs.readdirSync(LEGACY_DATA_DIR)) {
        const src = path.join(LEGACY_DATA_DIR, f);
        const dst = path.join(DATA_DIR, f);
        if (fs.statSync(src).isFile()) {
          fs.copyFileSync(src, dst);
          try { fs.chmodSync(dst, 0o600); } catch (e) {}
        }
      }
    }
  }
} catch (e) {}

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
} catch (e) {}

const DATA_PATHS = {
  config: path.join(DATA_DIR, 'config.json'),
  stats: path.join(DATA_DIR, 'stats.json'),
  codes: path.join(DATA_DIR, 'codes.json'),
  textos: path.join(DATA_DIR, 'textos.json'),
  auth: path.join(DATA_DIR, 'auth.json'),
};

module.exports = {
  PORT: process.env.PORT || 6787,
  DATA_DIR,
  DATA_PATHS,
  SMARTLINK_1: 'https://www.profitableratecpmnetwork.com/xarxixkwtf?key=8996484532df54554baba8a382d95f45',
  SMARTLINK_2: 'https://assistedtogether.com/xarxixkwtf?key=8996484532df54554baba8a382d95f45',
  DOWNLOAD_URL: '/downloads/streamily-tv.apk',
  API_PATH: '/api/v1',
  API_KEY: process.env.API_KEY,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  APP_KEY: process.env.APP_KEY,
  _firstBoot: false
};
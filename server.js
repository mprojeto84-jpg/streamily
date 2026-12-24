const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const config = require('./config');
const { readStore, writeStore, USE_KV } = require('./store');

const app = express();
app.set('trust proxy', 1);
const PORT = config.PORT || 6787;

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  hidePoweredBy: true
}));

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'X-API-Key']
}));

app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  const blockedPrefixes = ['/data', '/auth', '/.env', '/.git', '/node_modules'];
  const blockedFiles = ['/config.js', '/server.js', '/store.js', '/package.json', '/package-lock.json', '/.gitignore'];
  if (blockedPrefixes.some(b => p === b || p.startsWith(b + '/'))) {
    return res.status(404).json({ error: 'Not found' });
  }
  if (blockedFiles.includes(p)) {
    return res.status(404).json({ error: 'Not found' });
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/images', express.static(path.join(__dirname, 'public', 'images')));

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Muitas requisicoes. Tente novamente mais tarde.'
}));
app.use(express.json());

app.use(config.API_PATH, require('./routes/api'));

app.get('/redirect', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'redirect.html'));
});

app.get('/video', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'video.html'));
});

app.get('/download', async (req, res) => {
  try {
    const stats = (await readStore('stats')) || { views: 0, downloads: 0 };
    stats.downloads = (stats.downloads || 0) + 1;
    try { await writeStore('stats', stats); } catch (e) {}

    const cfg = (await readStore('config')) || {};
    const url = cfg?.app?.downloadUrl;
    if (!url) return res.status(503).send('Download indisponivel');
    res.redirect(url);
  } catch (error) {
    res.status(503).send('Download indisponivel');
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0');
}

module.exports = app;
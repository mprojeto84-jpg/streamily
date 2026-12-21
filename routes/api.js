const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const config = require('../config');
const { readStore, writeStore, USE_KV } = require('../store');
const router = express.Router();

let lastSmartlink = null;

function safeError(res, e) {
  console.error('[API ERROR]', e);
  const msg = String(e?.message || e || '');
  if (/EROFS|EACCES|EPERM|ENOENT|read-only|KV HTTP/i.test(msg)) {
    return res.status(503).json({ error: 'Armazenamento nao configurado. Configure KV/Redis no servidor.' });
  }
  return res.status(500).json({ error: 'Erro interno' });
}

function verifyAdmin(req, res, next) {
  if (req.headers['x-api-key'] !== config.API_KEY) {
    return res.status(401).json({ error: 'Acesso negado' });
  }
  next();
}

function verifyApp(req, res, next) {
  if (!config.APP_KEY) {
    return res.status(503).json({ error: 'APP_KEY nao configurada' });
  }
  if (req.headers['x-app-key'] !== config.APP_KEY) {
    return res.status(401).json({ error: 'Acesso negado' });
  }
  next();
}

function getClientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
      || req.ip || req.socket?.remoteAddress || 'unknown';
}

router.get('/textos', async (req, res) => {
  try {
    const data = await readStore('textos');
    if (!data) return res.status(404).json({ error: 'Textos nao encontrados' });
    res.json(data);
  } catch (e) { safeError(res, e); }
});

router.get('/config', verifyApp, async (req, res) => {
  try {
    const data = (await readStore('config')) || {};
    res.json({
      site: data.site || { title: 'Streamily TV', version: '1.0.0', releaseDate: '2026-08-26' },
      app: data.app || { size: '42 MB', minAndroid: '5.0+' },
      features: data.features || [],
      screenshots: data.screenshots || [],
      ads: data.ads || {},
      social: data.social || {}
    });
  } catch (e) { safeError(res, e); }
});

router.get('/code', verifyApp, async (req, res) => {
  try {
    const codes = (await readStore('codes')) || {};
    res.json({
      token: codes.token || '',
      code: codes.currentCode || '',
      expiresAt: codes.expiresAt || 0,
      tokenExpiry: codes.tokenExpiry || codes.expiresAt || 0,
      hasToken: !!codes.token
    });
  } catch (e) { safeError(res, e); }
});

router.post('/login', async (req, res) => {
  const { password } = req.body || {};
  if (password && password === config.ADMIN_PASSWORD) {
    return res.json({ success: true, token: config.API_KEY });
  }
  return res.status(401).json({ error: 'Senha incorreta' });
});

router.get('/stats', async (req, res) => {
  try {
    const stats = (await readStore('stats')) || { views: 0, downloads: 0 };
    res.json({ views: stats.views || 0, downloads: stats.downloads || 0 });
  } catch (e) { safeError(res, e); }
});

router.post('/track/view', async (req, res) => {
  try {
    const stats = (await readStore('stats')) || { views: 0, downloads: 0 };
    stats.views = (stats.views || 0) + 1;
    await writeStore('stats', stats);
    res.json({ success: true, views: stats.views });
  } catch (e) {
    console.error('[track/view]', e.message);
    res.json({ success: true });
  }
});

router.post('/track/download', async (req, res) => {
  try {
    const stats = (await readStore('stats')) || { views: 0, downloads: 0 };
    stats.downloads = (stats.downloads || 0) + 1;
    await writeStore('stats', stats);
    res.json({ success: true, downloads: stats.downloads });
  } catch (e) {
    console.error('[track/download]', e.message);
    res.json({ success: true });
  }
});

router.get('/smartlink', (req, res) => {
  const links = [config.SMARTLINK_1, config.SMARTLINK_2].filter(Boolean);
  let link = links[Math.floor(Math.random() * links.length)];
  if (links.length > 1 && link === lastSmartlink) {
    link = links.find(l => l !== lastSmartlink) || link;
  }
  lastSmartlink = link;
  res.json({ url: link, direct: link });
});

router.post('/admin/token', verifyAdmin, async (req, res) => {
  try {
    const { token, code, expiresAt, tokenExpiry, days } = req.body || {};
    if (!token || typeof token !== 'string' || token.length < 8) {
      return res.status(400).json({ error: 'Campo "token" obrigatorio (string, min 8 chars)' });
    }
    const now = Date.now();
    let expiry;
    if (expiresAt) expiry = Number(expiresAt);
    else if (days && Number(days) > 0) expiry = now + Number(days) * 24 * 60 * 60 * 1000;
    else expiry = now + 2 * 24 * 60 * 60 * 1000;
    const tExpiry = tokenExpiry ? Number(tokenExpiry) : expiry;
    await writeStore('codes', {
      currentCode: code || '',
      token,
      generatedAt: now,
      expiresAt: expiry,
      tokenExpiry: tExpiry
    });
    res.json({ success: true, message: 'Token salvo', expiresAt: expiry, tokenExpiry: tExpiry });
  } catch (e) { safeError(res, e); }
});

router.post('/admin/apk', verifyAdmin, async (req, res) => {
  try {
    const { downloadUrl, name, version, size, minAndroid } = req.body || {};
    const data = (await readStore('config')) || {};
    if (!data.app) data.app = {};
    if (!data.site) data.site = {};
    if (downloadUrl !== undefined) data.app.downloadUrl = downloadUrl;
    if (name !== undefined) data.app.name = name;
    if (size !== undefined) data.app.size = size;
    if (minAndroid !== undefined) data.app.minAndroid = minAndroid;
    if (version !== undefined) { data.app.version = version; data.site.version = version; }
    data.app.updatedAt = Date.now();
    await writeStore('config', data);
    res.json({ success: true, app: data.app, site: data.site });
  } catch (e) { safeError(res, e); }
});

router.post('/admin/social', verifyAdmin, async (req, res) => {
  try {
    const { whatsapp, facebook, contact } = req.body || {};
    const data = (await readStore('config')) || {};
    if (!data.social) data.social = {};
    if (whatsapp !== undefined) data.social.whatsapp = whatsapp;
    if (facebook !== undefined) data.social.facebook = facebook;
    if (contact !== undefined) data.social.contact = contact;
    await writeStore('config', data);
    res.json({ success: true });
  } catch (e) { safeError(res, e); }
});

router.post('/admin/update', verifyAdmin, async (req, res) => {
  try {
    const { site, app } = req.body || {};
    const data = (await readStore('config')) || {};
    if (site) {
      if (!data.site) data.site = {};
      if (site.version !== undefined) data.site.version = site.version;
      if (site.releaseDate !== undefined) data.site.releaseDate = site.releaseDate;
      if (site.title !== undefined) data.site.title = site.title;
    }
    if (app) {
      if (!data.app) data.app = {};
      if (app.size !== undefined) data.app.size = app.size;
      if (app.name !== undefined) data.app.name = app.name;
      if (app.downloadUrl !== undefined) data.app.downloadUrl = app.downloadUrl;
    }
    await writeStore('config', data);
    res.json({ success: true });
  } catch (e) { safeError(res, e); }
});

router.post('/admin/ads', verifyAdmin, async (req, res) => {
  try {
    const { smartlink1, smartlink2, bannerScript, popupScript } = req.body || {};
    const data = (await readStore('config')) || {};
    if (!data.ads) data.ads = {};
    if (smartlink1 !== undefined) data.ads.smartlink1 = smartlink1;
    if (smartlink2 !== undefined) data.ads.smartlink2 = smartlink2;
    if (bannerScript !== undefined) data.ads.bannerScript = bannerScript;
    if (popupScript !== undefined) data.ads.popupScript = popupScript;
    await writeStore('config', data);
    res.json({ success: true });
  } catch (e) { safeError(res, e); }
});

router.post('/admin/rotate-key', verifyAdmin, async (req, res) => {
  try {
    const { newKey } = req.body || {};
    if (!newKey || typeof newKey !== 'string' || newKey.length < 16) {
      return res.status(400).json({ error: 'Nova key deve ter pelo menos 16 caracteres' });
    }
    config.API_KEY = newKey;
    const auth = (await readStore('auth')) || {};
    auth.apiKey = newKey;
    auth.updatedAt = Date.now();
    await writeStore('auth', auth);
    res.json({ success: true, message: 'Key rotacionada', newKey });
  } catch (e) { safeError(res, e); }
});

router.get('/admin/stats', verifyAdmin, async (req, res) => {
  try {
    const stats = (await readStore('stats')) || { views: 0, downloads: 0 };
    res.json(stats);
  } catch (e) { safeError(res, e); }
});

module.exports = router;
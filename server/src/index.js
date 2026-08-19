import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PORT } from './config.js';

import networkRoutes from './routes/network.js';
import ledgerRoutes from './routes/ledgers.js';
import paymentRoutes from './routes/payments.js';
import accountRoutes from './routes/accounts.js';
import assetRoutes from './routes/assets.js';
import tradeRoutes from './routes/trades.js';
import contractRoutes from './routes/contracts.js';
import protocolRoutes from './routes/protocols.js';
import growthRoutes from './routes/growth.js';

const app = express();

// Deploys behind a reverse proxy (e.g. Render) set X-Forwarded-For. Without
// this, req.ip is the proxy's address, so ALL visitors share one rate-limit
// bucket and trip the 120 req/min cap as soon as a few chart panels load.
// 1 = trust exactly one proxy hop, so clients can't spoof their way past
// the limiter by sending their own X-Forwarded-For.
app.set('trust proxy', 1);

app.use(cors());
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 120, // generous for a single local user, protects against runaway loops
    standardHeaders: true,
    legacyHeaders: false,
    // Match the JSON error shape every other route in this API uses, rather than
    // express-rate-limit's plain-text default.
    handler: (req, res) => {
      res.status(429).json({ error: 'Too many requests — wait a moment and try again' });
    },
  })
);

// Every route below is an explicit, whitelisted, read-only endpoint —
// deliberately NOT a generic pass-through proxy to Horizon/Soroban RPC.
app.use('/api/network', networkRoutes);
app.use('/api/ledgers', ledgerRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/protocols', protocolRoutes);
app.use('/api/growth', growthRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api', (req, res) => {
  res.status(404).json({ error: `No such route: ${req.method} ${req.originalUrl}` });
});

// Single-service deploys (e.g. Render): serve the built client from the same
// process. In local dev client/dist doesn't exist and Vite serves the client
// itself on :5173, so this block is a no-op there.
const clientDist = path.resolve(fileURLToPath(import.meta.url), '../../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Internal error' });
});

app.listen(PORT, () => {
  console.log(`Stellar dashboard API listening on http://localhost:${PORT}`);
});

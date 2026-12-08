import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import apiRoutes from './routes/api.js';
import { prewarmActiveTptCache } from './services/activeTptService.js';
import { prewarmArtDqCache } from './services/artDqService.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, Access-Control-Request-Private-Network'
    );
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Mount API routes (standard /api + reverse-proxy /tpt-api)
app.use('/api', apiRoutes);
app.use('/tpt-api', apiRoutes);

// Serve built frontend if available
const possibleDistPaths = [
  process.env.CLIENT_DIST_PATH,
  path.resolve(__dirname, '../public'),
  path.resolve(__dirname, '../../frontend/dist'),
].filter(Boolean);

let clientDistPath = null;
for (const p of possibleDistPaths) {
  if (fs.existsSync(p) && fs.existsSync(path.join(p, 'index.html'))) {
    clientDistPath = p;
    break;
  }
}

if (clientDistPath) {
  console.log(`📦 Serving ART TPT frontend from: ${clientDistPath}`);
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/tpt-api')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      name: 'NCHADS ART TPT Dashboard API',
      version: '1.0.0',
      status: 'API Live',
      endpoints: [
        '/api/health',
        '/api/hierarchy',
        '/api/tpt/dashboard',
        '/api/tpt/linelist',
        '/api/tpt/export/excel',
      ],
    });
  });
}

app.listen(PORT, () => {
  console.log(`🚀 ART TPT Dashboard Backend running on http://localhost:${PORT}`);
  prewarmActiveTptCache();
  prewarmArtDqCache();
});

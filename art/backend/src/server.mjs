import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import apiRoutes from './routes/api.mjs';
import { getHierarchy } from './controllers/hierarchyController.mjs';
import { prewarmActiveTptCache } from './services/activeTptService.mjs';
import { prewarmArtDqCache } from './services/artDqService.mjs';

dotenv.config();

const require = createRequire(import.meta.url);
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

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Mount unified /apiv1 routes (linelist TPT/DQ/hierarchy + main_art_new)
app.use('/apiv1', apiRoutes);

// Mount all main_art_new /apiv1/* routes
const { loadBackendEnv } = require('./config/loadEnv');
loadBackendEnv();
const healthHandler = (_req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
};
app.get('/health', healthHandler);
app.get('/apiv1/health', healthHandler);
app.get('/apiv1/hierarchy', getHierarchy);
app.use('/apiv1/auth', require('./routes/auth'));
app.use('/apiv1/indicators-optimized', require('./routes/optimized-indicators'));
app.use('/apiv1/dqa', require('./routes/dqa'));
app.use('/apiv1/reports', require('./routes/reports'));
app.use('/apiv1/admin', require('./routes/admin'));
app.use('/apiv1/patient-360', require('./routes/patient360'));
app.use('/apiv1/visualize', require('./routes/visualize'));
app.use('/apiv1/insight', require('./routes/insight'));
app.use('/apiv1/vcct', require('./routes/vcct'));
app.use('/apiv1/analytics', require('./routes/analytics'));
app.use('/apiv1/settings', require('./routes/settings'));
app.use('/apiv1/ai', require('./routes/ai'));
app.use('/apiv1/lab', require('./routes/lab'));
app.use('/apiv1/tablet', require('./routes/tablet'));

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
    if (req.path.startsWith('/apiv1')) {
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
  const { registerNationalityValueMaps } = require('./services/patient360Nationality');
  registerNationalityValueMaps()
    .then(({ count }) => console.log(`Patient 360° nationality map loaded (${count} codes)`))
    .catch((error) => console.warn('Nationality map load skipped/failed:', error.message));
});

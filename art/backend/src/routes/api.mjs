import express from 'express';
import { getHierarchy } from '../controllers/hierarchyController.mjs';
import {
  getTptDashboard,
  getTptLineList,
  getTptPatientDetail,
  exportTptExcel,
  getActiveArtTptDashboard,
  getActiveArtTptLineList,
  exportActiveArtTptExcel,
} from '../controllers/tptController.mjs';
import {
  getDqSummary,
  getDqLineList,
  exportDqExcel,
  getTableCountsBySite,
} from '../controllers/dqController.mjs';

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ART TPT Dashboard & Line List API',
    timestamp: new Date().toISOString(),
  });
});

router.get('/hierarchy', getHierarchy);
router.get('/tpt/dashboard', getTptDashboard);
router.get('/tpt/linelist', getTptLineList);
router.get('/tpt/linelist/:siteCode/:clinicId/:ageGroup', getTptPatientDetail);
router.get('/tpt/export/excel', exportTptExcel);
router.get('/tpt/active-cohort', getActiveArtTptDashboard);
router.get('/tpt/active-linelist', getActiveArtTptLineList);
router.get('/tpt/active-export/excel', exportActiveArtTptExcel);

router.get('/dq/summary', getDqSummary);
router.get('/dq/linelist', getDqLineList);
router.get('/dq/export/excel', exportDqExcel);
router.get('/dq/table-counts', getTableCountsBySite);

export default router;

import express from 'express';
import { getHierarchy } from '../controllers/hierarchyController.js';
import {
  getTptDashboard,
  getTptLineList,
  getTptPatientDetail,
  exportTptExcel,
  getActiveArtTptDashboard,
  getActiveArtTptLineList,
  exportActiveArtTptExcel,
} from '../controllers/tptController.js';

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

export default router;

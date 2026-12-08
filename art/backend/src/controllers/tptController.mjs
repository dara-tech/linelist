import ExcelJS from 'exceljs';
import { getDbPool } from '../config/db.mjs';
import { TPT_REGIMENS, TPT_STATUS_MAP, TPT_OUTCOME_MAP, SEX_MAP } from '../config/constants.mjs';
import { getActiveArtTptDataset, filterActivePatients } from '../services/activeTptService.mjs';

const dashboardCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getDefaultPeriod() {
  const now = new Date();
  const y = now.getFullYear();
  const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
  const start = new Date(y, qStartMonth, 1);
  const end = new Date(y, qStartMonth + 3, 0);
  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { dateFrom: fmt(start), dateTo: fmt(end) };
}

/**
 * Builds the parameterized TPT base CTE + filter clauses shared across
 * dashboard analytics, paginated line list, and Excel export.
 */
function buildTptQueryParts(query = {}) {
  const def = getDefaultPeriod();
  const dateFrom = query.dateFrom || def.dateFrom;
  const dateTo = query.dateTo || def.dateTo;

  const baseConditions = [
    "d.DrugName IN ('3HP', '6H', '3RH')",
    'd.Status IN (0, 1, 2)',
    'v.DatVisit BETWEEN ? AND ?',
  ];
  const baseParams = [dateFrom, dateTo];

  if (query.siteCode) {
    baseConditions.push('v.site_code = ?');
    baseParams.push(query.siteCode);
  }
  if (query.drugName && TPT_REGIMENS.includes(query.drugName)) {
    baseConditions.push('d.DrugName = ?');
    baseParams.push(query.drugName);
  }
  if (query.sex === '0' || query.sex === '1') {
    baseConditions.push('m.Sex = ?');
    baseParams.push(Number(query.sex));
  }

  const baseWhere = baseConditions.join(' AND ');

  const includeAdult = !query.ageGroup || query.ageGroup === '15+';
  const includeChild = !query.ageGroup || query.ageGroup === '≤14';

  const branches = [];
  const params = [];

  const buildBranchSql = ({ ageLabel, drugTable, visitTable, mainTable, artTable }) => `
    SELECT
      v.site_code,
      v.ClinicID AS clinic_id,
      COALESCE(NULLIF(TRIM(a.ART), ''), NULLIF(TRIM(v.ARTnum), ''), NULLIF(TRIM(m.Artnum), ''), '') AS art_num,
      '${ageLabel}' AS age_group,
      m.Sex AS sex,
      m.DaBirth AS dob,
      TIMESTAMPDIFF(YEAR, m.DaBirth, v.DatVisit) AS age,
      CASE
        WHEN a.DaArt IS NOT NULL AND a.DaArt > '1910-01-01' THEN a.DaArt
        WHEN m.DaART IS NOT NULL AND m.DaART > '1910-01-01' THEN m.DaART
        ELSE NULL
      END AS da_art,
      m.OffIn AS off_in,
      v.DatVisit AS visit_date,
      CAST(d.Vid AS CHAR(32)) AS vid,
      d.DrugName AS drug_name,
      d.Dose AS dose,
      d.Quantity AS quantity,
      d.Freq AS freq,
      d.Status AS status,
      d.Da AS drug_date,
      TRIM(d.Reason) AS reason,
      v.TPTout AS tpt_out,
      CASE
        WHEN d.Status = 0 THEN 'start'
        WHEN d.Status = 2 THEN 'continue'
        WHEN d.Status = 1 AND (v.TPTout IS NULL OR v.TPTout IN (-1, 0))
             AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%') THEN 'complete'
        WHEN d.Status = 1 THEN 'stopped'
        ELSE 'other'
      END AS tpt_category
    FROM ${drugTable} d
    JOIN ${visitTable} v ON d.site_code = v.site_code AND d.Vid = v.Vid
    JOIN ${mainTable} m ON v.site_code = m.site_code AND v.ClinicID = m.ClinicID
    LEFT JOIN ${artTable} a ON v.site_code = a.site_code AND v.ClinicID = a.ClinicID
    WHERE ${baseWhere}
  `;

  if (includeAdult) {
    branches.push(
      buildBranchSql({
        ageLabel: '15+',
        drugTable: 'tblavtptdrug',
        visitTable: 'tblavmain',
        mainTable: 'tblaimain',
        artTable: 'tblaart',
      })
    );
    params.push(...baseParams);
  }

  if (includeChild) {
    branches.push(
      buildBranchSql({
        ageLabel: '≤14',
        drugTable: 'tblcvtptdrug',
        visitTable: 'tblcvmain',
        mainTable: 'tblcimain',
        artTable: 'tblcart',
      })
    );
    params.push(...baseParams);
  }

  const unionSql = branches.join('\nUNION ALL\n');

  const outerConditions = ['1=1'];
  const outerParams = [];

  if (query.provinceId) {
    outerConditions.push('s.province_id = ?');
    outerParams.push(Number(query.provinceId));
  }
  if (query.odCode) {
    outerConditions.push('s.od_code = ?');
    outerParams.push(query.odCode);
  }
  if (query.indicator && query.indicator !== 'all') {
    if (query.indicator === '08_started_in_quarter') {
      outerConditions.push("t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)");
    } else if (query.indicator === '10_4_start') {
      outerConditions.push("t.tpt_category = 'start'");
    } else if (query.indicator === '10_5_complete') {
      outerConditions.push("t.tpt_category = 'complete'");
    } else if (query.indicator === 'continuing') {
      outerConditions.push("t.tpt_category = 'continue'");
    } else if (query.indicator === 'stopped') {
      outerConditions.push("t.tpt_category = 'stopped'");
    }
  }
  if (query.search && query.search.trim()) {
    const q = `%${query.search.trim()}%`;
    outerConditions.push(
      '(CAST(t.clinic_id AS CHAR) LIKE ? OR t.art_num LIKE ? OR t.site_code LIKE ? OR s.site_name LIKE ?)'
    );
    outerParams.push(q, q, q, q);
  }

  const cteSql = `
    WITH tpt_events AS (
      ${unionSql}
    )
  `;

  const fromJoinSql = `
    FROM tpt_events t
    LEFT JOIN tblsites s
      ON t.site_code COLLATE utf8mb3_unicode_ci = s.art_site_code
      AND s.status_id = 1
    LEFT JOIN tblods od ON s.od_code = od.od_code
    LEFT JOIN tblprovince p ON s.province_id = p.id
    WHERE ${outerConditions.join(' AND ')}
  `;

  return {
    dateFrom,
    dateTo,
    cteSql,
    fromJoinSql,
    allParams: [...params, ...outerParams],
  };
}

export async function getTptDashboard(req, res) {
  try {
    const cacheKey = JSON.stringify(req.query || {});
    const cached = dashboardCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return res.json({ success: true, cached: true, data: cached.data });
    }

    const pool = getDbPool();
    const { dateFrom, dateTo, cteSql, fromJoinSql, allParams } = buildTptQueryParts({
      ...req.query,
      indicator: 'all', // Dashboard aggregates all indicators for the selected context
    });

    // 1. Summary KPIs (distinct patients per indicator)
    const kpiSql = `
      ${cteSql}
      SELECT
        COUNT(DISTINCT CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id)) AS totalPatients,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS startedInQuarter,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS tptStart,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'complete'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS tptComplete,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'continue'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS tptContinuing,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'stopped'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS tptStopped,
        COUNT(DISTINCT s.art_site_code) AS activeSites
      ${fromJoinSql}
    `;

    // 2. Breakdown by Regimen (3HP, 6H, 3RH)
    const regimenSql = `
      ${cteSql}
      SELECT
        t.drug_name,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started_in_quarter,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'continue'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS continuing,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'complete'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS completed,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'stopped'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS stopped
      ${fromJoinSql}
      GROUP BY t.drug_name
      ORDER BY started DESC
    `;

    // 3. Disaggregation by Age Group (15+, <=14) & Sex (1=Male, 0=Female)
    const disaggSql = `
      ${cteSql}
      SELECT
        t.age_group,
        t.sex,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started_in_quarter,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'complete'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS completed,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'continue'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS continuing
      ${fromJoinSql}
      GROUP BY t.age_group, t.sex
      ORDER BY t.age_group DESC, t.sex DESC
    `;

    // 4. Monthly Trend
    const trendSql = `
      ${cteSql}
      SELECT
        DATE_FORMAT(t.visit_date, '%Y-%m') AS month,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started_in_quarter,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'complete'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS completed,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'continue'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS continuing
      ${fromJoinSql}
      GROUP BY DATE_FORMAT(t.visit_date, '%Y-%m')
      ORDER BY month ASC
    `;

    // 5. Provincial & Top Site Breakdown
    const provinceSql = `
      ${cteSql}
      SELECT
        COALESCE(p.id, 0) AS province_id,
        COALESCE(NULLIF(p.province_kh, ''), p.province_en, 'មិនស្គាល់ខេត្ត') AS province_name,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started_in_quarter,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'continue'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS continuing,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'complete'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS completed,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'stopped'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS stopped
      ${fromJoinSql}
      GROUP BY COALESCE(p.id, 0), COALESCE(NULLIF(p.province_kh, ''), p.province_en, 'មិនស្គាល់ខេត្ត')
      ORDER BY started DESC, completed DESC
    `;

    const siteSql = `
      ${cteSql}
      SELECT
        t.site_code,
        COALESCE(NULLIF(s.site_name, ''), t.site_code) AS site_name,
        COALESCE(NULLIF(p.province_kh, ''), p.province_en, '-') AS province_name,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start' AND (t.off_in IS NULL OR t.off_in != 1)
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started_in_quarter,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'start'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS started,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'continue'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS continuing,
        COUNT(DISTINCT CASE WHEN t.tpt_category = 'complete'
          THEN CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id) END) AS completed
      ${fromJoinSql}
      GROUP BY t.site_code, COALESCE(NULLIF(s.site_name, ''), t.site_code), COALESCE(NULLIF(p.province_kh, ''), p.province_en, '-')
      ORDER BY started DESC, completed DESC
      LIMIT 30
    `;

    const [
      [[kpiRow]],
      [regimenRows],
      [disaggRows],
      [trendRows],
      [provinceRows],
      [siteRows],
    ] = await Promise.all([
      pool.query(kpiSql, allParams),
      pool.query(regimenSql, allParams),
      pool.query(disaggSql, allParams),
      pool.query(trendSql, allParams),
      pool.query(provinceSql, allParams),
      pool.query(siteSql, allParams),
    ]);

    const startedInQuarter = Number(kpiRow?.startedInQuarter || 0);
    const tptStart = Number(kpiRow?.tptStart || 0);
    const tptComplete = Number(kpiRow?.tptComplete || 0);
    const tptContinuing = Number(kpiRow?.tptContinuing || 0);
    const tptStopped = Number(kpiRow?.tptStopped || 0);
    const totalPatients = Number(kpiRow?.totalPatients || 0);
    const outcomeDenominator = tptComplete + tptStopped;
    const completionRate =
      tptStart > 0 ? parseFloat(((tptComplete / tptStart) * 100).toFixed(1)) : 0;
    const outcomeCompletionRate =
      outcomeDenominator > 0 ? parseFloat(((tptComplete / outcomeDenominator) * 100).toFixed(1)) : 0;

    const payload = {
      period: { dateFrom, dateTo },
      kpis: {
        startedInQuarter,
        tptStart,
        tptComplete,
        tptContinuing,
        tptStopped,
        totalPatients,
        activeSites: Number(kpiRow?.activeSites || 0),
        completionRate,
        outcomeCompletionRate,
      },
      byRegimen: regimenRows.map((r) => ({
        drug_name: r.drug_name,
        started_in_quarter: Number(r.started_in_quarter || 0),
        started: Number(r.started || 0),
        continuing: Number(r.continuing || 0),
        completed: Number(r.completed || 0),
        stopped: Number(r.stopped || 0),
      })),
      byDisaggregation: disaggRows.map((r) => ({
        age_group: r.age_group,
        sex: Number(r.sex),
        sex_label: Number(r.sex) === 1 ? 'ប្រុស (Male)' : 'ស្រី (Female)',
        label: `${r.age_group === '15+' ? 'ពេញវ័យ (15+)' : 'កុមារ (≤14)'} - ${Number(r.sex) === 1 ? 'ប្រុស' : 'ស្រី'
          }`,
        started_in_quarter: Number(r.started_in_quarter || 0),
        started: Number(r.started || 0),
        completed: Number(r.completed || 0),
        continuing: Number(r.continuing || 0),
      })),
      monthlyTrend: trendRows.map((r) => ({
        month: r.month,
        started_in_quarter: Number(r.started_in_quarter || 0),
        started: Number(r.started || 0),
        completed: Number(r.completed || 0),
        continuing: Number(r.continuing || 0),
      })),
      byProvince: provinceRows.map((r) => {
        const started = Number(r.started || 0);
        const completed = Number(r.completed || 0);
        return {
          province_id: Number(r.province_id),
          province_name: r.province_name,
          started_in_quarter: Number(r.started_in_quarter || 0),
          started,
          continuing: Number(r.continuing || 0),
          completed,
          stopped: Number(r.stopped || 0),
          completion_rate: started > 0 ? parseFloat(((completed / started) * 100).toFixed(1)) : 0,
        };
      }),
      topSites: siteRows.map((r) => {
        const started = Number(r.started || 0);
        const completed = Number(r.completed || 0);
        return {
          site_code: r.site_code,
          site_name: r.site_name,
          province_name: r.province_name,
          started_in_quarter: Number(r.started_in_quarter || 0),
          started,
          continuing: Number(r.continuing || 0),
          completed,
          completion_rate: started > 0 ? parseFloat(((completed / started) * 100).toFixed(1)) : 0,
        };
      }),
    };

    dashboardCache.set(cacheKey, { ts: Date.now(), data: payload });
    return res.json({ success: true, data: payload });
  } catch (err) {
    console.error('getTptDashboard error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function getTptLineList(req, res) {
  try {
    const pool = getDbPool();
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(200, Math.max(10, parseInt(req.query.limit || '50', 10)));
    const offset = (page - 1) * limit;

    const { cteSql, fromJoinSql, allParams } = buildTptQueryParts(req.query);

    const countSql = `
      ${cteSql}
      SELECT
        COUNT(*) AS totalRows,
        COUNT(DISTINCT CONCAT(t.age_group, '-', t.site_code, '-', t.clinic_id)) AS totalPatients
      ${fromJoinSql}
    `;

    const dataSql = `
      ${cteSql}
      SELECT
        t.site_code,
        COALESCE(NULLIF(s.site_name, ''), t.site_code) AS site_name,
        s.od_code,
        COALESCE(NULLIF(od.name_kh, ''), od.name_en, '-') AS od_name,
        s.province_id,
        COALESCE(NULLIF(p.province_kh, ''), p.province_en, '-') AS province_name,
        t.clinic_id,
        t.art_num,
        t.age_group,
        t.sex,
        t.dob,
        t.age,
        t.da_art,
        t.off_in,
        t.visit_date,
        t.vid,
        t.drug_name,
        t.dose,
        t.quantity,
        t.freq,
        t.status,
        t.drug_date,
        t.reason,
        t.tpt_out,
        t.tpt_category
      ${fromJoinSql}
      ORDER BY t.visit_date DESC, t.site_code ASC, t.clinic_id DESC
      LIMIT ? OFFSET ?
    `;

    const [[[countRow]], [rows]] = await Promise.all([
      pool.query(countSql, allParams),
      pool.query(dataSql, [...allParams, limit, offset]),
    ]);

    const total = Number(countRow?.totalRows || 0);

    return res.json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPatients: Number(countRow?.totalPatients || 0),
        totalPages: Math.ceil(total / limit) || 1,
      },
      data: rows,
    });
  } catch (err) {
    console.error('getTptLineList error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function getTptPatientDetail(req, res) {
  try {
    const { siteCode, clinicId, ageGroup } = req.params;
    const pool = getDbPool();
    const isChild = ageGroup === 'child' || ageGroup === '≤14';

    const mainTable = isChild ? 'tblcimain' : 'tblaimain';
    const artTable = isChild ? 'tblcart' : 'tblaart';
    const visitTable = isChild ? 'tblcvmain' : 'tblavmain';
    const drugTable = isChild ? 'tblcvtptdrug' : 'tblavtptdrug';
    const firstVisitCol = isChild ? 'DaFirstVisit' : 'DafirstVisit';

    const [patients] = await pool.query(
      `SELECT
         m.site_code,
         m.ClinicID AS clinic_id,
         COALESCE(NULLIF(TRIM(a.ART), ''), NULLIF(TRIM(m.Artnum), ''), '') AS art_num,
         m.${firstVisitCol} AS first_visit_date,
         m.DaBirth AS dob,
         m.Sex AS sex,
         CASE
           WHEN a.DaArt IS NOT NULL AND a.DaArt > '1910-01-01' THEN a.DaArt
           WHEN m.DaART IS NOT NULL AND m.DaART > '1910-01-01' THEN m.DaART
           ELSE NULL
         END AS da_art,
         m.OffIn AS off_in,
         m.TPTdrug AS tpt_drug_init,
         m.DaStartTPT AS da_start_tpt,
         m.DaEndTPT AS da_end_tpt,
         s.site_name,
         COALESCE(NULLIF(od.name_kh, ''), od.name_en) AS od_name,
         COALESCE(NULLIF(p.province_kh, ''), p.province_en) AS province_name
       FROM ${mainTable} m
       LEFT JOIN ${artTable} a ON m.site_code = a.site_code AND m.ClinicID = a.ClinicID
       LEFT JOIN tblsites s ON m.site_code COLLATE utf8mb3_unicode_ci = s.art_site_code AND s.status_id = 1
       LEFT JOIN tblods od ON s.od_code = od.od_code
       LEFT JOIN tblprovince p ON s.province_id = p.id
       WHERE m.site_code = ? AND m.ClinicID = ?`,
      [siteCode, clinicId]
    );

    if (!patients || patients.length === 0) {
      return res.status(404).json({ success: false, error: 'Patient record not found' });
    }

    const [history] = await pool.query(
      `SELECT
         v.DatVisit AS visit_date,
         v.ARTnum AS art_num,
         v.TPTout AS tpt_out,
         v.TB AS tb_screen,
         v.TBtreat AS tb_treat,
         d.DrugName AS drug_name,
         d.Dose AS dose,
         d.Quantity AS quantity,
         d.Freq AS freq,
         d.Status AS status,
         d.Da AS drug_date,
         TRIM(d.Reason) AS reason,
         TRIM(d.Remark) AS remark
       FROM ${visitTable} v
       JOIN ${drugTable} d ON v.site_code = d.site_code AND v.Vid = d.Vid
       WHERE v.site_code = ? AND v.ClinicID = ?
       ORDER BY v.DatVisit ASC, d.DrugName ASC`,
      [siteCode, clinicId]
    );

    return res.json({
      success: true,
      data: {
        ...patients[0],
        age_group: isChild ? '≤14' : '15+',
        history: history || [],
      },
    });
  } catch (err) {
    console.error('getTptPatientDetail error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function exportTptExcel(req, res) {
  try {
    const pool = getDbPool();
    const { cteSql, fromJoinSql, allParams } = buildTptQueryParts(req.query);

    const sql = `
      ${cteSql}
      SELECT
        t.site_code,
        COALESCE(NULLIF(s.site_name, ''), t.site_code) AS site_name,
        COALESCE(NULLIF(od.name_kh, ''), od.name_en, '-') AS od_name,
        COALESCE(NULLIF(p.province_kh, ''), p.province_en, '-') AS province_name,
        t.clinic_id,
        t.art_num,
        t.age_group,
        t.sex,
        t.age,
        t.da_art,
        t.off_in,
        t.visit_date,
        t.drug_name,
        t.dose,
        t.quantity,
        t.freq,
        t.status,
        t.reason,
        t.tpt_out,
        t.tpt_category
      ${fromJoinSql}
      ORDER BY t.visit_date DESC, t.site_code ASC, t.clinic_id DESC
      LIMIT 50000
    `;

    const [rows] = await pool.query(sql, allParams);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'NCHADS ART TPT Dashboard';
    const sheet = workbook.addWorksheet('TPT Line List');

    sheet.columns = [
      { header: 'ខេត្ត (Province)', key: 'province_name', width: 20 },
      { header: 'ស្រុកប្រតិបត្តិ (OD)', key: 'od_name', width: 20 },
      { header: 'កូដមូលដ្ឋាន (Site Code)', key: 'site_code', width: 14 },
      { header: 'មូលដ្ឋានព្យាបាល (ART Site)', key: 'site_name', width: 26 },
      { header: 'Clinic ID', key: 'clinic_id', width: 14 },
      { header: 'លេខ ART (ART Num)', key: 'art_num', width: 16 },
      { header: 'ក្រុមអាយុ (Age Group)', key: 'age_group', width: 14 },
      { header: 'ភេទ (Sex)', key: 'sex_label', width: 12 },
      { header: 'អាយុ (Age)', key: 'age', width: 10 },
      { header: 'ថ្ងៃចាប់ផ្តើម ART (DaART)', key: 'da_art', width: 15 },
      { header: 'ប្រភេទចូល (Transfer)', key: 'off_in_label', width: 16 },
      { header: 'ថ្ងៃមកពិនិត្យ (Visit Date)', key: 'visit_date', width: 15 },
      { header: 'ឱសថ TPT (Regimen)', key: 'drug_name', width: 14 },
      { header: 'កម្រិត/ចំនួន (Dose/Qty)', key: 'dose_qty', width: 16 },
      { header: 'ស្ថានភាព TPT (Status)', key: 'status_label', width: 22 },
      { header: 'មូលហេតុ/លទ្ធផល (Reason)', key: 'outcome_label', width: 24 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2C6693' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 24;

    rows.forEach((r) => {
      const catLabels = {
        start: 'ចាប់ផ្តើម TPT (08 / 10.4)',
        continue: 'បន្តប្រើប្រាស់ TPT',
        complete: 'បានបញ្ចប់ TPT (10.5)',
        stopped: 'ផ្អាក/បញ្ឈប់ TPT',
      };
      const outcomeText =
        r.reason ||
        TPT_OUTCOME_MAP[r.tpt_out]?.kh ||
        TPT_STATUS_MAP[r.status]?.kh ||
        '-';

      sheet.addRow({
        province_name: r.province_name,
        od_name: r.od_name,
        site_code: r.site_code,
        site_name: r.site_name,
        clinic_id: r.clinic_id,
        art_num: r.art_num || '-',
        age_group: r.age_group,
        sex_label: SEX_MAP[r.sex]?.kh || '-',
        age: r.age ?? '-',
        da_art: r.da_art || '-',
        off_in_label: r.off_in === 1 ? 'ផ្ទេរចូល (Transfer In)' : 'ថ្មី (New at Site)',
        visit_date: r.visit_date,
        drug_name: r.drug_name,
        dose_qty: `${r.dose || '-'} / ${r.quantity ?? 0}`,
        status_label: catLabels[r.tpt_category] || '-',
        outcome_label: outcomeText,
      });
    });

    const filename = `TPT_LineList_${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('exportTptExcel error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function getActiveArtTptDashboard(req, res) {
  try {
    const dataset = await getActiveArtTptDataset(req.query.dateFrom, req.query.dateTo);
    const filtered = filterActivePatients(dataset.patients, {
      ...req.query,
      activeStatus: 'all',
    });

    const pct = (n, d) => (d > 0 ? parseFloat(((n / d) * 100).toFixed(1)) : 0);

    let everTpt = 0;
    let completedEver = 0;
    let ongoingOnTpt = 0;
    let stoppedIncomplete = 0;
    let neverTpt = 0;
    let started08InQ = 0;
    let started10_4InQ = 0;
    let completed10_5InQ = 0;

    const disaggMap = new Map();
    const drugMap = new Map();
    const provMap = new Map();
    const siteMap = new Map();

    const initBucket = (base) => ({
      ...base,
      active_total: 0,
      ever_tpt: 0,
      completed: 0,
      ongoing: 0,
      stopped: 0,
      never: 0,
      started_in_q: 0,
      completed_in_q: 0,
    });

    const addCounts = (bucket, p) => {
      bucket.active_total += 1;
      if (p.ever_tpt) bucket.ever_tpt += 1;
      if (p.tpt_status === 'completed') bucket.completed += 1;
      else if (p.tpt_status === 'ongoing') bucket.ongoing += 1;
      else if (p.tpt_status === 'stopped') bucket.stopped += 1;
      else bucket.never += 1;
      if (p.started_in_q) bucket.started_in_q += 1;
      if (p.completed_in_q) bucket.completed_in_q += 1;
    };

    for (const p of filtered) {
      if (p.ever_tpt) everTpt += 1;
      if (p.tpt_status === 'completed') completedEver += 1;
      else if (p.tpt_status === 'ongoing') ongoingOnTpt += 1;
      else if (p.tpt_status === 'stopped') stoppedIncomplete += 1;
      else neverTpt += 1;

      if (p.started_08_in_q) started08InQ += 1;
      if (p.started_in_q) started10_4InQ += 1;
      if (p.completed_in_q) completed10_5InQ += 1;

      const dKey = `${p.age_group}-${p.sex}`;
      if (!disaggMap.has(dKey)) {
        disaggMap.set(
          dKey,
          initBucket({
            age_group: p.age_group,
            sex: p.sex,
            label: `${p.age_group === '15+' ? 'ពេញវ័យ (15+)' : 'កុមារ (≤14)'} - ${p.sex === 1 ? 'ប្រុស' : 'ស្រី'
              }`,
          })
        );
      }
      addCounts(disaggMap.get(dKey), p);

      const drugKey = p.tpt_status === 'never' ? 'មិនបានចាប់ផ្តើម TPT' : p.drug_name;
      if (!drugMap.has(drugKey)) {
        drugMap.set(drugKey, initBucket({ drug_name: drugKey }));
      }
      addCounts(drugMap.get(drugKey), p);

      const pKey = `${p.province_id}-${p.province_name}`;
      if (!provMap.has(pKey)) {
        provMap.set(
          pKey,
          initBucket({ province_id: p.province_id, province_name: p.province_name })
        );
      }
      addCounts(provMap.get(pKey), p);

      if (!siteMap.has(p.site_code)) {
        siteMap.set(
          p.site_code,
          initBucket({
            site_code: p.site_code,
            site_name: p.site_name,
            province_name: p.province_name,
          })
        );
      }
      addCounts(siteMap.get(p.site_code), p);
    }

    const activeTotal = filtered.length;
    const finalizeRows = (rows) =>
      rows.map((r) => ({
        ...r,
        ever_tpt_rate: pct(r.ever_tpt, r.active_total),
        completion_rate: pct(r.completed, r.active_total),
        never_rate: pct(r.never, r.active_total),
      }));

    const byDisaggregation = finalizeRows(Array.from(disaggMap.values())).sort((a, b) =>
      a.age_group === b.age_group ? b.sex - a.sex : b.age_group.localeCompare(a.age_group)
    );
    const byRegimen = finalizeRows(Array.from(drugMap.values())).sort(
      (a, b) => b.active_total - a.active_total
    );
    const byProvince = finalizeRows(Array.from(provMap.values())).sort(
      (a, b) => b.active_total - a.active_total
    );
    const topSites = finalizeRows(Array.from(siteMap.values()))
      .sort((a, b) => b.active_total - a.active_total)
      .slice(0, 35);

    return res.json({
      success: true,
      data: {
        period: { dateFrom: dataset.dateFrom, dateTo: dataset.dateTo },
        kpis: {
          activeTotal,
          everTpt,
          everTptRate: pct(everTpt, activeTotal),
          completedEver,
          completedAmongActiveRate: pct(completedEver, activeTotal),
          completedAmongTptRate: pct(completedEver, everTpt),
          ongoingOnTpt,
          ongoingRate: pct(ongoingOnTpt, activeTotal),
          stoppedIncomplete,
          stoppedRate: pct(stoppedIncomplete, activeTotal),
          neverTpt,
          neverTptRate: pct(neverTpt, activeTotal),
          started08InQ,
          started10_4InQ,
          completed10_5InQ,
          activeSites: siteMap.size,
        },
        byDisaggregation,
        byRegimen,
        byProvince,
        topSites,
      },
    });
  } catch (err) {
    console.error('getActiveArtTptDashboard error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function getActiveArtTptLineList(req, res) {
  try {
    const dataset = await getActiveArtTptDataset(req.query.dateFrom, req.query.dateTo);
    const filtered = filterActivePatients(dataset.patients, req.query);

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(200, Math.max(10, parseInt(req.query.limit || '50', 10)));
    const total = filtered.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const offset = (page - 1) * limit;

    return res.json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPatients: total,
        totalPages,
      },
      data: filtered.slice(offset, offset + limit),
    });
  } catch (err) {
    console.error('getActiveArtTptLineList error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function exportActiveArtTptExcel(req, res) {
  try {
    const dataset = await getActiveArtTptDataset(req.query.dateFrom, req.query.dateTo);
    const filtered = filterActivePatients(dataset.patients, req.query).slice(0, 50000);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'NCHADS ART TPT Dashboard';
    const sheet = workbook.addWorksheet('Active ART TPT Cohort');

    sheet.columns = [
      { header: 'ខេត្ត (Province)', key: 'province_name', width: 20 },
      { header: 'ស្រុកប្រតិបត្តិ (OD)', key: 'od_name', width: 20 },
      { header: 'កូដមូលដ្ឋាន (Site Code)', key: 'site_code', width: 14 },
      { header: 'មូលដ្ឋាន ART', key: 'site_name', width: 26 },
      { header: 'Clinic ID', key: 'clinic_id', width: 14 },
      { header: 'លេខ ART (ART Num)', key: 'art_num', width: 16 },
      { header: 'ក្រុមអាយុ', key: 'age_group', width: 12 },
      { header: 'ភេទ', key: 'sex_label', width: 10 },
      { header: 'អាយុ', key: 'age', width: 10 },
      { header: 'ថ្ងៃចាប់ផ្តើម ART', key: 'da_art', width: 14 },
      { header: 'ថ្ងៃមកពិនិត្យចុងក្រោយ', key: 'last_visit', width: 16 },
      { header: 'ស្ថានភាព TPT ក្នុង ART សកម្ម', key: 'tpt_status_label', width: 26 },
      { header: 'ឱសថ TPT ចុងក្រោយ', key: 'drug_name', width: 16 },
      { header: 'ថ្ងៃចាប់ផ្តើម TPT', key: 'tpt_start_date', width: 15 },
      { header: 'ថ្ងៃបញ្ចប់/ផ្អាក TPT', key: 'tpt_end_date', width: 15 },
      { header: 'មូលហេតុ', key: 'reason', width: 22 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2C6693' } };
    headerRow.height = 24;

    const statusLabels = {
      completed: 'បានបញ្ចប់ TPT',
      ongoing: 'កំពុងបន្ត TPT',
      stopped: 'ផ្អាក TPT',
      never: 'មិនបានចាប់ផ្តើម TPT',
    };

    filtered.forEach((p) => {
      sheet.addRow({
        province_name: p.province_name,
        od_name: p.od_name,
        site_code: p.site_code,
        site_name: p.site_name,
        clinic_id: p.clinic_id,
        art_num: p.art_num || '-',
        age_group: p.age_group,
        sex_label: SEX_MAP[p.sex]?.kh || '-',
        age: p.age ?? '-',
        da_art: p.da_art || '-',
        last_visit: p.last_visit || '-',
        tpt_status_label: statusLabels[p.tpt_status] || p.tpt_status,
        drug_name: p.drug_name || '-',
        tpt_start_date: p.tpt_start_date || '-',
        tpt_end_date: p.tpt_end_date || '-',
        reason: p.reason || '-',
      });
    });

    const filename = `Active_ART_TPT_${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('exportActiveArtTptExcel error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

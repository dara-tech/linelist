import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDbPool } from '../config/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DQ_QUERIES_DIR = path.join(__dirname, '../dq_queries');
const SQL_SUMMARY_TBLAIMAIN = fs.readFileSync(path.join(DQ_QUERIES_DIR, 'dqa_summary_tblaimain.sql'), 'utf8');
const SQL_DQA01_DETAILS = fs.readFileSync(path.join(DQ_QUERIES_DIR, 'dqa01_vcct_details.sql'), 'utf8');
const SQL_DQA01_COUNT = fs.readFileSync(path.join(DQ_QUERIES_DIR, 'dqa01_vcct_count.sql'), 'utf8');

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const COUNT_CACHE_TTL_MS = 10 * 60 * 1000;
const summaryCache = new Map();
const lineListCountCache = new Map();
const inFlightSummary = new Map();

export const DQ_RULES = [
  {
    code: 'DQA-01',
    category: '5. ភាពត្រឹមត្រូវបច្ចេកទេស (Integrity & Uniqueness)',
    severity: 'Critical',
    title: 'អ្នកជំងឺ ART ដែលមាន VCCT ប៉ុន្តែភ្ជាប់ VCCT មិនត្រឹមត្រូវ / រកមិនឃើញ',
    tables: 'tblaimain',
  },
];

const RULE_MAP = new Map(DQ_RULES.map((r) => [r.code, r]));

const VALID_DATE = (col) => `(${col} IS NOT NULL AND ${col} NOT IN ('0000-00-00', '1900-01-01'))`;
const INVALID_DATE = (col) => `(${col} IS NULL OR ${col} IN ('0000-00-00', '1900-01-01'))`;

async function loadSiteMap(pool) {
  const [rows] = await pool.query(`
    SELECT
      s.art_site_code COLLATE utf8mb3_unicode_ci AS site_code,
      COALESCE(NULLIF(s.site_name, ''), s.art_site_code) AS site_name,
      s.od_code,
      COALESCE(NULLIF(od.name_kh, ''), od.name_en, '-') AS od_name,
      s.province_id,
      COALESCE(NULLIF(p.province_kh, ''), p.province_en, 'មិនស្គាល់ខេត្ត') AS province_name
    FROM tblsites s
    LEFT JOIN tblods od ON s.od_code = od.od_code
    LEFT JOIN tblprovince p ON s.province_id = p.id
    WHERE s.status_id = 1
  `);
  const map = new Map();
  for (const r of rows) {
    if (r.site_code) map.set(r.site_code, r);
  }
  return map;
}

function addSiteCounts(siteCountsMap, siteMap, siteCode, ruleCode, count) {
  const n = Number(count) || 0;
  if (n <= 0) return;
  const key = siteCode || 'UNKNOWN';
  if (!siteCountsMap.has(key)) {
    const site = siteMap.get(key) || {};
    siteCountsMap.set(key, {
      site_code: key,
      site_name: site.site_name || key,
      od_code: site.od_code || null,
      od_name: site.od_name || '-',
      province_id: site.province_id ?? null,
      province_name: site.province_name || 'មិនស្គាល់ខេត្ត',
      counts: {},
    });
  }
  const entry = siteCountsMap.get(key);
  entry.counts[ruleCode] = (entry.counts[ruleCode] || 0) + n;
}

async function aggregateDemographicsAndLinkage(pool, siteCountsMap, siteMap) {
  const configs = [
    { main: 'tblaimain', art: 'tblaart', hivCol: 'DaHIV', fvCol: 'DafirstVisit', ageOp: '< 15' },
    { main: 'tblcimain', art: 'tblcart', hivCol: 'DaTest', fvCol: 'DaFirstVisit', ageOp: '>= 15' },
  ];

  for (const c of configs) {
    const [rows] = await pool.query(`
      SELECT
        m.site_code,
        SUM(CASE WHEN ${INVALID_DATE('m.DaBirth')} OR m.Sex NOT IN (1, 2) THEN 1 ELSE 0 END) AS c_dem01,
        SUM(CASE WHEN ${VALID_DATE('m.DaBirth')} AND (m.DaBirth > CURDATE() OR TIMESTAMPDIFF(YEAR, m.DaBirth, CURDATE()) > 110) THEN 1 ELSE 0 END) AS c_dem02,
        SUM(CASE WHEN (${VALID_DATE('m.DaBirth')} AND ${VALID_DATE(`m.${c.hivCol}`)} AND m.DaBirth > m.${c.hivCol})
          OR (${VALID_DATE(`m.${c.hivCol}`)} AND ${VALID_DATE(`m.${c.fvCol}`)} AND m.${c.hivCol} > m.${c.fvCol})
          OR (${VALID_DATE(`m.${c.fvCol}`)} AND m.${c.fvCol} > CURDATE()) THEN 1 ELSE 0 END) AS c_dem03,
        SUM(CASE WHEN ${VALID_DATE('m.DaBirth')} AND ${VALID_DATE(`m.${c.fvCol}`)} AND TIMESTAMPDIFF(YEAR, m.DaBirth, m.${c.fvCol}) ${c.ageOp} THEN 1 ELSE 0 END) AS c_dem04,
        SUM(CASE WHEN a.ClinicID IS NOT NULL AND (a.ART IS NULL OR TRIM(a.ART) = '' OR ${INVALID_DATE('a.DaArt')}) THEN 1 ELSE 0 END) AS c_lnk01,
        SUM(CASE WHEN a.ClinicID IS NOT NULL AND ${VALID_DATE('a.DaArt')} AND ((${VALID_DATE(`m.${c.fvCol}`)} AND a.DaArt < m.${c.fvCol}) OR a.DaArt > CURDATE()) THEN 1 ELSE 0 END) AS c_lnk02,
        SUM(CASE WHEN a.ClinicID IS NOT NULL AND ((${VALID_DATE('m.DaART')} AND ${VALID_DATE('a.DaArt')} AND m.DaART <> a.DaArt) OR (TRIM(COALESCE(m.Artnum, '')) <> '' AND TRIM(COALESCE(a.ART, '')) <> '' AND TRIM(m.Artnum) <> TRIM(a.ART))) THEN 1 ELSE 0 END) AS c_lnk03,
        SUM(CASE WHEN m.OffIn = 1 AND (m.SiteName IS NULL OR TRIM(m.SiteName) = '') THEN 1 ELSE 0 END) AS c_lnk04,
        SUM(CASE WHEN ${VALID_DATE('m.DaEndTPT')} AND (${INVALID_DATE('m.DaStartTPT')} OR m.DaEndTPT < m.DaStartTPT) THEN 1 ELSE 0 END) AS c_tpt01,
        SUM(CASE WHEN ${VALID_DATE('m.DaStartTPT')} AND ((${VALID_DATE('m.DaBirth')} AND m.DaStartTPT < m.DaBirth) OR (${VALID_DATE(`m.${c.hivCol}`)} AND m.DaStartTPT < m.${c.hivCol})) THEN 1 ELSE 0 END) AS c_tpt04
      FROM ${c.main} m
      LEFT JOIN ${c.art} a ON a.site_code = m.site_code AND a.ClinicID = m.ClinicID
      GROUP BY m.site_code
    `);

    for (const r of rows) {
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DEM-01', r.c_dem01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DEM-02', r.c_dem02);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DEM-03', r.c_dem03);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DEM-04', r.c_dem04);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LNK-01', r.c_lnk01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LNK-02', r.c_lnk02);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LNK-03', r.c_lnk03);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LNK-04', r.c_lnk04);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-TPT-01', r.c_tpt01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-TPT-04', r.c_tpt04);
    }
  }
}

async function aggregateVisits(pool, siteCountsMap, siteMap) {
  const configs = [
    { visit: 'tblavmain', main: 'tblaimain', fvCol: 'DafirstVisit', isAdult: true },
    { visit: 'tblcvmain', main: 'tblcimain', fvCol: 'DaFirstVisit', isAdult: false },
  ];

  for (const c of configs) {
    const [rows] = await pool.query(`
      SELECT
        v.site_code,
        SUM(CASE WHEN m.ClinicID IS NULL THEN 1 ELSE 0 END) AS c_xtb01,
        SUM(CASE WHEN m.ClinicID IS NOT NULL AND ((${VALID_DATE(`m.${c.fvCol}`)} AND v.DatVisit < m.${c.fvCol}) OR v.DatVisit > CURDATE()) THEN 1 ELSE 0 END) AS c_vis01,
        SUM(CASE WHEN v.Weight IS NULL OR v.Weight <= 0 OR v.Weight > 250 OR v.Height IS NULL OR v.Height <= 0 OR v.Height > 250 THEN 1 ELSE 0 END) AS c_vis02,
        SUM(CASE WHEN ${VALID_DATE('v.DaApp')} AND v.DaApp <= v.DatVisit THEN 1 ELSE 0 END) AS c_vis03,
        ${c.isAdult ? 'SUM(CASE WHEN m.Sex = 1 AND (v.PregStatus = 1 OR v.ANCservice = 1) THEN 1 ELSE 0 END)' : '0'} AS c_vis04
      FROM ${c.visit} v
      LEFT JOIN ${c.main} m ON m.site_code = v.site_code AND m.ClinicID = v.ClinicID
      GROUP BY v.site_code
    `);

    for (const r of rows) {
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-XTB-01', r.c_xtb01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-VIS-01', r.c_vis01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-VIS-02', r.c_vis02);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-VIS-03', r.c_vis03);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-VIS-04', r.c_vis04);
    }
  }
}

async function aggregateArvDispensing(pool, siteCountsMap, siteMap) {
  const configs = [
    { drug: 'tblavarvdrug', visit: 'tblavmain' },
    { drug: 'tblcvarvdrug', visit: 'tblcvmain' },
  ];

  for (const c of configs) {
    const [rows] = await pool.query(`
      SELECT
        d.site_code,
        SUM(CASE WHEN d.DrugName IS NULL OR TRIM(d.DrugName) = '' OR d.Quantity <= 0 THEN 1 ELSE 0 END) AS c_arv01,
        SUM(CASE WHEN d.Quantity > 360 THEN 1 ELSE 0 END) AS c_arv02,
        SUM(CASE WHEN v.Vid IS NULL THEN 1 ELSE 0 END) AS c_arv03,
        SUM(CASE WHEN v.Vid IS NOT NULL AND ${VALID_DATE('d.Da')} AND d.Da < v.DatVisit THEN 1 ELSE 0 END) AS c_arv04
      FROM ${c.drug} d
      LEFT JOIN ${c.visit} v ON v.site_code = d.site_code AND v.Vid = d.Vid
      GROUP BY d.site_code
    `);

    for (const r of rows) {
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-ARV-01', r.c_arv01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-ARV-02', r.c_arv02);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-ARV-03', r.c_arv03);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-ARV-04', r.c_arv04);
    }
  }
}

async function aggregateLabs(pool, siteCountsMap, siteMap) {
  const [rows] = await pool.query(`
    SELECT
      t.site_code,
      SUM(CASE WHEN ${INVALID_DATE('t.Dat')} OR ${INVALID_DATE('t.DaCollect')} THEN 1 ELSE 0 END) AS c_lab01,
      SUM(CASE WHEN (${VALID_DATE('t.Dat')} AND ${VALID_DATE('t.DaCollect')} AND t.Dat < t.DaCollect)
        OR (${VALID_DATE('t.Dat')} AND t.Dat > CURDATE())
        OR (${VALID_DATE('t.DaCollect')} AND t.DaCollect > CURDATE()) THEN 1 ELSE 0 END) AS c_lab02,
      SUM(CASE WHEN (TRIM(COALESCE(t.CD4, '')) <> '' AND t.CD4 NOT REGEXP '^[0-9]+(\\\\.[0-9]+)?$')
        OR (TRIM(COALESCE(t.HIVLoad, '')) <> '' AND t.HIVLoad NOT REGEXP '^[0-9<>]+(\\\\.[0-9]+)?$') THEN 1 ELSE 0 END) AS c_lab03,
      SUM(CASE WHEN ${VALID_DATE('t.DaCollect')} AND COALESCE(m_a.DaBirth, m_c.DaBirth) IS NOT NULL
        AND COALESCE(m_a.DaBirth, m_c.DaBirth) NOT IN ('0000-00-00', '1900-01-01')
        AND t.DaCollect < COALESCE(m_a.DaBirth, m_c.DaBirth) THEN 1 ELSE 0 END) AS c_lab04
    FROM tblpatienttest t
    LEFT JOIN tblaimain m_a ON m_a.site_code = t.site_code AND m_a.ClinicID = t.ClinicID
    LEFT JOIN tblcimain m_c ON m_c.site_code = t.site_code AND m_c.ClinicID = t.ClinicID
    GROUP BY t.site_code
  `);

  for (const r of rows) {
    addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LAB-01', r.c_lab01);
    addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LAB-02', r.c_lab02);
    addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LAB-03', r.c_lab03);
    addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-LAB-04', r.c_lab04);
  }
}

async function aggregateTptDrugs(pool, siteCountsMap, siteMap) {
  const [rows] = await pool.query(`
    SELECT
      tp.site_code,
      SUM(CASE WHEN tp.DrugName IS NULL OR TRIM(tp.DrugName) = '' OR tp.Quantity <= 0 THEN 1 ELSE 0 END) AS c_tpt02,
      SUM(CASE WHEN v.Vid IS NULL THEN 1 ELSE 0 END) AS c_tpt03
    FROM tblavtptdrug tp
    LEFT JOIN tblavmain v ON v.site_code = tp.site_code AND v.Vid = tp.Vid
    GROUP BY tp.site_code
  `);

  for (const r of rows) {
    addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-TPT-02', r.c_tpt02);
    addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-TPT-03', r.c_tpt03);
  }
}

async function aggregatePatientStatus(pool, siteCountsMap, siteMap) {
  const configs = [
    { status: 'tblavpatientstatus', visit: 'tblavmain' },
    { status: 'tblcvpatientstatus', visit: 'tblcvmain' },
  ];

  for (const c of configs) {
    const [rows] = await pool.query(`
      SELECT
        s.site_code,
        SUM(CASE WHEN ${INVALID_DATE('s.Da')} OR s.Da > CURDATE() THEN 1 ELSE 0 END) AS c_sts01,
        SUM(CASE WHEN s.Status = 3 AND s.Place = 0 AND (s.OPlace IS NULL OR TRIM(s.OPlace) = '') THEN 1 ELSE 0 END) AS c_sts03,
        SUM(CASE WHEN s.Status = 1 AND (s.Cause IS NULL OR TRIM(s.Cause) = '') THEN 1 ELSE 0 END) AS c_sts04
      FROM ${c.status} s
      GROUP BY s.site_code
    `);
    for (const r of rows) {
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-STS-01', r.c_sts01);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-STS-03', r.c_sts03);
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-STS-04', r.c_sts04);
    }

    const [postRows] = await pool.query(`
      SELECT site_code, COUNT(*) AS c_sts02
      FROM (
        SELECT s.site_code, s.ClinicID
        FROM ${c.status} s
        JOIN ${c.visit} v ON v.site_code = s.site_code AND v.ClinicID = s.ClinicID AND v.DatVisit > s.Da
        WHERE s.Status IN (1, 3) AND ${VALID_DATE('s.Da')}
        GROUP BY s.site_code, s.ClinicID, s.Status, s.Da
      ) t
      GROUP BY site_code
    `);
    for (const r of postRows) {
      addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-STS-02', r.c_sts02);
    }
  }
}

async function aggregateDuplicates(pool, siteCountsMap, siteMap) {
  for (const tbl of ['tblaart', 'tblcart']) {
    const [rows] = await pool.query(`
      SELECT site_code, COUNT(*) AS cnt
      FROM (
        SELECT site_code, TRIM(ART) AS art_num
        FROM ${tbl}
        WHERE ART IS NOT NULL AND TRIM(ART) <> ''
        GROUP BY site_code, TRIM(ART)
        HAVING COUNT(DISTINCT ClinicID) > 1
      ) t
      GROUP BY site_code
    `);
    for (const r of rows) addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DUP-01', r.cnt);
  }

  for (const tbl of ['tblavmain', 'tblcvmain']) {
    const [rows] = await pool.query(`
      SELECT site_code, COUNT(*) AS cnt
      FROM (
        SELECT site_code, ClinicID, DatVisit
        FROM ${tbl}
        GROUP BY site_code, ClinicID, DatVisit
        HAVING COUNT(*) > 1
      ) t
      GROUP BY site_code
    `);
    for (const r of rows) addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DUP-02', r.cnt);
  }

  for (const tbl of ['tblaimain', 'tblcimain']) {
    const [rows] = await pool.query(`
      SELECT site_code, COUNT(*) AS cnt
      FROM (
        SELECT site_code, Sex, DaBirth
        FROM ${tbl}
        WHERE ${VALID_DATE('DaBirth')} AND Sex IN (1, 2)
        GROUP BY site_code, Sex, DaBirth
        HAVING COUNT(*) > 1
      ) t
      GROUP BY site_code
    `);
    for (const r of rows) addSiteCounts(siteCountsMap, siteMap, r.site_code, 'ART-DUP-03', r.cnt);
  }
}

export async function getArtDqSummaryDataset() {
  const cacheKey = 'summary';
  const cached = summaryCache.get(cacheKey);
  if (cached) {
    const isFresh = Date.now() - cached.timestamp < CACHE_TTL_MS;
    if (isFresh) return cached.data;
    // Stale-while-revalidate: return stale cache immediately and refresh in background
    if (!inFlightSummary.has(cacheKey)) {
      refreshDqSummaryDataset(cacheKey).catch((err) =>
        console.warn('Background DQ summary refresh failed:', err.message)
      );
    }
    return cached.data;
  }

  if (inFlightSummary.has(cacheKey)) {
    return inFlightSummary.get(cacheKey);
  }

  return refreshDqSummaryDataset(cacheKey);
}

async function refreshDqSummaryDataset(cacheKey) {
  const promise = (async () => {
    try {
      const pool = getDbPool();
      const siteMap = await loadSiteMap(pool);
      const siteCountsMap = new Map();

      const [vcctRows] = await pool.query(`
        SELECT m.site_code,
               COUNT(*) AS total_initial,
               SUM(CASE WHEN TRIM(COALESCE(m.VcctID, '')) <> '' THEN 1 ELSE 0 END) AS c_dqa01,
               SUM(CASE WHEN TRIM(COALESCE(m.VcctID, '')) = '0' THEN 1 ELSE 0 END) AS not_linked
        FROM tblaimain m
        GROUP BY m.site_code
      `);
      for (const r of vcctRows) {
        addSiteCounts(siteCountsMap, siteMap, r.site_code, 'DQA-01', r.c_dqa01);
        const entry = siteCountsMap.get(r.site_code);
        if (entry) {
          entry.totalInitial = Number(r.total_initial || 0);
          entry.notLinkedCount = Number(r.not_linked || 0);
        }
      }

      const data = {
        sites: Array.from(siteCountsMap.values()),
        rules: DQ_RULES,
        generatedAt: new Date().toISOString(),
      };
      summaryCache.set(cacheKey, { timestamp: Date.now(), data });
      return data;
    } finally {
      inFlightSummary.delete(cacheKey);
    }
  })();

  inFlightSummary.set(cacheKey, promise);
  return promise;
}

export function buildDqSummary(dataset, filters = {}) {
  const { provinceId, odCode, siteCode, issueCode, category, severity } = filters;

  const filteredSites = dataset.sites.filter((s) => {
    if (provinceId && String(s.province_id) !== String(provinceId)) return false;
    if (odCode && s.od_code !== odCode) return false;
    if (siteCode && s.site_code !== siteCode) return false;
    return true;
  });

  let totalIssues = 0;
  let criticalCount = 0;
  let warningCount = 0;
  let notLinkedCount = 0;
  let totalInitial = 0;
  const byCategoryMap = new Map();
  const byRuleMap = new Map(DQ_RULES.map((r) => [r.code, { ...r, count: 0 }]));
  const bySite = [];

  for (const site of filteredSites) {
    let siteTotal = 0;
    let siteCrit = 0;
    let siteWarn = 0;

    for (const [code, count] of Object.entries(site.counts)) {
      const rule = RULE_MAP.get(code);
      if (!rule) continue;
      if (issueCode && rule.code !== issueCode) continue;
      if (category && rule.category !== category) continue;
      if (severity && rule.severity !== severity) continue;

      totalIssues += count;
      siteTotal += count;
      if (rule.severity === 'Critical') {
        criticalCount += count;
        siteCrit += count;
      } else {
        warningCount += count;
        siteWarn += count;
      }

      byCategoryMap.set(rule.category, (byCategoryMap.get(rule.category) || 0) + count);
      const rEntry = byRuleMap.get(code);
      if (rEntry) rEntry.count += count;
    }

    if (siteTotal > 0 || Number(site.totalInitial || 0) > 0) {
      totalInitial += Number(site.totalInitial || 0);
      if (siteTotal > 0) notLinkedCount += Number(site.notLinkedCount || 0);
      bySite.push({
        site_code: site.site_code,
        site_name: site.site_name,
        od_name: site.od_name,
        province_name: site.province_name,
        total: siteTotal,
        critical: siteCrit,
        warning: siteWarn,
      });
    }
  }

  return {
    totalIssues,
    criticalCount,
    warningCount,
    notLinkedCount,
    totalInitial,
    affectedSites: bySite.length,
    byCategory: Array.from(byCategoryMap.entries()).map(([cat, count]) => ({ category: cat, count })),
    byRule: Array.from(byRuleMap.values()),
    bySite: bySite.sort((a, b) => b.total - a.total),
    generatedAt: dataset.generatedAt,
  };
}

function formatIssueRow(siteMap, { code, site_code, clinic_id, art_num, age_group, record_date, detail }) {
  const rule = RULE_MAP.get(code);
  const site = siteMap.get(site_code) || {};
  return {
    issue_code: code,
    category: rule?.category || '',
    severity: rule?.severity || 'Warning',
    rule_title: rule?.title || '',
    site_code: site_code || '',
    site_name: site.site_name || site_code || 'Unknown Site',
    od_code: site.od_code || null,
    od_name: site.od_name || '-',
    province_id: site.province_id ?? null,
    province_name: site.province_name || 'មិនស្គាល់ខេត្ត',
    clinic_id: clinic_id || '',
    art_num: art_num || '',
    age_group: age_group || '',
    record_date: record_date ? String(record_date).slice(0, 10) : '',
    detail: detail || '',
  };
}

export async function queryDqLineList(filters = {}, { page = 1, limit = 50, maxRows = null } = {}) {
  const { provinceId, odCode, siteCode, search, sex } = filters;
  const pool = getDbPool();
  const siteMap = await loadSiteMap(pool);

  let allowedSites = null;
  if (siteCode) {
    allowedSites = [siteCode];
  } else if (provinceId || odCode) {
    allowedSites = [];
    for (const [code, s] of siteMap.entries()) {
      if (provinceId && String(s.province_id) !== String(provinceId)) continue;
      if (odCode && s.od_code !== odCode) continue;
      allowedSites.push(code);
    }
    if (allowedSites.length === 0) {
      return { total: 0, page, limit, totalPages: 1, rows: [], generatedAt: new Date().toISOString() };
    }
  }

  const siteFilterSql = allowedSites ? `AND m.site_code IN (${allowedSites.map(() => '?').join(',')})` : '';
  const sexVal = sex === 'M' || sex === '1' || sex === 'ប្រុស' ? 1 : sex === 'F' || sex === '2' || sex === 'ស្រី' ? 2 : null;
  const sexFilterSql = sexVal ? 'AND m.Sex = ?' : '';
  const searchFilterSql = search ? `AND (m.ClinicID LIKE ? OR COALESCE(a.ART, m.Artnum, '') LIKE ? OR COALESCE(m.VcctID, '') LIKE ?)` : '';
  const params = [...(allowedSites || [])];
  if (sexVal) params.push(sexVal);
  if (search) {
    const q = `%${search.trim()}%`;
    params.push(q, q, q);
  }

  const countKey = `${provinceId || ''}|${odCode || ''}|${siteCode || ''}|${sex || ''}|${search || ''}`;
  const cachedCount = lineListCountCache.get(countKey);
  const hasValidCount = cachedCount && Date.now() - cachedCount.ts < COUNT_CACHE_TTL_MS;

  const whereSql = `WHERE m.VcctID IS NOT NULL AND m.VcctID <> '' ${siteFilterSql} ${sexFilterSql} ${searchFilterSql}`;
  const effectiveLimit = maxRows || limit;
  const offset = maxRows ? 0 : (page - 1) * limit;

  const rowsPromise = pool.query(
    SQL_DQA01_DETAILS.replace('{{WHERE_CLAUSE}}', whereSql),
    [...params, Number(effectiveLimit), Number(offset)]
  );

  let total = hasValidCount ? cachedCount.total : 0;
  let rows;
  if (hasValidCount) {
    [[rows]] = await Promise.all([rowsPromise]);
  } else {
    const countPromise = pool.query(
      SQL_DQA01_COUNT.replace('{{WHERE_CLAUSE}}', whereSql),
      params
    );
    const [[rowsRes], [countRes]] = await Promise.all([rowsPromise, countPromise]);
    rows = rowsRes;
    total = Number(countRes?.[0]?.total || 0);
    lineListCountCache.set(countKey, { total, ts: Date.now() });
  }

  const formatted = rows.map((r) =>
    formatIssueRow(siteMap, {
      code: 'DQA-01',
      site_code: r.site_code,
      clinic_id: r.clinic_id,
      art_num: r.art_num,
      age_group: '15+',
      record_date: r.record_date,
      detail: `Vcctcode=${r.Vcctcode || 'NULL'}, VcctID=${r.VcctID || 'NULL'}`,
    })
  );

  return {
    total,
    page,
    limit: effectiveLimit,
    totalPages: Math.max(1, Math.ceil(total / effectiveLimit)),
    rows: formatted,
    generatedAt: new Date().toISOString(),
  };
}

export async function prewarmArtDqCache() {
  const dataset = await getArtDqSummaryDataset();
  return dataset?.sites?.length || 0;
}

import { getDbPool } from '../config/db.mjs';

const CACHE_TTL_MS = 15 * 60 * 1000;
const activeCohortCache = new Map();
const inFlightPromises = new Map();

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
 * Loads and caches the Active ART cohort as of dateTo combined with
 * each patient's full TPT status and period activity (dateFrom..dateTo).
 */
export async function getActiveArtTptDataset(dateFromInput, dateToInput) {
  const def = getDefaultPeriod();
  const dateFrom = dateFromInput || def.dateFrom;
  const dateTo = dateToInput || def.dateTo;
  const cacheKey = `${dateFrom}|${dateTo}`;

  const cached = activeCohortCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  if (inFlightPromises.has(cacheKey)) {
    return inFlightPromises.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const pool = getDbPool();

      const activeSql = `
        WITH latest_a AS (
          SELECT site_code, ClinicID, MAX(DatVisit) AS last_visit
          FROM tblavmain
          WHERE DatVisit <= ?
          GROUP BY site_code, ClinicID
        ),
        latest_c AS (
          SELECT site_code, ClinicID, MAX(DatVisit) AS last_visit
          FROM tblcvmain
          WHERE DatVisit <= ?
          GROUP BY site_code, ClinicID
        ),
        tblactive AS (
          SELECT
            a.site_code,
            a.ClinicID AS clinic_id,
            a.ART AS art_num,
            a.DaArt AS da_art,
            '15+' AS age_group,
            m.Sex AS sex,
            m.DaBirth AS dob,
            TIMESTAMPDIFF(YEAR, m.DaBirth, ?) AS age,
            m.OffIn AS off_in,
            m.TPT AS init_tpt,
            m.DaStartTPT AS init_start_tpt,
            m.DaEndTPT AS init_end_tpt,
            la.last_visit
          FROM latest_a la
          JOIN tblaimain m
            ON m.site_code = la.site_code AND m.ClinicID = la.ClinicID AND m.DafirstVisit <= ?
          JOIN tblaart a
            ON a.site_code = la.site_code AND a.ClinicID = la.ClinicID AND a.DaArt <= ?
          LEFT JOIN tblavpatientstatus e
            ON e.site_code = la.site_code AND e.ClinicID = la.ClinicID AND e.da <= ?
          WHERE e.Status IS NULL AND a.ART IS NOT NULL

          UNION ALL

          SELECT
            c.site_code,
            c.ClinicID AS clinic_id,
            c.ART AS art_num,
            c.DaArt AS da_art,
            '≤14' AS age_group,
            m.Sex AS sex,
            m.DaBirth AS dob,
            TIMESTAMPDIFF(YEAR, m.DaBirth, ?) AS age,
            m.OffIn AS off_in,
            m.Inh AS init_tpt,
            m.DaStartTPT AS init_start_tpt,
            m.DaEndTPT AS init_end_tpt,
            lc.last_visit
          FROM latest_c lc
          JOIN tblcimain m
            ON m.site_code = lc.site_code AND m.ClinicID = lc.ClinicID AND m.DaFirstVisit <= ?
          JOIN tblcart c
            ON c.site_code = lc.site_code AND c.ClinicID = lc.ClinicID AND c.DaArt <= ?
          LEFT JOIN tblcvpatientstatus e
            ON e.site_code = lc.site_code AND e.ClinicID = lc.ClinicID AND e.da <= ?
          WHERE e.Status IS NULL AND c.ART IS NOT NULL
        )
        SELECT
          t.*,
          COALESCE(NULLIF(s.site_name, ''), t.site_code) AS site_name,
          s.od_code,
          COALESCE(NULLIF(od.name_kh, ''), od.name_en, '-') AS od_name,
          s.province_id,
          COALESCE(NULLIF(p.province_kh, ''), p.province_en, 'មិនស្គាល់ខេត្ត') AS province_name
        FROM tblactive t
        LEFT JOIN tblsites s
          ON t.site_code COLLATE utf8mb3_unicode_ci = s.art_site_code AND s.status_id = 1
        LEFT JOIN tblods od ON s.od_code = od.od_code
        LEFT JOIN tblprovince p ON s.province_id = p.id
      `;

      const activeParams = [
        dateTo, dateTo,
        dateTo, dateTo, dateTo, dateTo,
        dateTo, dateTo, dateTo, dateTo,
      ];

      const tptSummarySql = `
        SELECT
          '15+' AS age_group,
          v.site_code,
          v.ClinicID AS clinic_id,
          MAX(CASE WHEN d.Status = 0 THEN 1 ELSE 0 END) AS has_start,
          MAX(CASE WHEN d.Status = 0 AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS started_in_q,
          MAX(CASE WHEN d.Status = 2 THEN 1 ELSE 0 END) AS has_continue,
          MAX(CASE WHEN d.Status = 2 AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS continued_in_q,
          MAX(CASE WHEN d.Status = 1 AND (v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%') THEN 1 ELSE 0 END) AS has_complete,
          MAX(CASE WHEN d.Status = 1 AND (v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%')
               AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS completed_in_q,
          MAX(CASE WHEN d.Status = 1 AND NOT ((v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%')) THEN 1 ELSE 0 END) AS has_stopped,
          MAX(CASE WHEN d.Status = 1 AND NOT ((v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%'))
               AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS stopped_in_q,
          SUBSTRING_INDEX(MAX(CONCAT(v.DatVisit, '|', d.DrugName)), '|', -1) AS latest_drug,
          MAX(CASE WHEN d.Status = 0 THEN v.DatVisit END) AS tpt_start_date,
          MAX(CASE WHEN d.Status = 1 THEN d.Da END) AS tpt_end_date,
          SUBSTRING_INDEX(MAX(CONCAT(v.DatVisit, '|', COALESCE(TRIM(d.Reason), ''))), '|', -1) AS latest_reason
        FROM tblavtptdrug d
        JOIN tblavmain v ON d.site_code = v.site_code AND d.Vid = v.Vid
        WHERE d.DrugName IN ('3HP', '6H', '3RH') AND d.Status IN (0, 1, 2) AND v.DatVisit <= ?
        GROUP BY v.site_code, v.ClinicID

        UNION ALL

        SELECT
          '≤14' AS age_group,
          v.site_code,
          v.ClinicID AS clinic_id,
          MAX(CASE WHEN d.Status = 0 THEN 1 ELSE 0 END) AS has_start,
          MAX(CASE WHEN d.Status = 0 AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS started_in_q,
          MAX(CASE WHEN d.Status = 2 THEN 1 ELSE 0 END) AS has_continue,
          MAX(CASE WHEN d.Status = 2 AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS continued_in_q,
          MAX(CASE WHEN d.Status = 1 AND (v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%') THEN 1 ELSE 0 END) AS has_complete,
          MAX(CASE WHEN d.Status = 1 AND (v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%')
               AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS completed_in_q,
          MAX(CASE WHEN d.Status = 1 AND NOT ((v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%')) THEN 1 ELSE 0 END) AS has_stopped,
          MAX(CASE WHEN d.Status = 1 AND NOT ((v.TPTout IS NULL OR v.TPTout IN (-1, 0))
               AND (TRIM(d.Reason) = '' OR LOWER(d.Reason) LIKE '%complete%'))
               AND v.DatVisit BETWEEN ? AND ? THEN 1 ELSE 0 END) AS stopped_in_q,
          SUBSTRING_INDEX(MAX(CONCAT(v.DatVisit, '|', d.DrugName)), '|', -1) AS latest_drug,
          MAX(CASE WHEN d.Status = 0 THEN v.DatVisit END) AS tpt_start_date,
          MAX(CASE WHEN d.Status = 1 THEN d.Da END) AS tpt_end_date,
          SUBSTRING_INDEX(MAX(CONCAT(v.DatVisit, '|', COALESCE(TRIM(d.Reason), ''))), '|', -1) AS latest_reason
        FROM tblcvtptdrug d
        JOIN tblcvmain v ON d.site_code = v.site_code AND d.Vid = v.Vid
        WHERE d.DrugName IN ('3HP', '6H', '3RH') AND d.Status IN (0, 1, 2) AND v.DatVisit <= ?
        GROUP BY v.site_code, v.ClinicID
      `;

      const tptParams = [
        dateFrom, dateTo, dateFrom, dateTo, dateFrom, dateTo, dateFrom, dateTo, dateTo,
        dateFrom, dateTo, dateFrom, dateTo, dateFrom, dateTo, dateFrom, dateTo, dateTo,
      ];

      const [[activeRows], [tptRows]] = await Promise.all([
        pool.query(activeSql, activeParams),
        pool.query(tptSummarySql, tptParams),
      ]);

      const tptMap = new Map();
      for (const r of tptRows) {
        tptMap.set(`${r.age_group}-${r.site_code}-${r.clinic_id}`, r);
      }

      const patients = activeRows.map((p) => {
        const t = tptMap.get(`${p.age_group}-${p.site_code}-${p.clinic_id}`);
        let tptStatus = 'never';
        let everTpt = false;
        let drugName = '-';
        let tptStartDate = null;
        let tptEndDate = null;
        let reason = '';

        const hasValidInitStart = p.init_start_tpt && String(p.init_start_tpt) > '1990-01-01';
        const hasValidInitEnd = p.init_end_tpt && String(p.init_end_tpt) > '1990-01-01';

        if (t) {
          everTpt = true;
          drugName = t.latest_drug || '-';
          tptStartDate = t.tpt_start_date || (hasValidInitStart ? p.init_start_tpt : null);
          tptEndDate = t.tpt_end_date || (hasValidInitEnd ? p.init_end_tpt : null);
          reason = t.latest_reason || '';

          const startMs = tptStartDate ? new Date(tptStartDate).getTime() : NaN;
          const endMs = tptEndDate ? new Date(tptEndDate).getTime() : NaN;
          const durationMonths =
            !isNaN(startMs) && !isNaN(endMs) ? (endMs - startMs) / (1000 * 60 * 60 * 24 * 30) : 0;
          const firstChar = String(drugName || '').trim().charAt(0);
          const isDurationComplete =
            (firstChar === '3' && durationMonths >= 2.5) ||
            (firstChar === '6' && durationMonths >= 5.5);

          if (isDurationComplete || t.has_complete === 1 || p.init_tpt === 1) {
            tptStatus = 'completed';
          } else if (t.has_stopped === 1) {
            tptStatus = 'stopped';
          } else {
            tptStatus = 'ongoing';
          }
        } else if (p.init_tpt === 1 || p.init_tpt === 2) {
          everTpt = true;
          drugName = 'Historical';
          tptStartDate = hasValidInitStart ? p.init_start_tpt : null;
          tptEndDate = hasValidInitEnd ? p.init_end_tpt : null;
          tptStatus = p.init_tpt === 1 ? 'completed' : 'ongoing';
        }

        return {
          site_code: p.site_code,
          site_name: p.site_name,
          od_code: p.od_code,
          od_name: p.od_name,
          province_id: p.province_id ? Number(p.province_id) : 0,
          province_name: p.province_name,
          clinic_id: p.clinic_id,
          art_num: p.art_num || '',
          age_group: p.age_group,
          sex: Number(p.sex),
          age: p.age !== null && p.age !== undefined ? Number(p.age) : null,
          dob: p.dob,
          da_art: p.da_art && String(p.da_art) > '1910-01-01' ? p.da_art : null,
          off_in: Number(p.off_in ?? -1),
          last_visit: p.last_visit,
          tpt_status: tptStatus, // 'completed' | 'ongoing' | 'stopped' | 'never'
          ever_tpt: everTpt,
          drug_name: drugName,
          tpt_start_date: tptStartDate,
          tpt_end_date: tptEndDate,
          reason,
          started_in_q: Boolean(t?.started_in_q === 1),
          started_08_in_q: Boolean(t?.started_in_q === 1 && Number(p.off_in) !== 1),
          continued_in_q: Boolean(t?.continued_in_q === 1),
          completed_in_q: Boolean(t?.completed_in_q === 1),
          stopped_in_q: Boolean(t?.stopped_in_q === 1),
        };
      });

      const dataset = { dateFrom, dateTo, patients };
      activeCohortCache.set(cacheKey, { timestamp: Date.now(), data: dataset });
      return dataset;
    } finally {
      inFlightPromises.delete(cacheKey);
    }
  })();

  inFlightPromises.set(cacheKey, promise);
  return promise;
}

export function filterActivePatients(patients, query = {}) {
  const qSearch = query.search ? query.search.trim().toLowerCase() : '';
  const provId = query.provinceId ? Number(query.provinceId) : null;
  const odCode = query.odCode || null;
  const siteCode = query.siteCode || null;
  const ageGroup = query.ageGroup || null;
  const sex = query.sex === '0' || query.sex === '1' ? Number(query.sex) : null;
  const drugName = query.drugName || null;
  const activeStatus = query.activeStatus || 'all';

  return patients.filter((p) => {
    if (provId && p.province_id !== provId) return false;
    if (odCode && p.od_code !== odCode) return false;
    if (siteCode && p.site_code !== siteCode) return false;
    if (ageGroup && p.age_group !== ageGroup) return false;
    if (sex !== null && p.sex !== sex) return false;
    if (drugName && p.drug_name !== drugName) return false;

    if (activeStatus !== 'all') {
      if (activeStatus === 'ever_tpt' && !p.ever_tpt) return false;
      else if (activeStatus === 'completed' && p.tpt_status !== 'completed') return false;
      else if (activeStatus === 'ongoing' && p.tpt_status !== 'ongoing') return false;
      else if (activeStatus === 'stopped' && p.tpt_status !== 'stopped') return false;
      else if (activeStatus === 'never' && p.tpt_status !== 'never') return false;
      else if (activeStatus === 'started_08_in_q' && !p.started_08_in_q) return false;
      else if (activeStatus === 'started_in_q' && !p.started_in_q) return false;
      else if (activeStatus === 'completed_in_q' && !p.completed_in_q) return false;
    }

    if (qSearch) {
      const hit =
        String(p.clinic_id).toLowerCase().includes(qSearch) ||
        (p.art_num && p.art_num.toLowerCase().includes(qSearch)) ||
        p.site_code.toLowerCase().includes(qSearch) ||
        p.site_name.toLowerCase().includes(qSearch);
      if (!hit) return false;
    }

    return true;
  });
}

export function prewarmActiveTptCache() {
  const def = getDefaultPeriod();
  getActiveArtTptDataset(def.dateFrom, def.dateTo)
    .then((d) => console.log(`⚡ Pre-warmed Active ART + TPT cohort cache: ${d.patients.length} active patients`))
    .catch((err) => console.warn('Active ART cache prewarm skipped:', err.message));
}

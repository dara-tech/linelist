import { getDbPool } from '../config/db.mjs';

export async function getHierarchy(req, res) {
  try {
    const pool = getDbPool();
    let [provinces] = await pool.query(
      'SELECT id, province_en, province_kh FROM tblprovince ORDER BY province_en ASC'
    );
    let [ods] = await pool.query(
      'SELECT od_code, name_en, name_kh, province_id FROM tblods ORDER BY name_en ASC'
    );
    let [sites] = await pool.query(`
      SELECT
        id AS site_id,
        art_site_code AS site_code,
        site_name,
        od_code,
        province_id
      FROM tblsites
      WHERE status_id = 1
        AND art_site_code IS NOT NULL
        AND TRIM(art_site_code) != ''
      ORDER BY site_name ASC
    `);

    const mainUserId = req.query.mainUserId ? String(req.query.mainUserId).trim() : '';
    if (mainUserId) {
      const [ouRows] = await pool.query(
        'SELECT province_id, od_code, site_id FROM user_org_units WHERE user_id = ?',
        [mainUserId]
      );

      if (ouRows && ouRows.length > 0) {
        sites = sites.filter((s) =>
          ouRows.some((ou) => {
            if (ou.site_id !== null && ou.site_id !== undefined && String(ou.site_id).trim() !== '') {
              return String(s.site_id) === String(ou.site_id) || String(s.site_code).trim() === String(ou.site_id).trim();
            }
            if (ou.od_code !== null && ou.od_code !== undefined && String(ou.od_code).trim() !== '') {
              return String(s.od_code).trim() === String(ou.od_code).trim();
            }
            if (ou.province_id !== null && ou.province_id !== undefined) {
              return String(s.province_id) === String(ou.province_id);
            }
            return false;
          })
        );
        const allowedProvIds = new Set(sites.map((s) => String(s.province_id)));
        const allowedOdCodes = new Set(sites.map((s) => String(s.od_code)));
        provinces = provinces.filter((p) => allowedProvIds.has(String(p.id)));
        ods = ods.filter((o) => allowedOdCodes.has(String(o.od_code)));
      } else {
        provinces = [];
        ods = [];
        sites = [];
      }
    }

    return res.json({
      success: true,
      data: {
        provinces,
        ods,
        sites,
      },
    });
  } catch (err) {
    console.error('getHierarchy error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

import { getDbPool } from '../config/db.js';

export async function getHierarchy(req, res) {
  try {
    const pool = getDbPool();
    const [provinces] = await pool.query(
      'SELECT id, province_en, province_kh FROM tblprovince ORDER BY province_en ASC'
    );
    const [ods] = await pool.query(
      'SELECT od_code, name_en, name_kh, province_id FROM tblods ORDER BY name_en ASC'
    );
    let [sites] = await pool.query(`
      SELECT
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
      try {
        const [userRows] = await pool.query(
          'SELECT site_code FROM tblusers WHERE id = ? LIMIT 1',
          [mainUserId]
        );
        const userSiteCode = userRows?.[0]?.site_code ? String(userRows[0].site_code).trim() : '';
        if (userSiteCode) {
          const filteredSites = sites.filter(
            (s) => String(s.site_code).trim().toLowerCase() === userSiteCode.toLowerCase()
          );
          if (filteredSites.length > 0) {
            sites = filteredSites;
          }
        }
      } catch (userErr) {
        console.warn('mainUserId site lookup skipped:', userErr.message);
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

SELECT m.site_code,
       COUNT(*) AS total_initial,
       SUM(CASE WHEN m.VcctID IS NOT NULL AND m.VcctID <> '' THEN 1 ELSE 0 END) AS c_dqa01,
       SUM(CASE WHEN TRIM(COALESCE(m.VcctID, '')) = '0' THEN 1 ELSE 0 END) AS not_linked,
       SUM(CASE WHEN (m.DaBirth IS NULL OR m.DaBirth = '0000-00-00' OR m.DaBirth = '1900-01-01') OR m.Sex NOT IN (1, 2) THEN 1 ELSE 0 END) AS c_dem01,
       SUM(CASE WHEN (m.DaBirth IS NOT NULL AND m.DaBirth > '1900-01-01' AND m.DaHIV IS NOT NULL AND m.DaHIV > '1900-01-01' AND m.DaBirth > m.DaHIV)
                  OR (m.DaHIV IS NOT NULL AND m.DaHIV > '1900-01-01' AND m.DafirstVisit IS NOT NULL AND m.DafirstVisit > '1900-01-01' AND m.DaHIV > m.DafirstVisit)
                  OR (m.DafirstVisit IS NOT NULL AND m.DafirstVisit > '1900-01-01' AND m.DafirstVisit > CURDATE()) THEN 1 ELSE 0 END) AS c_dem03,
       SUM(CASE WHEN m.DaBirth IS NOT NULL AND m.DaBirth > '1900-01-01' AND m.DafirstVisit IS NOT NULL AND m.DafirstVisit > '1900-01-01' AND TIMESTAMPDIFF(YEAR, m.DaBirth, m.DafirstVisit) < 15 THEN 1 ELSE 0 END) AS c_dem04,
       SUM(CASE WHEN m.DaEndTPT IS NOT NULL AND m.DaEndTPT > '1900-01-01' AND (m.DaStartTPT IS NULL OR m.DaStartTPT <= '1900-01-01' OR m.DaEndTPT < m.DaStartTPT) THEN 1 ELSE 0 END) AS c_tpt01,
       SUM(CASE WHEN m.OffIn = 1 AND (m.SiteName IS NULL OR TRIM(m.SiteName) = '') THEN 1 ELSE 0 END) AS c_lnk04
FROM tblaimain m
GROUP BY m.site_code

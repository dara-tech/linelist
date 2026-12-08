SELECT m.site_code,
       m.ClinicID AS clinic_id,
       COALESCE(a.ART, m.Artnum, '') AS art_num,
       m.DafirstVisit AS record_date,
       m.Vcctcode,
       m.VcctID
FROM tblaimain m
LEFT JOIN tblaart a ON a.site_code = m.site_code AND a.ClinicID = m.ClinicID
{{WHERE_CLAUSE}}
ORDER BY m.site_code, m.ClinicID
LIMIT ? OFFSET ?

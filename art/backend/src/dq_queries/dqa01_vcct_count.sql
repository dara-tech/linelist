SELECT COUNT(*) AS total
FROM tblaimain m
LEFT JOIN tblaart a ON a.site_code = m.site_code AND a.ClinicID = m.ClinicID
{{WHERE_CLAUSE}}

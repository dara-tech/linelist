-- Indicator 2: Active Pre-ART patients in previous quarter
-- Based on script 9 logic but for previous quarter
WITH tblactive AS (
    WITH tblimain AS (
        SELECT ClinicID, DafirstVisit, "15+" AS typepatients, TypeofReturn, LClinicID, 
               SiteNameold, DaBirth, TIMESTAMPDIFF(year, DaBirth, :PreviousEndDate) AS age, 
               Sex, DaHIV, OffIn 
        FROM tblaimain 
        WHERE DafirstVisit <= :PreviousEndDate
        UNION ALL 
        SELECT ClinicID, DafirstVisit, "≤14" AS typepatients, '' AS TypeofReturn, 
               LClinicID, SiteNameold, DaBirth, TIMESTAMPDIFF(year, DaBirth, :PreviousEndDate) AS age, 
               Sex, DaTest AS DaHIV, OffIn 
        FROM tblcimain 
        WHERE DafirstVisit <= :PreviousEndDate
    ),
    
    tblart AS (
        SELECT ClinicID, ART, DaArt, TIMESTAMPDIFF(month, DaArt, :PreviousEndDate) AS nmonthART 
        FROM tblaart 
        WHERE DaArt <= :PreviousEndDate 
        UNION ALL 
        SELECT ClinicID, ART, DaArt, TIMESTAMPDIFF(month, DaArt, :PreviousEndDate) AS nmonthART 
        FROM tblcart 
        WHERE DaArt <= :PreviousEndDate
    ),
    
    tblexit AS (
        SELECT ClinicID, Status, Da 
        FROM tblavpatientstatus 
        WHERE da <= :PreviousEndDate  
        UNION ALL 
        SELECT ClinicID, Status, Da 
        FROM tblcvpatientstatus  
        WHERE da <= :PreviousEndDate
    )
    
    SELECT i.clinicid, i.DafirstVisit, i.typepatients, i.TypeofReturn, i.LClinicID, 
           i.SiteNameold, i.DaBirth, i.age, i.Sex, i.DaHIV, i.OffIn, 
           a.ART, a.DaArt, a.nmonthART
    FROM tblimain i
    LEFT JOIN tblart a ON i.clinicid = a.clinicid
    LEFT JOIN tblexit e ON i.clinicid = e.clinicid
    WHERE e.status IS NULL AND i.OffIn <> 1
)

SELECT '2. Active Pre-ART patients in previous quarter' AS Indicator, 
       SUM(IF(typepatients = '≤14' AND sex = 1, 1, 0)) AS Male_0_14,
       SUM(IF(typepatients = '≤14' AND sex = 0, 1, 0)) AS Female_0_14,
       SUM(IF(typepatients = '15+' AND sex = 1, 1, 0)) AS Male_over_14,
       SUM(IF(typepatients = '15+' AND sex = 0, 1, 0)) AS Female_over_14,
       COUNT(*) AS TOTAL
FROM tblactive
WHERE ART IS NULL;

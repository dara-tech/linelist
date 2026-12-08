-- Indicator 1: Number of active ART patients in previous quarter
WITH tblactive AS (
    WITH tblimain AS (
        SELECT 
            ClinicID,
            DafirstVisit,
            "15+" AS typepatients,
            TypeofReturn,
            LClinicID,
            SiteNameold,
            DaBirth,
            TIMESTAMPDIFF(year, DaBirth, :PreviousEndDate) AS age,
            Sex,
            DaHIV,
            OffIn 
        FROM tblaimain 
        WHERE DafirstVisit <= :PreviousEndDate
        
        UNION ALL 
        
        SELECT 
            ClinicID,
            DafirstVisit,
            "≤14" AS typepatients,
            '' AS TypeofReturn,
            LClinicID,
            SiteNameold,
            DaBirth,
            TIMESTAMPDIFF(year, DaBirth, :PreviousEndDate) AS age,
            Sex,
            DaTest AS DaHIV,
            OffIn 
        FROM tblcimain 
        WHERE DafirstVisit <= :PreviousEndDate
    ),
    
    tblart AS (
        SELECT 
            ClinicID,
            ART,
            DaArt,
            TIMESTAMPDIFF(month, DaArt, :PreviousEndDate) AS nmonthART 
        FROM tblaart 
        WHERE DaArt <= :PreviousEndDate
        
        UNION ALL 
        
        SELECT 
            ClinicID,
            ART,
            DaArt,
            TIMESTAMPDIFF(month, DaArt, :PreviousEndDate) AS nmonthART 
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

    SELECT 
        i.clinicid, 
        i.DafirstVisit,
        i.typepatients, 
        i.TypeofReturn, 
        i.LClinicID, 
        i.SiteNameold, 
        i.DaBirth,
        i.age, 
        i.Sex, 
        i.DaHIV, 
        i.OffIn, 
        a.ART, 
        a.DaArt,
        a.nmonthART
    FROM tblimain i
    INNER JOIN tblart a ON i.clinicid = a.clinicid
    LEFT JOIN tblexit e ON i.clinicid = e.clinicid
    WHERE e.status IS NULL
)

SELECT 
    '1. Active ART patients in previous quarter' AS Indicator,
    IFNULL(COUNT(*), 0) AS TOTAL,
    IFNULL(SUM(CASE WHEN typepatients = '≤14' AND Sex = 1 THEN 1 ELSE 0 END), 0) AS Male_0_14,
    IFNULL(SUM(CASE WHEN typepatients = '≤14' AND Sex = 0 THEN 1 ELSE 0 END), 0) AS Female_0_14,
    IFNULL(SUM(CASE WHEN typepatients = '15+' AND Sex = 1 THEN 1 ELSE 0 END), 0) AS Male_over_14,
    IFNULL(SUM(CASE WHEN typepatients = '15+' AND Sex = 0 THEN 1 ELSE 0 END), 0) AS Female_over_14
FROM tblactive;

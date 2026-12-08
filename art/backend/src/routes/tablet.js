const express = require('express');
const { getSiteDb } = require('../config/siteDatabase');

const router = express.Router();

/**
 * Health & Meta information for Tablet app
 */
router.get('/meta', (req, res) => {
  res.json({
    success: true,
    version: '1.0.0',
    facilities: [
      { code: '0201', name: 'Maung Russey RH' },
      { code: '0202', name: 'Battambang PH' },
      { code: '0301', name: 'Kampong Cham PH' },
      { code: '0306', name: 'Chamkar Leu RH' },
      { code: '1209', name: 'Chhuk Sor Clinic' },
      { code: '1801', name: 'Preah Sihanouk PH' },
      { code: '2101', name: 'Takeo PH' },
      { code: '2104', name: 'Preykbas RH' },
    ],
  });
});

/**
 * Sync Patient Initiation record from Tablet (tblaimain)
 */
router.post('/patients/sync', async (req, res) => {
  try {
    const data = req.body;
    const siteCode = data.site_code || '0201';
    const siteDb = getSiteDb(siteCode);

    if (!siteDb) {
      return res.status(400).json({ success: false, message: `Invalid site code: ${siteCode}` });
    }

    const query = `
      INSERT INTO tblaimain (
        site_code, ClinicID, Artnum, DafirstVisit, DaBirth, Sex,
        Vcctcode, DaHIV, DaART, TbPast, TPT, Diabete, Hyper, Allergy,
        created_at, updated_at
      ) VALUES (
        :site_code, :clinic_id, :art_num, :first_visit_date, :birth_date, :sex,
        :vcct_code, :date_hiv_confirmed, :date_art_start, :tb_past, :tpt_status,
        :diabete, :hypertension, :allergy, NOW(), NOW()
      )
      ON DUPLICATE KEY UPDATE
        Artnum = VALUES(Artnum),
        DaBirth = VALUES(DaBirth),
        Sex = VALUES(Sex),
        DaART = VALUES(DaART),
        updated_at = NOW()
    `;

    await siteDb.query(query, {
      replacements: {
        site_code: data.site_code,
        clinic_id: data.clinic_id,
        art_num: data.art_num,
        first_visit_date: data.first_visit_date || null,
        birth_date: data.birth_date || null,
        sex: data.sex || 1,
        vcct_code: data.vcct_code || null,
        date_hiv_confirmed: data.date_hiv_confirmed || null,
        date_art_start: data.date_art_start || null,
        tb_past: data.tb_past || 0,
        tpt_status: data.tpt_status || 0,
        diabete: data.diabete ? '1' : '0',
        hypertension: data.hypertension ? '1' : '0',
        allergy: data.allergy || 0,
      },
    });

    res.json({ success: true, message: 'Patient synced successfully' });
  } catch (error) {
    console.error('[tablet-sync-patient]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Sync Clinical Visit and Drug Dispensing records from Tablet (tblavmain + tblavarvdrug)
 */
router.post('/visits/sync', async (req, res) => {
  try {
    const { visit, drugs } = req.body;
    if (!visit) {
      return res.status(400).json({ success: false, message: 'Missing visit data' });
    }

    const siteCode = visit.site_code || '0201';
    const siteDb = getSiteDb(siteCode);

    if (!siteDb) {
      return res.status(400).json({ success: false, message: `Invalid site code: ${siteCode}` });
    }

    // 1. Upsert visit into tblavmain
    const visitQuery = `
      INSERT INTO tblavmain (
        Vid, site_code, ClinicID, ARTnum, DatVisit, TypeVisit,
        Weight, Height, WHO, ARTAdher, Cough, Fever, Wlost, Drenching,
        ReVL, ReCD4, DaApp, created_at, updated_at
      ) VALUES (
        :vid, :site_code, :clinic_id, :art_num, :visit_date, :visit_type,
        :weight, :height, :who_stage, :adherence, :cough, :fever, :wlost, :drenching,
        :vl_copies, :cd4_count, :next_appt, NOW(), NOW()
      )
      ON DUPLICATE KEY UPDATE
        Weight = VALUES(Weight),
        Height = VALUES(Height),
        WHO = VALUES(WHO),
        ReVL = VALUES(ReVL),
        ReCD4 = VALUES(ReCD4),
        DaApp = VALUES(DaApp),
        updated_at = NOW()
    `;

    await siteDb.query(visitQuery, {
      replacements: {
        vid: visit.vid,
        site_code: visit.site_code,
        clinic_id: visit.clinic_id,
        art_num: visit.art_num,
        visit_date: visit.visit_date,
        visit_type: visit.visit_type || 1,
        weight: visit.weight || null,
        height: visit.height || null,
        who_stage: visit.who_stage || 1,
        adherence: visit.art_adherence || 'Good',
        cough: visit.tb_screening_cough || 0,
        fever: visit.tb_screening_fever || 0,
        wlost: visit.tb_screening_weight_loss || 0,
        drenching: visit.tb_screening_sweats || 0,
        vl_copies: visit.viral_load_copies || null,
        cd4_count: visit.cd4_count || null,
        next_appt: visit.next_appointment_date,
      },
    });

    // 2. Insert dispensed drugs into tblavarvdrug
    if (Array.isArray(drugs) && drugs.length > 0) {
      // Clear existing records for this visit if updating
      await siteDb.query('DELETE FROM tblavarvdrug WHERE site_code = :site_code AND Vid = :vid', {
        replacements: { site_code: visit.site_code, vid: visit.vid },
      });

      const drugQuery = `
        INSERT INTO tblavarvdrug (
          site_code, Vid, DrugName, Dose, Quantity, Freq, Form, Status, Da, Reason, Remark, created_at, updated_at
        ) VALUES (
          :site_code, :vid, :drug_name, :dose, :quantity, :freq, :form, :status, :da, :reason, :remark, NOW(), NOW()
        )
      `;

      for (const d of drugs) {
        await siteDb.query(drugQuery, {
          replacements: {
            site_code: visit.site_code,
            vid: visit.vid,
            drug_name: d.drug_name || '',
            dose: d.dose || 'Standard',
            quantity: d.quantity || 30,
            freq: d.frequency || 'OD',
            form: 'Tab',
            status: 1,
            da: visit.visit_date || null,
            reason: d.reason || 'Routine Refill',
            remark: '',
          },
        });
      }
    }

    res.json({ success: true, message: 'Visit and drugs synced successfully' });
  } catch (error) {
    console.error('[tablet-sync-visit]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

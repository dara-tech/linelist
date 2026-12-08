import ExcelJS from 'exceljs';
import { getDbPool } from '../config/db.mjs';
import {
  getArtDqSummaryDataset,
  buildDqSummary,
  queryDqLineList,
} from '../services/artDqService.mjs';

function extractFilters(query = {}) {
  return {
    provinceId: query.provinceId || undefined,
    odCode: query.odCode || undefined,
    siteCode: query.siteCode || undefined,
    issueCode: query.issueCode || undefined,
    category: query.category || undefined,
    severity: query.severity || undefined,
    ageGroup: query.ageGroup || undefined,
    search: query.search || undefined,
  };
}

export async function getDqSummary(req, res) {
  try {
    const dataset = await getArtDqSummaryDataset();
    const summary = buildDqSummary(dataset, extractFilters(req.query));
    res.json(summary);
  } catch (err) {
    console.error('❌ getDqSummary error:', err);
    res.status(500).json({ error: 'Failed to load ART Data Quality summary', details: err.message });
  }
}

export async function getDqLineList(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const result = await queryDqLineList(extractFilters(req.query), { page, limit });
    res.json(result);
  } catch (err) {
    console.error('❌ getDqLineList error:', err);
    res.status(500).json({ error: 'Failed to load ART Data Quality line list', details: err.message });
  }
}

export async function exportDqExcel(req, res) {
  try {
    const filters = extractFilters(req.query);
    const [dataset, lineList] = await Promise.all([
      getArtDqSummaryDataset(),
      queryDqLineList(filters, { maxRows: 5000 }),
    ]);
    const summary = buildDqSummary(dataset, filters);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'NCHADS ART Data Quality';
    workbook.created = new Date();

    const summarySheet = workbook.addWorksheet('DQ Summary');
    summarySheet.columns = [
      { header: 'Rule Code', key: 'code', width: 15 },
      { header: 'Category', key: 'category', width: 24 },
      { header: 'Severity', key: 'severity', width: 12 },
      { header: 'Rule Title', key: 'title', width: 55 },
      { header: 'Tables', key: 'tables', width: 35 },
      { header: 'Issue Count', key: 'count', width: 14 },
    ];
    summarySheet.getRow(1).font = { bold: true };
    for (const r of summary.byRule) {
      summarySheet.addRow(r);
    }

    const listSheet = workbook.addWorksheet('DQ Line List');
    listSheet.columns = [
      { header: 'Rule Code', key: 'issue_code', width: 14 },
      { header: 'Severity', key: 'severity', width: 11 },
      { header: 'Category', key: 'category', width: 22 },
      { header: 'Province', key: 'province_name', width: 20 },
      { header: 'OD', key: 'od_name', width: 20 },
      { header: 'Site Code', key: 'site_code', width: 12 },
      { header: 'Site Name', key: 'site_name', width: 28 },
      { header: 'Clinic ID', key: 'clinic_id', width: 14 },
      { header: 'ART Number', key: 'art_num', width: 16 },
      { header: 'Age Group', key: 'age_group', width: 11 },
      { header: 'Record Date', key: 'record_date', width: 14 },
      { header: 'Detail', key: 'detail', width: 45 },
    ];
    listSheet.getRow(1).font = { bold: true };
    for (const row of lineList.rows) {
      listSheet.addRow(row);
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="art-data-quality-${new Date().toISOString().slice(0, 10)}.xlsx"`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('❌ exportDqExcel error:', err);
    res.status(500).json({ error: 'Failed to export ART Data Quality Excel', details: err.message });
  }
}

export async function getTableCountsBySite(req, res) {
  try {
    const siteCode = String(req.query.siteCode || '').trim();
    if (!siteCode) {
      return res.json({ siteCode: '', rows: [] });
    }
    const pool = getDbPool();
    const [result] = await pool.query('CALL qa_count_rows_table_by_site(?)', [siteCode]);
    const rows = Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result;
    res.json({ siteCode, rows: rows || [], generatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('❌ getTableCountsBySite error:', err);
    res.status(500).json({ error: 'Failed to load site table counts', details: err.message });
  }
}

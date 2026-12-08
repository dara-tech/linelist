import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  Search,
  ShieldAlert,
  Users,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import {
  fetchDqSummary,
  fetchDqLineList,
  getDqExcelExportUrl,
  triggerFileDownload,
} from '../../lib/api';

const CATEGORY_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#ea580c',
  '#0d9488',
  '#ca8a04',
  '#4f46e5',
  '#dc2626',
];

const COMPLETENESS_CODES = new Set([
  'ART-DEM-01', 'ART-LNK-01', 'ART-LNK-04', 'ART-VIS-01',
  'ART-ARV-01', 'ART-LAB-01', 'ART-TPT-01', 'ART-STS-01',
]);
const CONSISTENCY_CODES = new Set([
  'ART-DEM-03', 'ART-LNK-02', 'ART-LNK-03', 'ART-VIS-02',
  'ART-ARV-02', 'ART-TPT-02', 'ART-TPT-04', 'ART-STS-02',
]);
const TIMELINESS_CODES = new Set([
  'ART-VIS-03', 'ART-LAB-03', 'ART-TPT-03',
]);

const DQA_COMPONENTS = [
  { id: '', kh: 'គ្រប់សូចនាករ', en: 'All Components' },
  { id: '1. ភាពត្រឹមត្រូវ (Accuracy & Validity)', kh: '1. ភាពត្រឹមត្រូវ', en: 'Accuracy & Validity' },
  { id: '2. ភាពពេញលេញ (Completeness)', kh: '2. ភាពពេញលេញ', en: 'Completeness' },
  { id: '3. ភាពទាន់ពេលវេលា (Timeliness)', kh: '3. ភាពទាន់ពេលវេលា', en: 'Timeliness' },
  { id: '4. ភាពស៊ីសង្វាក់គ្នា (Consistency & Logic)', kh: '4. ភាពស៊ីសង្វាក់គ្នា', en: 'Consistency & Logic' },
  { id: '5. ភាពត្រឹមត្រូវបច្ចេកទេស (Integrity & Uniqueness)', kh: '5. ភាពត្រឹមត្រូវបច្ចេកទេស', en: 'Integrity & Uniqueness' },
  { id: '6. ភាពអាចទទួលបាន (Availability)', kh: '6. ភាពអាចទទួលបាន', en: 'Availability' },
  { id: '7. ភាពសម្ងាត់ (Confidentiality)', kh: '7. ភាពសម្ងាត់', en: 'Confidentiality' },
];

const DQA_20_CARDS = [
  { code: 'DQA-01', title: '១. ការភ្ជាប់ទិន្នន័យ VCCT', sub: 'Vcctcode / VcctID' },
  { code: 'ART-DEM-01', title: '២. ខ្វះភេទ ឬថ្ងៃខែឆ្នាំកំណើត', sub: 'Sex / DaBirth' },
  { code: 'ART-LNK-03', title: '៣. ទិន្នន័យ Main ≠ ART', sub: 'DaART / Artnum' },
  { code: 'ART-DEM-04', title: '៤. កុមារចុះឈ្មោះក្នុងមនុស្សពេញវ័យ', sub: 'Age ≤ 14 in Adult' },
  { code: 'ART-LNK-01', title: '៥. ខ្វះលេខ ART ឬថ្ងៃចាប់ផ្តើម', sub: 'ART / DaArt' },
  { code: 'ART-DEM-03', title: '៦. កាលបរិច្ឆេទបញ្ច្រាសគ្នា', sub: 'Birth > HIV > Visit' },
  { code: 'ART-TPT-01', title: '៧. ថ្ងៃចាប់ផ្តើម/បញ្ឈប់ TPT ខុស', sub: 'DaStartTPT / DaEndTPT' },
  { code: 'ART-STS-01', title: '៨. ស្ថានភាពអ្នកជំងឺ/ផ្ទេរចេញ', sub: 'OffIn / Status' },
  { code: 'ART-LAB-03', title: '៩. លទ្ធផល VL / CD4 ខុសទម្រង់', sub: 'HIVLoad / CD4' },
  { code: 'ART-DUP-01', title: '១០. លេខ ART ស្ទួនលើ ClinicID', sub: 'Duplicate ART #' },
  { code: 'ART-VIS-01', title: '១១. ថ្ងៃមកពិនិត្យ/ណាត់ជួបខុស', sub: 'DatVisit / DaApp' },
  { code: 'ART-ARV-01', title: '១២. ការផ្តល់ថ្នាំ ARV មិនត្រឹមត្រូវ', sub: 'Drug / Qty' },
  { code: 'DQA-13', title: '១៣. Active តែមិនទាន់ចាប់ផ្តើម ART', sub: 'Active Pre-ART' },
  { code: 'ART-XTB-01', title: '១៤. កំណត់ត្រាគ្មានទម្រង់ចុះឈ្មោះ', sub: 'Orphaned Visit' },
  { code: 'ART-DUP-02', title: '១៥. មកពិនិត្យស្ទួនក្នុងថ្ងៃតែមួយ', sub: 'Duplicate Visit' },
  { code: 'DQA-16', title: '១៦. កុមារអាយុ ≥ ១៥ ឆ្នាំមិនទាន់ផ្ទេរ', sub: 'Pediatric ≥ 15' },
  { code: 'DQA-17', title: '១៧. បាត់មុខ LTFU គ្មានស្ថានភាព', sub: 'Overdue > 90d' },
  { code: 'ART-VIS-02', title: '១៨. ទម្ងន់ / កម្ពស់ខុសប្រក្រតី', sub: 'Weight / Height' },
  { code: 'ART-LAB-04', title: '១៩. ថ្ងៃយកសំណាកមុនថ្ងៃកំណើត', sub: 'DaCollect < DaBirth' },
  { code: 'ART-LNK-04', title: '២០. ផ្ទេរចូលខ្វះឈ្មោះមណ្ឌលដើម', sub: 'OffIn=1 / SiteName' },
];

function getDqaType(issueCode = '', category = '') {
  if (issueCode.startsWith('ART-DUP') || category === 'Duplicates') {
    return '5. ភាពត្រឹមត្រូវបច្ចេកទេស (Integrity & Uniqueness)';
  }
  if (COMPLETENESS_CODES.has(issueCode)) {
    return '2. ភាពពេញលេញ (Completeness)';
  }
  if (CONSISTENCY_CODES.has(issueCode)) {
    return '4. ភាពស៊ីសង្វាក់គ្នា (Consistency & Logic)';
  }
  if (TIMELINESS_CODES.has(issueCode)) {
    return '3. ភាពទាន់ពេលវេលា (Timeliness)';
  }
  return '1. ភាពត្រឹមត្រូវ (Accuracy & Validity)';
}

export function ArtDqDashboardView({ filters, isWidget = false }) {
  const [summary, setSummary] = useState(null);
  const [lineList, setLineList] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [dqFilters, setDqFilters] = useState({
    severity: '',
    category: '',
    issueCode: '',
    search: '',
  });
  const [selectedSiteCode, setSelectedSiteCode] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(dqFilters.search), 350);
    return () => clearTimeout(t);
  }, [dqFilters.search]);

  const baseParams = useMemo(() => {
    const p = {};
    if (filters?.provinceId) p.provinceId = filters.provinceId;
    if (filters?.odCode) p.odCode = filters.odCode;
    if (selectedSiteCode) p.siteCode = selectedSiteCode;
    else if (filters?.siteCode) p.siteCode = filters.siteCode;
    if (filters?.ageGroup) p.ageGroup = filters.ageGroup;
    if (filters?.sex) p.sex = filters.sex;
    return p;
  }, [filters, selectedSiteCode]);

  const loadSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    try {
      const data = await fetchDqSummary(baseParams);
      setSummary(data);
    } catch (err) {
      console.error('Failed to load ART DQ summary:', err);
    } finally {
      setIsLoadingSummary(false);
    }
  }, [baseParams]);

  const loadLineList = useCallback(
    async (page = 1) => {
      setIsLoadingList(true);
      try {
        const res = await fetchDqLineList({
          ...baseParams,
          severity: dqFilters.severity,
          category: dqFilters.category,
          issueCode: dqFilters.issueCode,
          search: debouncedSearch,
          page,
          limit: isWidget ? 10 : 50,
        });
        setLineList(res.rows || res.data || []);
        setPagination(
          res.pagination || {
            page: res.page || page,
            limit: res.limit || (isWidget ? 10 : 50),
            total: res.total || 0,
            totalPages: res.totalPages || 1,
          }
        );
      } catch (err) {
        console.error('Failed to load ART DQ line list:', err);
      } finally {
        setIsLoadingList(false);
      }
    },
    [baseParams, dqFilters.severity, dqFilters.category, dqFilters.issueCode, debouncedSearch, isWidget]
  );

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadLineList(1);
  }, [loadLineList]);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const url = getDqExcelExportUrl({ ...baseParams, ...dqFilters });
      await triggerFileDownload(url, `art-data-quality-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const kpis = summary?.kpis || summary || {};
  const byRule = useMemo(
    () => (summary?.byRule || []).map((r) => ({ ...r, dqaType: getDqaType(r.issueCode, r.category) })),
    [summary]
  );
  const byCategory = useMemo(() => {
    const map = new Map();
    for (const r of byRule) {
      map.set(r.dqaType, (map.get(r.dqaType) || 0) + Number(r.count || 0));
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [byRule]);
  const visibleRules = useMemo(
    () => (dqFilters.category ? byRule.filter((r) => r.dqaType === dqFilters.category) : byRule),
    [byRule, dqFilters.category]
  );

  const totalPatients = Number(kpis.totalPatients || 0);
  const patientsWithIssues = Number(kpis.patientsWithIssues || 0);
  const totalIssues = Number(kpis.totalIssues || 0);
  const bySiteTop = useMemo(
    () =>
      [...(summary?.bySite || [])]
        .sort((a, b) => Number(b.total || 0) - Number(a.total || 0))
        .slice(0, 15),
    [summary]
  );
  const byRuleChart = useMemo(
    () =>
      [...(summary?.byRule || [])]
        .map((r) => ({ ...r, issueCode: r.issueCode || r.code, count: Number(r.count || 0) }))
        .sort((a, b) => b.count - a.count),
    [summary]
  );
  const criticalIssues = Number(kpis.criticalIssues ?? kpis.criticalCount ?? 0);
  const warningIssues = Number(kpis.warningIssues ?? kpis.warningCount ?? 0);
  const cleanRate =
    totalPatients > 0 ? (((totalPatients - patientsWithIssues) / totalPatients) * 100).toFixed(1) : '0.0';

  const kpiCards = [
    {
      label: 'អ្នកជំងឺដែលបានពិនិត្យ',
      value: totalPatients.toLocaleString(),
      sub: 'កំណត់ត្រា PreART / ART',
      iconBg: 'bg-slate-100 text-slate-700',
      barColor: 'bg-slate-700',
      fillRatio: totalPatients > 0 ? 1 : 0.15,
      icon: Users,
    },
    {
      label: 'អ្នកជំងឺមានបញ្ហា',
      value: patientsWithIssues.toLocaleString(),
      sub: `${totalPatients > 0 ? ((patientsWithIssues / totalPatients) * 100).toFixed(1) : '0.0'}% នៃអ្នកជំងឺសរុប`,
      iconBg: 'bg-indigo-50 text-indigo-600',
      barColor: 'bg-indigo-500',
      fillRatio: totalPatients > 0 ? Math.min(1, patientsWithIssues / totalPatients) : 0.2,
      icon: FileWarning,
    },
    {
      label: 'បញ្ហាទិន្នន័យសរុប',
      value: totalIssues.toLocaleString(),
      sub: 'ក្នុងចំណោម ៣២ លក្ខខណ្ឌ',
      iconBg: 'bg-blue-50 text-blue-600',
      barColor: 'bg-blue-500',
      fillRatio: totalIssues > 0 ? 0.85 : 0.15,
      icon: AlertTriangle,
    },
    {
      label: 'បញ្ហាធ្ងន់ធ្ងរ',
      value: criticalIssues.toLocaleString(),
      sub: 'ចុចដើម្បីច្រោះ',
      iconBg: 'bg-rose-50 text-rose-600',
      barColor: 'bg-rose-500',
      fillRatio: totalIssues > 0 ? Math.min(1, criticalIssues / totalIssues) : 0.25,
      icon: ShieldAlert,
      onClick: () =>
        setDqFilters((prev) => ({
          ...prev,
          severity: prev.severity === 'Critical' ? '' : 'Critical',
        })),
      active: dqFilters.severity === 'Critical',
    },
    {
      label: 'បញ្ហាព្រមាន',
      value: warningIssues.toLocaleString(),
      sub: 'ចុចដើម្បីច្រោះ',
      iconBg: 'bg-amber-50 text-amber-600',
      barColor: 'bg-amber-500',
      fillRatio: totalIssues > 0 ? Math.min(1, warningIssues / totalIssues) : 0.25,
      icon: AlertTriangle,
      onClick: () =>
        setDqFilters((prev) => ({
          ...prev,
          severity: prev.severity === 'Warning' ? '' : 'Warning',
        })),
      active: dqFilters.severity === 'Warning',
    },
    {
      label: 'អត្រាទិន្នន័យត្រឹមត្រូវ',
      value: `${cleanRate}%`,
      sub: 'អ្នកជំងឺគ្មានបញ្ហា',
      iconBg: 'bg-emerald-50 text-emerald-600',
      barColor: 'bg-emerald-500',
      fillRatio: Math.max(0.1, Math.min(1, Number(cleanRate) / 100)),
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="flex-1 flex flex-col gap-4 px-4 sm:px-6 py-4">
      {isWidget && (
        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm">
          <span className="text-xs font-semibold text-slate-700">
            សង្ខេបគុណភាពទិន្នន័យ ART
          </span>
          <a
            href="../ART-Data-Quality/index.html"
            target="_top"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            បើកកម្មវិធីពេញ <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* DQA Rule #1 Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">ទម្រង់ចុះឈ្មោះដំបូង (Initial)</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {isLoadingSummary ? (
                <span className="inline-block h-7 w-24 rounded-md bg-slate-200 animate-pulse" />
              ) : (
                Number(kpis.totalInitial || 0).toLocaleString()
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">កំណត់ត្រាសរុប (tblaimain)</div>
          </div>
          <span className="p-2.5 rounded-xl bg-slate-100 text-slate-700">
            <Users className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">អ្នកជំងឺ ART ដែលមាន VCCT</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {isLoadingSummary ? (
                <span className="inline-block h-7 w-24 rounded-md bg-slate-200 animate-pulse" />
              ) : (
                totalIssues.toLocaleString()
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">DQA-01 • 5. ភាពត្រឹមត្រូវបច្ចេកទេស</div>
          </div>
          <span className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
            <Users className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">មណ្ឌលសុខភាព / ART</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {isLoadingSummary ? (
                <span className="inline-block h-7 w-16 rounded-md bg-slate-200 animate-pulse" />
              ) : (
                Number(kpis.affectedSites || 0).toLocaleString()
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">មណ្ឌលដែលមានទិន្នន័យ VCCT</div>
          </div>
          <span className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">មិនទាន់ភ្ជាប់ VCCT (Not Link)</div>
            <div className="text-2xl font-bold text-rose-600 tabular-nums mt-1">
              {isLoadingSummary ? (
                <span className="inline-block h-7 w-16 rounded-md bg-slate-200 animate-pulse" />
              ) : (
                Number(kpis.notLinkedCount || 0).toLocaleString()
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">VcctID = 0 ឬទទេ</div>
          </div>
          <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
            <ShieldAlert className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* 20 Individual Mini-Chart DQA Cards (Click to Filter Line List) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {DQA_20_CARDS.map((card, idx) => {
          const ruleData = (summary?.byRule || []).find((r) => (r.issueCode || r.code) === card.code);
          const count = Number(ruleData?.count || 0);
          const totalRef = Math.max(1, Number(kpis.totalInitial || totalIssues || 1));
          const pct = Math.min(100, Math.round((count / totalRef) * 100));
          const isSelected = dqFilters.issueCode === card.code;
          const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
          return (
            <button
              key={card.code}
              type="button"
              onClick={() =>
                setDqFilters((p) => ({
                  ...p,
                  issueCode: p.issueCode === card.code ? '' : card.code,
                }))
              }
              className={`text-left bg-white border rounded-2xl p-3.5 shadow-sm transition-all cursor-pointer ${
                isSelected
                  ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/40'
                  : 'border-slate-200/90 hover:border-slate-300 hover:shadow'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-[11px] font-bold text-slate-800 leading-snug line-clamp-2">
                  {card.title}
                </div>
                <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                  {isLoadingSummary ? '...' : count.toLocaleString()}
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-1">{card.sub}</div>
              <div className="mt-2.5 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${Math.max(count > 0 ? 4 : 0, pct)}%`, backgroundColor: color }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Clickable Site Chart */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-800">
            ចំនួនអ្នកជំងឺមាន VCCT តាមមណ្ឌល (ចុចលើក្រាហ្វដើម្បីច្រោះបញ្ជី)
          </h3>
          {selectedSiteCode && (
            <button
              type="button"
              onClick={() => setSelectedSiteCode('')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              សម្អាត ({selectedSiteCode})
            </button>
          )}
        </div>
        <div className="h-64">
          {isLoadingSummary ? (
            <div className="h-full bg-slate-50 rounded-xl animate-pulse" />
          ) : bySiteTop.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              មិនមានទិន្នន័យទេ
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySiteTop} margin={{ top: 8, right: 16, left: 0, bottom: 28 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="site_name"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={50}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar
                  dataKey="total"
                  name="ចំនួន"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry?.site_code) {
                      setSelectedSiteCode((prev) => (prev === entry.site_code ? '' : entry.site_code));
                    }
                  }}
                >
                  {bySiteTop.map((entry, idx) => (
                    <Cell
                      key={entry.site_code}
                      fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                      opacity={!selectedSiteCode || selectedSiteCode === entry.site_code ? 1 : 0.35}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Patient DQ Line List */}
      <div className="flex-1 flex flex-col bg-white border border-slate-200 rounded-xl p-4 shadow-sm min-h-[360px]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold text-slate-800">
            បញ្ជីអ្នកជំងឺមានបញ្ហាទិន្នន័យ ({pagination.total.toLocaleString()})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dqFilters.search}
                onChange={(e) => setDqFilters((p) => ({ ...p, search: e.target.value }))}
                placeholder="ស្វែងរក ClinicID / ART..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto border border-slate-100 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">មណ្ឌល</th>
                <th className="px-3 py-2.5 font-semibold">លេខកូដគ្លីនិក</th>
                <th className="px-3 py-2.5 font-semibold">លេខ ART</th>
                <th className="px-3 py-2.5 font-semibold">កូដ VCCT (Vcctcode)</th>
                <th className="px-3 py-2.5 font-semibold">លេខ VCCT (VcctID)</th>
                <th className="px-3 py-2.5 font-semibold">ភ្ជាប់ VCCT (Link)</th>
                <th className="px-3 py-2.5 font-semibold">ថ្ងៃមកពិនិត្យដំបូង</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lineList.map((row, idx) => {
                const detail = row.detail || '';
                const vcctCodeMatch = detail.match(/Vcctcode=([^,]+)/);
                const vcctIdMatch = detail.match(/VcctID=(.+)$/);
                const vcctCode = row.vcct_code || (vcctCodeMatch ? vcctCodeMatch[1].trim() : '-');
                const vcctId = row.vcct_id || (vcctIdMatch ? vcctIdMatch[1].trim() : '-');
                const isZeroOrNull = !vcctId || vcctId === '0' || vcctId === 'NULL' || vcctId === '-';
                return (
                  <tr key={`${row.site_code || row.siteCode}-${row.clinic_id || row.clinicId}-${idx}`} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-slate-700 font-medium whitespace-nowrap">
                      {row.site_name || row.siteName || row.site_code || row.siteCode}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-800 whitespace-nowrap">
                      {row.clinic_id || row.clinicId}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                      {row.art_num || row.artNumber || '-'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px]">
                        {vcctCode}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold ${isZeroOrNull
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                      >
                        {vcctId}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${isZeroOrNull
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                          }`}
                      >
                        {isZeroOrNull ? 'No' : 'Yes'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                      {row.record_date || '-'}
                    </td>
                  </tr>
                );
              })}
              {isLoadingList && lineList.length === 0 && (
                Array.from({ length: 16 }).map((_, i) => (
                  <tr key={`sk-${i}`}>
                    <td colSpan={7} className="px-3 py-3">
                      <div className="h-4 bg-slate-100 rounded animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              )}
              {!isLoadingList && lineList.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    មិនមានទិន្នន័យត្រូវគ្នាទេ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between mt-3 text-xs text-slate-600">
          <span>
            ទំព័រ {pagination.page} នៃ {pagination.totalPages || 1}
          </span>
          <div className="flex items-center gap-1">
            <button
              disabled={pagination.page <= 1 || isLoadingList}
              onClick={() => loadLineList(pagination.page - 1)}
              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={pagination.page >= (pagination.totalPages || 1) || isLoadingList}
              onClick={() => loadLineList(pagination.page + 1)}
              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

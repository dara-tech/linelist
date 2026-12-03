import React, { useEffect, useState, useCallback } from 'react';
import { X, Download, ChevronLeft, ChevronRight, Eye, Users, Table } from 'lucide-react';
import {
  fetchActiveArtTptLineList,
  fetchTptLineList,
  getActiveArtTptExcelExportUrl,
  getTptExcelExportUrl,
  triggerFileDownload,
} from '../../lib/api';
import { Button } from '../ui/button';
import { LoadingMark } from '../ui/loading';

const ACTIVE_TABS = [
  { id: 'all', label: 'ទាំងអស់' },
  { id: 'ever_tpt', label: 'ចាប់ផ្តើម TPT' },
  { id: 'completed', label: 'បានបញ្ចប់ TPT' },
  { id: 'ongoing', label: 'កំពុងបន្ត TPT' },
  { id: 'stopped', label: 'ផ្អាក TPT' },
  { id: 'never', label: 'មិនបានចាប់ផ្តើម TPT' },
];

const QUARTERLY_TABS = [
  { id: 'all', label: 'ទាំងអស់' },
  { id: '08_started_in_quarter', label: '08. ចាប់ផ្តើមក្នុងត្រីមាស' },
  { id: '10_4_start', label: '10.4 ចាប់ផ្តើម TPT' },
  { id: '10_5_complete', label: '10.5 បានបញ្ចប់ TPT' },
  { id: 'continuing', label: 'កំពុងបន្ត TPT' },
  { id: 'stopped', label: 'ផ្អាក TPT' },
];

const BADGE_STYLE = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  complete: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ongoing: 'bg-amber-50 text-amber-700 border-amber-200',
  continue: 'bg-amber-50 text-amber-700 border-amber-200',
  stopped: 'bg-orange-50 text-orange-700 border-orange-200',
  start: 'bg-sky-50 text-sky-700 border-sky-200',
  never: 'bg-rose-50 text-rose-700 border-rose-200',
};

const BADGE_TEXT = {
  completed: 'បានបញ្ចប់ TPT',
  complete: '10.5 បានបញ្ចប់ TPT',
  ongoing: 'កំពុងបន្ត TPT',
  continue: 'កំពុងបន្ត TPT',
  stopped: 'ផ្អាក TPT',
  start: 'ចាប់ផ្តើម (08 / 10.4)',
  never: 'មិនបានចាប់ផ្តើម TPT',
};

export function TptDrilldownModal({
  isOpen,
  mode = 'active', // 'active' | 'quarterly'
  initialFilter = 'all',
  baseFilters = {},
  onClose,
  onSelectPatient,
}) {
  const [selectedFilter, setSelectedFilter] = useState(initialFilter);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedFilter(initialFilter || 'all');
    }
  }, [isOpen, initialFilter]);

  const loadData = useCallback(
    async (page = 1) => {
      if (!isOpen) return;
      setLoading(true);
      try {
        if (mode === 'active') {
          const res = await fetchActiveArtTptLineList({
            ...baseFilters,
            activeStatus: selectedFilter,
            page,
            limit: 50,
          });
          if (res?.success) {
            setRows(res.data || []);
            setPagination(res.pagination || { page: 1, limit: 50, total: 0, totalPages: 1 });
          }
        } else {
          const res = await fetchTptLineList({
            ...baseFilters,
            indicator: selectedFilter,
            page,
            limit: 50,
          });
          if (res?.success) {
            setRows(res.data || []);
            setPagination(res.pagination || { page: 1, limit: 50, total: 0, totalPages: 1 });
          }
        }
      } catch (err) {
        console.error('Modal load error:', err);
      } finally {
        setLoading(false);
      }
    },
    [isOpen, mode, baseFilters, selectedFilter]
  );

  useEffect(() => {
    loadData(1);
  }, [loadData]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const tabs = mode === 'active' ? ACTIVE_TABS : QUARTERLY_TABS;
  const title = mode === 'active' ? 'បញ្ជីអ្នកជំងឺ ART សកម្ម' : 'បញ្ជីសកម្មភាពត្រីមាស TPT';

  const handleExport = async () => {
    setExporting(true);
    try {
      const url =
        mode === 'active'
          ? getActiveArtTptExcelExportUrl({ ...baseFilters, activeStatus: selectedFilter })
          : getTptExcelExportUrl({ ...baseFilters, indicator: selectedFilter });
      const fname =
        mode === 'active'
          ? `Active_ART_TPT_${selectedFilter}_${new Date().toISOString().slice(0, 10)}.xlsx`
          : `TPT_Quarterly_${selectedFilter}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      await triggerFileDownload(url, fname);
    } catch (err) {
      alert('ការទាញយក Excel បរាជ័យ៖ ' + (err.message || 'Error'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-[3px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col w-full max-w-6xl h-[86vh] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-sky-500/10 text-sky-700 flex items-center justify-center border border-sky-200/60 shrink-0">
              {mode === 'active' ? <Users className="h-4 w-4" /> : <Table className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 truncate">
                <span>{title}</span>
                <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full font-mono">
                  {(pagination.totalPatients ?? pagination.total ?? 0).toLocaleString()} នាក់
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="flex h-8 items-center gap-1.5 rounded-md border border-emerald-600 bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? 'កំពុងទាញ...' : 'Excel'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
              title="បិទ (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 px-5 py-2 border-b border-slate-100 bg-white shrink-0">
          {tabs.map((tab) => {
            const active = selectedFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--app-header-bar-bg)] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto relative">
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-lg">
                <LoadingMark className="h-6 w-6" />
                <span className="text-xs font-semibold text-slate-700">កំពុងទាញទិន្នន័យ...</span>
              </div>
            </div>
          )}

          <table className="w-full text-xs text-left">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-700 z-10">
              <tr>
                <th className="py-2.5 px-4 font-bold">មូលដ្ឋាន ART</th>
                <th className="py-2.5 px-3 font-bold">Clinic ID</th>
                <th className="py-2.5 px-3 font-bold">លេខ ART</th>
                <th className="py-2.5 px-3 font-bold">វ័យ / ភេទ</th>
                <th className="py-2.5 px-3 font-bold">
                  {mode === 'active' ? 'មកពិនិត្យចុងក្រោយ' : 'ថ្ងៃពិនិត្យ'}
                </th>
                <th className="py-2.5 px-3 font-bold">ឱសថ TPT</th>
                <th className="py-2.5 px-3 font-bold">ស្ថានភាព</th>
                <th className="py-2.5 px-3 font-bold text-right">ប្រវត្តិ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 && !loading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    មិនមានទិន្នន័យតាមលក្ខខណ្ឌនេះទេ
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const isMale = Number(r.sex) === 1;
                  const statusKey = mode === 'active' ? r.tpt_status : r.tpt_category;
                  const visitCol = mode === 'active' ? r.last_visit : r.visit_date;
                  return (
                    <tr
                      key={`${r.site_code}-${r.clinic_id}-${i}`}
                      onClick={() => onSelectPatient?.(r)}
                      className="hover:bg-sky-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-4">
                        <div className="font-semibold text-slate-800">{r.site_name}</div>
                        <div className="text-[10.5px] text-slate-400">
                          {r.site_code} • {r.province_name}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-sky-800">{r.clinic_id}</td>
                      <td className="py-2 px-3 font-mono text-slate-700">{r.art_num || '-'}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold border mr-1.5 ${
                            isMale
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-pink-50 text-pink-700 border-pink-200'
                          }`}
                        >
                          {isMale ? 'ប្រុស' : 'ស្រី'}
                        </span>
                        <span className="font-mono text-slate-700">
                          {r.age ?? '-'} ឆ្នាំ ({r.age_group})
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {visitCol || '-'}
                      </td>
                      <td className="py-2 px-3">
                        {r.drug_name && r.drug_name !== '-' ? (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold">
                            {r.drug_name}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap ${
                            BADGE_STYLE[statusKey] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {BADGE_TEXT[statusKey] || statusKey}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPatient?.(r);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-sky-700 hover:bg-sky-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>មើល</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-slate-200 bg-slate-50/80 text-xs shrink-0">
          <span className="text-slate-600">
            ទំព័រទី <strong>{pagination.page}</strong> នៃ <strong>{pagination.totalPages}</strong> (សរុប{' '}
            {(pagination.total || 0).toLocaleString()} កំណត់ត្រា)
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadData(pagination.page - 1)}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              មុន
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => loadData(pagination.page + 1)}
              className="h-7 px-2 text-xs"
            >
              បន្ទាប់
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

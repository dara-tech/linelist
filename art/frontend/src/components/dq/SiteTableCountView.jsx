import React, { useState, useEffect, useMemo } from 'react';
import { Database, Download, Search, Table as TableIcon } from 'lucide-react';
import { fetchSiteTableCounts } from '../../lib/api';

export function SiteTableCountView({ filters }) {
  const siteCode = filters?.siteCode || '';
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!siteCode) {
      setRows([]);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    fetchSiteTableCounts(siteCode)
      .then((res) => {
        if (!cancelled) setRows(res?.rows || []);
      })
      .catch((err) => {
        console.error('Failed to load site table counts:', err);
        if (!cancelled) setRows([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [siteCode]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => String(r.table_name || '').toLowerCase().includes(q));
  }, [rows, search]);

  const totalRows = useMemo(
    () => filteredRows.reduce((sum, r) => sum + Number(r.row_count || 0), 0),
    [filteredRows]
  );

  const handleExportCsv = () => {
    const header = 'site_code,table_name,row_count\n';
    const body = filteredRows
      .map((r) => `${siteCode},"${String(r.table_name || '').replace(/"/g, '""')}",${Number(r.row_count || 0)}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `site-${siteCode || 'all'}-table-counts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col gap-4 px-4 sm:px-6 py-4">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">មណ្ឌលសុខភាព (Site Code)</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {siteCode || 'សូមជ្រើសរើសមណ្ឌល'}
            </div>
          </div>
          <span className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
            <Database className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">ចំនួនតារាង (Tables)</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {isLoading ? '...' : filteredRows.length.toLocaleString()}
            </div>
          </div>
          <span className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <TableIcon className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">កំណត់ត្រាសរុប (Total Rows)</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {isLoading ? '...' : totalRows.toLocaleString()}
            </div>
          </div>
          <span className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
            <Database className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* Table Card */}
      <div className="flex-1 flex flex-col bg-white border border-slate-200 rounded-xl p-4 shadow-sm min-h-[380px]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold text-slate-800">
            ចំនួនទិន្នន័យតាមតារាង ({filteredRows.length})
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ស្វែងរកឈ្មោះតារាង..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto border border-slate-100 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 sticky top-0">
              <tr>
                <th className="px-3 py-2.5 font-semibold w-16">#</th>
                <th className="px-3 py-2.5 font-semibold">ឈ្មោះតារាង (Table Name)</th>
                <th className="px-3 py-2.5 font-semibold text-right">ចំនួនជួរ (Row Count)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!siteCode ? (
                <tr>
                  <td colSpan={3} className="px-3 py-10 text-center text-slate-400">
                    សូមជ្រើសរើសមណ្ឌលសុខភាព (Site) នៅរបារខាងលើ
                  </td>
                </tr>
              ) : isLoading ? (
                Array.from({ length: 12 }).map((_, i) => (
                  <tr key={`sk-${i}`}>
                    <td colSpan={3} className="px-3 py-3">
                      <div className="h-4 bg-slate-100 rounded animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-10 text-center text-slate-400">
                    មិនមានទិន្នន័យទេ
                  </td>
                </tr>
              ) : (
                filteredRows.map((r, idx) => (
                  <tr key={r.table_name} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="px-3 py-2 font-mono text-slate-800">{r.table_name}</td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                      {Number(r.row_count || 0).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

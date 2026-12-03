import React, { useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
} from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, Eye, ArrowUpDown } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { Button } from '../ui/button';
import { LoadingMark } from '../ui/loading';

const STATUS_TABS = [
  { id: 'all', label: 'ទាំងអស់' },
  { id: 'never', label: 'មិនបានចាប់ផ្តើម TPT' },
  { id: 'ongoing', label: 'កំពុងបន្ត TPT' },
  { id: 'completed', label: 'បានបញ្ចប់ TPT' },
  { id: 'stopped', label: 'ផ្អាក TPT' },
  { id: 'started_08_in_q', label: '08. ចាប់ផ្តើមក្នុងត្រីមាស' },
  { id: 'started_in_q', label: '10.4 ចាប់ផ្តើម TPT' },
  { id: 'completed_in_q', label: '10.5 បានបញ្ចប់ TPT' },
];

const BADGE_STYLE = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ongoing: 'bg-amber-50 text-amber-700 border-amber-200',
  stopped: 'bg-orange-50 text-orange-700 border-orange-200',
  never: 'bg-rose-50 text-rose-700 border-rose-200',
};

const BADGE_TEXT = {
  completed: 'បានបញ្ចប់ TPT',
  ongoing: 'កំពុងបន្ត TPT',
  stopped: 'ផ្អាក TPT',
  never: 'មិនបានចាប់ផ្តើម TPT',
};

export function ActiveArtTptLineListView({
  kpis,
  rows = [],
  pagination = { page: 1, limit: 50, total: 0, totalPages: 1 },
  isLoading,
  activeStatus = 'all',
  onSelectStatus,
  onPageChange,
  onSelectPatient,
}) {
  const [sorting, setSorting] = useState([]);

  const columns = useMemo(
    () => [
      {
        accessorKey: 'site_name',
        header: 'មូលដ្ឋាន ART',
        cell: (info) => {
          const r = info.row.original;
          return (
            <div className="min-w-[140px]">
              <div className="text-xs font-semibold text-slate-800 truncate">{r.site_name}</div>
              <div className="text-[10.5px] text-slate-400">
                {r.site_code} • {r.province_name}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'clinic_id',
        header: 'Clinic ID',
        cell: (info) => (
          <span className="font-mono text-xs font-bold text-sky-800">{info.getValue()}</span>
        ),
      },
      {
        accessorKey: 'art_num',
        header: 'លេខ ART',
        cell: (info) => (
          <span className="font-mono text-xs text-slate-700">{info.getValue() || '-'}</span>
        ),
      },
      {
        accessorKey: 'age_group',
        header: 'វ័យ / ភេទ',
        cell: (info) => {
          const r = info.row.original;
          const isMale = Number(r.sex) === 1;
          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span
                className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold border ${
                  isMale
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-pink-50 text-pink-700 border-pink-200'
                }`}
              >
                {isMale ? 'ប្រុស' : 'ស្រី'}
              </span>
              <span className="text-xs font-mono text-slate-700">
                {r.age ?? '-'} ឆ្នាំ ({r.age_group})
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: 'da_art',
        header: 'ថ្ងៃចាប់ផ្តើម ART',
        cell: (info) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {info.getValue() || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'last_visit',
        header: 'មកពិនិត្យចុងក្រោយ',
        cell: (info) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {info.getValue() || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'drug_name',
        header: 'ឱសថ TPT',
        cell: (info) => {
          const val = info.getValue();
          return val && val !== '-' ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
              {val}
            </span>
          ) : (
            <span className="text-xs text-slate-400">-</span>
          );
        },
      },
      {
        accessorKey: 'tpt_status',
        header: 'ស្ថានភាព TPT ក្នុង ART សកម្ម',
        cell: (info) => {
          const st = info.getValue();
          const r = info.row.original;
          return (
            <div className="flex flex-col gap-0.5">
              <span
                className={`inline-flex w-fit items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap ${
                  BADGE_STYLE[st] || 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {BADGE_TEXT[st] || st}
              </span>
              {r.reason && (
                <span className="text-[10px] text-rose-600 truncate max-w-[160px]" title={r.reason}>
                  {r.reason}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        cell: (info) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectPatient?.(info.row.original);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-sky-700 hover:bg-sky-50 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>ប្រវត្តិ</span>
          </button>
        ),
      },
    ],
    [onSelectPatient]
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="flex-1 flex flex-col gap-3 px-4 py-3 min-h-0 overflow-y-auto bg-slate-50/60">
      {/* Status Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-xl px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = activeStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectStatus?.(tab.id)}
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

        <span className="text-xs font-semibold text-slate-500">
          សរុប {(pagination.total || 0).toLocaleString()} នាក់
          {kpis ? ` / ${(kpis.activeTotal || 0).toLocaleString()} ART សកម្ម` : ''}
        </span>
      </div>

      {/* Table */}
      <div className="flex-1 flex flex-col bg-white border border-slate-200/90 rounded-xl shadow-2xs overflow-hidden min-h-[360px]">
        <div className="flex-1 overflow-auto relative">
          {isLoading && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/10 backdrop-blur-[2px] transition-all duration-200">
              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white/95 px-6 py-4 shadow-2xl shadow-slate-900/10 backdrop-blur-md">
                <LoadingMark className="h-7 w-7" />
                <span className="text-[14px] font-semibold text-slate-800 tracking-tight">
                  កំពុងទាញបញ្ជីអ្នកជំងឺ ART សកម្ម...
                </span>
              </div>
            </div>
          )}

          <Table>
            <TableHeader className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200">
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className="text-[11.5px] font-bold text-slate-700 py-2.5 px-3 cursor-pointer select-none whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && header.id !== 'actions' && (
                          <ArrowUpDown className="h-3 w-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-32 text-center text-xs text-slate-400">
                    មិនមានអ្នកជំងឺ ART សកម្មតាមលក្ខខណ្ឌត្រងនេះទេ
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    onClick={() => onSelectPatient?.(row.original)}
                    className="hover:bg-sky-50/40 cursor-pointer border-b border-slate-100"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="py-2 px-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 bg-slate-50/70 text-xs">
          <span className="text-slate-600">
            ទំព័រទី <strong>{pagination.page}</strong> នៃ <strong>{pagination.totalPages}</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || isLoading}
              onClick={() => onPageChange?.(pagination.page - 1)}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              មុន
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || isLoading}
              onClick={() => onPageChange?.(pagination.page + 1)}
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

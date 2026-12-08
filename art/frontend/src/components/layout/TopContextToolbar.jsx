import React, { useState, useMemo } from 'react';
import {
  Building2,
  Calendar,
  ChevronDown,
  Download,
  RefreshCw,
  Search,
  X,
  Play,
  LayoutDashboard,
  Users,
  Table,
} from 'lucide-react';
import nchadsLogo from '../../assets/nchads-logo.png';
import { OrgUnitTreeModal } from '../modals/OrgUnitTreeModal';
import { PeriodGridModal } from '../modals/PeriodGridModal';
import { Select } from '../ui/select';
import { cn } from '../../lib/utils';

const VIEW_TABS = [
  { id: 'dashboard', label: 'ផ្ទាំងវិភាគ', Icon: LayoutDashboard },
  { id: 'active_linelist', label: 'ART សកម្ម', Icon: Users },
  { id: 'linelist', label: 'ត្រីមាស', Icon: Table },
];

export function TopContextToolbar({
  filters,
  onChangeFilter,
  onBatchChangeFilter,
  onResetFilters,
  provinces = [],
  ods = [],
  sites = [],
  onRefresh,
  onExportExcel,
  isExporting = false,
  isLoading = false,
  activeView = 'dashboard',
  onSelectView,
  isDq = false,
  isTableCount = false,
}) {
  const [isOrgModalOpen, setIsOrgModalOpen] = useState(false);
  const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);

  const selectedSite = sites.find((s) => String(s.site_code) === String(filters.siteCode));
  const selectedOd = ods.find((o) => String(o.od_code) === String(filters.odCode));
  const selectedProv = provinces.find((p) => String(p.id) === String(filters.provinceId));

  const orgLabel = selectedSite
    ? selectedSite.site_name
    : selectedOd
      ? `ស្រុកប្រតិបត្តិ៖ ${selectedOd.name_kh || selectedOd.name_en}`
      : selectedProv
        ? `ខេត្ត៖ ${selectedProv.province_kh || selectedProv.province_en}`
        : 'គ្រប់ទីតាំង (ទូទាំងប្រទេស)';

  const periodLabel = useMemo(() => {
    if (!filters.dateFrom || !filters.dateTo) return 'គ្រប់កាលបរិច្ឆេទ';
    const qMatch = filters.dateFrom.match(/^(\d{4})-(01|04|07|10)-01$/);
    const qEndMap = { '01': '03-31', '04': '06-30', '07': '09-30', '10': '12-31' };
    if (qMatch && filters.dateTo === `${qMatch[1]}-${qEndMap[qMatch[2]]}`) {
      const qNum = { '01': '១', '04': '២', '07': '៣', '10': '៤' }[qMatch[2]];
      return `ត្រីមាសទី ${qNum} ឆ្នាំ ${qMatch[1]}`;
    }
    const mMatch = filters.dateFrom.match(/^(\d{4})-(\d{2})-01$/);
    if (mMatch && filters.dateTo.startsWith(`${mMatch[1]}-${mMatch[2]}`)) {
      const khMonths = [
        'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
        'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ',
      ];
      const mIdx = parseInt(mMatch[2], 10) - 1;
      if (khMonths[mIdx]) return `ខែ${khMonths[mIdx]} ឆ្នាំ ${mMatch[1]}`;
    }
    if (
      filters.dateFrom.endsWith('-01-01') &&
      filters.dateTo.endsWith('-12-31') &&
      filters.dateFrom.slice(0, 4) === filters.dateTo.slice(0, 4)
    ) {
      return `ឆ្នាំ ${filters.dateFrom.slice(0, 4)}`;
    }
    return `${filters.dateFrom} ដល់ ${filters.dateTo}`;
  }, [filters.dateFrom, filters.dateTo]);

  return (
    <div className="w-full border-b border-slate-200/90 bg-white px-3.5 py-2 shrink-0 shadow-2xs">
      <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
        {/* Left: Brand + Filters */}
        <div className="flex flex-1 flex-wrap items-center gap-1.5 min-w-0">
          {/* Compact Brand */}
          <div className="flex items-center gap-1.5 pr-2 mr-0.5 border-r border-slate-200 shrink-0" title="ផ្ទាំងវិភាគ TPT">
            <img src={nchadsLogo} alt="NCHADS Logo" className="h-6 w-6 object-contain shrink-0" />

          </div>

          {/* Org Unit Trigger */}
          <button
            type="button"
            onClick={() => setIsOrgModalOpen(true)}
            className={cn(
              'app-filter-control flex h-8 w-auto max-w-[260px] shrink-0 items-center justify-between gap-1.5 whitespace-nowrap rounded-md border bg-white px-2.5 py-1 text-[12.5px] font-normal transition-colors text-left outline-none cursor-pointer',
              filters.siteCode || filters.odCode || filters.provinceId
                ? 'border-[var(--app-header-bar-bg)] bg-sky-50/60 text-[var(--app-header-bar-bg)] font-semibold'
                : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            )}
            title={orgLabel}
          >
            <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{orgLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          </button>

          {/* Period Trigger */}
          {!isTableCount && (
          <button
            type="button"
            onClick={() => setIsPeriodModalOpen(true)}
            className={cn(
              'app-filter-control flex h-8 w-auto max-w-[220px] shrink-0 items-center justify-between gap-1.5 whitespace-nowrap rounded-md border bg-white px-2.5 py-1 text-[12.5px] font-normal transition-colors text-left outline-none cursor-pointer',
              'border-[var(--app-header-bar-bg)] bg-sky-50/60 text-[var(--app-header-bar-bg)] font-semibold'
            )}
            title={periodLabel}
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--app-header-bar-bg)] shrink-0" />
            <span className="truncate">{periodLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          </button>
          )}

          {/* Regimen Dropdown (hidden in DQ mode) */}
          {!isDq && (
          <Select
            value={filters.drugName || ''}
            onValueChange={(val) => onChangeFilter('drugName', val)}
            options={[
              { value: '', label: 'គ្រប់ឱសថ' },
              { value: '3HP', label: '3HP' },
              { value: '6H', label: '6H' },
              { value: '3RH', label: '3RH' },
            ]}
            placeholder="គ្រប់ឱសថ"
            className={cn(
              'w-auto shrink-0 whitespace-nowrap px-2.5 text-[12.5px]',
              filters.drugName &&
              'border-[var(--app-header-bar-bg)] font-semibold text-[var(--app-header-bar-bg)] bg-sky-50/60'
            )}
          />
          )}

          {/* Age Group Dropdown (hidden in DQ mode) */}
          {!isDq && (
          <Select
            value={filters.ageGroup || ''}
            onValueChange={(val) => onChangeFilter('ageGroup', val)}
            options={[
              { value: '', label: 'គ្រប់វ័យ' },
              { value: '15+', label: 'ពេញវ័យ 15+' },
              { value: '≤14', label: 'កុមារ ≤14' },
            ]}
            placeholder="គ្រប់វ័យ"
            className={cn(
              'w-auto shrink-0 whitespace-nowrap px-2.5 text-[12.5px]',
              filters.ageGroup &&
              'border-[var(--app-header-bar-bg)] font-semibold text-[var(--app-header-bar-bg)] bg-sky-50/60'
            )}
          />
          )}

          {/* Sex Dropdown */}
          {!isTableCount && (
          <Select
            value={filters.sex ?? ''}
            onValueChange={(val) => onChangeFilter('sex', val)}
            options={[
              { value: '', label: 'គ្រប់ភេទ' },
              { value: '1', label: 'ប្រុស' },
              { value: '0', label: 'ស្រី' },
            ]}
            placeholder="គ្រប់ភេទ"
            className={cn(
              'w-auto shrink-0 whitespace-nowrap px-2.5 text-[12.5px]',
              (filters.sex === '0' || filters.sex === '1') &&
              'border-[var(--app-header-bar-bg)] font-semibold text-[var(--app-header-bar-bg)] bg-sky-50/60'
            )}
          />
          )}

          {/* Search */}
          <div className="relative flex items-center shrink-0">
            <Search className="absolute left-2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={filters.search || ''}
              onChange={(e) => onChangeFilter('search', e.target.value)}
              placeholder="ស្វែងរក ID..."
              className="h-8 w-24 xl:w-28 rounded-md border border-slate-200 bg-white pl-7 pr-5 text-[12.5px] text-slate-800 placeholder:text-slate-400 hover:border-slate-300 focus:border-[var(--app-header-bar-bg)] focus:outline-none"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onChangeFilter('search', '')}
                className="absolute right-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Reset Filters */}
          {(filters.provinceId || filters.odCode || filters.siteCode || filters.drugName || filters.ageGroup || filters.sex || filters.search || (filters.indicator && filters.indicator !== 'all')) && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-8 px-2 rounded-md border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              title="សម្អាតតម្រង"
            >
              សម្អាត
            </button>
          )}

          {/* Run Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="flex h-8 items-center gap-1.5 rounded-md bg-[var(--app-header-bar-bg)] px-2.5 py-1 text-[12.5px] font-semibold text-white shadow-xs hover:bg-[var(--app-header-bar-bg-hover)] transition-all cursor-pointer active:scale-95 shrink-0 disabled:opacity-70"
            title="ដំណើរការទាញយកទិន្នន័យ"
          >
            {isLoading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>ដំណើរការ</span>
          </button>
        </div>

        {/* Right: View Switcher + Excel */}
        <div className="flex shrink-0 items-center gap-1.5">
          {!isDq && onSelectView && (
            <div className="flex h-8 items-center gap-0.5 rounded-md bg-slate-100 p-0.5 text-xs">
              {VIEW_TABS.map(({ id, label, Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectView(id)}
                    className={`inline-flex h-7 items-center gap-1 px-2.5 rounded-sm text-[12px] font-semibold transition-all cursor-pointer whitespace-nowrap ${active
                        ? 'bg-white text-[var(--app-header-bar-bg)] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!isTableCount && (
          <button
            type="button"
            onClick={onExportExcel}
            disabled={isExporting}
            className="flex h-8 items-center gap-1 rounded-md border border-emerald-600 bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            title="ទាញយកបញ្ជីឈ្មោះ TPT ជា Excel"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'កំពុងទាញ...' : 'Excel'}</span>
          </button>
          )}
        </div>
      </div>

      <OrgUnitTreeModal
        isOpen={isOrgModalOpen}
        onClose={() => setIsOrgModalOpen(false)}
        provinces={provinces}
        ods={ods}
        sites={sites}
        selectedProvinceId={filters.provinceId}
        selectedOdCode={filters.odCode}
        selectedSiteCode={filters.siteCode}
        onSelectOrgUnit={(provId, odCode, siteCode) => {
          if (onBatchChangeFilter) {
            onBatchChangeFilter({ provinceId: provId, odCode, siteCode });
          }
        }}
      />

      <PeriodGridModal
        isOpen={isPeriodModalOpen}
        onClose={() => setIsPeriodModalOpen(false)}
        dateFrom={filters.dateFrom}
        dateTo={filters.dateTo}
        onSelectPeriod={(from, to) => {
          if (onBatchChangeFilter) {
            onBatchChangeFilter({ dateFrom: from, dateTo: to });
          }
        }}
      />
    </div>
  );
}

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Table, LayoutDashboard, ShieldCheck, FileSpreadsheet, Building2, RefreshCw, Loader2 } from 'lucide-react';
import nchadsLogo from './assets/nchads-logo.png';
import { TopContextToolbar } from './components/layout/TopContextToolbar';
import { KPISummary } from './components/linelist/KPISummary';
import { DataTable, ALL_COLUMNS } from './components/linelist/DataTable';
import { RecordDetailSheet } from './components/linelist/RecordDetailSheet';
import { GroupDashboard } from './components/analysis/GroupDashboard';
import { DataQualityDashboard } from './components/analysis/DataQualityDashboard';
import { ArtVcctSummaryReport } from './components/reports/ArtVcctSummaryReport';
import { ArtVcctSiteReport } from './components/reports/ArtVcctSiteReport';
import { fetchHierarchy, fetchMetadata, fetchVCCTLineList, getExcelExportUrl, triggerFileDownload } from './lib/api';

const VALID_VIEWS = new Set(['linelist', 'analysis', 'data_quality', 'provincial_report', 'site_report']);

export default function App() {
  const isDashboardWidget = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('dashboardItemId');
  }, []);

  const [activeView, setActiveView] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const requestedView = params.get('view');
      if (requestedView && VALID_VIEWS.has(requestedView)) {
        return requestedView;
      }
      if (params.has('dashboardItemId')) {
        return 'analysis';
      }
    }
    return 'linelist';
  });

  const [hierarchy, setHierarchy] = useState({ provinces: [], ods: [], sites: [] });
  const [metadata, setMetadata] = useState({ targetGroups: [], patientTypes: [] });
  const [lineListData, setLineListData] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [kpis, setKpis] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // Column visibility state
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const map = {};
    ALL_COLUMNS.forEach((col) => {
      map[col.id] = true;
    });
    return map;
  });

  // Default to current month period (DHIS2 standard)
  const currentPeriod = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const daysInMonth = new Date(y, now.getMonth() + 1, 0).getDate();
    return {
      dateFrom: `${y}-${m}-01`,
      dateTo: `${y}-${m}-${String(daysInMonth).padStart(2, '0')}`,
    };
  }, []);

  // Filters
  const [filters, setFilters] = useState(() => ({
    provinceId: '',
    odCode: '',
    siteCode: '',
    dateFrom: currentPeriod.dateFrom,
    dateTo: currentPeriod.dateTo,
    targetGroupId: '',
    sex: '',
    hivResult: '',
    rtriResult: '',
    unlinkedOnly: '',
    linkedOnly: '',
    historyOfTest: '',
    search: '',
  }));

  // Selected Record for Drawer
  const [selectedRecord, setSelectedRecord] = useState(null);

  // Refresh trigger counter that increments on manual Run/Refresh click or filter changes
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Auto-expand parent DHIS2 Dashboard card & iframe to full remaining viewport height
  useEffect(() => {
    if (!isDashboardWidget) return;

    let observer = null;
    let parentWin = null;
    let isUpdating = false;

    const expandDashboardCard = () => {
      if (isUpdating) return;
      try {
        const frame = window.frameElement;
        if (!frame) return;
        const parentDoc = frame.ownerDocument;
        parentWin = parentDoc?.defaultView || window.parent;
        if (!parentWin) return;

        let gridItem = frame.parentElement;
        const ancestors = [];
        while (gridItem && gridItem !== parentDoc.body) {
          ancestors.push(gridItem);
          if (
            gridItem.classList?.contains('react-grid-item') ||
            gridItem.getAttribute('data-test')?.includes('dashboard-item')
          ) {
            break;
          }
          gridItem = gridItem.parentElement;
        }

        const hasGridItem =
          gridItem &&
          gridItem !== parentDoc.body &&
          (gridItem.classList?.contains('react-grid-item') ||
            gridItem.getAttribute('data-test')?.includes('dashboard-item'));

        if (
          hasGridItem &&
          (gridItem.classList.contains('resizing') ||
            gridItem.classList.contains('react-draggable-dragging'))
        ) {
          return;
        }

        const viewportH = parentWin.innerHeight || 800;
        const frameRect = frame.getBoundingClientRect();
        const frameTopInDoc = frameRect.top + (parentWin.scrollY || 0);
        const topOffset = Math.min(Math.max(frameTopInDoc, 64), 220);
        const targetFrameH = Math.max(560, Math.floor(viewportH - topOffset - 16));

        isUpdating = true;

        if (Math.abs(frameRect.height - targetFrameH) > 8) {
          frame.style.height = `${targetFrameH}px`;
          frame.style.minHeight = `${targetFrameH}px`;
        }

        for (const el of ancestors) {
          if (el !== gridItem) {
            if (el.style.height !== '100%') el.style.height = '100%';
            if (el.style.minHeight !== `${targetFrameH}px`) {
              el.style.minHeight = `${targetFrameH}px`;
            }
          }
        }

        if (hasGridItem) {
          const itemRect = gridItem.getBoundingClientRect();
          const headerOffset = Math.max(0, Math.round(frameRect.top - itemRect.top));
          const targetCardH = targetFrameH + headerOffset;

          if (Math.abs(itemRect.height - targetCardH) > 8) {
            gridItem.style.height = `${targetCardH}px`;
            gridItem.style.minHeight = `${targetCardH}px`;
          }

          const gridLayout = gridItem.parentElement;
          if (gridLayout && gridLayout.classList?.contains('react-grid-layout')) {
            const layoutRect = gridLayout.getBoundingClientRect();
            const relativeTop = Math.max(0, Math.round(itemRect.top - layoutRect.top));
            const neededLayoutH = relativeTop + targetCardH + 24;
            if (parseFloat(gridLayout.style.minHeight || '0') < neededLayoutH) {
              gridLayout.style.minHeight = `${neededLayoutH}px`;
            }
          }

          if (!observer && typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(() => expandDashboardCard());
            observer.observe(gridItem, { attributes: true, attributeFilter: ['style', 'class'] });
          }
        }
      } catch (_) {
        // Ignore if cross-origin
      } finally {
        isUpdating = false;
      }
    };

    expandDashboardCard();
    const t1 = setTimeout(expandDashboardCard, 150);
    const t2 = setTimeout(expandDashboardCard, 600);
    const t3 = setTimeout(expandDashboardCard, 1500);

    try {
      parentWin = window.frameElement?.ownerDocument?.defaultView || window.parent;
      parentWin?.addEventListener('resize', expandDashboardCard);
    } catch (_) {}

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (observer) observer.disconnect();
      try {
        parentWin?.removeEventListener('resize', expandDashboardCard);
      } catch (_) {}
    };
  }, [isDashboardWidget]);

  // Initial metadata
  useEffect(() => {
    async function initMeta() {
      try {
        const [hier, meta] = await Promise.all([fetchHierarchy(), fetchMetadata()]);
        if (hier) setHierarchy(hier);
        if (meta) setMetadata(meta);
      } catch (err) {
        console.warn('Initial metadata load error:', err);
      }
    }
    initMeta();
  }, []);

  // Fetch Line List records (50 per page)
  const loadRecords = useCallback(
    async (page = 1) => {
      setIsLoading(true);
      try {
        const res = await fetchVCCTLineList({
          ...filters,
          page,
          limit: 50,
        });

        if (res && res.success) {
          setLineListData(res.data || []);
          setPagination(res.pagination || { page: 1, limit: 50, total: res.data?.length || 0, totalPages: 1 });
          if (res.kpis) setKpis(res.kpis);
        }
      } catch (err) {
        console.error('Failed to load line list:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    loadRecords(1);
  }, [loadRecords]);

  const handleRun = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
    if (activeView === 'linelist') {
      loadRecords(1);
    }
  }, [activeView, loadRecords]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleBatchFilterChange = (newFilters) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleResetFilters = () => {
    setFilters({
      provinceId: '',
      odCode: '',
      siteCode: '',
      dateFrom: currentPeriod.dateFrom,
      dateTo: currentPeriod.dateTo,
      targetGroupId: '',
      sex: '',
      hivResult: '',
      rtriResult: '',
      unlinkedOnly: '',
      linkedOnly: '',
      historyOfTest: '',
      search: '',
    });
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleToggleColumn = (id) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [id]: prev[id] === false ? true : false,
    }));
  };

  const handleResetColumns = () => {
    const map = {};
    ALL_COLUMNS.forEach((col) => {
      map[col.id] = true;
    });
    setVisibleColumns(map);
  };

  const handleApplyColumns = (newMap) => {
    setVisibleColumns(newMap);
  };

  const handleExportLineListExcel = async () => {
    setIsExportingExcel(true);
    try {
      const url = getExcelExportUrl(filters);
      const filename = `VCCT_LineList_${new Date().toISOString().slice(0, 10)}.xlsx`;
      await triggerFileDownload(url, filename);
    } catch (err) {
      console.error('Export Excel failed:', err);
      alert('ការទាញយក Excel បរាជ័យ៖ ' + (err.message || 'Error'));
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div
      className={`flex flex-col bg-[var(--app-canvas)] font-sans text-slate-900 ${
        isDashboardWidget ? 'h-screen overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Main App Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* Top Context Toolbar with Pill Selectors & Modal Popups (npdcapture pattern) */}
        <TopContextToolbar
          filters={filters}
          onChangeFilter={handleFilterChange}
          onBatchChangeFilter={handleBatchFilterChange}
          onResetFilters={handleResetFilters}
          provinces={hierarchy.provinces}
          ods={hierarchy.ods}
          sites={hierarchy.sites}
          targetGroups={metadata.targetGroups}
          onRefresh={handleRun}
          totalRecords={pagination.total}
          activeView={activeView}
          columns={ALL_COLUMNS}
          visibleColumns={visibleColumns}
          onToggleColumn={handleToggleColumn}
          onResetColumns={handleResetColumns}
          onApplyColumns={handleApplyColumns}
        />

        {/* Compact Navigation & Action Sub-Header */}
        <div className="w-full border-b border-slate-200/90 bg-white px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <img src={nchadsLogo} alt="NCHADS Logo" className="h-6 w-6 object-contain shrink-0" />
            <span className="text-[13px] font-bold text-slate-800 tracking-tight">VCCT</span>
            {activeView === 'linelist' && pagination.total !== undefined && (
              <span className="text-[11px] font-bold tabular-nums text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                {pagination.total.toLocaleString()} កំណត់ត្រា
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 text-xs">
              {[
                { id: 'linelist', label: 'បញ្ជីឈ្មោះ', Icon: Table },
                { id: 'analysis', label: 'វិភាគតាមក្រុម', Icon: LayoutDashboard },
                { id: 'data_quality', label: 'គុណភាពទិន្នន័យ', Icon: ShieldCheck },
                { id: 'provincial_report', label: 'របាយការណ៍ខេត្ត', Icon: FileSpreadsheet },
                { id: 'site_report', label: 'របាយការណ៍មូលដ្ឋាន', Icon: Building2 },
              ].map(({ id, label, Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveView(id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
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

            {activeView === 'linelist' && (
              <>
                <button
                  type="button"
                  onClick={handleRun}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all text-xs font-medium shadow-2xs cursor-pointer active:scale-95 disabled:opacity-70"
                  title="ទាញទិន្នន័យឡើងវិញ (Refresh)"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-slate-400 ${isLoading ? 'animate-spin text-sky-500' : ''}`} />
                  <span>{isLoading ? 'កំពុងទាញ...' : 'ផ្ទុកឡើងវិញ'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportLineListExcel}
                  disabled={isExportingExcel}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-emerald-600 bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-700 shadow-2xs transition-all cursor-pointer active:scale-95 disabled:opacity-75 disabled:cursor-not-allowed"
                  title="ទាញយកកំណត់ត្រាទាំងអស់ជា Excel"
                >
                  {isExportingExcel ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5 text-white" />
                  )}
                  <span>{isExportingExcel ? 'កំពុងបង្កើត...' : 'Excel'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {activeView === 'linelist' ? (
          <div className="flex-1 flex flex-col min-h-0 bg-slate-50/50">

            {/* Scrollable Workspace: KPI cards + Line List Table */}
            <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
              <KPISummary
                kpis={kpis}
                filters={filters}
                onChangeFilter={handleFilterChange}
                onBatchChangeFilter={handleBatchFilterChange}
                onResetPresets={() => {
                  setFilters((prev) => ({
                    ...prev,
                    hivResult: '',
                    rtriResult: '',
                    unlinkedOnly: '',
                    linkedOnly: '',
                    historyOfTest: '',
                  }));
                  setRefreshTrigger((prev) => prev + 1);
                }}
              />

              <main className="flex-1 flex flex-col min-h-0 px-4 py-2.5">
                <DataTable
                  data={lineListData}
                  pagination={pagination}
                  onPageChange={(p) => loadRecords(p)}
                  isLoading={isLoading}
                  onSelectRecord={(rec) => setSelectedRecord(rec)}
                  visibleColumns={visibleColumns}
                  filters={filters}
                />
              </main>
            </div>
          </div>
        ) : activeView === 'analysis' ? (
          <GroupDashboard
            filters={filters}
            refreshTrigger={refreshTrigger}
            onDrillDownToLineList={(tgId) => {
              handleFilterChange('targetGroupId', String(tgId));
              setActiveView('linelist');
            }}
          />
        ) : activeView === 'data_quality' ? (
          <DataQualityDashboard
            filters={filters}
            refreshTrigger={refreshTrigger}
            onSelectRecord={(rec) => setSelectedRecord(rec)}
            onDrillDownToLineList={(rec) => {
              if (rec.site_code) handleFilterChange('siteCode', rec.site_code);
              setActiveView('linelist');
            }}
          />
        ) : activeView === 'site_report' ? (
          <ArtVcctSiteReport
            filters={filters}
            provinces={hierarchy.provinces}
            ods={hierarchy.ods}
            refreshTrigger={refreshTrigger}
            onSelectView={setActiveView}
          />
        ) : (
          <ArtVcctSummaryReport
            filters={filters}
            provinces={hierarchy.provinces}
            refreshTrigger={refreshTrigger}
            onSelectView={setActiveView}
          />
        )}

        {/* Record Detail Sheet */}
        <RecordDetailSheet
          record={selectedRecord}
          isOpen={Boolean(selectedRecord)}
          onClose={() => setSelectedRecord(null)}
        />
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { TopContextToolbar } from './components/layout/TopContextToolbar';
import { TptDashboardView } from './components/tpt/TptDashboardView';
import { TptLineListView } from './components/tpt/TptLineListView';
import { ActiveArtTptLineListView } from './components/tpt/ActiveArtTptLineListView';
import { TptDetailSheet } from './components/tpt/TptDetailSheet';
import { TptDrilldownModal } from './components/modals/TptDrilldownModal';
import { ArtDqDashboardView } from './components/dq/ArtDqDashboardView';
import { SiteTableCountView } from './components/dq/SiteTableCountView';
import {
  fetchHierarchy,
  fetchTptDashboard,
  fetchActiveArtTptDashboard,
  fetchTptLineList,
  fetchActiveArtTptLineList,
  getTptExcelExportUrl,
  getActiveArtTptExcelExportUrl,
  triggerFileDownload,
} from './lib/api';
import { fetchDhis2UserScope, applyUserScopeToHierarchy } from './lib/dhis2UserScope';

const VALID_VIEWS = new Set(['dashboard', 'active_linelist', 'linelist']);
const APP_TARGET = import.meta.env.VITE_APP_TARGET || 'tpt';
const IS_DQ_TARGET = APP_TARGET.startsWith('dq');
const IS_DQ_WIDGET = APP_TARGET === 'dq-widget';
const IS_TABLE_COUNT_TARGET = APP_TARGET.startsWith('table-count');

export default function App() {
  const isDashboardWidget = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).has('dashboardItemId');
  }, []);

  const [activeView, setActiveView] = useState(() => {
    if (typeof window !== 'undefined') {
      const v = new URLSearchParams(window.location.search).get('view');
      if (v && VALID_VIEWS.has(v)) return v;
    }
    return 'dashboard';
  });

  // Default to current quarter
  const defaultPeriod = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(y, qStartMonth, 1);
    const end = new Date(y, qStartMonth + 3, 0);
    const fmt = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { dateFrom: fmt(start), dateTo: fmt(end) };
  }, []);

  const [hierarchy, setHierarchy] = useState({ provinces: [], ods: [], sites: [] });
  const [lockedFilters, setLockedFilters] = useState({});
  const [isScopeReady, setIsScopeReady] = useState(false);
  const [filters, setFilters] = useState(() => ({
    provinceId: '',
    odCode: '',
    siteCode: '',
    dateFrom: defaultPeriod.dateFrom,
    dateTo: defaultPeriod.dateTo,
    drugName: '',
    ageGroup: '',
    sex: '',
    indicator: 'all',
    activeStatus: 'all',
    search: '',
  }));

  const [dashboardData, setDashboardData] = useState(null);
  const [activeData, setActiveData] = useState(null);
  const [lineListRows, setLineListRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [activeListRows, setActiveListRows] = useState([]);
  const [activePagination, setActivePagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });

  const [isLoadingDash, setIsLoadingDash] = useState(false);
  const [isLoadingActive, setIsLoadingActive] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingActiveList, setIsLoadingActiveList] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [drilldownModal, setDrilldownModal] = useState({
    isOpen: false,
    mode: 'active',
    filter: 'all',
  });

  // Auto-expand DHIS2 Dashboard card to viewport height when embedded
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

        if (hasGridItem && gridItem.classList.contains('resizing')) return;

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
            el.style.height = '100%';
            el.style.minHeight = `${targetFrameH}px`;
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
            const needed = Math.max(0, Math.round(itemRect.top - layoutRect.top)) + targetCardH + 24;
            if (parseFloat(gridLayout.style.minHeight || '0') < needed) {
              gridLayout.style.minHeight = `${needed}px`;
            }
          }
          if (!observer && typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(() => expandDashboardCard());
            observer.observe(gridItem, { attributes: true, attributeFilter: ['style', 'class'] });
          }
        }
      } catch (_) {
      } finally {
        isUpdating = false;
      }
    };

    expandDashboardCard();
    const t1 = setTimeout(expandDashboardCard, 150);
    const t2 = setTimeout(expandDashboardCard, 600);
    try {
      parentWin = window.frameElement?.ownerDocument?.defaultView || window.parent;
      parentWin?.addEventListener('resize', expandDashboardCard);
    } catch (_) {}
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (observer) observer.disconnect();
      try {
        parentWin?.removeEventListener('resize', expandDashboardCard);
      } catch (_) {}
    };
  }, [isDashboardWidget]);

  useEffect(() => {
    fetchDhis2UserScope()
      .then(async (userScope) => {
        const params = userScope?.isScoped && userScope?.mainDbsId
          ? { mainUserId: userScope.mainDbsId }
          : {};
        const h = await fetchHierarchy(params);
        if (!h) return;
        const { scopedHierarchy, lockedFilters: locked } = applyUserScopeToHierarchy(h, userScope);
        setHierarchy(scopedHierarchy);
        const backendLocked =
          h.sites?.length === 1
            ? {
                provinceId: String(h.sites[0].province_id || ''),
                odCode: String(h.sites[0].od_code || ''),
                siteCode: String(h.sites[0].site_code || ''),
              }
            : {};
        const finalLocked = Object.keys(locked).length > 0 ? locked : backendLocked;
        if (Object.keys(finalLocked).length > 0) {
          setLockedFilters(finalLocked);
          setFilters((prev) => ({ ...prev, ...finalLocked }));
        }
      })
      .catch((e) => console.warn('Hierarchy load error:', e))
      .finally(() => setIsScopeReady(true));
  }, []);

  const loadDashboards = useCallback(async () => {
    setIsLoadingDash(true);
    setIsLoadingActive(true);
    fetchTptDashboard(filters)
      .then((data) => {
        if (data) setDashboardData(data);
      })
      .catch((err) => console.error('Failed to load TPT dashboard:', err))
      .finally(() => setIsLoadingDash(false));

    fetchActiveArtTptDashboard(filters)
      .then((data) => {
        if (data) setActiveData(data);
      })
      .catch((err) => console.error('Failed to load Active ART TPT dashboard:', err))
      .finally(() => setIsLoadingActive(false));
  }, [filters]);

  const loadLineList = useCallback(
    async (page = 1) => {
      setIsLoadingList(true);
      try {
        const res = await fetchTptLineList({ ...filters, page, limit: 50 });
        if (res && res.success) {
          setLineListRows(res.data || []);
          setPagination(res.pagination || { page: 1, limit: 50, total: 0, totalPages: 1 });
        }
      } catch (err) {
        console.error('Failed to load TPT line list:', err);
      } finally {
        setIsLoadingList(false);
      }
    },
    [filters]
  );

  const loadActiveLineList = useCallback(
    async (page = 1) => {
      setIsLoadingActiveList(true);
      try {
        const res = await fetchActiveArtTptLineList({ ...filters, page, limit: 50 });
        if (res && res.success) {
          setActiveListRows(res.data || []);
          setActivePagination(res.pagination || { page: 1, limit: 50, total: 0, totalPages: 1 });
        }
      } catch (err) {
        console.error('Failed to load Active ART TPT line list:', err);
      } finally {
        setIsLoadingActiveList(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    if (!isScopeReady) return;
    loadDashboards();
  }, [isScopeReady, loadDashboards]);

  useEffect(() => {
    if (!isScopeReady) return;
    if (activeView === 'linelist') loadLineList(1);
    else if (activeView === 'active_linelist') loadActiveLineList(1);
  }, [isScopeReady, activeView, loadLineList, loadActiveLineList]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleBatchFilterChange = (newFields) => {
    setFilters((prev) => ({ ...prev, ...newFields }));
  };

  const handleResetFilters = () => {
    setFilters({
      provinceId: lockedFilters.provinceId || '',
      odCode: lockedFilters.odCode || '',
      siteCode: lockedFilters.siteCode || '',
      dateFrom: defaultPeriod.dateFrom,
      dateTo: defaultPeriod.dateTo,
      drugName: '',
      ageGroup: '',
      sex: '',
      indicator: 'all',
      activeStatus: 'all',
      search: '',
    });
  };

  const handleRefresh = () => {
    loadDashboards();
    if (activeView === 'linelist') loadLineList(1);
    else if (activeView === 'active_linelist') loadActiveLineList(1);
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const isQuarterlyList = activeView === 'linelist';
      const url = isQuarterlyList
        ? getTptExcelExportUrl(filters)
        : getActiveArtTptExcelExportUrl(filters);
      const filename = isQuarterlyList
        ? `TPT_Quarterly_LineList_${new Date().toISOString().slice(0, 10)}.xlsx`
        : `Active_ART_TPT_${new Date().toISOString().slice(0, 10)}.xlsx`;
      await triggerFileDownload(url, filename);
    } catch (err) {
      alert('ការទាញយក Excel បរាជ័យ៖ ' + (err.message || 'Error'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className={`flex flex-col bg-[var(--app-canvas)] font-sans text-slate-900 ${
        isDashboardWidget ? 'h-screen overflow-hidden' : 'min-h-screen'
      }`}
    >
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <TopContextToolbar
          filters={filters}
          onChangeFilter={handleFilterChange}
          onBatchChangeFilter={handleBatchFilterChange}
          onResetFilters={handleResetFilters}
          provinces={hierarchy.provinces}
          ods={hierarchy.ods}
          sites={hierarchy.sites}
          onRefresh={handleRefresh}
          onExportExcel={handleExportExcel}
          isExporting={isExporting}
          isLoading={isLoadingDash || isLoadingActive || isLoadingList || isLoadingActiveList}
          activeView={activeView}
          onSelectView={setActiveView}
          isDq={IS_DQ_TARGET || IS_TABLE_COUNT_TARGET}
          isTableCount={IS_TABLE_COUNT_TARGET}
        />

        {IS_TABLE_COUNT_TARGET ? (
          <SiteTableCountView filters={filters} />
        ) : IS_DQ_TARGET ? (
          <ArtDqDashboardView filters={filters} isWidget={IS_DQ_WIDGET} />
        ) : activeView === 'dashboard' ? (
          <TptDashboardView
            activeData={activeData}
            isLoadingActive={isLoadingActive}
            dashboardData={dashboardData}
            isLoading={isLoadingDash}
            activeIndicator={filters.indicator}
            onDrillDownActiveStatus={(st) => {
              setDrilldownModal({ isOpen: true, mode: 'active', filter: st || 'all' });
            }}
            onSelectIndicatorAndDrillDown={(indId) => {
              setDrilldownModal({ isOpen: true, mode: 'quarterly', filter: indId || 'all' });
            }}
            onFilterByProvince={(provId) => {
              handleBatchFilterChange({ provinceId: provId, odCode: '', siteCode: '' });
            }}
            onFilterBySite={(siteCode) => {
              handleFilterChange('siteCode', siteCode);
            }}
          />
        ) : activeView === 'active_linelist' ? (
          <ActiveArtTptLineListView
            kpis={activeData?.kpis}
            rows={activeListRows}
            pagination={activePagination}
            isLoading={isLoadingActiveList}
            activeStatus={filters.activeStatus}
            onSelectStatus={(st) => handleFilterChange('activeStatus', st)}
            onPageChange={(p) => loadActiveLineList(p)}
            onSelectPatient={(p) => setSelectedPatient(p)}
          />
        ) : (
          <TptLineListView
            kpis={dashboardData?.kpis}
            rows={lineListRows}
            pagination={pagination}
            isLoading={isLoadingList}
            activeIndicator={filters.indicator}
            onSelectIndicator={(indId) => handleFilterChange('indicator', indId)}
            onPageChange={(p) => loadLineList(p)}
            onSelectPatient={(p) => setSelectedPatient(p)}
          />
        )}

        <TptDrilldownModal
          isOpen={drilldownModal.isOpen}
          mode={drilldownModal.mode}
          initialFilter={drilldownModal.filter}
          baseFilters={filters}
          onClose={() => setDrilldownModal((prev) => ({ ...prev, isOpen: false }))}
          onSelectPatient={(p) => setSelectedPatient(p)}
        />

        <TptDetailSheet
          patient={selectedPatient}
          isOpen={Boolean(selectedPatient)}
          onClose={() => setSelectedPatient(null)}
        />
      </div>
    </div>
  );
}

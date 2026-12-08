import axios from 'axios';

export function resolveApiBase() {
  if (typeof window !== 'undefined' && window.location.pathname.includes('/api/apps/')) {
    return import.meta.env.VITE_API_BASE_URL || '/tpt-api';
  }
  return import.meta.env.VITE_STANDALONE_API_BASE || '/api';
}

export const API_BASE = resolveApiBase();

const api = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
});

export async function fetchHierarchy(params = {}) {
  const { data } = await api.get('/hierarchy', { params });
  return data.data;
}

export async function fetchTptDashboard(params = {}) {
  const { data } = await api.get('/tpt/dashboard', { params });
  return data.data;
}

export async function fetchActiveArtTptDashboard(params = {}) {
  const { data } = await api.get('/tpt/active-cohort', { params });
  return data.data;
}

export async function fetchTptLineList(params = {}) {
  const { data } = await api.get('/tpt/linelist', { params });
  return data;
}

export async function fetchActiveArtTptLineList(params = {}) {
  const { data } = await api.get('/tpt/active-linelist', { params });
  return data;
}

export async function fetchTptPatientDetail(siteCode, clinicId, ageGroup) {
  const safeGroup = ageGroup === '≤14' ? 'child' : 'adult';
  const { data } = await api.get(`/tpt/linelist/${siteCode}/${clinicId}/${safeGroup}`);
  return data.data;
}

export function getTptExcelExportUrl(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      query.append(k, v);
    }
  });
  return `${API_BASE}/tpt/export/excel?${query.toString()}`;
}

export function getActiveArtTptExcelExportUrl(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      query.append(k, v);
    }
  });
  return `${API_BASE}/tpt/active-export/excel?${query.toString()}`;
}

export async function fetchDqSummary(params = {}) {
  const { data } = await api.get('/dq/summary', { params });
  return data?.data || data;
}

export async function fetchDqLineList(params = {}) {
  const { data } = await api.get('/dq/linelist', { params });
  return data;
}

export async function fetchSiteTableCounts(siteCode) {
  const { data } = await api.get('/dq/table-counts', { params: { siteCode } });
  return data;
}

export function getDqExcelExportUrl(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      query.append(k, v);
    }
  });
  return `${API_BASE}/dq/export/excel?${query.toString()}`;
}

export async function triggerFileDownload(url, filename) {
  const res = await fetch(url);
  if (!res.ok) {
    let errMsg = `Export failed with HTTP ${res.status}`;
    try {
      const errData = await res.json();
      if (errData?.error) errMsg = errData.error;
    } catch (_) {}
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  if (filename) link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (document.body.contains(link)) document.body.removeChild(link);
    window.URL.revokeObjectURL(blobUrl);
  }, 1000);
}

export default api;

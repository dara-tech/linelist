import React, { useId, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import {
  MapPin,
  Building2,
  ExternalLink,
  BarChart3,
  TrendingUp,
  Table as TableIcon,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';

/**
 * Reusable Province / ART Site breakdown card supporting Bar Chart, Area Chart, and Table views.
 */
export function GeoCoverageChartCard({
  byProvince = [],
  topSites = [],
  siteTitle = 'តាមមូលដ្ឋាន ART',
  accentColorClass = 'text-emerald-600',
  series = [],
  rateHeader = 'គ្របដណ្តប់ %',
  rateKey = 'ever_tpt_rate',
  rateThresholds = { high: 85, mid: 70 },
  onFilterByProvince,
  onFilterBySite,
}) {
  const [geoTab, setGeoTab] = useState('province');
  const [geoView, setGeoView] = useState('bar'); // 'bar' | 'area' | 'table'
  const uid = useId().replace(/:/g, '');

  const rawRows = geoTab === 'province' ? byProvince : topSites;

  const chartRows = useMemo(() => {
    const sliced = geoTab === 'site' ? rawRows.slice(0, 18) : rawRows;
    return sliced.map((r) => ({
      ...r,
      shortName:
        geoTab === 'province'
          ? r.province_name
          : r.site_name?.length > 16
          ? `${r.site_name.slice(0, 16)}…`
          : r.site_name || r.site_code,
      fullLabel:
        geoTab === 'province' ? r.province_name : `${r.site_name} (${r.site_code})`,
    }));
  }, [rawRows, geoTab]);

  const handleRowFilter = (row) => {
    if (!row) return;
    if (geoTab === 'province' && row.province_id > 0) {
      onFilterByProvince?.(String(row.province_id));
    } else if (geoTab === 'site' && row.site_code) {
      onFilterBySite?.(row.site_code);
    }
  };

  const getRateBadgeClass = (val) => {
    if (val >= rateThresholds.high) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (val >= rateThresholds.mid) {
      return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  const renderChartClickHandler = (state) => {
    const payload = state?.activePayload?.[0]?.payload;
    if (payload) handleRowFilter(payload);
  };

  return (
    <Card className="border-slate-200/90 bg-white shadow-2xs">
      <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100 flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
          {geoTab === 'province' ? (
            <MapPin className={`h-4 w-4 ${accentColorClass}`} />
          ) : (
            <Building2 className={`h-4 w-4 ${accentColorClass}`} />
          )}
          <span>{geoTab === 'province' ? 'តាមខេត្ត / រាជធានី' : siteTitle}</span>
        </CardTitle>

        <div className="flex flex-wrap items-center gap-2">
          {/* Chart / Table Mode Switcher */}
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 text-xs">
            {[
              { id: 'bar', label: 'Bar', Icon: BarChart3 },
              { id: 'area', label: 'Area', Icon: TrendingUp },
              { id: 'table', label: 'តារាង', Icon: TableIcon },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setGeoView(id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  geoView === id
                    ? 'bg-white text-sky-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Province / Site Switcher */}
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setGeoTab('province')}
              className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                geoTab === 'province'
                  ? 'bg-white text-sky-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              តាមខេត្ត ({byProvince.length})
            </button>
            <button
              type="button"
              onClick={() => setGeoTab('site')}
              className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                geoTab === 'site'
                  ? 'bg-white text-sky-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              តាមមូលដ្ឋាន ({topSites.length})
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className={geoView === 'table' ? 'p-0' : 'p-3'}>
        {geoView === 'table' ? (
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 z-10">
                <tr>
                  <th className="py-2 px-4 font-semibold">#</th>
                  <th className="py-2 px-3 font-semibold">
                    {geoTab === 'province' ? 'ខេត្ត/រាជធានី' : 'មូលដ្ឋាន ART'}
                  </th>
                  {geoTab === 'site' && <th className="py-2 px-3 font-semibold">ខេត្ត</th>}
                  {series.map((s) => (
                    <th key={s.key} className="py-2 px-3 font-semibold text-right">
                      {s.label}
                    </th>
                  ))}
                  <th className="py-2 px-4 font-semibold text-right">{rateHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rawRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={series.length + (geoTab === 'site' ? 4 : 3)}
                      className="py-6 text-center text-slate-400"
                    >
                      មិនមានទិន្នន័យ
                    </td>
                  </tr>
                ) : (
                  rawRows.map((r, idx) => (
                    <tr
                      key={geoTab === 'province' ? `${r.province_id}-${r.province_name}` : r.site_code}
                      onClick={() => handleRowFilter(r)}
                      className="hover:bg-sky-50/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 text-slate-400 font-sans tabular-nums font-semibold">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 flex items-center gap-1.5">
                        <span>
                          {geoTab === 'province' ? r.province_name : `${r.site_name} (${r.site_code})`}
                        </span>
                        <ExternalLink className="h-3 w-3 text-slate-300" />
                      </td>
                      {geoTab === 'site' && (
                        <td className="py-2.5 px-3 text-slate-600">{r.province_name}</td>
                      )}
                      {series.map((s) => (
                        <td
                          key={s.key}
                          className={`py-2.5 px-3 text-right font-sans tabular-nums text-[13px] ${s.cellClass}`}
                        >
                          {Number(r[s.key] || 0).toLocaleString()}
                        </td>
                      ))}
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums border ${getRateBadgeClass(
                            r[rateKey]
                          )}`}
                        >
                          {r[rateKey]}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : chartRows.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
            មិនមានទិន្នន័យ
          </div>
        ) : (
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {geoView === 'bar' ? (
                <BarChart
                  data={chartRows}
                  margin={{ top: 10, right: 16, left: -8, bottom: 8 }}
                  onClick={renderChartClickHandler}
                  className="cursor-pointer"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    interval={0}
                    angle={-30}
                    textAnchor="end"
                    height={72}
                    tick={{ fontSize: 10.5, fill: '#334155', fontWeight: 500 }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(14, 165, 233, 0.06)' }}
                    contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                    labelFormatter={(_, items) => items?.[0]?.payload?.fullLabel || ''}
                    formatter={(val, name) => [Number(val).toLocaleString(), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 4 }} />
                  {series.map((s) => (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      name={s.label}
                      fill={s.color}
                      radius={[0, 0, 0, 0]}
                      maxBarSize={22}
                    />
                  ))}
                </BarChart>
              ) : (
                <AreaChart
                  data={chartRows}
                  margin={{ top: 10, right: 16, left: -8, bottom: 8 }}
                  onClick={renderChartClickHandler}
                  className="cursor-pointer"
                >
                  <defs>
                    {series.map((s) => (
                      <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={s.color} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={s.color} stopOpacity={0.03} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    interval={0}
                    angle={-30}
                    textAnchor="end"
                    height={72}
                    tick={{ fontSize: 10.5, fill: '#334155', fontWeight: 500 }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(14, 165, 233, 0.06)' }}
                    contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                    labelFormatter={(_, items) => items?.[0]?.payload?.fullLabel || ''}
                    formatter={(val, name) => [Number(val).toLocaleString(), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 4 }} />
                  {series.map((s) => (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.label}
                      stroke={s.color}
                      strokeWidth={2}
                      fill={`url(#${uid}-${s.key})`}
                      activeDot={{ r: 4 }}
                    />
                  ))}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

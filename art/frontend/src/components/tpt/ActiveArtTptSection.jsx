import React, { useState } from 'react';
import {
  Users,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  BarChart3,
  PieChart as PieIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { LoadingMark } from '../ui/loading';
import { GeoCoverageChartCard } from './GeoCoverageChartCard';

function ColorPieIcon({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M11.2 12L14.4 2.5A10 10 0 1 0 15.1 21.5Z" fill="#d44d52" />
      <path d="M13.2 11.1L22.1 7.9A10 10 0 0 0 16.4 3.1Z" fill="#ffc15e" />
      <path d="M13.3 12.8L16.8 20.9A10 10 0 0 0 22.4 9.7Z" fill="#9bd866" />
    </svg>
  );
}

const ACTIVE_GEO_SERIES = [
  { key: 'active_total', label: 'ART សកម្ម', color: '#334155', cellClass: 'font-extrabold text-slate-900' },
  { key: 'ever_tpt', label: 'ចាប់ផ្តើម TPT', color: '#0284c7', cellClass: 'font-bold text-sky-700' },
  { key: 'completed', label: 'បានបញ្ចប់ TPT', color: '#10b981', cellClass: 'font-bold text-emerald-700' },
  { key: 'ongoing', label: 'កំពុងបន្ត TPT', color: '#f59e0b', cellClass: 'font-bold text-amber-700' },
  { key: 'never', label: 'មិនបានចាប់ផ្តើម TPT', color: '#e11d48', cellClass: 'font-bold text-rose-600' },
];

export function ActiveArtTptSection({
  activeData,
  isLoading,
  onDrillDownActiveStatus,
  onFilterByProvince,
  onFilterBySite,
}) {
  const [chartType, setChartType] = useState('pie');

  if (isLoading && !activeData) {
    return (
      <Card className="border-slate-200/90 bg-white shadow-2xs p-6 flex items-center justify-center gap-3">
        <LoadingMark className="h-6 w-6" />
        <span className="text-xs font-semibold text-slate-700">
          កំពុងគណនា TPT ក្នុងចំណោមអ្នកជំងឺ ART សកម្ម (Active ART Cohort)...
        </span>
      </Card>
    );
  }

  if (!activeData) return null;

  const k = activeData.kpis || {};
  const byDisagg = activeData.byDisaggregation || [];
  const byRegimen = activeData.byRegimen || [];
  const byProvince = activeData.byProvince || [];
  const topSites = activeData.topSites || [];

  const cards = [
    {
      id: 'all',
      title: 'ART សកម្មសរុប',
      value: k.activeTotal || 0,
      badge: `${k.activeSites || 0} មូលដ្ឋាន`,
      Icon: Users,
      cls: 'border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-md',
      iconCls: 'bg-slate-100 text-slate-800',
      badgeCls: 'bg-slate-100 text-slate-800 border-slate-200',
      valCls: 'text-slate-900',
    },
    {
      id: 'ever_tpt',
      title: 'ចាប់ផ្តើម TPT',
      value: k.everTpt || 0,
      badge: `${k.everTptRate ?? 0}%`,
      Icon: ShieldCheck,
      cls: 'border-sky-200/90 bg-sky-50/20 hover:border-sky-300 hover:shadow-md',
      iconCls: 'bg-sky-100 text-sky-700',
      badgeCls: 'bg-sky-100/80 text-sky-800 border-sky-200',
      valCls: 'text-sky-700',
    },
    {
      id: 'completed',
      title: 'បានបញ្ចប់ TPT',
      value: k.completedEver || 0,
      badge: `${k.completedAmongActiveRate ?? 0}%`,
      Icon: CheckCircle2,
      cls: 'border-emerald-200/90 bg-emerald-50/20 hover:border-emerald-300 hover:shadow-md',
      iconCls: 'bg-emerald-100 text-emerald-700',
      badgeCls: 'bg-emerald-100/80 text-emerald-800 border-emerald-200',
      valCls: 'text-emerald-700',
    },
    {
      id: 'ongoing',
      title: 'កំពុងបន្ត TPT',
      value: k.ongoingOnTpt || 0,
      badge: `${k.ongoingRate ?? 0}%`,
      Icon: Clock,
      cls: 'border-amber-200/90 bg-amber-50/25 hover:border-amber-300 hover:shadow-md',
      iconCls: 'bg-amber-100 text-amber-700',
      badgeCls: 'bg-amber-100/90 text-amber-800 border-amber-200',
      valCls: 'text-amber-600',
    },
    {
      id: 'stopped',
      title: 'ផ្អាក TPT',
      value: k.stoppedIncomplete || 0,
      badge: `${k.stoppedRate ?? 0}%`,
      Icon: XCircle,
      cls: 'border-orange-200/90 bg-orange-50/20 hover:border-orange-300 hover:shadow-md',
      iconCls: 'bg-orange-100 text-orange-700',
      badgeCls: 'bg-orange-100/80 text-orange-800 border-orange-200',
      valCls: 'text-orange-600',
    },
    {
      id: 'never',
      title: 'មិនបានចាប់ផ្តើម TPT',
      value: k.neverTpt || 0,
      badge: `${k.neverTptRate ?? 0}%`,
      Icon: AlertTriangle,
      cls: 'border-rose-200/90 bg-rose-50/30 hover:border-rose-300 hover:shadow-md',
      iconCls: 'bg-rose-100 text-rose-700',
      badgeCls: 'bg-rose-100/90 text-rose-800 border-rose-200',
      valCls: 'text-rose-600',
    },
  ];

  const cascadeChartData = [
    { name: 'ART សកម្មសរុប', count: k.activeTotal || 0, fill: '#334155' },
    { name: 'ចាប់ផ្តើម TPT', count: k.everTpt || 0, fill: '#0284c7' },
    { name: 'បានបញ្ចប់ TPT', count: k.completedEver || 0, fill: '#10b981' },
    { name: 'កំពុងបន្ត TPT', count: k.ongoingOnTpt || 0, fill: '#f59e0b' },
    { name: 'ផ្អាក TPT', count: k.stoppedIncomplete || 0, fill: '#f97316' },
    { name: 'មិនបានចាប់ផ្តើម TPT', count: k.neverTpt || 0, fill: '#e11d48' },
  ];

  const pieChartData = [
    { id: 'completed', name: 'បានបញ្ចប់ TPT', value: k.completedEver || 0, fill: '#10b981' },
    { id: 'ongoing', name: 'កំពុងបន្ត TPT', value: k.ongoingOnTpt || 0, fill: '#f59e0b' },
    { id: 'stopped', name: 'ផ្អាក TPT', value: k.stoppedIncomplete || 0, fill: '#f97316' },
    { id: 'never', name: 'មិនបានចាប់ផ្តើម TPT', value: k.neverTpt || 0, fill: '#e11d48' },
  ].filter((d) => d.value > 0);

  const pieTotal = k.activeTotal || pieChartData.reduce((sum, d) => sum + d.value, 0);

  const renderPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
    if (percent < 0.05) return null;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.62;
    const rad = Math.PI / 180;
    const x = cx + radius * Math.cos(-midAngle * rad);
    const y = cy + radius * Math.sin(-midAngle * rad);
    return (
      <text
        x={x}
        y={y}
        fill="#ffffff"
        textAnchor="middle"
        dominantBaseline="central"
        className="text-[11px] font-bold pointer-events-none"
      >
        {`${(percent * 100).toFixed(1)}%`}
      </text>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* 6 Active ART TPT KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map(({ id, title, value, badge, Icon, cls, iconCls, badgeCls, valCls }) => (
          <button
            key={id}
            type="button"
            onClick={() => onDrillDownActiveStatus?.(id)}
            className={`group flex flex-col justify-between min-h-[94px] rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer shadow-xs ${cls}`}
          >
            <div className="flex items-center justify-between w-full gap-1.5">
              <span className="text-[12px] font-bold text-slate-700 flex items-center gap-1.5 truncate">
                <span className={`p-1.5 rounded-lg shrink-0 ${iconCls}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{title}</span>
              </span>
              <span className={`text-[11px] font-extrabold tabular-nums px-2 py-0.5 rounded-full border shrink-0 ${badgeCls}`}>
                {badge}
              </span>
            </div>
            <div className="flex items-baseline pt-2">
              <span className={`text-[28px] xl:text-[32px] font-black font-sans tabular-nums leading-none tracking-tight ${valCls}`}>
                {Number(value).toLocaleString()}
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Cascade + Age/Sex Coverage Matrix (stacked vertically) */}
      <div className="grid grid-cols-1 gap-3.5">
        <Card className="border-slate-200/90 bg-white shadow-2xs">
          <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
              {chartType === 'pie' ? (
                <ColorPieIcon className="h-4 w-4 shrink-0" />
              ) : (
                <BarChart3 className="h-4 w-4 text-sky-600" />
              )}
              <span>លំហូរ TPT ក្នុង ART សកម្ម</span>
            </CardTitle>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                aria-pressed={chartType === 'bar'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${chartType === 'bar'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-800'
                  }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Bar</span>
              </button>
              <button
                type="button"
                onClick={() => setChartType('pie')}
                aria-pressed={chartType === 'pie'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${chartType === 'pie'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-800'
                  }`}
              >
                <ColorPieIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Pie</span>
              </button>
            </div>
          </CardHeader>
          <CardContent className={`p-3 ${chartType === 'bar' ? 'h-[240px]' : 'min-h-[240px]'}`}>
            {chartType === 'bar' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cascadeChartData} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" name="ចំនួនអ្នកជំងឺ" radius={[6, 6, 0, 0]} barSize={76}>
                    {cascadeChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : pieChartData.length === 0 ? (
              <div className="h-[216px] flex items-center justify-center text-xs text-slate-400">
                មិនមានទិន្នន័យ
              </div>
            ) : (
              <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8 px-2 py-1">
                <div className="w-full md:w-[320px] h-[216px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        startAngle={90}
                        endAngle={-270}
                        innerRadius={0}
                        outerRadius={92}
                        paddingAngle={0}
                        stroke="#ffffff"
                        strokeWidth={2}
                        labelLine={false}
                        label={renderPieLabel}
                      >
                        {pieChartData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ borderRadius: 8, fontSize: 12 }}
                        formatter={(val, name) => {
                          const pct = pieTotal > 0 ? ((Number(val) / pieTotal) * 100).toFixed(1) : '0.0';
                          return [`${Number(val).toLocaleString()} (${pct}%)`, name];
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="w-full max-w-md flex-1 space-y-2">
                  {pieChartData.map((item) => {
                    const pct = pieTotal > 0 ? (item.value / pieTotal) * 100 : 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onDrillDownActiveStatus?.(item.id)}
                        className="w-full text-left rounded-lg border border-slate-100 bg-slate-50/70 hover:bg-slate-100/80 px-3 py-2 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="flex items-center gap-2 font-semibold text-slate-700 truncate">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.fill }}
                            />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0 font-sans tabular-nums">
                            <strong className="text-slate-900">{item.value.toLocaleString()}</strong>
                            <span className="text-[11px] font-bold text-slate-500 w-[46px] text-right">
                              {pct.toFixed(1)}%
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: item.fill }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white shadow-2xs">
          <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-indigo-600" />
              <span>តាមក្រុមអាយុ និងភេទ</span>
            </CardTitle>
            <div className="flex flex-wrap gap-1.5 text-[10.5px]">
              {byRegimen.slice(0, 4).map((rg) => (
                <span
                  key={rg.drug_name}
                  className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-sans tabular-nums font-medium"
                >
                  {rg.drug_name}: <strong>{rg.active_total.toLocaleString()}</strong>
                </span>
              ))}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3.5 font-semibold">ក្រុមអាយុ & ភេទ</th>
                    <th className="py-2 px-2.5 font-semibold text-right">ART សកម្ម</th>
                    <th className="py-2 px-2.5 font-semibold text-right">ចាប់ផ្តើម TPT</th>
                    <th className="py-2 px-2.5 font-semibold text-right">បានបញ្ចប់ TPT</th>
                    <th className="py-2 px-2.5 font-semibold text-right">កំពុងបន្ត TPT</th>
                    <th className="py-2 px-2.5 font-semibold text-right">មិនបានចាប់ផ្តើម TPT</th>
                    <th className="py-2 px-3.5 font-semibold text-right">គ្របដណ្តប់ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {byDisagg.map((r) => (
                    <tr key={`${r.age_group}-${r.sex}`} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-semibold text-slate-800">{r.label}</td>
                      <td className="py-2.5 px-2.5 text-right font-sans tabular-nums text-[13px] font-extrabold text-slate-900">
                        {r.active_total.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-sans tabular-nums text-[13px] font-bold text-sky-700">
                        {r.ever_tpt.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-sans tabular-nums text-[13px] font-bold text-emerald-700">
                        {r.completed.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-sans tabular-nums text-[13px] font-bold text-amber-700">
                        {r.ongoing.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-sans tabular-nums text-[13px] font-bold text-rose-600">
                        {r.never.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums border ${r.ever_tpt_rate >= 85
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : r.ever_tpt_rate >= 70
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                        >
                          {r.ever_tpt_rate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Province / Site Coverage among Active ART */}
      <GeoCoverageChartCard
        byProvince={byProvince}
        topSites={topSites}
        siteTitle="តាមមូលដ្ឋាន ART (Top 35)"
        accentColorClass="text-emerald-600"
        series={ACTIVE_GEO_SERIES}
        rateHeader="គ្របដណ្តប់ %"
        rateKey="ever_tpt_rate"
        rateThresholds={{ high: 85, mid: 70 }}
        onFilterByProvince={onFilterByProvince}
        onFilterBySite={onFilterBySite}
      />
    </div>
  );
}

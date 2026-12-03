import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Line,
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  BarChart2,
  TrendingUp,
  Users,
  PieChart as PieIcon,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Loading } from '../ui/loading';
import { TptKPICards } from './TptKPICards';
import { ActiveArtTptSection } from './ActiveArtTptSection';
import { GeoCoverageChartCard } from './GeoCoverageChartCard';

const QUARTERLY_GEO_SERIES = [
  { key: 'started_in_quarter', label: '08. ចាប់ផ្តើមក្នុងត្រីមាស', color: '#0284c7', cellClass: 'font-bold text-sky-700' },
  { key: 'started', label: '10.4 ចាប់ផ្តើម TPT', color: '#4f46e5', cellClass: 'font-bold text-indigo-700' },
  { key: 'completed', label: '10.5 បានបញ្ចប់ TPT', color: '#10b981', cellClass: 'font-bold text-emerald-700' },
  { key: 'continuing', label: 'កំពុងបន្ត TPT', color: '#d97706', cellClass: 'font-bold text-amber-700' },
];

const REGIMEN_COLORS = {
  started_in_quarter: '#0284c7',
  started: '#4f46e5',
  continuing: '#d97706',
  completed: '#10b981',
};

const OUTCOME_COLORS = ['#10b981', '#f59e0b', '#ef4444'];

export function TptDashboardView({
  activeData,
  isLoadingActive,
  dashboardData,
  isLoading,
  activeIndicator,
  onSelectIndicatorAndDrillDown,
  onDrillDownActiveStatus,
  onFilterByProvince,
  onFilterBySite,
}) {
  if (isLoading && !dashboardData) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <Loading label="កំពុងវិភាគទិន្នន័យ TPT (08, 10.4, 10.5)..." variant="block" />
      </div>
    );
  }

  const kpis = dashboardData?.kpis || {};
  const byRegimen = dashboardData?.byRegimen || [];
  const monthlyTrend = dashboardData?.monthlyTrend || [];
  const byDisagg = dashboardData?.byDisaggregation || [];
  const byProvince = dashboardData?.byProvince || [];
  const topSites = dashboardData?.topSites || [];

  const outcomePieData = [
    { name: '10.5 បានបញ្ចប់ TPT', value: kpis.tptComplete || 0 },
    { name: 'កំពុងបន្ត TPT', value: kpis.tptContinuing || 0 },
    { name: 'ផ្អាក TPT', value: kpis.tptStopped || 0 },
  ].filter((d) => d.value > 0);

  return (
    <div className="flex-1 flex flex-col gap-5 px-4 py-3 min-h-0 overflow-y-auto bg-slate-50/60">
      {/* Section 1: TPT Among Active ART Cohort (All Criteria) */}
      <ActiveArtTptSection
        activeData={activeData}
        isLoading={isLoadingActive}
        onDrillDownActiveStatus={onDrillDownActiveStatus}
        onFilterByProvince={onFilterByProvince}
        onFilterBySite={onFilterBySite}
      />

      {/* Section 2: Quarterly TPT Activity (08, 10.4, 10.5) */}
      <div className="space-y-3.5 pt-1 border-t border-slate-200/80">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          <h2 className="text-[12.5px] font-bold text-slate-700">
            សកម្មភាពប្រចាំត្រីមាស (08 / 10.4 / 10.5)
          </h2>
        </div>

        {/* KPI Cards (Click to drill down to Line List details) */}
        <TptKPICards
          kpis={kpis}
          activeIndicator={activeIndicator}
          onSelectIndicator={onSelectIndicatorAndDrillDown}
        />

      {/* Row 1: Regimen Breakdown + Monthly Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <Card className="border-slate-200/90 bg-white shadow-2xs">
          <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
              <BarChart2 className="h-4 w-4 text-sky-600" />
              <span>តាមប្រភេទឱសថ (3HP / 6H / 3RH)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 h-[270px]">
            {byRegimen.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                មិនមានទិន្នន័យឱសថ TPT ក្នុងចន្លោះពេលនេះទេ
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byRegimen} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="drug_name" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="started_in_quarter"
                    name="08. ចាប់ផ្តើមក្នុងត្រីមាស"
                    fill={REGIMEN_COLORS.started_in_quarter}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="started"
                    name="10.4 ចាប់ផ្តើម TPT"
                    fill={REGIMEN_COLORS.started}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="completed"
                    name="10.5 បានបញ្ចប់ TPT"
                    fill={REGIMEN_COLORS.completed}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="continuing"
                    name="កំពុងបន្ត TPT"
                    fill={REGIMEN_COLORS.continuing}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white shadow-2xs">
          <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <span>និន្នាការប្រចាំខែ</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 h-[270px]">
            {monthlyTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                មិនមានទិន្នន័យប្រចាំខែទេ
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthlyTrend} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="started"
                    name="10.4 ចាប់ផ្តើម TPT"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                  />
                  <Bar
                    dataKey="completed"
                    name="10.5 បានបញ្ចប់ TPT"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                  />
                  <Line
                    type="monotone"
                    dataKey="continuing"
                    name="កំពុងបន្ត TPT"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Age x Sex Disaggregation + Outcome Share */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <Card className="lg:col-span-2 border-slate-200/90 bg-white shadow-2xs">
          <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100">
            <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-indigo-600" />
              <span>តាមក្រុមអាយុ និងភេទ</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">ក្រុមអាយុ & ភេទ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">08. ចាប់ផ្តើមក្នុងត្រីមាស</th>
                    <th className="py-2.5 px-3 font-semibold text-right">10.4 ចាប់ផ្តើម TPT</th>
                    <th className="py-2.5 px-3 font-semibold text-right">10.5 បានបញ្ចប់ TPT</th>
                    <th className="py-2.5 px-3 font-semibold text-right">កំពុងបន្ត TPT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {byDisagg.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        មិនមានទិន្នន័យ
                      </td>
                    </tr>
                  ) : (
                    byDisagg.map((row) => (
                      <tr key={`${row.age_group}-${row.sex}`} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 font-semibold text-slate-800">{row.label}</td>
                        <td className="py-2.5 px-3 text-right font-sans tabular-nums text-[13px] font-bold text-sky-700">
                          {row.started_in_quarter.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-sans tabular-nums text-[13px] font-bold text-indigo-700">
                          {row.started.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-sans tabular-nums text-[13px] font-bold text-emerald-700">
                          {row.completed.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-sans tabular-nums text-[13px] font-bold text-amber-700">
                          {row.continuing.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white shadow-2xs">
          <CardHeader className="pb-2 pt-3 px-4 border-b border-slate-100">
            <CardTitle className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
              <PieIcon className="h-4 w-4 text-emerald-600" />
              <span>សមាមាត្រលទ្ធផល TPT</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 h-[250px] flex flex-col items-center justify-center">
            {outcomePieData.length === 0 ? (
              <div className="text-xs text-slate-400">មិនមានទិន្នន័យ</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={{ top: 10, right: 12, bottom: 4, left: 12 }}>
                  <Pie
                    data={outcomePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={0}
                    outerRadius={76}
                    paddingAngle={0}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                    labelLine={{ strokeWidth: 1, stroke: '#94a3b8' }}
                    label={({ value }) => Number(value).toLocaleString()}
                  >
                    {outcomePieData.map((_, idx) => (
                      <Cell key={idx} fill={OUTCOME_COLORS[idx % OUTCOME_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Province & ART Site Chart / Table */}
      <GeoCoverageChartCard
        byProvince={byProvince}
        topSites={topSites}
        siteTitle="តាមមូលដ្ឋាន ART (Top 30)"
        accentColorClass="text-sky-600"
        series={QUARTERLY_GEO_SERIES}
        rateHeader="អត្រាបញ្ចប់ (%)"
        rateKey="completion_rate"
        rateThresholds={{ high: 80, mid: 50 }}
        onFilterByProvince={onFilterByProvince}
        onFilterBySite={onFilterBySite}
      />
      </div>
    </div>
  );
}

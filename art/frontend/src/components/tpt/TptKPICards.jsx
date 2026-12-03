import React from 'react';
import {
  PlayCircle,
  CheckCircle2,
  Clock,
  ShieldPlus,
  Users,
} from 'lucide-react';

export function TptKPICards({
  kpis,
  activeIndicator = 'all',
  onSelectIndicator,
}) {
  if (!kpis) return null;

  const cards = [
    {
      id: '08_started_in_quarter',
      title: '08. ចាប់ផ្តើមក្នុងត្រីមាស',
      value: kpis.startedInQuarter || 0,
      badge: `${kpis.activeSites || 0} មូលដ្ឋាន`,
      Icon: PlayCircle,
      theme: {
        active: 'border-sky-400 bg-sky-50/50 ring-2 ring-sky-500/20 shadow-sm',
        idle: 'border-sky-200/80 bg-white hover:border-sky-300',
        iconBg: 'bg-sky-100 text-sky-700',
        badge: 'bg-sky-100/80 text-sky-800 border-sky-200',
        val: 'text-sky-700',
      },
    },
    {
      id: '10_4_start',
      title: '10.4 ចាប់ផ្តើម TPT',
      value: kpis.tptStart || 0,
      badge: 'សរុបចាប់ផ្តើម',
      Icon: ShieldPlus,
      theme: {
        active: 'border-indigo-400 bg-indigo-50/50 ring-2 ring-indigo-500/20 shadow-sm',
        idle: 'border-indigo-200/80 bg-white hover:border-indigo-300',
        iconBg: 'bg-indigo-100 text-indigo-700',
        badge: 'bg-indigo-100/80 text-indigo-800 border-indigo-200',
        val: 'text-indigo-700',
      },
    },
    {
      id: '10_5_complete',
      title: '10.5 បានបញ្ចប់ TPT',
      value: kpis.tptComplete || 0,
      badge: `${kpis.completionRate ?? 0}%`,
      Icon: CheckCircle2,
      theme: {
        active: 'border-emerald-400 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-sm',
        idle: 'border-emerald-200/80 bg-white hover:border-emerald-300',
        iconBg: 'bg-emerald-100 text-emerald-700',
        badge: 'bg-emerald-100/80 text-emerald-800 border-emerald-200',
        val: 'text-emerald-700',
      },
    },
    {
      id: 'continuing',
      title: 'កំពុងបន្ត TPT',
      value: kpis.tptContinuing || 0,
      badge: 'បន្តថ្នាំ',
      Icon: Clock,
      theme: {
        active: 'border-amber-400 bg-amber-50/60 ring-2 ring-amber-500/20 shadow-sm',
        idle: 'border-amber-200/80 bg-white hover:border-amber-300',
        iconBg: 'bg-amber-100 text-amber-700',
        badge: 'bg-amber-100/90 text-amber-800 border-amber-200',
        val: 'text-amber-600',
      },
    },
    {
      id: 'all',
      title: 'អ្នកជំងឺ TPT សរុប',
      value: kpis.totalPatients || 0,
      badge: `${kpis.tptStopped || 0} ផ្អាក`,
      Icon: Users,
      theme: {
        active: 'border-slate-400 bg-slate-50/70 ring-2 ring-slate-400/20 shadow-sm',
        idle: 'border-slate-200/90 bg-white hover:border-slate-300',
        iconBg: 'bg-slate-100 text-slate-800',
        badge: 'bg-slate-100 text-slate-700 border-slate-200',
        val: 'text-slate-900',
      },
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {cards.map(({ id, title, value, badge, Icon, theme }) => {
        const isActive = activeIndicator === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectIndicator?.(isActive && id !== 'all' ? 'all' : id)}
            className={`group flex flex-col justify-between min-h-[90px] rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer shadow-xs hover:shadow-md ${
              isActive ? theme.active : theme.idle
            }`}
          >
            <div className="flex items-center justify-between w-full gap-1.5">
              <span className="text-[12px] font-bold text-slate-700 flex items-center gap-1.5 truncate">
                <span className={`p-1.5 rounded-lg shrink-0 ${theme.iconBg}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{title}</span>
              </span>
              <span
                className={`text-[11px] font-extrabold tabular-nums px-2 py-0.5 rounded-full border shrink-0 ${theme.badge}`}
              >
                {badge}
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-2">
              <span className={`text-[28px] xl:text-[31px] font-black font-sans tabular-nums leading-none tracking-tight ${theme.val}`}>
                {Number(value).toLocaleString()}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

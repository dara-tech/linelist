import React, { useEffect, useState } from 'react';
import { X, Pill, Calendar, Building2, User } from 'lucide-react';
import { fetchTptPatientDetail } from '../../lib/api';
import { Loading } from '../ui/loading';

const STATUS_BADGE = {
  0: { label: 'ចាប់ផ្តើម TPT (Start)', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  2: { label: 'បន្តប្រើប្រាស់ (Continue)', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  1: { label: 'បញ្ចប់ / ផ្អាក (Complete/Stop)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export function TptDetailSheet({ patient, isOpen, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !patient) return;
    let active = true;
    setDetail(null);
    setLoading(true);
    fetchTptPatientDetail(patient.site_code, patient.clinic_id, patient.age_group)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => console.error('Detail error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, patient]);

  if (!isOpen || !patient) return null;

  const info = detail || patient;
  const history = detail?.history || [];

  return (
    <div className="fixed inset-0 z-[300] flex justify-end bg-slate-900/50 backdrop-blur-[2px]">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/80">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Pill className="h-4 w-4 text-sky-600" />
              <span>ប្រវត្តិព្យាបាលបង្ការរបេង (TPT History)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clinic ID: <strong className="font-mono text-slate-800">{info.clinic_id}</strong> • ART:{' '}
              <strong className="font-mono text-slate-800">{info.art_num || '-'}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Patient Summary Card */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-xs">
            <div className="flex items-start gap-2">
              <Building2 className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-slate-500">មូលដ្ឋាន ART</div>
                <div className="font-semibold text-slate-800">
                  {info.site_name || info.site_code} ({info.site_code})
                </div>
                <div className="text-[11px] text-slate-500">{info.province_name}</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <User className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-slate-500">ភេទ / ក្រុមអាយុ</div>
                <div className="font-semibold text-slate-800">
                  {Number(info.sex) === 1 ? 'ប្រុស (Male)' : 'ស្រី (Female)'} • {info.age_group}
                </div>
                <div className="text-[11px] text-slate-500">DOB: {info.dob || '-'}</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-slate-500">ថ្ងៃចាប់ផ្តើម ART</div>
                <div className="font-mono font-semibold text-slate-800">{info.da_art || '-'}</div>
              </div>
            </div>
            <div>
              <div className="text-slate-500">ប្រភេទអ្នកជំងឺ</div>
              <div className="font-semibold text-slate-800">
                {info.off_in === 1 ? 'ផ្ទេរចូល (Transfer In)' : 'ថ្មីនៅមូលដ្ឋាន (New)'}
              </div>
            </div>
          </div>

          {/* TPT Timeline */}
          <div>
            <h3 className="text-xs font-bold text-slate-700 mb-2.5">
              កំណត់ត្រាការផ្តល់ឱសថ TPT តាមលំដាប់កាលបរិច្ឆេទ ({history.length})
            </h3>
            {loading ? (
              <Loading label="កំពុងទាញប្រវត្តិ TPT..." variant="block" />
            ) : history.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                មិនមានប្រវត្តិទិន្នន័យ TPT បន្ថែមទេ
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((h, i) => {
                  const badge = STATUS_BADGE[h.status] || {
                    label: `Status ${h.status}`,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/90 bg-white text-xs shadow-2xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-800">{h.visit_date}</span>
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold">
                            {h.drug_name}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          បរិមាណ: <strong className="font-mono text-slate-700">{h.quantity ?? 0}</strong> •
                          កម្រិត: <strong className="font-mono text-slate-700">{h.dose || '-'}</strong>
                          {h.reason && <span className="text-rose-600 ml-2">មូលហេតុ៖ {h.reason}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

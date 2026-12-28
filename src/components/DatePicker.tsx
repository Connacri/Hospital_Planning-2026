import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Minus,
  CalendarRange,
} from 'lucide-react';
import {
  FRENCH_MONTH_NAMES,
  parseCurrentMonthYear,
} from '../db/objectboxEngine';

export interface DatePickerProps {
  startDate: string; // ISO "YYYY-MM-DD"
  endDate: string; // ISO "YYYY-MM-DD"
  onChange: (startDate: string, endDate: string, durationDays: number) => void;
  activePlanningMonth?: string; // e.g. "Octobre 2026"
  className?: string;
  initialMode?: 'date_to_date' | 'date_plus_days';
}

const DOW_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

const DURATION_PRESETS = [
  { label: '7 jours', days: 7 },
  { label: '15 jours', days: 15 },
  { label: '21 jours', days: 21 },
  { label: '1 mois (30j)', days: 30 },
  { label: '1 mois (31j)', days: 31 },
  { label: '98j (Maternité)', days: 98 },
];

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatFrenchDateFull(isoStr: string): string {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return isoStr;
  const date = new Date(Date.UTC(y, m - 1, d));
  const DOW_FULL = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const dow = DOW_FULL[date.getUTCDay()];
  const monthName = FRENCH_MONTH_NAMES[m - 1] || '';
  return `${dow} ${d} ${monthName} ${y}`;
}

function formatFrenchDateShort(isoStr: string): string {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return isoStr;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

function formatTodayLegend(todayIso: string): string {
  const [y, m, d] = todayIso.split('-').map(Number);
  if (!y || !m || !d) return "Aujourd'hui";
  return `${d} ${FRENCH_MONTH_NAMES[m - 1] || ''} (Aujourd'hui)`;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  startDate,
  endDate,
  onChange,
  activePlanningMonth = 'Octobre 2026',
  className = '',
  initialMode = 'date_plus_days',
}) => {
  const currentMonthInfo = useMemo(() => {
    return parseCurrentMonthYear(activePlanningMonth);
  }, [activePlanningMonth]);

  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const [mode, setMode] = useState<'date_to_date' | 'date_plus_days'>(initialMode);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [awaitingEndClick, setAwaitingEndClick] = useState<boolean>(false);

  // Month navigation: display month 1 and month 2 (dual calendar)
  const [baseYear, setBaseYear] = useState<number>(() => {
    if (startDate) {
      const parsed = parseIsoDate(startDate);
      return parsed.getUTCFullYear();
    }
    return currentMonthInfo.year;
  });

  const [baseMonthIdx, setBaseMonthIdx] = useState<number>(() => {
    if (startDate) {
      const parsed = parseIsoDate(startDate);
      return parsed.getUTCMonth();
    }
    return currentMonthInfo.monthIndex;
  });

  // Synchronise automatiquement la vue calendrier si startDate change par saisie directe
  const syncCalendarToIso = (iso: string) => {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const parsed = parseIsoDate(iso);
    const y = parsed.getUTCFullYear();
    const m = parsed.getUTCMonth();
    const secondM = baseMonthIdx === 11 ? 0 : baseMonthIdx + 1;
    const secondY = baseMonthIdx === 11 ? baseYear + 1 : baseYear;
    const alreadyVisible = (y === baseYear && m === baseMonthIdx) || (y === secondY && m === secondM);
    if (!alreadyVisible) {
      setBaseYear(y);
      setBaseMonthIdx(m);
    }
  };

  useEffect(() => {
    if (mode !== 'date_to_date') {
      setAwaitingEndClick(false);
    }
  }, [mode]);

  // Calculate duration in days
  const durationDays = useMemo(() => {
    try {
      const s = parseIsoDate(startDate);
      const e = parseIsoDate(endDate);
      if (e >= s) {
        return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
      }
    } catch {
      // ignore
    }
    return 1;
  }, [startDate, endDate]);

  // Second month info for dual display
  const secondMonthInfo = useMemo(() => {
    let nextIdx = baseMonthIdx + 1;
    let nextY = baseYear;
    if (nextIdx > 11) {
      nextIdx = 0;
      nextY += 1;
    }
    return {
      year: nextY,
      monthIndex: nextIdx,
      label: FRENCH_MONTH_NAMES[nextIdx],
    };
  }, [baseYear, baseMonthIdx]);

  // Build grid for a given year & month
  const buildMonthGrid = (year: number, monthIdx: number) => {
    const daysCount = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
    const firstDow = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
    const days: Array<{
      day: number;
      isoDate: string;
      dow: number;
      isWeekend: boolean;
      isToday: boolean;
    }> = [];

    for (let d = 1; d <= daysCount; d++) {
      const iso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = (firstDow + d - 1) % 7;
      const isWeekend = dow === 5 || dow === 6; // Ven & Sam en Algérie
      const isToday = iso === todayIso;

      days.push({
        day: d,
        isoDate: iso,
        dow,
        isWeekend,
        isToday,
      });
    }

    return {
      year,
      monthIdx,
      label: FRENCH_MONTH_NAMES[monthIdx],
      firstDow,
      daysCount,
      days,
    };
  };

  const monthGrid1 = useMemo(() => buildMonthGrid(baseYear, baseMonthIdx), [baseYear, baseMonthIdx, todayIso]);
  const monthGrid2 = useMemo(() => buildMonthGrid(secondMonthInfo.year, secondMonthInfo.monthIndex), [secondMonthInfo, todayIso]);

  // Click on a calendar day
  const handleDayClick = (iso: string) => {
    if (mode === 'date_plus_days') {
      const safeDays = Math.max(1, durationDays);
      const start = parseIsoDate(iso);
      const end = new Date(start.getTime());
      end.setUTCDate(end.getUTCDate() + safeDays - 1);
      onChange(iso, toIsoDate(end), safeDays);
      setAwaitingEndClick(false);
    } else {
      if (!awaitingEndClick) {
        onChange(iso, iso, 1);
        setAwaitingEndClick(true);
      } else {
        if (iso < startDate) {
          const s = parseIsoDate(iso);
          const e = parseIsoDate(startDate);
          const diff = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
          onChange(iso, startDate, diff);
        } else {
          const s = parseIsoDate(startDate);
          const e = parseIsoDate(iso);
          const diff = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
          onChange(startDate, iso, diff);
        }
        setAwaitingEndClick(false);
      }
    }
  };

  // Adjust duration in days
  const handleDurationChange = (newDays: number) => {
    const days = Math.max(1, Math.min(365, newDays));
    const start = parseIsoDate(startDate);
    const end = new Date(start.getTime());
    end.setUTCDate(end.getUTCDate() + days - 1);
    onChange(startDate, toIsoDate(end), days);
  };

  // Month navigation
  const handlePrevMonth = () => {
    if (baseMonthIdx === 0) {
      setBaseMonthIdx(11);
      setBaseYear((y) => y - 1);
    } else {
      setBaseMonthIdx((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (baseMonthIdx === 11) {
      setBaseMonthIdx(0);
      setBaseYear((y) => y + 1);
    } else {
      setBaseMonthIdx((m) => m + 1);
    }
  };

  const handleResetToPlanningMonth = () => {
    setBaseYear(currentMonthInfo.year);
    setBaseMonthIdx(currentMonthInfo.monthIndex);
  };

  // Effective range to illuminate (includes hover preview)
  const effectiveEnd = useMemo(() => {
    if (mode === 'date_to_date' && awaitingEndClick && hoverDate && hoverDate > startDate) {
      return hoverDate;
    }
    return endDate;
  }, [mode, awaitingEndClick, startDate, endDate, hoverDate]);

  const renderMonthTable = (grid: ReturnType<typeof buildMonthGrid>) => {
    return (
      <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5 sm:p-3 flex flex-col justify-between">
        <div className="text-center font-bold text-xs sm:text-xs text-white uppercase tracking-wider pb-2 border-b border-slate-800/80">
          {grid.label} {grid.year}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center pt-2">
          {DOW_LABELS.map((label, idx) => (
            <div
              key={label}
              className={`text-[10px] font-bold py-0.5 ${
                idx === 5 || idx === 6 ? 'text-amber-400/90' : 'text-slate-400'
              }`}
            >
              {label}
            </div>
          ))}

          {/* Empty spacer cells */}
          {Array.from({ length: grid.firstDow }, (_, i) => (
            <div key={`spacer-${i}`} className="h-10 sm:h-9" />
          ))}

          {/* Days */}
          {grid.days.map((item) => {
            const isStart = item.isoDate === startDate;
            const isEnd = item.isoDate === effectiveEnd;
            const inRange = item.isoDate >= startDate && item.isoDate <= effectiveEnd;

            return (
              <button
                key={item.isoDate}
                type="button"
                onClick={() => handleDayClick(item.isoDate)}
                onMouseEnter={() => setHoverDate(item.isoDate)}
                onMouseLeave={() => setHoverDate(null)}
                className={`h-10 sm:h-9 rounded-lg flex flex-col items-center justify-center relative transition-all text-[13px] sm:text-xs font-semibold cursor-pointer active:scale-95 touch-manipulation ${
                  isStart || isEnd
                    ? 'bg-emerald-600 text-white font-bold ring-2 ring-emerald-300 shadow-md z-10'
                    : inRange
                    ? 'bg-emerald-950/90 text-emerald-200 border border-emerald-700/70 font-bold'
                    : item.isWeekend
                    ? 'bg-slate-900/40 text-amber-300/90 hover:bg-slate-800 border border-slate-900/80'
                    : 'bg-slate-900/70 text-slate-200 hover:bg-slate-800 hover:text-white border border-slate-800/70'
                }`}
                title={`${item.day} ${grid.label} ${grid.year}${
                  isStart ? ' (Début)' : isEnd ? ' (Fin)' : ''
                }`}
              >
                <span className="leading-none tabular-nums">{item.day}</span>
                {isStart && (
                  <span className="text-[7.5px] leading-none tracking-tight text-emerald-100 mt-0.5 font-bold">
                    {isEnd ? '1j' : 'Déb'}
                  </span>
                )}
                {isEnd && !isStart && (
                  <span className="text-[7.5px] leading-none tracking-tight text-emerald-100 mt-0.5 font-bold">
                    Fin
                  </span>
                )}
                {item.isToday && !isStart && !isEnd && (
                  <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-sky-400" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Mode Switcher — gros boutons faciles à toucher sur mobile */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <CalendarRange className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-bold text-white text-xs sm:text-sm">
            Comment choisir les dates ?
          </span>
        </div>

        <div className="grid grid-cols-2 bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1">
          <button
            type="button"
            onClick={() => setMode('date_plus_days')}
            className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 touch-manipulation ${
              mode === 'date_plus_days'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span className="leading-tight">Début + Jours</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('date_to_date')}
            className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 touch-manipulation ${
              mode === 'date_to_date'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CalendarIcon className="w-4 h-4 shrink-0" />
            <span className="leading-tight">Date à Date</span>
          </button>
        </div>

        {/* Instruction simple pour utilisateur ordinaire */}
        <p className="text-[11px] sm:text-xs text-slate-300 bg-slate-950/70 border border-slate-800/70 rounded-lg px-3 py-2 leading-snug">
          {mode === 'date_plus_days'
            ? 'Choisissez la date de départ puis le nombre de jours : la date de fin est calculée automatiquement.'
            : awaitingEndClick
            ? `Début choisi (${formatFrenchDateShort(startDate)}). Touchez maintenant la date de fin sur le calendrier.`
            : 'Touchez d’abord la date de début sur le calendrier, puis la date de fin.'}
        </p>
      </div>

      {/* Champs de saisie clairs + texte 16px sur mobile pour éviter le zoom auto iOS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-950 border border-slate-800/90 p-3 rounded-xl">
        {/* Date Début */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wide block">
            Date de début
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              if (e.target.value) {
                const s = parseIsoDate(e.target.value);
                if (mode === 'date_plus_days') {
                  const end = new Date(s.getTime());
                  end.setUTCDate(end.getUTCDate() + durationDays - 1);
                  onChange(e.target.value, toIsoDate(end), durationDays);
                } else {
                  const currentEnd = parseIsoDate(endDate);
                  if (currentEnd >= s) {
                    const diff = Math.round((currentEnd.getTime() - s.getTime()) / 86400000) + 1;
                    onChange(e.target.value, endDate, diff);
                  } else {
                    onChange(e.target.value, e.target.value, 1);
                  }
                }
                syncCalendarToIso(e.target.value);
              }
            }}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold text-[15px] sm:text-xs focus:outline-none focus:border-emerald-500 w-full min-h-[44px] sm:min-h-[38px]"
          />
          <span className="text-[11px] text-slate-400 truncate block">
            {formatFrenchDateFull(startDate)}
          </span>
        </div>

        {/* Durée ou Date Fin */}
        {mode === 'date_plus_days' ? (
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wide block">
              Nombre de jours
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleDurationChange(durationDays - 1)}
                className="min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 hover:text-white active:scale-95 touch-manipulation"
                title="Moins un jour"
                aria-label="Retirer un jour"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="365"
                value={durationDays}
                onChange={(e) => handleDurationChange(parseInt(e.target.value, 10) || 1)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white font-mono font-bold text-[16px] sm:text-sm text-center focus:outline-none focus:border-emerald-500 min-h-[44px] sm:min-h-[38px]"
              />
              <button
                type="button"
                onClick={() => handleDurationChange(durationDays + 1)}
                className="min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 hover:text-white active:scale-95 touch-manipulation"
                title="Plus un jour"
                aria-label="Ajouter un jour"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <span className="text-[11px] text-emerald-400 font-bold block truncate">
              {durationDays} jour{durationDays > 1 ? 's' : ''} consécutif{durationDays > 1 ? 's' : ''}
            </span>
          </div>
        ) : (
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wide block">
              Date de fin
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => {
                if (e.target.value) {
                  const s = parseIsoDate(startDate);
                  const end = parseIsoDate(e.target.value);
                  const diff = Math.max(1, Math.round((end.getTime() - s.getTime()) / 86400000) + 1);
                  onChange(startDate, e.target.value, diff);
                  setAwaitingEndClick(false);
                }
              }}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold text-[15px] sm:text-xs focus:outline-none focus:border-emerald-500 w-full min-h-[44px] sm:min-h-[38px]"
            />
            <span className="text-[11px] text-slate-400 truncate block">
              {formatFrenchDateFull(endDate)}
            </span>
          </div>
        )}

        {/* Synthèse globale */}
        <div className="bg-emerald-950/35 border border-emerald-800/50 rounded-xl p-2.5 sm:border-0 sm:bg-transparent sm:p-0 sm:border-l sm:border-slate-800 sm:rounded-none sm:pl-3 flex flex-col justify-center">
          <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wide block">
            Période sélectionnée
          </span>
          <div className="text-white font-bold text-[13px] sm:text-xs font-mono mt-0.5">
            Du {formatFrenchDateShort(startDate)} au {formatFrenchDateShort(endDate)}
          </div>
          <span className="text-[11px] text-emerald-400 font-bold font-mono mt-0.5">
            Total : {durationDays} jour{durationDays > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Raccourcis de durée (défilable sur mobile, wrapping sur bureau) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-slate-400 block">
          Durées rapides :
        </span>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          {DURATION_PRESETS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => handleDurationChange(p.days)}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all touch-manipulation active:scale-95 ${
                durationDays === p.days
                  ? 'bg-emerald-600 text-white border-emerald-400 font-bold shadow-xs'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Calendrier interactif double vue */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-2.5 sm:p-4 space-y-3">
        {/* Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 transition-colors active:scale-95 touch-manipulation shrink-0"
              title="Reculer d'un mois"
              aria-label="Mois précédent"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-xs font-bold text-white text-center flex-1 truncate px-1">
              {monthGrid1.label} {monthGrid1.year}
              <span className="hidden sm:inline text-slate-400"> · {monthGrid2.label} {monthGrid2.year}</span>
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 transition-colors active:scale-95 touch-manipulation shrink-0"
              title="Avancer d'un mois"
              aria-label="Mois suivant"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetToPlanningMonth}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-300 font-semibold text-xs border border-slate-700 transition-colors shrink-0 touch-manipulation"
            title="Revenir au mois actif du planning"
          >
            Mois actif : {currentMonthInfo.monthLabel}
          </button>
        </div>

        {/* Dual Month Grids: stacked on mobile, side-by-side on tablet/desktop */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {renderMonthTable(monthGrid1)}
          {renderMonthTable(monthGrid2)}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-900 gap-2">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-emerald-600 inline-block" />
            <span>Période sélectionnée</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-amber-500/20 border border-amber-500/50 inline-block" />
            <span>Week-ends (Ven &amp; Sam)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
            <span>{formatTodayLegend(todayIso)}</span>
          </span>
        </div>
      </div>
    </div>
  );
};

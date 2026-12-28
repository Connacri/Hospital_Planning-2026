import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarPlus,
  X,
  CheckCircle2,
  Trash2,
  Calendar as CalendarIcon,
  User,
  Tag,
  Sparkles,
  Check,
  Plus,
  CalendarCheck,
  Search,
  AlertTriangle,
} from 'lucide-react';
import {
  StaffEntity,
  StaffCategory,
  HospitalDocumentConfig,
  getTeamTheme,
  objectBoxStore,
  FRENCH_MONTH_NAMES,
  parseCurrentMonthYear,
  calculateMonthDateOverlap,
} from '../db/objectboxEngine';
import { DatePicker } from './DatePicker';

export interface StaffLeaveAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffList: StaffEntity[];
  config: HospitalDocumentConfig;
  initialStaffId?: number | null;
  initialCategory?: StaffCategory | 'all';
  onAssignLeave: (
    staffId: number,
    leaveCode: string,
    leaveLabel: string,
    startDay: number,
    endDay: number,
    isMergedSpan: boolean,
    datesText: string,
    dateRange?: { startDate: string; endDate: string; durationDays: number }
  ) => void;
  onRemoveLeave: (staffId: number, startDay: number, endDay: number) => void;
  onCreateOrSwitchMonth?: (year: number, monthIndex: number) => void;
}

const COMMON_LEAVE_PRESETS = [
  { code: 'C', label: 'Congé Annuel', color: '#16a34a', bg: 'bg-emerald-950/80 border-emerald-500 text-emerald-100' },
  { code: 'CM', label: 'Congé Maladie', color: '#dc2626', bg: 'bg-red-950/80 border-red-500 text-red-100' },
  { code: 'MAT', label: 'Congé Maternité', color: '#db2777', bg: 'bg-pink-950/80 border-pink-500 text-pink-100' },
  { code: 'REC', label: 'Récupération (RE)', color: '#ca8a04', bg: 'bg-amber-950/80 border-amber-500 text-amber-100' },
  { code: 'CSS', label: 'Congé Sans Solde', color: '#475569', bg: 'bg-slate-800 border-slate-500 text-slate-100' },
  { code: 'MIS', label: 'Mission / Stage', color: '#2563eb', bg: 'bg-blue-950/80 border-blue-500 text-blue-100' },
  { code: 'AT', label: 'Accident du Travail', color: '#e11d48', bg: 'bg-rose-950/80 border-rose-500 text-rose-100' },
  { code: 'AA', label: "Autorisation d'Absence", color: '#0891b2', bg: 'bg-cyan-950/80 border-cyan-500 text-cyan-100' },
  { code: 'CP', label: 'Congé Paternité / Excep.', color: '#0d9488', bg: 'bg-teal-950/80 border-teal-500 text-teal-100' },
];

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatFrenchDate(isoStr: string): string {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return isoStr;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

function formatTodayFrench(): string {
  const now = new Date();
  return `${now.getDate()} ${FRENCH_MONTH_NAMES[now.getMonth()] || ''} ${now.getFullYear()}`;
}

export const StaffLeaveAssignmentModal: React.FC<StaffLeaveAssignmentModalProps> = ({
  isOpen,
  onClose,
  staffList,
  config,
  initialStaffId,
  initialCategory = 'all',
  onAssignLeave,
  onRemoveLeave,
  onCreateOrSwitchMonth,
}) => {
  const currentMonthInfo = useMemo(() => {
    return parseCurrentMonthYear(config.guardMonthName);
  }, [config.guardMonthName]);

  const nextMonthInfo = useMemo(() => {
    let nextIdx = currentMonthInfo.monthIndex + 1;
    let nextY = currentMonthInfo.year;
    if (nextIdx > 11) {
      nextIdx = 0;
      nextY += 1;
    }
    return {
      year: nextY,
      monthIndex: nextIdx,
      monthLabel: FRENCH_MONTH_NAMES[nextIdx],
    };
  }, [currentMonthInfo]);

  const todayLabel = useMemo(() => formatTodayFrench(), []);
  const daysInCurrentMonth = config.daysColumns?.length || 31;
  const monthName = config.guardMonthName || 'Octobre 2026';

  // Agent selection
  const [categoryFilter, setCategoryFilter] = useState<StaffCategory | 'all'>(initialCategory);
  const [selectedStaffId, setSelectedStaffId] = useState<number>(() => {
    if (initialStaffId && staffList.some((s) => s.id === initialStaffId)) {
      return initialStaffId;
    }
    return staffList[0]?.id || 1;
  });
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dates state
  const [startDateStr, setStartDateStr] = useState<string>(() => {
    if (currentMonthInfo.monthIndex === 9 && currentMonthInfo.year === 2026) {
      return '2026-10-23';
    }
    return `${currentMonthInfo.year}-${String(currentMonthInfo.monthIndex + 1).padStart(2, '0')}-01`;
  });

  const [durationDays, setDurationDays] = useState<number>(31);

  const [endDateStr, setEndDateStr] = useState<string>(() => {
    if (currentMonthInfo.monthIndex === 9 && currentMonthInfo.year === 2026) {
      return '2026-11-22';
    }
    const d = new Date(Date.UTC(currentMonthInfo.year, currentMonthInfo.monthIndex, 1));
    d.setUTCDate(d.getUTCDate() + 30);
    return toIsoDate(d);
  });

  // Leave parameters
  const [selectedCode, setSelectedCode] = useState<string>('C');
  const [selectedLabel, setSelectedLabel] = useState<string>('Congé Annuel');
  const [isMergedSpan, setIsMergedSpan] = useState<boolean>(false);
  const [customDatesText, setCustomDatesText] = useState<string>('');

  // UI state
  const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');
  const [historyTick, setHistoryTick] = useState<number>(0);
  const [confirmRemoveActive, setConfirmRemoveActive] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Synchronise l'agent sélectionné lors de l'ouverture
  useEffect(() => {
    if (isOpen) {
      setConfirmRemoveActive(false);
      setConfirmDeleteId(null);
      setSearchQuery('');
      setIsMergedSpan(selectedCode === 'MAT' || /maternité|maternite/i.test(selectedLabel));
      if (initialStaffId && staffList.some((s) => s.id === initialStaffId)) {
        setSelectedStaffId(initialStaffId);
        const staff = staffList.find((s) => s.id === initialStaffId);
        if (staff) setCategoryFilter(staff.category);
      } else if (initialCategory && initialCategory !== 'all') {
        setCategoryFilter(initialCategory);
        const match = staffList.find((s) => s.category === initialCategory);
        if (match) setSelectedStaffId(match.id);
      }
    }
  }, [isOpen, initialStaffId, initialCategory, staffList]);

  // Met à jour datesText officiel
  useEffect(() => {
    const fStart = formatFrenchDate(startDateStr);
    const fEnd = formatFrenchDate(endDateStr);
    setCustomDatesText(`du ${fStart} au ${fEnd}`);
  }, [startDateStr, endDateStr]);

  // Coche la cellule fusionnée par défaut uniquement pour la maternité
  useEffect(() => {
    const isMat = selectedCode === 'MAT' || /maternité|maternite/i.test(selectedLabel);
    setIsMergedSpan(isMat);
  }, [selectedCode, selectedLabel]);

  const currentStaff = useMemo(() => {
    return staffList.find((s) => s.id === selectedStaffId) || staffList[0];
  }, [staffList, selectedStaffId]);

  // Filtrage du personnel
  const filteredStaffList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staffList.filter((s) => {
      const matchCat = categoryFilter === 'all' || s.category === categoryFilter;
      const matchSearch =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        (s.gradeLandscape || '').toLowerCase().includes(q) ||
        (s.rolePortrait || '').toLowerCase().includes(q) ||
        (s.teamGroup || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [staffList, categoryFilter, searchQuery]);

  // Congés déjà enregistrés pour l'agent (se rafraîchit immédiatement après suppression)
  const existingStaffLeaves = useMemo(() => {
    if (!currentStaff) return [];
    return objectBoxStore.getStaffLeaves(currentStaff.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStaff, isOpen, historyTick]);

  // Analyse des chevauchements de mois
  const currentMonthOverlap = useMemo(() => {
    return calculateMonthDateOverlap(startDateStr, endDateStr, currentMonthInfo.year, currentMonthInfo.monthIndex);
  }, [startDateStr, endDateStr, currentMonthInfo]);

  const nextMonthOverlap = useMemo(() => {
    return calculateMonthDateOverlap(startDateStr, endDateStr, nextMonthInfo.year, nextMonthInfo.monthIndex);
  }, [startDateStr, endDateStr, nextMonthInfo]);

  const isCrossMonth = useMemo(() => {
    if (!currentMonthOverlap) return false;
    return currentMonthOverlap.endsAfterMonth || (nextMonthOverlap !== null && nextMonthOverlap.overlapDays > 0);
  }, [currentMonthOverlap, nextMonthOverlap]);

  const isDateOrderValid = Boolean(startDateStr && endDateStr && endDateStr >= startDateStr);

  if (!isOpen) return null;

  const handleSelectPreset = (p: { code: string; label: string }) => {
    const isMat = p.code === 'MAT' || /maternité|maternite/i.test(p.label);
    setSelectedCode(p.code);
    setSelectedLabel(p.label);
    setIsMergedSpan(isMat);
    if (isMat) {
      setDurationDays(98);
      try {
        const start = parseIsoDate(startDateStr);
        const end = new Date(start.getTime());
        end.setUTCDate(end.getUTCDate() + 98 - 1);
        setEndDateStr(toIsoDate(end));
      } catch {
        // ignore
      }
    }
  };

  const handleConfirmAssign = (createNext = false) => {
    if (!currentStaff || !isDateOrderValid) return;

    let currentStartDay = 1;
    let currentEndDay = daysInCurrentMonth;
    if (currentMonthOverlap) {
      currentStartDay = currentMonthOverlap.startDay;
      currentEndDay = currentMonthOverlap.endDay;
    } else {
      currentStartDay = 1;
      currentEndDay = 1;
    }

    onAssignLeave(
      currentStaff.id,
      selectedCode,
      selectedLabel,
      currentStartDay,
      currentEndDay,
      isMergedSpan,
      customDatesText.trim(),
      {
        startDate: startDateStr,
        endDate: endDateStr,
        durationDays,
      }
    );

    if (createNext && onCreateOrSwitchMonth) {
      onCreateOrSwitchMonth(nextMonthInfo.year, nextMonthInfo.monthIndex);
    }

    onClose();
  };

  const handleConfirmRemove = () => {
    if (!currentStaff) return;
    if (!confirmRemoveActive) {
      setConfirmRemoveActive(true);
      return;
    }
    const start = currentMonthOverlap ? currentMonthOverlap.startDay : 1;
    const end = currentMonthOverlap ? currentMonthOverlap.endDay : daysInCurrentMonth;
    onRemoveLeave(currentStaff.id, start, end);
    setConfirmRemoveActive(false);
    onClose();
  };

  const handleDeleteExistingLeave = (leaveId: string) => {
    if (confirmDeleteId !== leaveId) {
      setConfirmDeleteId(leaveId);
      return;
    }
    objectBoxStore.removeStaffLeaveRecord(leaveId);
    setConfirmDeleteId(null);
    setHistoryTick((n) => n + 1);
  };

  const sTheme = currentStaff ? getTeamTheme(currentStaff.teamGroup) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Poser un congé"
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4 font-sans"
    >
      <div className="bg-slate-950 border-t sm:border border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-4xl w-full h-[100dvh] sm:h-auto sm:max-h-[93vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Header compact & clair */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] sm:text-base font-bold text-white tracking-tight truncate">
                Poser un congé
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 truncate">
                <span className="text-emerald-300 font-semibold">Planning : {monthName}</span>
                <span className="hidden sm:inline">· Aujourd&apos;hui : {todayLabel}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-w-[44px] min-h-[44px] text-slate-300 hover:text-white rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 transition-colors shrink-0 flex items-center justify-center touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Onglets pleins écran sur mobile */}
        <div className="px-3 sm:px-6 py-2 border-b border-slate-800/80 bg-slate-900/50 shrink-0">
          <div className="grid grid-cols-2 sm:inline-flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`min-h-[40px] px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 touch-manipulation ${
                activeTab === 'create'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarPlus className="w-4 h-4 shrink-0" />
              <span>Nouveau congé</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[40px] px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 touch-manipulation ${
                activeTab === 'history'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarCheck className="w-4 h-4 shrink-0" />
              <span>Enregistrés ({existingStaffLeaves.length})</span>
            </button>
          </div>
        </div>

        {/* Contenu défilable */}
        <div className="p-3 sm:p-6 space-y-4 overflow-y-auto overflow-x-hidden flex-1 overscroll-contain">
          {activeTab === 'history' ? (
            /* ONGLET : CONGÉS ENREGISTRÉS POUR CET AGENT */
            <div className="space-y-3">
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">Agent sélectionné</div>
                  <div className="font-bold text-white text-sm truncate">
                    {currentStaff?.fullName}
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-full bg-sky-950 text-sky-300 border border-sky-800">
                  {existingStaffLeaves.length} congé{existingStaffLeaves.length > 1 ? 's' : ''}
                </span>
              </div>

              {existingStaffLeaves.length === 0 ? (
                <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 sm:p-8 text-center space-y-2.5">
                  <CalendarIcon className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-slate-200 font-semibold text-sm">
                    Aucun congé enregistré pour cet agent.
                  </p>
                  <p className="text-slate-400 text-xs">
                    Appuyez ci-dessous pour ajouter un congé annuel, maladie ou maternité.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('create')}
                    className="mt-2 min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 touch-manipulation"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Créer un congé maintenant</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {existingStaffLeaves.map((l) => {
                    const isConfirming = confirmDeleteId === l.id;
                    return (
                      <div
                        key={l.id}
                        className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="font-mono font-black text-xs px-2.5 py-1.5 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-800 shrink-0">
                              {l.leaveCode}
                            </span>
                            <div className="min-w-0">
                              <div className="text-white font-bold text-sm leading-snug">
                                {l.leaveLabel}
                              </div>
                              <div className="text-emerald-300 font-mono text-xs mt-0.5">
                                {l.datesText || `Du ${formatFrenchDate(l.startDate)} au ${formatFrenchDate(l.endDate)}`}
                              </div>
                              <div className="text-slate-400 text-xs flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                                <span>{l.durationDays} jour{l.durationDays > 1 ? 's' : ''}</span>
                                <span>·</span>
                                <span>Du {formatFrenchDate(l.startDate)} au {formatFrenchDate(l.endDate)}</span>
                                {l.isMergedSpan && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 text-[10px] border border-indigo-800">
                                    Cellule fusionnée
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/70">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[40px] px-3 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold touch-manipulation"
                              >
                                Annuler
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteExistingLeave(l.id)}
                                className="min-h-[40px] px-3.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 touch-manipulation"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Confirmer la suppression</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteExistingLeave(l.id)}
                              className="min-h-[40px] px-3 text-red-300 hover:text-white hover:bg-red-950/80 border border-red-900/60 rounded-lg transition-colors text-xs font-semibold flex items-center gap-1.5 touch-manipulation"
                              title="Supprimer ce congé"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span>Supprimer</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ONGLET : CRÉATION D'UN NOUVEAU CONGÉ */
            <>
              {/* ÉTAPE 1 : QUI ? */}
              <section className="space-y-3 bg-slate-900/60 border border-slate-800/90 p-3.5 sm:p-4 rounded-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div className="flex items-center gap-1.5 text-white font-bold text-sm">
                      <User className="w-4 h-4 text-sky-400" />
                      <span>Qui part en congé ?</span>
                    </div>
                  </div>
                  {currentStaff && (
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      #{currentStaff.id} · {currentStaff.horaireBlock}
                    </span>
                  )}
                </div>

                {/* Filtres de catégorie (défilable sur mobile) */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  {[
                    { id: 'all', label: 'Tous' },
                    { id: 'medical', label: 'Médical' },
                    { id: 'paramedical_day', label: 'Paraméd. Jour' },
                    { id: 'paramedical_guard', label: 'Garde 16h' },
                    { id: 'hygiene', label: 'Hygiène 12h' },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategoryFilter(c.id as StaffCategory | 'all')}
                      className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all touch-manipulation ${
                        categoryFilter === c.id
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* Barre de recherche rapide */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un nom, grade ou équipe…"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-9 py-2.5 text-white placeholder:text-slate-500 text-[15px] sm:text-xs focus:outline-none focus:border-sky-500 min-h-[44px] sm:min-h-[38px]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Effacer la recherche"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Sélecteur d'agent + carte sélectionnée */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                      Liste ({filteredStaffList.length} agent{filteredStaffList.length > 1 ? 's' : ''})
                    </label>
                    <select
                      value={filteredStaffList.some((s) => s.id === selectedStaffId) ? selectedStaffId : (filteredStaffList[0]?.id ?? '')}
                      onChange={(e) => setSelectedStaffId(Number(e.target.value))}
                      disabled={filteredStaffList.length === 0}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-semibold text-[15px] sm:text-xs focus:outline-none focus:border-sky-500 min-h-[44px] sm:min-h-[40px] disabled:opacity-50"
                    >
                      {filteredStaffList.length === 0 ? (
                        <option value="">Aucun agent trouvé</option>
                      ) : (
                        filteredStaffList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} — {s.gradeLandscape || s.rolePortrait} {s.teamGroup ? `(Éq. ${s.teamGroup})` : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {currentStaff && (
                    <div className="bg-slate-950 border border-sky-800/40 px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 min-h-[44px]">
                      <div className="min-w-0">
                        <div className="text-[10.5px] uppercase tracking-wide text-sky-400 font-bold">
                          Agent choisi
                        </div>
                        <div className="text-white font-bold text-sm truncate">
                          {currentStaff.fullName}
                        </div>
                        <div className="text-slate-400 text-xs truncate">
                          {currentStaff.gradeLandscape || currentStaff.rolePortrait}
                        </div>
                      </div>
                      {currentStaff.teamGroup && sTheme && (
                        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 ${sTheme.fullBadge}`}>
                          Éq. {currentStaff.teamGroup}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* ÉTAPE 2 : QUEL CONGÉ ? */}
              <section className="space-y-3 bg-slate-900/60 border border-slate-800/90 p-3.5 sm:p-4 rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 text-xs font-black flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex items-center gap-1.5 text-white font-bold text-sm">
                      <Tag className="w-4 h-4 text-amber-400" />
                      <span>Quel type de congé ?</span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-950 text-amber-200 border border-amber-700">
                    {selectedCode} · {selectedLabel}
                  </span>
                </div>

                {/* Tuiles grandes et lisibles pour le pouce */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {COMMON_LEAVE_PRESETS.map((preset) => {
                    const isSelected = selectedCode === preset.code;
                    return (
                      <button
                        key={preset.code}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 active:scale-[0.98] touch-manipulation ${
                          isSelected
                            ? `${preset.bg} ring-2 ring-white/40 shadow-sm font-bold`
                            : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="inline-block font-mono font-black text-[11px] px-1.5 py-0.5 rounded bg-black/40">
                            {preset.code}
                          </span>
                          <span className="block text-xs leading-tight mt-1 truncate">
                            {preset.label}
                          </span>
                        </div>
                        {isSelected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ÉTAPE 3 : QUAND ? */}
              <section className="space-y-3.5 bg-slate-900/60 border border-slate-800/90 p-3.5 sm:p-4 rounded-2xl">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="text-white font-bold text-sm">
                    Choisir les dates
                  </div>
                </div>

                <DatePicker
                  startDate={startDateStr}
                  endDate={endDateStr}
                  activePlanningMonth={monthName}
                  onChange={(s, e, d) => {
                    setStartDateStr(s);
                    setEndDateStr(e);
                    setDurationDays(d);
                  }}
                />

                {!isDateOrderValid && (
                  <div className="flex items-center gap-2 text-xs text-red-200 bg-red-950/70 border border-red-700 rounded-xl p-3">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>La date de fin doit être égale ou après la date de début.</span>
                  </div>
                )}

                {/* Continuité multi-mois */}
                {isCrossMonth && (
                  <div className="bg-gradient-to-r from-emerald-950/80 via-slate-900 to-indigo-950/80 border border-emerald-600/50 rounded-xl p-3 sm:p-4 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                      <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Ce congé continue sur le mois suivant ({durationDays} jours)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {currentMonthOverlap && (
                        <div className="bg-slate-950/70 border border-emerald-800/60 p-2.5 rounded-lg">
                          <span className="text-slate-400 text-[11px] font-semibold block">
                            {currentMonthInfo.monthLabel} {currentMonthInfo.year}
                          </span>
                          <span className="text-white font-mono font-bold text-xs">
                            Jours {currentMonthOverlap.startDay} à {currentMonthOverlap.endDay} ({currentMonthOverlap.overlapDays}j)
                          </span>
                        </div>
                      )}

                      {nextMonthOverlap && (
                        <div className="bg-slate-950/70 border border-indigo-800/60 p-2.5 rounded-lg">
                          <span className="text-slate-400 text-[11px] font-semibold block">
                            {nextMonthInfo.monthLabel} {nextMonthInfo.year}
                          </span>
                          <span className="text-indigo-300 font-mono font-bold text-xs">
                            Jours {nextMonthOverlap.startDay} à {nextMonthOverlap.endDay} ({nextMonthOverlap.overlapDays}j)
                          </span>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      À l&apos;ouverture de <strong className="text-white">{nextMonthInfo.monthLabel} {nextMonthInfo.year}</strong>,{' '}
                      {currentStaff?.fullName} aura automatiquement ses jours {nextMonthOverlap?.startDay || 1} à {nextMonthOverlap?.endDay || 22} marqués en{' '}
                      <strong className="text-emerald-400">{selectedCode}</strong>.
                    </p>
                  </div>
                )}

                {/* Options avancées conservées intégralement */}
                <div className="pt-3 border-t border-slate-800/80 space-y-3">
                  <label className="flex items-start gap-3 cursor-pointer text-slate-200 hover:text-white bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 touch-manipulation">
                    <input
                      type="checkbox"
                      checked={isMergedSpan}
                      onChange={(e) => setIsMergedSpan(e.target.checked)}
                      className="w-5 h-5 mt-0.5 rounded border-slate-600 text-emerald-600 focus:ring-emerald-500 shrink-0"
                    />
                    <span className="text-xs leading-snug">
                      <strong className="block text-white font-semibold">
                        Fusionner les cases en Paysage
                      </strong>
                      <span className="text-slate-400 text-[11px]">
                        Coché par défaut uniquement pour le congé de maternité.
                      </span>
                    </span>
                  </label>

                  <div>
                    <label className="block text-[11px] text-slate-300 font-semibold mb-1.5">
                      Mention officielle (colonne O.B.S Portrait) :
                    </label>
                    <input
                      type="text"
                      value={customDatesText}
                      onChange={(e) => setCustomDatesText(e.target.value)}
                      placeholder="ex: du 23/10/2026 au 22/11/2026"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-[15px] sm:text-xs focus:outline-none focus:border-emerald-500 font-mono min-h-[44px] sm:min-h-[38px]"
                    />
                  </div>
                </div>
              </section>

              {/* ÉTAPE 4 : APERÇU */}
              {currentStaff && currentMonthOverlap && (
                <section className="space-y-2.5 bg-slate-900/60 border border-slate-800/90 p-3.5 sm:p-4 rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-yellow-500/90 text-slate-950 text-xs font-black flex items-center justify-center shrink-0">
                        4
                      </span>
                      <span className="text-white font-bold text-sm">
                        Aperçu sur {currentMonthInfo.monthLabel}
                      </span>
                    </div>
                    <span className="text-xs text-slate-300 font-mono">
                      J{currentMonthOverlap.startDay}–J{currentMonthOverlap.endDay} :{' '}
                      <strong className="text-emerald-400">{selectedCode}</strong>
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 sm:hidden">
                    Faites glisser horizontalement pour voir tout le mois.
                  </p>

                  <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950 p-2">
                    <div className="flex items-center gap-1 min-w-[660px]">
                      {Array.from({ length: daysInCurrentMonth }, (_, i) => i + 1).map((d) => {
                        const isInPeriod = d >= currentMonthOverlap.startDay && d <= currentMonthOverlap.endDay;
                        const currentVal = currentStaff.dailyActivity?.[d] || 'N';
                        const displayVal = isInPeriod ? selectedCode : currentVal;

                        return (
                          <div
                            key={d}
                            className={`flex-1 flex flex-col items-center justify-center py-1.5 px-0.5 rounded-lg border text-center ${
                              isInPeriod
                                ? 'bg-emerald-950 border-emerald-500 text-emerald-200 ring-1 ring-emerald-400 font-bold'
                                : 'bg-slate-900/80 border-slate-800 text-slate-400'
                            }`}
                          >
                            <span className="text-[9.5px] font-mono text-slate-400">{d}</span>
                            <span className="text-[10.5px] font-bold mt-0.5 truncate max-w-[28px]">
                              {displayVal}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Barre d'action fixe en bas avec récapitulatif permanent */}
        <div className="px-3 sm:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-slate-900 border-t border-slate-800 shrink-0 space-y-2.5">
          {activeTab === 'create' && currentStaff && (
            <div className="flex items-center justify-between gap-2 text-xs bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-2">
              <div className="min-w-0 truncate">
                <strong className="text-white">{currentStaff.fullName}</strong>
                <span className="text-slate-400"> · </span>
                <span className="font-mono font-bold text-emerald-400">{selectedCode}</span>
                <span className="text-slate-400"> · </span>
                <span className="text-slate-200 font-mono">
                  {formatFrenchDate(startDateStr)} → {formatFrenchDate(endDateStr)}
                </span>
              </div>
              <span className="shrink-0 font-mono font-bold text-emerald-300 bg-emerald-950 border border-emerald-800 px-2 py-0.5 rounded-full">
                {durationDays}j
              </span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl font-semibold transition-colors text-xs flex items-center justify-center touch-manipulation"
              >
                Fermer
              </button>
              {confirmRemoveActive ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleConfirmRemove}
                    className="flex-1 min-h-[44px] px-3 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1 touch-manipulation"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Confirmer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveActive(false)}
                    className="min-h-[44px] px-2.5 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold touch-manipulation"
                    aria-label="Annuler"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmRemove}
                  className="min-h-[44px] px-3.5 py-2 bg-red-950/70 hover:bg-red-900/80 border border-red-800/80 text-red-200 rounded-xl font-semibold transition-colors text-xs flex items-center justify-center gap-1.5 touch-manipulation"
                  title="Supprimer le congé sur le mois actif et rétablir l'activité normale"
                >
                  <Trash2 className="w-4 h-4 text-red-400 shrink-0" />
                  <span className="truncate">Retirer du mois</span>
                </button>
              )}
            </div>

            {activeTab === 'create' && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {isCrossMonth && onCreateOrSwitchMonth && (
                  <button
                    type="button"
                    disabled={!currentStaff || !isDateOrderValid}
                    onClick={() => handleConfirmAssign(true)}
                    className="min-h-[46px] px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 disabled:opacity-50 text-white rounded-xl font-bold shadow-lg transition-all text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] touch-manipulation"
                    title={`Valider le congé et créer/ouvrir immédiatement le planning de ${nextMonthInfo.monthLabel} ${nextMonthInfo.year}`}
                  >
                    <Sparkles className="w-4 h-4 text-yellow-300 shrink-0" />
                    <span>Valider &amp; Créer {nextMonthInfo.monthLabel} {nextMonthInfo.year}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!currentStaff || !isDateOrderValid}
                  onClick={() => handleConfirmAssign(false)}
                  className="min-h-[48px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold shadow-lg transition-all text-sm sm:text-xs flex items-center justify-center gap-2 active:scale-[0.99] touch-manipulation"
                >
                  <CheckCircle2 className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" />
                  <span>Appliquer au Planning {monthName}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

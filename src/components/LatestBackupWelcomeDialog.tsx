import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Cloud,
  CloudDownload,
  FileSpreadsheet,
  History,
  Users,
  X,
  Clock,
  Tag,
  Archive,
  RefreshCw,
  AlertTriangle,
  Wifi,
  Settings,
} from 'lucide-react';

export interface LoadedBackupInfo {
  source: 'supabase' | 'unconfigured' | 'error';
  realtimeConnected: boolean;
  monthName: string;
  isModificatif: boolean;
  staffCount: number;
  historyCount: number;
  leavesCount: number;
  archivesCount: number;
  savedAt: string | null;
  errorMessage?: string | null;
}

interface LatestBackupWelcomeDialogProps {
  isOpen: boolean;
  isLoading: boolean;
  info: LoadedBackupInfo;
  onClose: () => void;
  onOpenPdf: () => void;
  onOpenMonthHistory: () => void;
  onPullSupabase: () => void;
  onOpenSupabaseConfig: () => void;
  isPulling: boolean;
}

function formatSavedDate(raw: string | null): string {
  if (!raw) return 'À l’instant';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

export const LatestBackupWelcomeDialog: React.FC<LatestBackupWelcomeDialogProps> = ({
  isOpen,
  isLoading,
  info,
  onClose,
  onOpenPdf,
  onOpenMonthHistory,
  onPullSupabase,
  onOpenSupabaseConfig,
  isPulling,
}) => {
  const accentBarClass =
    info.source === 'supabase'
      ? 'bg-gradient-to-r from-sky-500 via-emerald-400 to-indigo-500'
      : info.source === 'error'
      ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-rose-500'
      : 'bg-gradient-to-r from-amber-400 via-sky-500 to-indigo-500';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="latest-backup-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="no-print fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            key="latest-backup-dialog-card"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto overflow-x-hidden bg-slate-950 text-white border border-slate-700/80 rounded-3xl shadow-2xl ring-1 ring-white/10"
          >
            {/* Header accent bar */}
            <div className={`h-1.5 w-full ${accentBarClass}`} />

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {/* Top row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      isLoading
                        ? 'bg-sky-950/80 text-sky-300 border-sky-700'
                        : info.source === 'supabase'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                        : info.source === 'error'
                        ? 'bg-rose-950/80 text-rose-300 border-rose-700'
                        : 'bg-amber-950/80 text-amber-300 border-amber-700'
                    }`}
                  >
                    {isLoading ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : info.source === 'supabase' ? (
                      <Cloud className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    <span>
                      {isLoading
                        ? 'Connexion Supabase…'
                        : info.source === 'supabase'
                        ? 'Base Supabase (Unique)'
                        : info.source === 'error'
                        ? 'Erreur de connexion'
                        : 'Supabase non configuré'}
                    </span>
                  </span>

                  {info.realtimeConnected && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                      <Wifi className="w-3 h-3" />
                      <span>Realtime</span>
                    </span>
                  )}

                  {info.isModificatif && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase">
                      Modificatif
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer"
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Month Focus Spotlight */}
              <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/60 border border-slate-700/80 p-4 sm:p-5 text-center space-y-2 shadow-inner">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-300 mx-auto">
                  <Calendar className="w-5 h-5" />
                </div>
                <p className="text-[11px] uppercase tracking-widest text-slate-400 font-bold">
                  Mois ouvert actuellement
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white break-words">
                  {info.monthName}
                </h2>
                <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{formatSavedDate(info.savedAt)}</span>
                </div>
              </div>

              {/* Warning / Error notice */}
              {info.source === 'unconfigured' && (
                <div className="rounded-2xl bg-amber-950/50 border border-amber-600/60 p-3 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold">Aucune base locale n’est utilisée</p>
                    <p className="text-[11px] text-amber-200/85">
                      Configurez l’URL et la clé publique Supabase pour activer la persistance et la synchronisation Realtime.
                    </p>
                  </div>
                </div>
              )}

              {info.source === 'error' && info.errorMessage && (
                <div className="rounded-2xl bg-rose-950/50 border border-rose-600/60 p-3 text-xs text-rose-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold">Impossible de charger depuis Supabase</p>
                    <p className="text-[11px] text-rose-200/85 break-words">{info.errorMessage}</p>
                  </div>
                </div>
              )}

              {/* Compact Data Summary Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2.5 flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-400">Personnel</div>
                    <div className="font-bold text-white">{info.staffCount} agents</div>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2.5 flex items-center gap-2.5">
                  <History className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-400">Historique</div>
                    <div className="font-bold text-white">{info.historyCount} mois</div>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2.5 flex items-center gap-2.5">
                  <Tag className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-400">Congés suivis</div>
                    <div className="font-bold text-white">{info.leavesCount}</div>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2.5 flex items-center gap-2.5">
                  <Archive className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-400">Archives</div>
                    <div className="font-bold text-white">{info.archivesCount}</div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                {info.source === 'unconfigured' || info.source === 'error' ? (
                  <button
                    type="button"
                    onClick={onPullSupabase}
                    disabled={isPulling}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold transition-colors shadow-lg disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${isPulling ? 'animate-spin' : ''}`} />
                    <span>{isPulling ? 'Connexion…' : 'Réessayer la connexion'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenPdf}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-bold transition-colors shadow-lg shadow-sky-950/50"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Ouvrir ce mois (Tableaux PDF)</span>
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onPullSupabase}
                    disabled={isPulling}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700 text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    {isPulling ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudDownload className="w-3.5 h-3.5" />
                    )}
                    <span>{isPulling ? 'Chargement…' : 'Actualiser Supabase'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenMonthHistory}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors"
                  >
                    <History className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Changer de mois</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
                >
                  Continuer sur le tableau de bord
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

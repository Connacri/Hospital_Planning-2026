import React from 'react';
import {
  LayoutGrid,
  FileSpreadsheet,
  Users,
  Calendar,
  Activity,
  SlidersHorizontal,
  ShieldCheck,
  Building2,
  Database,
  Cloud,
  Globe,
  Bell,
  Sparkles,
  Printer,
  Plus,
} from 'lucide-react';
import { SupportedLocale } from '../i18n/translations';
import avatarChief from '../assets/images/doctor_chief_avatar_1791546807017.jpg';
import hospitalLogo from '../assets/images/eh_ain_el_turck_logo.png';

const AVATAR_CHIEF = avatarChief;
const FALLBACK_AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='32' fill='%230F172A'/%3E%3Cpath d='M32 16a10 10 0 100 20 10 10 0 000-20zm0 24c-11 0-20 6.7-20 15v1h40v-1c0-8.3-9-15-20-15z' fill='%2394A3B8'/%3E%3C/svg%3E";

export type ActiveTab = 'dashboard' | 'documents' | 'staff' | 'objectbox' | 'supabase' | 'flutter' | 'privacy';

interface ModernAppSidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenColumnWidths: () => void;
  onOpenCreateMonth: () => void;
  onOpenServiceSettings: () => void;
  onOpenRegulatoryAlerts: () => void;
  onOpenGuardStats: () => void;
  locale: SupportedLocale;
  onToggleLocale: () => void;
  staffCount: number;
}

export const ModernAppSidebar: React.FC<ModernAppSidebarProps> = ({
  activeTab,
  onSelectTab,
  onOpenColumnWidths,
  onOpenCreateMonth,
  onOpenServiceSettings,
  onOpenRegulatoryAlerts,
  onOpenGuardStats,
  locale,
  onToggleLocale,
  staffCount,
}) => {
  return (
    <aside className="no-print w-auto lg:w-[82px] max-w-full bg-[#1A1C29] m-2 sm:m-3 lg:m-4 rounded-[22px] sm:rounded-[32px] p-2 sm:p-3 lg:py-5 flex lg:flex-col items-center justify-between gap-2 shrink-0 shadow-2xl border border-white/5 select-none z-30 overflow-hidden">
      
      {/* Top Brand Official Hospital Logo */}
      <div className="flex lg:flex-col items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          title="Accueil Dashboard Médical — E.H. Aïn El Türck"
          className="group relative w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white p-1 hover:bg-slate-50 border border-white/20 flex items-center justify-center shadow-lg transition-transform hover:scale-105 active:scale-95 overflow-hidden shrink-0"
        >
          <img
            src={hospitalLogo}
            alt="Logo Officiel E.H. Aïn El Türck"
            className="w-full h-full object-contain"
          />
        </button>

        {/* Separator on desktop */}
        <div className="hidden lg:block w-7 h-[1px] bg-white/10 my-1" />
      </div>

      {/* Main Navigation Icons (scrollable horizontally on mobile so nothing ever overflows) */}
      <nav className="flex lg:flex-col items-center gap-1 sm:gap-2 lg:gap-3 flex-1 lg:flex-none min-w-0 max-w-full overflow-x-auto lg:overflow-visible px-0.5 py-0.5 justify-start sm:justify-center">
        
        {/* 1. Dashboard (Vue d'ensemble prototype) */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          title="Tableau de bord (Vue d'ensemble)"
          className={`relative group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition-all ${
            activeTab === 'dashboard'
              ? 'bg-[#FFB3BA] text-[#9F1239] shadow-lg font-bold scale-105'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <LayoutGrid className="w-4 h-4 sm:w-5 sm:h-5" />
          {activeTab === 'dashboard' && (
            <span className="hidden lg:block absolute -right-2 top-1/2 -translate-y-1/2 w-1.5 h-4 bg-[#FF758F] rounded-l-full shadow-sm" />
          )}
        </button>

        {/* 2. Documents & Plannings PDF (A4) */}
        <button
          type="button"
          onClick={() => onSelectTab('documents')}
          title="Tableaux d'Activité & Plannings PDF A4"
          className={`relative group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition-all ${
            activeTab === 'documents'
              ? 'bg-[#FFB3BA] text-[#9F1239] shadow-lg font-bold scale-105'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 sm:w-5 sm:h-5" />
          {activeTab === 'documents' && (
            <span className="hidden lg:block absolute -right-2 top-1/2 -translate-y-1/2 w-1.5 h-4 bg-[#FF758F] rounded-l-full shadow-sm" />
          )}
        </button>

        {/* 3. Personnel & Équipes */}
        <button
          type="button"
          onClick={() => onSelectTab('staff')}
          title={`Personnel Hospitalier (${staffCount} membres)`}
          className={`relative group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition-all ${
            activeTab === 'staff'
              ? 'bg-[#FFB3BA] text-[#9F1239] shadow-lg font-bold scale-105'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Users className="w-4 h-4 sm:w-5 sm:h-5" />
          {activeTab === 'staff' && (
            <span className="hidden lg:block absolute -right-2 top-1/2 -translate-y-1/2 w-1.5 h-4 bg-[#FF758F] rounded-l-full shadow-sm" />
          )}
        </button>

        {/* 4. Calendrier & Création Mois */}
        <button
          type="button"
          onClick={onOpenCreateMonth}
          title="Changer de mois ou créer un nouveau mois"
          className="group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full text-slate-400 hover:text-white hover:bg-white/5 flex items-center justify-center transition-all"
        >
          <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* 5. Activité & Statistiques de Gardes */}
        <button
          type="button"
          onClick={onOpenGuardStats}
          title="Statistiques de gardes & rotations"
          className="group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full text-slate-400 hover:text-white hover:bg-white/5 flex items-center justify-center transition-all"
        >
          <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* 6. Alertes & Normes */}
        <button
          type="button"
          onClick={onOpenRegulatoryAlerts}
          title="Alertes réglementaires hospitalières"
          className="group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full text-slate-400 hover:text-white hover:bg-white/5 flex items-center justify-center transition-all"
        >
          <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* 7. Réglage en direct des largeurs de colonnes PDF */}
        <button
          type="button"
          onClick={onOpenColumnWidths}
          title="Régler les largeurs des colonnes (Nom, Grade, Équipe, etc.)"
          className="group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full text-amber-400/90 hover:text-amber-300 hover:bg-amber-400/10 flex items-center justify-center transition-all"
        >
          <SlidersHorizontal className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* 8. ObjectBox Studio */}
        <button
          type="button"
          onClick={() => onSelectTab('objectbox')}
          title="Moteur ObjectBox Réactif"
          className={`relative group w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-full flex items-center justify-center transition-all ${
            activeTab === 'objectbox'
              ? 'bg-[#FFB3BA] text-[#9F1239] shadow-lg font-bold'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Database className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

      </nav>

      {/* Bottom Profile & Actions */}
      <div className="flex lg:flex-col items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Language switch */}
        <button
          type="button"
          onClick={onToggleLocale}
          title={`Langue: ${locale.toUpperCase()} (Cliquer pour changer)`}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 text-[9.5px] sm:text-[10px] font-bold flex items-center justify-center border border-white/10 transition-colors shrink-0"
        >
          {locale.toUpperCase()}
        </button>

        {/* Doctor Chief Avatar (From prototype) */}
        <div
          onClick={onOpenServiceSettings}
          className="cursor-pointer relative group w-8 h-8 sm:w-10 sm:h-10 rounded-full overflow-hidden ring-2 ring-rose-400/60 hover:ring-rose-300 shadow-md transition-all hover:scale-105 shrink-0"
          title="Dr. Medjber Tami · Médecin Chef en Rhumatologie"
        >
          <img
            src={AVATAR_CHIEF}
            alt="Dr. Medjber Tami"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = FALLBACK_AVATAR;
            }}
          />
          <span className="absolute bottom-0 right-0 w-2 h-2 sm:w-2.5 sm:h-2.5 bg-emerald-400 rounded-full ring-2 ring-[#1A1C29]" />
        </div>
      </div>

    </aside>
  );
};

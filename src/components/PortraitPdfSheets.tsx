import React, { useState } from 'react';
import { Plus, Trash2, Tag, Repeat, Check, HeartHandshake, Layers, Sparkles, FileText, Download, ArrowUpDown, GripVertical, CalendarPlus, PenLine } from 'lucide-react';
import {
  HospitalDocumentConfig,
  StaffEntity,
  StaffCategory,
  objectBoxStore,
  DoctorWeeklySchedule,
  buildStandard08h16hActivity,
  buildGuard16hActivity,
  buildHygiene12hActivity,
  DEFAULT_LEAVE_TYPES,
  LeaveTypeItem,
  TableModificatifKey,
  isTableModificatif,
  getActiveNotesForTable,
  TableTargetKey,
  SignaturePageKey,
  getSignaturesForPage,
  cleanNoteText,
  getColumnWidths,
} from '../db/objectboxEngine';
import { EditableText } from './EditableText';
import { OfficialHospitalStamp, OfficialHospitalQrCode } from './OfficialStampAndQr';
import { ValidationStatus } from './DocumentValidationModal';
import hospitalLogo from '../assets/images/eh_ain_el_turck_logo.png';

interface PortraitPdfSheetsProps {
  activeSubPage: 'all' | 'p1' | 'p2' | 'p3';
  config: HospitalDocumentConfig;
  staffList: StaffEntity[];
  readOnly?: boolean;
  validationStatus?: ValidationStatus;
  showOfficialStamp?: boolean;
  showQrCode?: boolean;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  onUpdateStaffField: <K extends keyof StaffEntity>(id: number, field: K, value: StaffEntity[K]) => void;
  onUpdateDoctorWeekly: (id: number, dayKey: keyof DoctorWeeklySchedule, value: string) => void;
  onAddStaff: (entity: Omit<StaffEntity, 'id'>) => void;
  onDeleteStaff: (id: number) => void;
  onOpenGuardRotationModal?: () => void;
  onOpenLeaveTypesModal?: () => void;
  onOpenMaternityModal?: (staff?: StaffEntity) => void;
  onOpenStaffLeaveModal?: (staffId?: number) => void;
  onToggleTableModificatif?: (key: TableModificatifKey) => void;
  onOpenTableManagementModal?: (tab: 'table1' | 'table2' | 'table3') => void;
  onOpenAddNoteModal?: (target?: TableTargetKey) => void;
  onOpenOrganizer?: (category: StaffCategory) => void;
  onOpenSignaturesModal?: (pageKey: SignaturePageKey) => void;
  onExportSingleTable?: (sheetId: string, title: string, filename: string, orientation: 'portrait' | 'landscape') => void;
}

const LeavePickerButton: React.FC<{
  leaveTypes: LeaveTypeItem[];
  onSelect: (val: string) => void;
  onOpenLeaveTypesModal?: () => void;
  onOpenMaternityModal?: () => void;
  onOpenStaffLeaveModal?: () => void;
}> = ({ leaveTypes, onSelect, onOpenLeaveTypesModal, onOpenMaternityModal, onOpenStaffLeaveModal }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="no-print absolute right-0.5 top-1/2 -translate-y-1/2 z-20">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title="Choisir un type de congé ou observation"
        className="opacity-0 group-hover/obs:opacity-100 p-0.5 text-slate-500 hover:text-black hover:bg-slate-200 rounded transition-opacity"
      >
        <Tag className="w-2.5 h-2.5 text-amber-700" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-1 w-64 bg-slate-950 text-white border border-slate-700 rounded-lg shadow-2xl p-1.5 z-40 text-left text-[11px] font-sans divide-y divide-slate-800"
          >
            <div className="px-2 py-1 text-[10px] text-slate-400 font-semibold uppercase tracking-wider flex items-center justify-between">
              <span>Types de Congés & OBS</span>
              <span className="text-[9px] text-amber-400 font-normal">Clic = insérer</span>
            </div>

            {/* Quick official maternity option */}
            <div className="py-1">
              <button
                type="button"
                onClick={() => {
                  onSelect('CONGÉ de MATERNITÉ. 25/11/2025 au 26/04/2026');
                  setOpen(false);
                }}
                className="w-full text-left px-2 py-1.5 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-800/80 text-rose-200 text-[10.5px] font-medium transition-colors flex items-center gap-1.5"
                title="Insérer la mention exacte du PDF pour Bakhouche Sarra"
              >
                <HeartHandshake className="w-3 h-3 text-rose-400 shrink-0" />
                <span className="truncate">CONGÉ de MATERNITÉ. 25/11/2025 au 26/04/2026</span>
              </button>
            </div>

            <div className="py-1 max-h-48 overflow-y-auto space-y-0.5">
              {leaveTypes.map((lt) => (
                <div
                  key={lt.id}
                  className="w-full px-2 py-1 rounded hover:bg-slate-800 flex items-center justify-between gap-1 group/lt transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(lt.code === 'C' ? 'Congé (C)' : `${lt.code} : ${lt.label}`);
                      setOpen(false);
                    }}
                    className="flex items-center gap-1.5 text-left flex-1 min-w-0"
                    title={`Insérer complet : ${lt.code} : ${lt.label}`}
                  >
                    <span
                      className="font-bold font-mono px-1 py-0.2 rounded text-[10.5px]"
                      style={{
                        backgroundColor: lt.color ? `${lt.color}25` : '#ca8a0425',
                        color: lt.color || '#ca8a04',
                      }}
                    >
                      {lt.code}
                    </span>
                    <span className="text-[10px] text-slate-300 truncate group-hover/lt:text-white">
                      {lt.label}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelect(lt.code);
                      setOpen(false);
                    }}
                    title={`Insérer uniquement le code "${lt.code}"`}
                    className="px-1 text-[9px] font-mono text-slate-400 hover:text-amber-300 hover:bg-slate-700 rounded transition-colors"
                  >
                    code
                  </button>
                </div>
              ))}
            </div>
            <div className="pt-1 space-y-0.5">
              <div className="px-2 py-0.5 text-[9px] text-slate-500 uppercase font-semibold">
                Observations fréquentes
              </div>
              <div className="grid grid-cols-2 gap-1 px-1">
                {[
                  'En congé',
                  'Remplaçant',
                  '08h-16h',
                  'Garde',
                  'Surveillant Médical',
                  'Chargée de DMO',
                  'Effacer',
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onSelect(opt === 'Effacer' ? '' : opt);
                      setOpen(false);
                    }}
                    className={`text-left px-1.5 py-0.5 rounded text-[10px] truncate transition-colors ${
                      opt === 'Effacer'
                        ? 'text-red-400 hover:bg-red-950/60 col-span-2 text-center font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
            <div className="pt-1.5 mt-1 space-y-1">
              {onOpenStaffLeaveModal && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenStaffLeaveModal();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-2 py-1 rounded bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-200 text-[10px] font-bold transition-colors"
                >
                  <CalendarPlus className="w-3 h-3 text-emerald-400" />
                  <span>+ Poser un Congé (Calendrier)</span>
                </button>
              )}
              {onOpenMaternityModal && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenMaternityModal();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-2 py-1 rounded bg-rose-950/60 hover:bg-rose-900 border border-rose-800/80 text-rose-200 text-[10px] font-bold transition-colors"
                >
                  <HeartHandshake className="w-3 h-3 text-rose-400" />
                  <span>Gérer Congé Maternité (Fusion)</span>
                </button>
              )}
              {onOpenLeaveTypesModal && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenLeaveTypesModal();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-2 py-1 rounded bg-amber-950/60 hover:bg-amber-900 border border-amber-800/80 text-amber-200 text-[10px] font-bold transition-colors"
                >
                  <Tag className="w-3 h-3 text-amber-400" />
                  <span>Gérer / Ajouter des congés</span>
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const TableQuickActionToolbar: React.FC<{
  title: string;
  category: StaffCategory;
  sheetId: string;
  filename: string;
  orientation: 'portrait' | 'landscape';
  readOnly?: boolean;
  onOpenOrganizer?: (category: StaffCategory) => void;
  onExportSingleTable?: (sheetId: string, title: string, filename: string, orientation: 'portrait' | 'landscape') => void;
  onOpenStaffLeaveModal?: (staffId?: number) => void;
  onOpenGuardRotationModal?: () => void;
  showTeamSort?: boolean;
  onCustomSort?: (criteria: 'team' | 'name' | 'grade') => void;
  onCustomOrganizer?: () => void;
}> = ({
  title,
  category,
  sheetId,
  filename,
  orientation,
  readOnly,
  onOpenOrganizer,
  onExportSingleTable,
  onOpenStaffLeaveModal,
  onOpenGuardRotationModal,
  showTeamSort = true,
  onCustomSort,
  onCustomOrganizer,
}) => {
  if (readOnly) return null;
  return (
    <div
      data-no-print="true"
      className="no-print table-action-toolbar w-[210mm] max-w-[210mm] mx-auto mb-1.5 px-3 py-1.5 bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs font-sans shadow-lg"
    >
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-bold text-slate-200 flex items-center gap-1 mr-1">
          <ArrowUpDown className="w-3.5 h-3.5 text-sky-400" />
          <span>Trier :</span>
        </span>

        {showTeamSort && (
          <button
            type="button"
            onClick={() => {
              if (onCustomSort) onCustomSort('team');
              else objectBoxStore.sortStaffByCategory(category, 'team', 'asc', 'both');
            }}
            title="Trier par groupe d'équipe (A, B, C, D, E)"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 font-semibold shadow-2xs transition-all hover:scale-105 active:scale-95"
          >
            <span>🛡️ Équipe (A-E)</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (onCustomSort) onCustomSort('name');
            else objectBoxStore.sortStaffByCategory(category, 'name', 'asc', 'both');
          }}
          title="Trier par ordre alphabétique des noms (A à Z)"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold shadow-2xs transition-all hover:scale-105 active:scale-95"
        >
          <span>🔤 Nom (A-Z)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onCustomSort) onCustomSort('grade');
            else objectBoxStore.sortStaffByCategory(category, 'grade', 'asc', 'both');
          }}
          title="Trier par hiérarchie officielle hospitalière"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold shadow-2xs transition-all hover:scale-105 active:scale-95"
        >
          <span>🎖️ Grade</span>
        </button>

        {(onCustomOrganizer || onOpenOrganizer) && (
          <button
            type="button"
            onClick={() => {
              if (onCustomOrganizer) onCustomOrganizer();
              else if (onOpenOrganizer) onOpenOrganizer(category);
            }}
            title="Ouvrir l'organiseur complet avec glisser-déposer"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 border border-sky-300 font-bold shadow-2xs transition-all hover:scale-105 active:scale-95"
          >
            <GripVertical className="w-3.5 h-3.5 text-sky-700" />
            <span>Glisser-Déposer...</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {onOpenGuardRotationModal && (
          <button
            type="button"
            onClick={onOpenGuardRotationModal}
            title="Gérer la rotation des équipes de garde (période ou perpétuelle)"
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-sm transition-all hover:scale-105 active:scale-95"
          >
            <Repeat className="w-3.5 h-3.5 text-sky-100" />
            <span>Rotation des Équipes</span>
          </button>
        )}

        {onOpenStaffLeaveModal && (
          <button
            type="button"
            onClick={() => onOpenStaffLeaveModal()}
            title="Poser ou modifier un congé pour le personnel (avec calendrier interactif)"
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all hover:scale-105 active:scale-95"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-emerald-100" />
            <span>+ Poser un Congé</span>
          </button>
        )}

        {onExportSingleTable && (
          <button
            type="button"
            onClick={() => onExportSingleTable(sheetId, title, filename, orientation)}
            title="Télécharger immédiatement UNIQUEMENT ce tableau en PDF A4"
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm transition-all hover:scale-105 active:scale-95"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>Exporter ce tableau en PDF</span>
          </button>
        )}
      </div>
    </div>
  );
};

const OfficialPortraitHeader: React.FC<{
  config: HospitalDocumentConfig;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  readOnly?: boolean;
  compact?: boolean;
}> = ({ config, onUpdateConfig, readOnly = false, compact = false }) => (
  <div className="font-pdf text-black">
    <div className="flex items-center justify-between gap-3">
      <img
        src={hospitalLogo}
        alt="Logo E.H. Aïn El Türck"
        className={`${compact ? 'w-13 h-13' : 'w-16 h-16'} object-contain shrink-0`}
      />
      <div className="flex-1 text-center leading-tight">
        <div className="text-[16px] font-semibold tracking-tight">
          <EditableText
            value={config.republicHeader}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ republicHeader: v })}
          />
        </div>
        <div className="text-[14px] font-medium tracking-tight mt-0.5">
          <EditableText
            value={config.ministryHeader}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ ministryHeader: v })}
          />
        </div>
        <div className="text-[14px] font-medium mt-1">
          <EditableText
            value={config.hospitalHeader}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ hospitalHeader: v })}
          />
        </div>
      </div>
      <div className={`${compact ? 'w-13' : 'w-16'} shrink-0 opacity-0`} aria-hidden="true" />
    </div>
    <div className={`${compact ? 'mt-2' : 'mt-4'} text-[14px] font-medium`}>
      <EditableText
        value={config.unitTitle}
        readOnly={readOnly}
        onChange={(v) => onUpdateConfig({ unitTitle: v })}
      />
    </div>
  </div>
);

const OfficialPortraitFooter: React.FC<{
  config: HospitalDocumentConfig;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  readOnly?: boolean;
  compact?: boolean;
  showNb?: boolean;
  showOfficialStamp?: boolean;
  showQrCode?: boolean;
  validationStatus?: ValidationStatus;
  pageKey: SignaturePageKey;
  onOpenSignaturesModal?: (pageKey: SignaturePageKey) => void;
}> = ({
  config,
  onUpdateConfig,
  readOnly = false,
  compact = false,
  showNb = false,
  showOfficialStamp = false,
  showQrCode = false,
  validationStatus = 'draft',
  pageKey,
  onOpenSignaturesModal,
}) => {
  const sigs = getSignaturesForPage(config, pageKey);
  const isCustom = Boolean(config.signaturesByPage?.[pageKey]);
  const updateSig = (idx: 0 | 1 | 2 | 3, val: string) => {
    const next: [string, string, string, string] = [...sigs] as [string, string, string, string];
    next[idx] = val;
    onUpdateConfig({
      signaturesByPage: {
        ...(config.signaturesByPage || {}),
        [pageKey]: next,
      },
    });
  };

  return (
    <div className={`font-pdf text-black ${compact ? 'mt-1 pt-0.5' : 'mt-2 pt-0.5'}`}>
      {/* N.B Notice placed directly under the table if enabled */}
      {showNb && config.nbNotice && (
        <div className="mb-1 text-[11.5px] font-medium text-left">
          <EditableText
            value={config.nbNotice}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ nbNotice: v })}
          />
        </div>
      )}

      {/* Date row with QR Code placed directly under the table */}
      <div className={`flex items-end justify-between ${compact ? 'mb-0.5' : 'mb-1'}`}>
        <div>
          {showQrCode && (
            <OfficialHospitalQrCode
              status={validationStatus}
              monthName={config.guardMonthName || "Mois d'Octobre 2026"}
            />
          )}
        </div>
        <div className="text-right text-[12.5px] font-semibold pr-2">
          <EditableText
            value={config.cityDatePortrait}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ cityDatePortrait: v })}
          />
        </div>
      </div>

      {/* Espace vertical entre la date (Fait à Aïn el Türck le : ...) et les signatures officielles */}
      <div className={`${compact ? 'h-6 sm:h-7' : 'h-8 sm:h-10'} relative`} aria-hidden="true">
        {!readOnly && onOpenSignaturesModal && (
          <div className="no-print absolute right-0 bottom-1 z-20">
            <button
              type="button"
              onClick={() => onOpenSignaturesModal(pageKey)}
              title="Modifier les signatures pour cette page uniquement ou pour plusieurs pages"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-sans font-bold border shadow-sm transition-colors ${
                isCustom
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white/95 hover:bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              <PenLine className="w-2.5 h-2.5" />
              <span>{isCustom ? 'Signatures (modifiées)' : 'Signatures (1 ou + pages)'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Signatures Row (sans cachet généré — espace laissé libre pour le cachet physique) */}
      <div className={`grid grid-cols-4 text-center text-[12.5px] sm:text-[13px] font-bold text-black ${compact ? 'pb-0.5' : 'pb-1'}`}>
        <div>
          <EditableText value={sigs[0]} readOnly={readOnly} onChange={(v) => updateSig(0, v)} />
        </div>
        <div>
          <EditableText value={sigs[1]} readOnly={readOnly} onChange={(v) => updateSig(1, v)} />
        </div>
        <div>
          <EditableText value={sigs[2]} readOnly={readOnly} onChange={(v) => updateSig(2, v)} />
        </div>
        <div className="relative flex flex-col items-center">
          <EditableText value={sigs[3]} readOnly={readOnly} onChange={(v) => updateSig(3, v)} />
        </div>
      </div>

      {/* Zone pour apposition du cachet rond et de la griffe tampon */}
      <div className={compact ? 'h-10 sm:h-12 w-full' : 'h-14 sm:h-16 w-full'} aria-label="Zone pour cachet et griffe tampon" />
    </div>
  );
};

export const PortraitPdfSheets: React.FC<PortraitPdfSheetsProps> = ({
  activeSubPage,
  config,
  staffList,
  readOnly = false,
  validationStatus = 'draft',
  showOfficialStamp = false,
  showQrCode = false,
  onUpdateConfig,
  onUpdateStaffField,
  onUpdateDoctorWeekly,
  onAddStaff,
  onDeleteStaff,
  onOpenGuardRotationModal,
  onOpenLeaveTypesModal,
  onOpenMaternityModal,
  onOpenStaffLeaveModal,
  onToggleTableModificatif,
  onOpenTableManagementModal,
  onOpenAddNoteModal,
  onOpenOrganizer,
  onOpenSignaturesModal,
  onExportSingleTable,
}) => {
  const doctors = staffList
    .filter((s) => s.category === 'medical')
    .sort((a, b) => a.portraitOrder - b.portraitOrder || a.id - b.id);

  const paramedicalDay = staffList
    .filter((s) => s.category === 'paramedical_day')
    .sort((a, b) => a.portraitOrder - b.portraitOrder || a.id - b.id);

  const paramedicalGuard = staffList
    .filter((s) => s.category === 'paramedical_guard')
    .sort((a, b) => a.portraitOrder - b.portraitOrder || a.id - b.id);

  const hygieneStaff = staffList
    .filter((s) => s.category === 'hygiene')
    .sort((a, b) => a.portraitOrder - b.portraitOrder || a.id - b.id);

  const guardGroups = ['A', 'B', 'C', 'D', 'E'];

  const handleAddDoctor = () => {
    onAddStaff({
      fullName: 'Nouveau Médecin',
      category: 'medical',
      rolePortrait: 'Médecin Généraliste',
      gradeLandscape: 'Médecin',
      obsPortrait: '08h-16h',
      horaireBlock: '08h-16h',
      teamGroup: '',
      portraitOrder: doctors.length + 1,
      landscapeOrder: doctors.length + 1,
      weeklySchedule: {
        dimanche: 'SERVICE',
        lundi: 'SERVICE',
        mardi: 'SERVICE',
        mercredi: 'SERVICE',
        jeudi: 'SERVICE',
      },
      dailyActivity: buildStandard08h16hActivity(),
    });
  };

  const handleAddParamedicalDay = () => {
    onAddStaff({
      fullName: 'Nouvel Agent',
      category: 'paramedical_day',
      rolePortrait: 'ATS',
      gradeLandscape: 'ATS',
      obsPortrait: '',
      horaireBlock: '08h-16h',
      teamGroup: '',
      portraitOrder: paramedicalDay.length + 1,
      landscapeOrder: paramedicalDay.length + 1,
      weeklySchedule: {
        dimanche: 'SERVICE',
        lundi: 'SERVICE',
        mardi: 'SERVICE',
        mercredi: 'SERVICE',
        jeudi: 'SERVICE',
      },
      dailyActivity: buildStandard08h16hActivity(),
    });
  };

  const handleAddGuardMember = (groupLetter: string) => {
    onAddStaff({
      fullName: `Agent Groupe ${groupLetter}`,
      category: 'paramedical_guard',
      rolePortrait: 'ATS',
      gradeLandscape: 'ATS',
      obsPortrait: '',
      horaireBlock: '16h',
      teamGroup: groupLetter,
      portraitOrder: paramedicalGuard.length + 1,
      landscapeOrder: paramedicalGuard.length + 1,
      weeklySchedule: {
        dimanche: 'SERVICE',
        lundi: 'SERVICE',
        mardi: 'SERVICE',
        mercredi: 'SERVICE',
        jeudi: 'SERVICE',
      },
      dailyActivity: buildGuard16hActivity(groupLetter),
    });
  };

  const handleAddHygieneMember = () => {
    onAddStaff({
      fullName: "Nouvel Agent d'Hygiène",
      category: 'hygiene',
      rolePortrait: "Agent d'hygiène",
      gradeLandscape: "Agent d'hygiène",
      obsPortrait: '',
      horaireBlock: '12h',
      teamGroup: '',
      portraitOrder: hygieneStaff.length + 1,
      landscapeOrder: hygieneStaff.length + 1,
      weeklySchedule: {
        dimanche: 'SERVICE',
        lundi: 'SERVICE',
        mardi: 'SERVICE',
        mercredi: 'SERVICE',
        jeudi: 'SERVICE',
      },
      dailyActivity: buildHygiene12hActivity(hygieneStaff.length % 2 === 0),
    });
  };

  // Total rows in 16h block on Page 3 = 5 group header rows + sum of members in groups A..E
  const total16hRows =
    guardGroups.length +
    guardGroups.reduce(
      (acc, g) => acc + paramedicalGuard.filter((s) => s.teamGroup === g).length,
      0
    );

  const chunkArray = <T,>(items: T[], size: number): T[][] => {
    if (items.length === 0) return [[]];
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
      chunks.push(items.slice(i, i + size));
    }
    return chunks;
  };

  const doctorChunksP1 = chunkArray(doctors, 7);
  const doctorChunksP2 = chunkArray(doctors, 12);
  const cw = getColumnWidths(config);
  const p1NameWidth = cw.portraitTable1.name;
  const p1DayWidth = (100 - p1NameWidth) / 5;
  const p2Widths = [cw.portraitTable2.name, cw.portraitTable2.grade, cw.portraitTable2.func];

  return (
    <div className="flex flex-col items-center gap-8 print-only-container">
      {/* =====================================================================
          PDF 1 — PAGE 1: Planning des Médecins « Mois d'Octobre 2026 »
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p1') &&
        doctorChunksP1.map((chunk, chunkIdx) => (
          <div key={`doc-p1-${chunkIdx}`} className="flex flex-col items-center">
            <TableQuickActionToolbar
              title="Planning Hebdomadaire des Médecins"
              category="medical"
              sheetId={`doc-sheet-p1-${chunkIdx}`}
              filename="EH_AinElTurck_Planning_Hebdomadaire_Medecins.pdf"
              orientation="portrait"
              readOnly={readOnly}
              showTeamSort={false}
              onOpenOrganizer={onOpenOrganizer}
              onExportSingleTable={onExportSingleTable}
              onOpenStaffLeaveModal={onOpenStaffLeaveModal}
            />
            <section
              id={`doc-sheet-p1-${chunkIdx}`}
              aria-label={`PDF 1 Page 1 - Planning des Médecins ${
                chunkIdx > 0 ? `(Suite ${chunkIdx + 1})` : ''
              }`}
              className="a4-portrait-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-start font-pdf scroll-mt-20"
            >
              <div>
                <OfficialPortraitHeader
                config={config}
                onUpdateConfig={onUpdateConfig}
                readOnly={readOnly}
              />

              {/* Title Block */}
              <div className="mt-6 mb-3 text-center">
                <h2 className="text-[19px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                  <EditableText
                    value={
                      chunkIdx === 0
                        ? config.pdf1Page1Title
                        : `${config.pdf1Page1Title} (Suite)`
                    }
                    readOnly={readOnly}
                    onChange={(v) => {
                      if (chunkIdx === 0) {
                        onUpdateConfig({ pdf1Page1Title: v });
                      }
                    }}
                  />
                  {isTableModificatif(config, 'pdf1Page1') && !/\(Modificatif\)/i.test(config.pdf1Page1Title) && (
                    <strong className="font-bold text-black font-pdf">
                      (Modificatif)
                    </strong>
                  )}
                  {chunkIdx > 0 && (
                    <span className="text-xs font-semibold text-slate-700 font-sans ml-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                      Suite {chunkIdx + 1}/{doctorChunksP1.length} — Médecins {chunkIdx * 7 + 1} à{' '}
                      {Math.min((chunkIdx + 1) * 7, doctors.length)}
                    </span>
                  )}
                </h2>
                {!readOnly && onToggleTableModificatif && chunkIdx === 0 && (
                  <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                    <div className="absolute -top-0.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTableModificatif('pdf1Page1')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                        isTableModificatif(config, 'pdf1Page1')
                          ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                      }`}
                      title="Activer ou désactiver (Modificatif) sur ce tableau"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf1Page1') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                      <span>Modificatif : {isTableModificatif(config, 'pdf1Page1') ? 'Oui' : 'Non'}</span>
                    </button>
                    </div>
                  </div>
                )}
                <div className="text-[16px] font-medium text-black mt-1">
                  <EditableText
                    value={config.pdf1Page1Subtitle}
                    readOnly={readOnly}
                    onChange={(v) => onUpdateConfig({ pdf1Page1Subtitle: v })}
                  />
                </div>
                {!readOnly && (
                  <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                    <div className="absolute -top-7 right-0 flex justify-end gap-2 flex-wrap">
                    {onOpenAddNoteModal && (
                      <button
                        type="button"
                        onClick={() => onOpenAddNoteModal('pdf1Page1')}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-bold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 shadow-2xs transition-colors"
                        title="Ajouter ou gérer une note N.B. sur ce 1er tableau"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-700" />
                        <span>Ajouter N.B. / Note</span>
                      </button>
                    )}
                    {onOpenTableManagementModal && (
                      <button
                        type="button"
                        onClick={() => onOpenTableManagementModal('table1')}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-bold bg-blue-50 text-blue-900 border border-blue-300 hover:bg-blue-100 shadow-2xs transition-colors"
                        title="Ouvrir le formulaire pour réorganiser l'ordre et affecter les cases de ce 1er tableau"
                      >
                        <Layers className="w-3.5 h-3.5 text-blue-700" />
                        <span>Formulaire 1er Tableau : Réorganiser &amp; Affecter</span>
                      </button>
                    )}
                    </div>
                  </div>
                )}
              </div>

              {/* Doctors Weekly Table */}
              <table className="w-full border-collapse border border-[#666666] text-center table-fixed">
                <thead>
                  <tr className="bg-[#3D3D3D] text-white text-[16px] font-bold h-[42px] leading-tight text-center">
                    {config.pdf1Page1Columns.map((col, idx) => (
                      <th
                        key={idx}
                        style={{ width: `${idx === 0 ? p1NameWidth : p1DayWidth}%` }}
                        className={`border border-[#666666] px-1.5 py-1.5 font-bold whitespace-nowrap ${
                          idx === 0 ? 'text-left pl-2.5 overflow-visible' : 'text-center overflow-hidden text-ellipsis'
                        }`}
                      >
                        <EditableText
                          value={col}
                          darkSurface
                          readOnly={readOnly}
                          className={`whitespace-nowrap font-bold text-white ${idx === 0 ? 'text-[15.5px]' : 'text-[14.5px]'}`}
                          onChange={(v) => {
                            const next = [...config.pdf1Page1Columns] as [
                              string,
                              string,
                              string,
                              string,
                              string,
                              string
                            ];
                            next[idx] = v;
                            onUpdateConfig({ pdf1Page1Columns: next });
                          }}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((doc, docIdx) => {
                    const isEvenRow = docIdx % 2 === 0;
                    const rowBgClass = isEvenRow ? 'bg-[#FFFFFF]' : 'bg-[#E2EDF8]';
                    return (
                      <tr
                        key={doc.id}
                        draggable={!readOnly}
                        onDragStart={(e) => {
                          if (readOnly) return;
                          e.dataTransfer.setData('text/plain', String(doc.id));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (!readOnly) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (readOnly) return;
                          e.preventDefault();
                          const sourceId = Number(e.dataTransfer.getData('text/plain'));
                          if (sourceId && sourceId !== doc.id) {
                            objectBoxStore.moveStaffItem('medical', sourceId, doc.id, 'both');
                          }
                        }}
                        className={`group text-black h-[54px] transition-colors ${
                          isEvenRow
                            ? 'bg-[#FFFFFF] hover:bg-[#F3F7FB]'
                            : 'bg-[#E2EDF8] hover:bg-[#D5E3F2]'
                        }`}
                      >
                        <td
                          className={`border border-[#7F7F7F] px-2 py-1 text-[14.5px] sm:text-[15px] font-semibold text-left relative whitespace-nowrap ${rowBgClass}`}
                        >
                          <div className="flex items-center gap-1.5">
                            {!readOnly && (
                              <span
                                className="no-print opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-800 transition-opacity"
                                title="Attrapez pour glisser-déposer"
                              >
                                <GripVertical className="w-3.5 h-3.5 inline-block" />
                              </span>
                            )}
                            <EditableText
                              value={doc.fullName}
                              readOnly={readOnly}
                              className="whitespace-nowrap font-semibold tracking-tight block overflow-visible"
                              onChange={(v) => onUpdateStaffField(doc.id, 'fullName', v)}
                            />
                          </div>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onDeleteStaff(doc.id)}
                              title="Supprimer cette ligne"
                              className="no-print opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-1 top-1/2 -translate-y-1/2 p-1 text-red-600 hover:bg-red-100 rounded transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                        {(
                          ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi'] as Array<
                            keyof DoctorWeeklySchedule
                          >
                        ).map((dayKey) => (
                          <td
                            key={dayKey}
                            className={`border border-[#7F7F7F] px-0.5 py-1 text-[13px] sm:text-[13.5px] leading-tight font-semibold align-middle overflow-hidden text-center max-h-[50px] ${rowBgClass}`}
                          >
                            <EditableText
                              value={doc.weeklySchedule[dayKey]}
                              multiline
                              readOnly={readOnly}
                              onChange={(v) => onUpdateDoctorWeekly(doc.id, dayKey, v)}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Add Doctor Row Button (No-Print) */}
              {!readOnly && chunkIdx === doctorChunksP1.length - 1 && (
                <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                  <div className="absolute top-0.5 right-0">
                  <button
                    type="button"
                    onClick={handleAddDoctor}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-sans font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter un médecin</span>
                  </button>
                  </div>
                </div>
              )}

              {/* Active Document Notes for Table 1 */}
              {(() => {
                const activeNotesP1 = getActiveNotesForTable(config, 'pdf1Page1');
                return (
                  <>
                    {activeNotesP1.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        {activeNotesP1.map((note) => (
                          <div
                            key={note.id}
                            className="px-2.5 py-1 bg-amber-50/80 border border-amber-300 rounded text-[11px] font-pdf leading-tight text-black flex items-center justify-between"
                          >
                            <div className="flex-1">
                              <strong className="font-bold underline mr-1.5 text-black font-pdf">{note.prefix}</strong>
                              <span>{cleanNoteText(note.text, note.prefix)}</span>
                            </div>
                            {!readOnly && onOpenAddNoteModal && (
                              <button
                                type="button"
                                onClick={() => onOpenAddNoteModal('pdf1Page1')}
                                className="no-print text-amber-800 hover:text-black font-sans font-bold text-[10px] ml-2 underline shrink-0"
                              >
                                Modifier
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Observation Box — Exact PDF reproduction */}
                    <div className={`${activeNotesP1.length > 0 ? 'mt-2' : 'mt-4'} border border-black rounded-[4px] px-3.5 py-1 text-[13.5px] font-medium text-black bg-white flex items-center justify-between`}>
                      <div className="flex-1">
                        <EditableText
                          value={config.pdf1Page1Obs || 'OBS : Journée de RCP tous les Mardis à 11 h'}
                          readOnly={readOnly}
                          onChange={(v) => onUpdateConfig({ pdf1Page1Obs: v })}
                        />
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            <OfficialPortraitFooter
              config={config}
              onUpdateConfig={onUpdateConfig}
              readOnly={readOnly}
              showOfficialStamp={showOfficialStamp}
              showQrCode={showQrCode}
              validationStatus={validationStatus}
              pageKey="pdf1Page1"
              onOpenSignaturesModal={onOpenSignaturesModal}
            />
            </section>
          </div>
        ))}

      {/* =====================================================================
          PDF 1 — PAGE 2: La liste du personnel médical du mois d'Octobre 2026
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p2') &&
        doctorChunksP2.map((chunk, chunkIdx) => (
          <div key={`doc-p2-${chunkIdx}`} className="flex flex-col items-center">
            <TableQuickActionToolbar
              title="Liste Nominative du Personnel Médical & OBS"
              category="medical"
              sheetId={`doc-sheet-p2-${chunkIdx}`}
              filename="EH_AinElTurck_Liste_Personnel_Medical_OBS.pdf"
              orientation="portrait"
              readOnly={readOnly}
              showTeamSort={false}
              onOpenOrganizer={onOpenOrganizer}
              onExportSingleTable={onExportSingleTable}
              onOpenStaffLeaveModal={onOpenStaffLeaveModal}
            />
            <section
              id={`doc-sheet-p2-${chunkIdx}`}
              aria-label={`PDF 1 Page 2 - Liste du personnel médical ${
                chunkIdx > 0 ? `(Suite ${chunkIdx + 1})` : ''
              }`}
              className="a4-portrait-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-start font-pdf scroll-mt-20"
            >
              <div>
                <OfficialPortraitHeader
                config={config}
                onUpdateConfig={onUpdateConfig}
                readOnly={readOnly}
              />

              {/* Title Block */}
              {(() => {
                const activeNotesP2 = getActiveNotesForTable(config, 'pdf1Page2');
                return (
                  <div className={`${activeNotesP2.length > 0 ? 'mt-4 mb-2' : 'mt-6 mb-3'} text-center`}>
                    <h2 className="text-[17.5px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                      <EditableText
                        value={
                          chunkIdx === 0
                            ? config.pdf1Page2Title
                            : `${config.pdf1Page2Title} (Suite)`
                        }
                        readOnly={readOnly}
                        onChange={(v) => {
                          if (chunkIdx === 0) {
                            onUpdateConfig({ pdf1Page2Title: v });
                          }
                        }}
                      />
                      {isTableModificatif(config, 'pdf1Page2') && !/\(Modificatif\)/i.test(config.pdf1Page2Title) && (
                        <strong className="font-bold text-black font-pdf">
                          (Modificatif)
                        </strong>
                      )}
                      {chunkIdx > 0 && (
                        <span className="text-xs font-semibold text-slate-700 font-sans ml-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                          Suite {chunkIdx + 1}/{doctorChunksP2.length} — Médecins {chunkIdx * 12 + 1} à{' '}
                          {Math.min((chunkIdx + 1) * 12, doctors.length)}
                        </span>
                      )}
                    </h2>
                    {!readOnly && onToggleTableModificatif && chunkIdx === 0 && (
                      <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                        <div className="absolute -top-0.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleTableModificatif('pdf1Page2')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                            isTableModificatif(config, 'pdf1Page2')
                              ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                          }`}
                          title="Activer ou désactiver (Modificatif) sur ce tableau"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf1Page2') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                          <span>Modificatif : {isTableModificatif(config, 'pdf1Page2') ? 'Oui' : 'Non'}</span>
                        </button>
                        </div>
                      </div>
                    )}
                    <div className="text-[15px] font-medium text-black mt-1.5">
                      <EditableText
                        value={config.pdf1Page2Subtitle}
                        readOnly={readOnly}
                        onChange={(v) => onUpdateConfig({ pdf1Page2Subtitle: v })}
                      />
                    </div>
                    {!readOnly && (
                      <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                        <div className="absolute -top-7 right-0 flex justify-end gap-2 flex-wrap">
                        {onOpenAddNoteModal && (
                          <button
                            type="button"
                            onClick={() => onOpenAddNoteModal('pdf1Page2')}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-bold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 shadow-2xs transition-colors"
                            title="Ajouter ou gérer une note N.B. sur ce 2ème tableau"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-700" />
                            <span>Ajouter N.B. / Note</span>
                          </button>
                        )}
                        {onOpenTableManagementModal && (
                          <button
                            type="button"
                            onClick={() => onOpenTableManagementModal('table2')}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-bold bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100 shadow-2xs transition-colors"
                            title="Ouvrir le formulaire pour réordonner le 2ème tableau"
                          >
                            <Layers className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Formulaire 2ème Tableau : Réordonner</span>
                          </button>
                        )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Medical Staff List Table */}
              <table className="w-full border-collapse border border-[#666666] text-center table-fixed">
                <thead>
                  <tr className="bg-[#3D3D3D] text-white text-[16.5px] font-bold h-[42px]">
                    {config.pdf1Page2Columns.map((col, idx) => (
                      <th
                        key={idx}
                        style={{ width: `${p2Widths[idx]}%` }}
                        className="border border-[#666666] px-2 py-1.5 font-bold whitespace-nowrap overflow-hidden text-ellipsis"
                      >
                        <EditableText
                          value={col}
                          darkSurface
                          readOnly={readOnly}
                          className="whitespace-nowrap font-bold text-white text-[15.5px]"
                          onChange={(v) => {
                            const next = [...config.pdf1Page2Columns] as [
                              string,
                              string,
                              string
                            ];
                            next[idx] = v;
                            onUpdateConfig({ pdf1Page2Columns: next });
                          }}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((doc, docIdx) => {
                    const isEvenRow = docIdx % 2 === 0;
                    const rowBgClass = isEvenRow ? 'bg-[#FFFFFF]' : 'bg-[#E2EDF8]';
                    return (
                      <tr
                        key={doc.id}
                        draggable={!readOnly}
                        onDragStart={(e) => {
                          if (readOnly) return;
                          e.dataTransfer.setData('text/plain', String(doc.id));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (!readOnly) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (readOnly) return;
                          e.preventDefault();
                          const sourceId = Number(e.dataTransfer.getData('text/plain'));
                          if (sourceId && sourceId !== doc.id) {
                            objectBoxStore.moveStaffItem('medical', sourceId, doc.id, 'both');
                          }
                        }}
                        className={`group text-black h-[38px] text-[15.5px] font-medium transition-colors ${
                          isEvenRow
                            ? 'bg-[#FFFFFF] hover:bg-[#F3F7FB]'
                            : 'bg-[#E2EDF8] hover:bg-[#D5E3F2]'
                        }`}
                      >
                        <td className={`border border-[#7F7F7F] px-2 py-1 relative whitespace-nowrap overflow-hidden text-ellipsis align-middle ${rowBgClass}`}>
                          <div className="flex items-center gap-1.5">
                            {!readOnly && (
                              <span
                                className="no-print opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-800 transition-opacity"
                                title="Attrapez pour glisser-déposer"
                              >
                                <GripVertical className="w-3.5 h-3.5 inline-block" />
                              </span>
                            )}
                            <EditableText
                              value={doc.fullName}
                              readOnly={readOnly}
                              className="whitespace-nowrap"
                              onChange={(v) => onUpdateStaffField(doc.id, 'fullName', v)}
                            />
                          </div>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onDeleteStaff(doc.id)}
                              title="Supprimer cette ligne"
                              className="no-print opacity-0 group-hover:opacity-100 focus:opacity-100 absolute left-1 top-1/2 -translate-y-1/2 p-1 text-red-600 hover:bg-red-100 rounded transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                        <td className={`border border-[#7F7F7F] px-2 py-1 whitespace-nowrap overflow-hidden text-ellipsis align-middle ${rowBgClass}`}>
                          <EditableText
                            value={doc.rolePortrait}
                            readOnly={readOnly}
                            className="whitespace-nowrap"
                            onChange={(v) => onUpdateStaffField(doc.id, 'rolePortrait', v)}
                          />
                        </td>
                        <td className={`border border-[#7F7F7F] px-2 py-1 whitespace-nowrap overflow-hidden text-ellipsis align-middle ${rowBgClass}`}>
                          <EditableText
                            value={doc.obsPortrait}
                            readOnly={readOnly}
                            className="whitespace-nowrap"
                            onChange={(v) => onUpdateStaffField(doc.id, 'obsPortrait', v)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Active Document Notes for Table 2 */}
              {(() => {
                const activeNotesP2 = getActiveNotesForTable(config, 'pdf1Page2');
                if (activeNotesP2.length === 0) return null;
                return (
                  <div className="mt-2 space-y-1">
                    {activeNotesP2.map((note) => (
                      <div
                        key={note.id}
                        className="px-2.5 py-1 bg-amber-50/80 border border-amber-300 rounded text-[11px] font-pdf leading-tight text-black flex items-center justify-between"
                      >
                        <div className="flex-1">
                          <strong className="font-bold underline mr-1.5 text-black font-pdf">{note.prefix}</strong>
                          <span>{cleanNoteText(note.text, note.prefix)}</span>
                        </div>
                        {!readOnly && onOpenAddNoteModal && (
                          <button
                            type="button"
                            onClick={() => onOpenAddNoteModal('pdf1Page2')}
                            className="no-print text-amber-800 hover:text-black font-sans font-bold text-[10px] ml-2 underline shrink-0"
                          >
                            Modifier
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}

              {!readOnly && chunkIdx === doctorChunksP2.length - 1 && (
                <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                  <div className="absolute top-0.5 right-0">
                  <button
                    type="button"
                    onClick={handleAddDoctor}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-sans font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter un médecin</span>
                  </button>
                  </div>
                </div>
              )}
            </div>

            <OfficialPortraitFooter
              config={config}
              onUpdateConfig={onUpdateConfig}
              readOnly={readOnly}
              showOfficialStamp={showOfficialStamp}
              showQrCode={showQrCode}
              validationStatus={validationStatus}
              pageKey="pdf1Page2"
              onOpenSignaturesModal={onOpenSignaturesModal}
            />
            </section>
          </div>
        ))}

      {/* =====================================================================
          PDF 1 — PAGE 3: Planning du Personnel Paramédical du Mois
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p3') && (
        <div className="flex flex-col items-center">
          <TableQuickActionToolbar
            title="Planning du Personnel Paramédical & Corps Commun"
            category="paramedical_guard"
            sheetId="doc-sheet-p3"
            filename="EH_AinElTurck_Planning_Paramedical_Portrait.pdf"
            orientation="portrait"
            readOnly={readOnly}
            showTeamSort={true}
            onCustomSort={(criteria) => {
              objectBoxStore.sortStaffByCategory('paramedical_guard', criteria, 'asc', 'both');
              objectBoxStore.sortStaffByCategory('paramedical_day', criteria === 'team' ? 'name' : criteria, 'asc', 'both');
              objectBoxStore.sortStaffByCategory('hygiene', criteria === 'team' ? 'name' : criteria, 'asc', 'both');
            }}
            onCustomOrganizer={() => {
              if (onOpenTableManagementModal) {
                onOpenTableManagementModal('table3');
              } else if (onOpenOrganizer) {
                onOpenOrganizer('paramedical_guard');
              }
            }}
            onExportSingleTable={onExportSingleTable}
            onOpenStaffLeaveModal={onOpenStaffLeaveModal}
            onOpenGuardRotationModal={onOpenGuardRotationModal}
          />
          <section
            id="doc-sheet-p3"
            aria-label="PDF 1 Page 3 - Planning du Personnel Paramédical"
            className="a4-portrait-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-start font-pdf scroll-mt-20"
          >
            <div>
              <OfficialPortraitHeader config={config} onUpdateConfig={onUpdateConfig} readOnly={readOnly} compact={true} />

            {/* Title Block */}
            <div className="mt-3 mb-2 text-center">
              <h2 className="text-[16.5px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                <EditableText
                  value={config.pdf1Page3Title}
                  readOnly={readOnly}
                  onChange={(v) => onUpdateConfig({ pdf1Page3Title: v })}
                />
                {isTableModificatif(config, 'pdf1Page3') && !/\(Modificatif\)/i.test(config.pdf1Page3Title) && (
                  <strong className="font-bold text-black font-pdf">
                    (Modificatif)
                  </strong>
                )}
              </h2>
              {!readOnly && onToggleTableModificatif && (
                <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                  <div className="absolute -top-0.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleTableModificatif('pdf1Page3')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                      isTableModificatif(config, 'pdf1Page3')
                        ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                        : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                    }`}
                    title="Activer ou désactiver (Modificatif) sur ce tableau"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf1Page3') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                    <span>Modificatif : {isTableModificatif(config, 'pdf1Page3') ? 'Oui' : 'Non'}</span>
                  </button>
                  </div>
                </div>
              )}
            </div>

            {!readOnly && (
              <div className="no-print relative h-0 overflow-visible z-20">
                <div className="absolute -top-7 right-0 flex items-center justify-end gap-1.5 text-xs flex-wrap max-w-full">
                {onOpenAddNoteModal && (
                  <button
                    type="button"
                    onClick={() => onOpenAddNoteModal('pdf1Page3')}
                    title="Ajouter ou gérer une note N.B. sur ce 3ème tableau"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-sans font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 shadow-xs transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-700" />
                    <span>Ajouter N.B. / Note</span>
                  </button>
                )}
                {onOpenMaternityModal && (
                  <button
                    type="button"
                    onClick={() => {
                      const bakhouche = staffList.find((s) => s.fullName.toLowerCase().includes('bakhouche'));
                      onOpenMaternityModal(bakhouche || undefined);
                    }}
                    title="Gérer le congé de maternité (cellule fusionnée et OBS)"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 shadow-xs transition-colors"
                  >
                    <HeartHandshake className="w-3 h-3 text-rose-700" />
                    <span>Congé Maternité (Fusion)</span>
                  </button>
                )}
                {onOpenLeaveTypesModal && (
                  <button
                    type="button"
                    onClick={onOpenLeaveTypesModal}
                    title="Gérer, ajouter, modifier ou supprimer des types de congés"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 shadow-xs transition-colors"
                  >
                    <Tag className="w-3 h-3 text-amber-700" />
                    <span>Gérer types congés / OBS</span>
                  </button>
                )}
                {onOpenTableManagementModal && (
                  <button
                    type="button"
                    onClick={() => onOpenTableManagementModal('table3')}
                    title="Ouvrir le formulaire pour réordonner le personnel paramédical (08h-16h, 16h, 12h)"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-xs transition-colors"
                  >
                    <Layers className="w-3 h-3 text-emerald-700" />
                    <span>Formulaire 3ème Tableau : Réordonner</span>
                  </button>
                )}
                {onOpenGuardRotationModal && (
                  <button
                    type="button"
                    onClick={onOpenGuardRotationModal}
                    title="Gérer la rotation des équipes (période ou perpétuelle)"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300 shadow-xs transition-colors"
                  >
                    <Repeat className="w-3 h-3 text-sky-700" />
                    <span>Rotation des gardes</span>
                  </button>
                )}
                </div>
              </div>
            )}

            {/* Paramedical Complete Table (08h-16h, 16h Groupes A-E, 12h) */}
            <table className="w-full border-collapse border border-black text-black text-[14.5px] table-fixed">
              <thead>
                <tr className="bg-[#3D3D3D] text-white text-[15px] font-bold h-[36px] text-center border-b border-black">
                  <th style={{ width: `${cw.portraitTable3.num}%` }} className="border border-black px-1 whitespace-nowrap font-bold">
                    <EditableText
                      value={config.pdf1Page3Columns[0]}
                      darkSurface
                      readOnly={readOnly}
                      className="whitespace-nowrap font-bold text-white text-[15px]"
                      onChange={(v) => {
                        const next = [...config.pdf1Page3Columns] as [
                          string,
                          string,
                          string,
                          string
                        ];
                        next[0] = v;
                        onUpdateConfig({ pdf1Page3Columns: next });
                      }}
                    />
                  </th>
                  <th style={{ width: `${cw.portraitTable3.name}%` }} className="border border-black px-2 whitespace-nowrap font-bold">
                    <EditableText
                      value={config.pdf1Page3Columns[1]}
                      darkSurface
                      readOnly={readOnly}
                      className="whitespace-nowrap font-bold text-white text-[15px]"
                      onChange={(v) => {
                        const next = [...config.pdf1Page3Columns] as [
                          string,
                          string,
                          string,
                          string
                        ];
                        next[1] = v;
                        onUpdateConfig({ pdf1Page3Columns: next });
                      }}
                    />
                  </th>
                  <th style={{ width: `${cw.portraitTable3.func}%` }} className="border border-black px-2 whitespace-nowrap font-bold">
                    <EditableText
                      value={config.pdf1Page3Columns[2]}
                      darkSurface
                      readOnly={readOnly}
                      className="whitespace-nowrap font-bold text-white text-[15px]"
                      onChange={(v) => {
                        const next = [...config.pdf1Page3Columns] as [
                          string,
                          string,
                          string,
                          string
                        ];
                        next[2] = v;
                        onUpdateConfig({ pdf1Page3Columns: next });
                      }}
                    />
                  </th>
                  <th style={{ width: `${cw.portraitTable3.obs}%` }} className="border border-black px-2 whitespace-nowrap font-bold">
                    <EditableText
                      value={config.pdf1Page3Columns[3]}
                      darkSurface
                      readOnly={readOnly}
                      className="whitespace-nowrap font-bold text-white text-[15px]"
                      onChange={(v) => {
                        const next = [...config.pdf1Page3Columns] as [
                          string,
                          string,
                          string,
                          string
                        ];
                        next[3] = v;
                        onUpdateConfig({ pdf1Page3Columns: next });
                      }}
                    />
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* ---------------- BLOCK 1: 08h-16h ---------------- */}
                {paramedicalDay.map((staff, idx) => (
                  <tr
                    key={staff.id}
                    className="group h-[20px] leading-tight hover:bg-amber-50/40"
                  >
                    {idx === 0 && (
                      <td
                        rowSpan={Math.max(1, paramedicalDay.length)}
                        className="border border-black text-center align-middle font-medium text-[15px] relative"
                      >
                        <span>08h-16h</span>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={handleAddParamedicalDay}
                            title="Ajouter un agent 08h-16h"
                            className="no-print block mx-auto mt-1 p-0.5 text-slate-600 hover:text-black hover:bg-slate-200 rounded"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    )}
                    <td className={`border border-black px-1.5 py-[1px] font-medium relative whitespace-nowrap overflow-hidden text-ellipsis max-w-0 ${
                      idx === paramedicalDay.length - 1 ? 'border-b border-black' : ''
                    }`}>
                      <EditableText
                        value={staff.fullName}
                        readOnly={readOnly}
                        className="whitespace-nowrap"
                        onChange={(v) => onUpdateStaffField(staff.id, 'fullName', v)}
                      />
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => onDeleteStaff(staff.id)}
                          title="Supprimer"
                          className="no-print opacity-0 group-hover:opacity-100 absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-red-600 hover:bg-red-100 rounded"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                    <td
                      className="border-x border-black px-1.5 py-[1px] font-medium whitespace-nowrap overflow-hidden text-ellipsis max-w-0"
                      style={{ borderTop: 'none', borderBottom: 'none' }}
                    >
                      <EditableText
                        value={staff.rolePortrait}
                        readOnly={readOnly}
                        className="whitespace-nowrap"
                        onChange={(v) => onUpdateStaffField(staff.id, 'rolePortrait', v)}
                      />
                    </td>
                    <td
                      className="border-x border-black px-1.5 py-[1px] text-center font-medium relative group/obs"
                      style={{ borderTop: 'none', borderBottom: 'none' }}
                    >
                      <EditableText
                        value={staff.obsPortrait}
                        readOnly={readOnly}
                        onChange={(v) => onUpdateStaffField(staff.id, 'obsPortrait', v)}
                      />
                      {!readOnly && (
                        <LeavePickerButton
                          leaveTypes={config.leaveTypes ?? DEFAULT_LEAVE_TYPES}
                          onSelect={(leaveText) => onUpdateStaffField(staff.id, 'obsPortrait', leaveText)}
                          onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                          onOpenMaternityModal={() => onOpenMaternityModal && onOpenMaternityModal(staff)}
                          onOpenStaffLeaveModal={() => onOpenStaffLeaveModal && onOpenStaffLeaveModal(staff.id)}
                        />
                      )}
                    </td>
                  </tr>
                ))}

                {/* ---------------- BLOCK 2: 16h (Groupes A, B, C, D, E) ---------------- */}
                {(() => {
                  let renderedFirstRowOf16h = false;
                  const rows: React.ReactNode[] = [];

                  guardGroups.forEach((groupLetter, gIdx) => {
                    const groupMembers = paramedicalGuard.filter(
                      (s) => s.teamGroup === groupLetter
                    );
                    const isFirst16hRow = !renderedFirstRowOf16h;
                    renderedFirstRowOf16h = true;

                    // Black Group Header Row ("Groupe A", "Groupe B", etc.)
                    rows.push(
                      <tr key={`group-header-${groupLetter}`} className="h-[19px] leading-tight">
                        {isFirst16hRow && (
                          <td
                            rowSpan={Math.max(1, total16hRows)}
                            className="border border-black text-center align-middle font-medium text-[15px]"
                          >
                            <span>16h</span>
                            {!readOnly && onOpenGuardRotationModal && (
                              <button
                                type="button"
                                onClick={onOpenGuardRotationModal}
                                title="Gérer la rotation des équipes de garde (période ou perpétuelle)"
                                className="no-print block mx-auto mt-1 p-0.5 text-sky-800 hover:text-black hover:bg-sky-100 rounded"
                              >
                                <Repeat className="w-3 h-3" />
                              </button>
                            )}
                          </td>
                        )}
                        <td className="bg-black text-white text-center font-medium py-[1px] px-1.5 border border-black relative text-[14.5px]">
                          <span>Groupe {groupLetter}</span>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => handleAddGuardMember(groupLetter)}
                              title={`Ajouter dans Groupe ${groupLetter}`}
                              className="no-print absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-white/80 hover:text-white hover:bg-white/20 rounded"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                        <td
                          className="border-x border-black px-1.5 py-[1px]"
                          style={{ borderTop: 'none', borderBottom: 'none' }}
                        ></td>
                        <td
                          className="border-x border-black px-1.5 py-[1px] text-center font-medium text-[11px] text-neutral-500"
                          style={{ borderTop: 'none', borderBottom: 'none' }}
                        >
                          {isFirst16hRow && config.pdf1Page3Obs16h ? (
                            <EditableText
                              value={config.pdf1Page3Obs16h}
                              readOnly={readOnly}
                              onChange={(v) => onUpdateConfig({ pdf1Page3Obs16h: v })}
                            />
                          ) : (
                            <span></span>
                          )}
                        </td>
                      </tr>
                    );

                    // Group Member Rows
                    groupMembers.forEach((member, mIdx) => {
                      const isVeryLast16hRow =
                        gIdx === guardGroups.length - 1 && mIdx === groupMembers.length - 1;
                      rows.push(
                        <tr
                          key={member.id}
                          className="group h-[19px] leading-tight hover:bg-amber-50/40"
                        >
                          <td className={`border border-black px-1.5 py-[1px] font-medium relative whitespace-nowrap overflow-hidden text-ellipsis max-w-0 ${
                            isVeryLast16hRow ? 'border-b border-black' : ''
                          }`}>
                            <EditableText
                              value={member.fullName}
                              readOnly={readOnly}
                              className="whitespace-nowrap"
                              onChange={(v) => onUpdateStaffField(member.id, 'fullName', v)}
                            />
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() => onDeleteStaff(member.id)}
                                title="Supprimer"
                                className="no-print opacity-0 group-hover:opacity-100 absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-red-600 hover:bg-red-100 rounded"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </td>
                          <td
                            className="border-x border-black px-1.5 py-[1px] font-medium whitespace-nowrap overflow-hidden text-ellipsis max-w-0"
                            style={{ borderTop: 'none', borderBottom: 'none' }}
                          >
                            <EditableText
                              value={member.rolePortrait}
                              readOnly={readOnly}
                              className="whitespace-nowrap"
                              onChange={(v) => onUpdateStaffField(member.id, 'rolePortrait', v)}
                            />
                          </td>
                          <td
                            className="border-x border-black px-1.5 py-[1px] text-center font-medium relative group/obs"
                            style={{ borderTop: 'none', borderBottom: 'none' }}
                          >
                            <EditableText
                              value={member.obsPortrait}
                              readOnly={readOnly}
                              onChange={(v) => onUpdateStaffField(member.id, 'obsPortrait', v)}
                            />
                            {!readOnly && (
                              <LeavePickerButton
                                leaveTypes={config.leaveTypes ?? DEFAULT_LEAVE_TYPES}
                                onSelect={(leaveText) => onUpdateStaffField(member.id, 'obsPortrait', leaveText)}
                                onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                                onOpenMaternityModal={() => onOpenMaternityModal && onOpenMaternityModal(member)}
                                onOpenStaffLeaveModal={() => onOpenStaffLeaveModal && onOpenStaffLeaveModal(member.id)}
                              />
                            )}
                          </td>
                        </tr>
                      );
                    });
                  });

                  return rows;
                })()}

                {/* ---------------- BLOCK 3: 12h (Agents d'hygiène) ---------------- */}
                {hygieneStaff.map((staff, idx) => (
                  <tr
                    key={staff.id}
                    className="group h-[19px] leading-tight hover:bg-amber-50/40"
                  >
                    {idx === 0 && (
                      <td
                        rowSpan={Math.max(1, hygieneStaff.length)}
                        className="border border-black text-center align-middle font-medium text-[15px]"
                      >
                        <span>12h</span>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={handleAddHygieneMember}
                            title="Ajouter un agent 12h"
                            className="no-print block mx-auto mt-0.5 p-0.5 text-slate-600 hover:text-black hover:bg-slate-200 rounded"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    )}
                    <td className={`border border-black px-1.5 py-[1px] font-medium relative whitespace-nowrap overflow-hidden text-ellipsis max-w-0 ${
                      idx === hygieneStaff.length - 1 ? 'border-b border-black' : ''
                    }`}>
                      <EditableText
                        value={staff.fullName}
                        readOnly={readOnly}
                        className="whitespace-nowrap"
                        onChange={(v) => onUpdateStaffField(staff.id, 'fullName', v)}
                      />
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => onDeleteStaff(staff.id)}
                          title="Supprimer"
                          className="no-print opacity-0 group-hover:opacity-100 absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-red-600 hover:bg-red-100 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                    <td
                      className="border-x border-black px-1.5 py-[1px] font-medium whitespace-nowrap overflow-hidden text-ellipsis max-w-0"
                      style={{ borderTop: 'none', borderBottom: 'none' }}
                    >
                      <EditableText
                        value={staff.rolePortrait}
                        readOnly={readOnly}
                        className="whitespace-nowrap"
                        onChange={(v) => onUpdateStaffField(staff.id, 'rolePortrait', v)}
                      />
                    </td>
                    <td
                      className="border-x border-black px-1.5 py-[1px] text-center font-medium relative group/obs"
                      style={{ borderTop: 'none', borderBottom: 'none' }}
                    >
                      <EditableText
                        value={staff.obsPortrait}
                        readOnly={readOnly}
                        onChange={(v) => onUpdateStaffField(staff.id, 'obsPortrait', v)}
                      />
                      {!readOnly && (
                        <LeavePickerButton
                          leaveTypes={config.leaveTypes ?? DEFAULT_LEAVE_TYPES}
                          onSelect={(leaveText) => onUpdateStaffField(staff.id, 'obsPortrait', leaveText)}
                          onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                          onOpenMaternityModal={() => onOpenMaternityModal && onOpenMaternityModal(staff)}
                          onOpenStaffLeaveModal={() => onOpenStaffLeaveModal && onOpenStaffLeaveModal(staff.id)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Active Document Notes for Table 3 */}
            {(() => {
              const activeNotesP3 = getActiveNotesForTable(config, 'pdf1Page3');
              if (activeNotesP3.length === 0) return null;
              return (
                <div className="mt-1.5 space-y-1">
                  {activeNotesP3.map((note) => (
                    <div
                      key={note.id}
                      className="px-2.5 py-1 bg-amber-50/80 border border-amber-300 rounded text-[11px] font-pdf leading-tight text-black flex items-center justify-between"
                    >
                      <div className="flex-1">
                        <strong className="font-bold underline mr-1.5 text-black font-pdf">{note.prefix}</strong>
                        <span>{cleanNoteText(note.text, note.prefix)}</span>
                      </div>
                      {!readOnly && onOpenAddNoteModal && (
                        <button
                          type="button"
                          onClick={() => onOpenAddNoteModal('pdf1Page3')}
                          className="no-print text-amber-800 hover:text-black font-sans font-bold text-[10px] ml-2 underline shrink-0"
                        >
                          Modifier
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          <OfficialPortraitFooter
            config={config}
            onUpdateConfig={onUpdateConfig}
            readOnly={readOnly}
            compact={true}
            showNb={false}
            showOfficialStamp={showOfficialStamp}
            showQrCode={showQrCode}
            validationStatus={validationStatus}
            pageKey="pdf1Page3"
            onOpenSignaturesModal={onOpenSignaturesModal}
          />
          </section>
        </div>
      )}
    </div>
  );
};

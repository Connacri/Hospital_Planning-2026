import React, { useState, useMemo } from 'react';
import { Plus, Trash2, PaintBucket, Repeat, Tag, HeartHandshake, FileText, Download, ArrowUpDown, GripVertical, CalendarPlus, AlertTriangle, PenLine } from 'lucide-react';
import {
  HospitalDocumentConfig,
  StaffEntity,
  StaffCategory,
  objectBoxStore,
  buildStandard08h16hActivity,
  buildGuard16hActivity,
  buildHygiene12hActivity,
  getStaffMaternitySpan,
  TableModificatifKey,
  isTableModificatif,
  getActiveNotesForTable,
  TableTargetKey,
  SignaturePageKey,
  getSignaturesForPage,
  cleanNoteText,
  getColumnWidths,
  detectGuardTeamLeaveConflicts,
  isStaffOnLeaveOnDay,
} from '../db/objectboxEngine';
import { EditableText } from './EditableText';
import { OfficialHospitalStamp, OfficialHospitalQrCode } from './OfficialStampAndQr';
import { ValidationStatus } from './DocumentValidationModal';
import hospitalLogo from '../assets/images/eh_ain_el_turck_logo.png';

interface LandscapePdfSheetsProps {
  activeSubPage: 'all' | 'p1' | 'p2' | 'p3' | 'p4' | 'p5';
  config: HospitalDocumentConfig;
  staffList: StaffEntity[];
  activePaintCode: string | null;
  readOnly?: boolean;
  validationStatus?: ValidationStatus;
  showOfficialStamp?: boolean;
  showQrCode?: boolean;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  onUpdateStaffField: <K extends keyof StaffEntity>(id: number, field: K, value: StaffEntity[K]) => void;
  onUpdateStaffDayCell: (id: number, day: number, code: string) => void;
  onAddStaff: (entity: Omit<StaffEntity, 'id'>) => void;
  onDeleteStaff: (id: number) => void;
  onOpenGuardRotationModal?: () => void;
  onOpenLeaveTypesModal?: () => void;
  onOpenMaternityModal?: (staff?: StaffEntity) => void;
  onOpenStaffLeaveModal?: (staffId?: number) => void;
  onToggleTableModificatif?: (key: TableModificatifKey) => void;
  onOpenAddNoteModal?: (target?: TableTargetKey) => void;
  onOpenOrganizer?: (category: StaffCategory) => void;
  onOpenSignaturesModal?: (pageKey: SignaturePageKey) => void;
  onExportSingleTable?: (sheetId: string, title: string, filename: string, orientation: 'portrait' | 'landscape') => void;
}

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
}) => {
  if (readOnly) return null;
  return (
    <div
      data-no-print="true"
      className="no-print table-action-toolbar w-[297mm] max-w-[297mm] mx-auto mb-1.5 px-3 py-1.5 bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs font-sans shadow-lg"
    >
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-bold text-slate-200 flex items-center gap-1 mr-1">
          <ArrowUpDown className="w-3.5 h-3.5 text-sky-400" />
          <span>Trier :</span>
        </span>

        {showTeamSort && (
          <button
            type="button"
            onClick={() => objectBoxStore.sortStaffByCategory(category, 'team', 'asc', 'both')}
            title="Trier par groupe d'équipe (A, B, C, D, E)"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 font-semibold shadow-2xs transition-all hover:scale-105 active:scale-95"
          >
            <span>🛡️ Équipe (A-E)</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => objectBoxStore.sortStaffByCategory(category, 'name', 'asc', 'both')}
          title="Trier par ordre alphabétique des noms (A à Z)"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold shadow-2xs transition-all hover:scale-105 active:scale-95"
        >
          <span>🔤 Nom (A-Z)</span>
        </button>

        <button
          type="button"
          onClick={() => objectBoxStore.sortStaffByCategory(category, 'grade', 'asc', 'both')}
          title="Trier par hiérarchie officielle hospitalière"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold shadow-2xs transition-all hover:scale-105 active:scale-95"
        >
          <span>🎖️ Grade</span>
        </button>

        {onOpenOrganizer && (
          <button
            type="button"
            onClick={() => onOpenOrganizer(category)}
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

const OfficialLandscapeHeader: React.FC<{
  config: HospitalDocumentConfig;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  compact?: boolean;
  readOnly?: boolean;
}> = ({ config, onUpdateConfig, compact = false, readOnly = false }) => (
  <div className="font-pdf text-black">
    <div className="flex items-center justify-between gap-4">
      <img
        src={hospitalLogo}
        alt="Logo E.H. Aïn El Türck"
        className={`${compact ? 'w-14 h-14' : 'w-18 h-18'} object-contain shrink-0`}
      />
      <div className="flex-1 text-center leading-tight">
        <div className={`${compact ? 'text-[18px]' : 'text-[20px]'} font-semibold tracking-tight`}>
          <EditableText
            value={config.republicHeader}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ republicHeader: v })}
          />
        </div>
        <div className={`${compact ? 'text-[14px]' : 'text-[15.5px]'} font-medium tracking-tight mt-0.5`}>
          <EditableText
            value={config.ministryHeader}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ ministryHeader: v })}
          />
        </div>
        <div className={`${compact ? 'text-[14px]' : 'text-[15.5px]'} font-medium mt-0.5`}>
          <EditableText
            value={config.hospitalHeader}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ hospitalHeader: v })}
          />
        </div>
      </div>
      <div className={`${compact ? 'w-14' : 'w-18'} shrink-0 opacity-0`} aria-hidden="true" />
    </div>
    <div className={`${compact ? 'mt-2 text-[15px]' : 'mt-4 text-[16.5px]'} font-medium`}>
      <EditableText
        value={config.unitTitle}
        readOnly={readOnly}
        onChange={(v) => onUpdateConfig({ unitTitle: v })}
      />
    </div>
  </div>
);

export const OfficialLandscapeTableUnderbar: React.FC<{
  config: HospitalDocumentConfig;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  showNb?: boolean;
  readOnly?: boolean;
  showQrCode?: boolean;
  validationStatus?: ValidationStatus;
  onOpenLeaveTypesModal?: () => void;
  tableKey?: TableTargetKey;
  onOpenAddNoteModal?: (target?: TableTargetKey) => void;
}> = ({
  config,
  onUpdateConfig,
  showNb = true,
  readOnly = false,
  showQrCode = false,
  validationStatus = 'draft',
  onOpenLeaveTypesModal,
  tableKey = 'all',
  onOpenAddNoteModal,
}) => {
  const updateLegendItem = (idx: number, val: string) => {
    const next = [...config.legendItems];
    next[idx] = val;
    onUpdateConfig({ legendItems: next });
  };

  const activeNotes = getActiveNotesForTable(config, tableKey);

  return (
    <div className="font-pdf text-black mt-1.5 pt-0.5">
      {/* Legend Row + QR Code + Fait à Aïn el Türck (placé JUSTE sous le tableau) */}
      <div className="flex items-center justify-between text-[11.5px] sm:text-[12px] font-medium">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          {showQrCode && (
            <div className="mr-1.5">
              <OfficialHospitalQrCode
                status={validationStatus}
                monthName={config.guardMonthName || "Mois d'Octobre 2026"}
              />
            </div>
          )}
          {config.legendItems.map((item, idx) => (
            <EditableText
              key={idx}
              value={item}
              readOnly={readOnly}
              onChange={(v) => updateLegendItem(idx, v)}
            />
          ))}
          {!readOnly && onOpenLeaveTypesModal && (
            <button
              type="button"
              onClick={onOpenLeaveTypesModal}
              title="Ajouter, modifier ou supprimer des types de congés"
              className="no-print inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-sans font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors"
            >
              <Tag className="w-3 h-3 text-amber-700" />
              <span>Gérer les congés</span>
            </button>
          )}
          {!readOnly && onOpenAddNoteModal && (
            <button
              type="button"
              onClick={() => onOpenAddNoteModal(tableKey)}
              title="Ajouter ou gérer une note N.B. sur ce tableau"
              className="no-print inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-sans font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors"
            >
              <FileText className="w-3 h-3 text-amber-700" />
              <span>Ajouter N.B. / Note</span>
            </button>
          )}
        </div>
        <div className="shrink-0 pl-3 text-right font-semibold text-[12px]">
          <EditableText
            value={config.cityDateLandscape}
            readOnly={readOnly}
            onChange={(v) => onUpdateConfig({ cityDateLandscape: v })}
          />
        </div>
      </div>

      {/* Active Document Notes for Landscape */}
      {showNb && activeNotes.length > 0 && (
        <div className="my-1 space-y-0.5">
          {activeNotes.map((note) => (
            <div
              key={note.id}
              className="px-2 py-0.5 bg-amber-50/80 border border-amber-300 rounded text-[10px] font-pdf leading-tight text-black flex items-center justify-between"
            >
              <div className="flex-1">
                <strong className="font-bold underline mr-1 text-black font-pdf">{note.prefix}</strong>
                <span>{cleanNoteText(note.text, note.prefix)}</span>
              </div>
              {!readOnly && onOpenAddNoteModal && (
                <button
                  type="button"
                  onClick={() => onOpenAddNoteModal(tableKey)}
                  className="no-print text-amber-800 hover:text-black font-sans font-bold text-[9px] ml-2 underline shrink-0"
                >
                  Modifier
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const OfficialLandscapeSignaturesFooter: React.FC<{
  config: HospitalDocumentConfig;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  readOnly?: boolean;
  showOfficialStamp?: boolean;
  pageKey?: SignaturePageKey;
  onOpenSignaturesModal?: (pageKey: SignaturePageKey) => void;
}> = ({
  config,
  onUpdateConfig,
  readOnly = false,
  showOfficialStamp = false,
  pageKey = 'pdf2Page1',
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
    <div className="font-pdf text-black mt-auto pt-2 pb-1 shrink-0 relative">
      {!readOnly && onOpenSignaturesModal && (
        <div className="no-print absolute right-0 -top-4 z-20">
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

      {/* Signatures Row à la fin de la page paysage (sans cachet généré — espace libre pour le cachet physique) */}
      <div className="grid grid-cols-4 text-center text-[12.5px] sm:text-[13px] font-bold">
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

      {/* Emplacement de dégagement pour apposition du cachet rond et de la griffe tampon */}
      <div className="h-12 sm:h-14 w-full" aria-label="Zone pour cachet et griffe tampon" />
    </div>
  );
};

const OfficialLandscapeLegendAndFooter: React.FC<{
  config: HospitalDocumentConfig;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  showNb?: boolean;
  showSignatures?: boolean;
  readOnly?: boolean;
  showOfficialStamp?: boolean;
  showQrCode?: boolean;
  validationStatus?: ValidationStatus;
  onOpenLeaveTypesModal?: () => void;
  tableKey?: TableTargetKey;
  onOpenAddNoteModal?: (target?: TableTargetKey) => void;
}> = ({
  config,
  onUpdateConfig,
  showNb = true,
  showSignatures = true,
  readOnly = false,
  showOfficialStamp = false,
  showQrCode = false,
  validationStatus = 'draft',
  onOpenLeaveTypesModal,
  tableKey = 'all',
  onOpenAddNoteModal,
}) => {
  return (
    <>
      <OfficialLandscapeTableUnderbar
        config={config}
        onUpdateConfig={onUpdateConfig}
        showNb={showNb}
        readOnly={readOnly}
        showQrCode={showQrCode}
        validationStatus={validationStatus}
        onOpenLeaveTypesModal={onOpenLeaveTypesModal}
        tableKey={tableKey}
        onOpenAddNoteModal={onOpenAddNoteModal}
      />
      {showSignatures && (
        <OfficialLandscapeSignaturesFooter
          config={config}
          onUpdateConfig={onUpdateConfig}
          readOnly={readOnly}
          showOfficialStamp={showOfficialStamp}
        />
      )}
    </>
  );
};

interface ActivityGridTableProps {
  rows: StaffEntity[];
  showTeamColumn: boolean;
  config: HospitalDocumentConfig;
  activePaintCode: string | null;
  compactRows?: boolean;
  readOnly?: boolean;
  nameColWidth?: number | string;
  gradeColWidth?: number | string;
  teamColWidth?: number | string;
  onUpdateConfig: (partial: Partial<HospitalDocumentConfig>) => void;
  onUpdateStaffField: <K extends keyof StaffEntity>(id: number, field: K, value: StaffEntity[K]) => void;
  onUpdateStaffDayCell: (id: number, day: number, code: string) => void;
  onDeleteStaff: (id: number) => void;
  onOpenMaternityModal?: (staff?: StaffEntity) => void;
}

const ActivityGridTable: React.FC<ActivityGridTableProps> = ({
  rows,
  showTeamColumn,
  config,
  activePaintCode,
  compactRows = false,
  readOnly = false,
  nameColWidth,
  gradeColWidth,
  teamColWidth,
  onUpdateConfig,
  onUpdateStaffField,
  onUpdateStaffDayCell,
  onDeleteStaff,
  onOpenMaternityModal,
}) => {
  const [isMouseDown, setIsMouseDown] = useState(false);

  const toggleDayBlackColumn = (dayNumber: number) => {
    const nextCols = config.daysColumns.map((col) =>
      col.day === dayNumber ? { ...col, isBlackColumn: !col.isBlackColumn } : col
    );
    onUpdateConfig({ daysColumns: nextCols });
  };

  const updateDayDowLabel = (dayNumber: number, newDow: string) => {
    const nextCols = config.daysColumns.map((col) =>
      col.day === dayNumber ? { ...col, dow: newDow } : col
    );
    onUpdateConfig({ daysColumns: nextCols });
  };

  const rowHeightClass = compactRows ? 'h-[19px] text-[13px] leading-tight' : 'h-[27px] text-[14.5px]';

  const formatWidth = (w?: number | string, fallback = 10): string => {
    if (typeof w === 'number') return `${w}%`;
    if (typeof w === 'string') {
      if (w.startsWith('w-[')) return w.slice(3, -1);
      return w.endsWith('%') ? w : `${w}%`;
    }
    return `${fallback}%`;
  };

  const effectiveNameWidth = formatWidth(nameColWidth, showTeamColumn ? 9.6 : 10.5);
  const effectiveGradeWidth = formatWidth(gradeColWidth, showTeamColumn ? 10.5 : 12.0);
  const effectiveTeamWidth = formatWidth(teamColWidth, 3.4);

  const guardConflicts = useMemo(() => {
    if (!showTeamColumn) return null;
    return detectGuardTeamLeaveConflicts(rows, config.daysColumns);
  }, [rows, config.daysColumns, showTeamColumn]);

  return (
    <div
      onMouseLeave={() => setIsMouseDown(false)}
      onMouseUp={() => setIsMouseDown(false)}
      className="w-full select-none"
    >
      {/* Alerte automatique d'aide à la planification : Chevauchement de congés au sein d'une même équipe de garde */}
      {!readOnly && guardConflicts && guardConflicts.conflicts.length > 0 && (
        <div className="no-print mb-2 px-3 py-1.5 bg-amber-50 border border-amber-300 rounded-lg flex items-center justify-between text-xs text-amber-900 shadow-2xs font-sans">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Aide à la planification :</strong> {guardConflicts.conflicts.length} chevauchement(s) de congés détecté(s) dans la même équipe de garde ({Array.from(guardConflicts.conflictedTeamGroups).map((t) => `Équipe ${t}`).join(', ')}).
              Des icônes d'avertissement <AlertTriangle className="w-3 h-3 text-amber-600 inline mx-0.5" /> signalent les agents et les jours concernés.
            </span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200 text-amber-900 rounded-full font-mono shrink-0">
            {guardConflicts.conflicts.length} conflit(s)
          </span>
        </div>
      )}

      <table className="w-full border-collapse border border-[#666666] text-center font-pdf table-fixed">
        <thead>
          <tr className={`${compactRows ? 'h-[24px]' : 'h-[30px]'} text-[13px] leading-[1.1] bg-[#3D3D3D] text-white font-bold`}>
            <th
              style={{ width: effectiveNameWidth }}
              className="border border-[#555555] bg-[#3D3D3D] text-white font-bold px-1 whitespace-nowrap text-left pl-1.5"
            >
              <EditableText
                value={config.pdf2NameColHeader}
                darkSurface
                readOnly={readOnly}
                className="whitespace-nowrap font-bold text-white text-[13px]"
                onChange={(v) => onUpdateConfig({ pdf2NameColHeader: v })}
              />
            </th>
            <th
              style={{ width: effectiveGradeWidth }}
              className="border border-[#555555] bg-[#3D3D3D] text-white font-bold px-1 whitespace-nowrap text-center"
            >
              <EditableText
                value={config.pdf2GradeColHeader}
                darkSurface
                readOnly={readOnly}
                className="whitespace-nowrap font-bold text-white text-[13px]"
                onChange={(v) => onUpdateConfig({ pdf2GradeColHeader: v })}
              />
            </th>
            {showTeamColumn && (
              <th
                style={{ width: effectiveTeamWidth }}
                className="border border-[#555555] bg-[#3D3D3D] text-white font-bold px-0.5 whitespace-nowrap text-center"
              >
                <EditableText
                  value={config.pdf2TeamColHeader}
                  darkSurface
                  readOnly={readOnly}
                  className="whitespace-nowrap font-bold text-white text-[12.5px]"
                  onChange={(v) => onUpdateConfig({ pdf2TeamColHeader: v })}
                />
              </th>
            )}
            {config.daysColumns.map((col) => (
              <th
                key={col.day}
                className={`group/th border font-bold px-0.5 relative text-white ${
                  col.isBlackColumn
                    ? 'bg-black text-white border-black'
                    : col.isHoliday
                      ? 'bg-[#8B1E1E] text-white border-[#701515]'
                      : 'bg-[#3D3D3D] text-white border-[#555555]'
                }`}
              >
                <div className="tabular-nums text-[11.5px] font-bold leading-none text-white">
                  {col.day}
                </div>
                <div className="text-[10.5px] leading-none mt-0.5 text-white font-bold">
                  {col.isHoliday ? (
                    <span className="font-bold text-yellow-300 tracking-tight">FÉRIÉ</span>
                  ) : (
                    <EditableText
                      value={col.dow}
                      darkSurface
                      readOnly={readOnly}
                      className="text-white font-bold"
                      onChange={(v) => updateDayDowLabel(col.day, v)}
                    />
                  )}
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => toggleDayBlackColumn(col.day)}
                    title="Basculer colonne noire (Week-end)"
                    className="no-print opacity-0 group-hover/th:opacity-100 absolute -top-2 left-1/2 -translate-x-1/2 bg-slate-800 text-white rounded-full p-0.5 shadow"
                  >
                    <PaintBucket className="w-2.5 h-2.5" />
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((staff) => {
            const cleanGrade = (staff.gradeLandscape || '').replace(/\r?\n+/g, ' ').trim();
            return (
              <tr
                key={staff.id}
                draggable={!readOnly}
                onDragStart={(e) => {
                  if (readOnly) return;
                  e.dataTransfer.setData('text/plain', String(staff.id));
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!readOnly) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  const sourceId = Number(e.dataTransfer.getData('text/plain'));
                  if (sourceId && sourceId !== staff.id) {
                    objectBoxStore.moveStaffItem(staff.category, sourceId, staff.id, 'both');
                  }
                }}
                className={`group ${rowHeightClass} font-medium transition-colors hover:bg-slate-50`}
              >
                  {/* Nom et Prénom */}
                  <td className="border border-[#CCCCCC] bg-white text-black px-1 text-left relative whitespace-nowrap align-middle">
                    <div className="flex items-center gap-1">
                      {!readOnly && (
                        <span
                          className="no-print opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-800 transition-opacity"
                          title="Attrapez pour glisser-déposer"
                        >
                          <GripVertical className="w-3 h-3 inline-block" />
                        </span>
                      )}
                      <EditableText
                        value={staff.fullName}
                        readOnly={readOnly}
                        className={`whitespace-nowrap font-semibold tracking-tight block overflow-visible ${
                          compactRows ? 'text-[12px] sm:text-[12.5px]' : 'text-[12.5px] sm:text-[13px]'
                        }`}
                        onChange={(v) => onUpdateStaffField(staff.id, 'fullName', v)}
                      />
                      {showTeamColumn && guardConflicts?.conflictsByStaffId[staff.id] && (
                        <span
                          className="no-print inline-flex items-center text-amber-600 hover:text-amber-800 ml-1 shrink-0 cursor-help"
                          title={`⚠️ Attention planification : Chevauchement de congés dans l'Équipe ${staff.teamGroup} ! Deux ou plusieurs agents ont des congés simultanés (${guardConflicts.conflictsByStaffId[staff.id].length} jour(s) : Jours ${guardConflicts.conflictsByStaffId[staff.id].map((c) => c.day).join(', ')}).`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => onDeleteStaff(staff.id)}
                        title="Supprimer cette ligne"
                        className="no-print opacity-0 group-hover:opacity-100 absolute right-0.5 top-1/2 -translate-y-1/2 p-0.5 text-red-600 hover:bg-red-100 rounded"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </td>

                  {/* Grade */}
                  <td className={`border border-[#CCCCCC] bg-white text-black px-1 leading-tight align-middle whitespace-nowrap text-center ${
                    compactRows ? 'text-[12px] sm:text-[12.5px]' : 'text-[12.5px] sm:text-[13px]'
                  }`}>
                    <EditableText
                      value={cleanGrade}
                      readOnly={readOnly}
                      className="whitespace-nowrap font-medium block overflow-visible text-center tracking-tight"
                      onChange={(v) => onUpdateStaffField(staff.id, 'gradeLandscape', v.replace(/\r?\n+/g, ' ').trim())}
                    />
                  </td>

                  {/* Équipe (only on Page 3 - 16h) */}
                  {showTeamColumn && (
                    <td className="border border-[#CCCCCC] bg-white text-black px-0.5 font-bold text-center align-middle text-[12.5px]">
                      <div className="flex items-center justify-center gap-0.5">
                        <EditableText
                          value={staff.teamGroup}
                          readOnly={readOnly}
                          onChange={(v) => onUpdateStaffField(staff.id, 'teamGroup', v)}
                        />
                        {guardConflicts?.conflictsByStaffId[staff.id] && (
                          <span
                            className="no-print text-amber-600 inline-block ml-0.5 cursor-help"
                            title={`⚠️ Conflit de congés dans l'Équipe ${staff.teamGroup}`}
                          >
                            <AlertTriangle className="w-3 h-3 inline" />
                          </span>
                        )}
                      </div>
                    </td>
                  )}

              {/* 30/31 Days Cells with Horizontally Merged Cells for Maternity Leave */}
              {(() => {
                const matSpan = getStaffMaternitySpan(staff, config.daysColumns);
                const cells: React.ReactNode[] = [];
                let cIdx = 0;

                while (cIdx < config.daysColumns.length) {
                  const col = config.daysColumns[cIdx];

                  // Check if this column starts a maternity leave merged span
                  if (matSpan && col.day === matSpan.startDay) {
                    let spanCount = 0;
                    let walkIdx = cIdx;
                    while (
                      walkIdx < config.daysColumns.length &&
                      config.daysColumns[walkIdx].day <= matSpan.endDay
                    ) {
                      spanCount++;
                      walkIdx++;
                    }

                    cells.push(
                      <td
                        key={`mat-merged-${staff.id}-${col.day}`}
                        colSpan={spanCount}
                        onClick={() => {
                          if (!readOnly && onOpenMaternityModal) {
                            onOpenMaternityModal(staff);
                          }
                        }}
                        className={`border border-[#CCCCCC] bg-white text-black font-semibold text-[13px] text-center align-middle px-2 select-none tracking-normal ${
                          !readOnly ? 'cursor-pointer hover:bg-rose-50' : ''
                        }`}
                        title={`Congé de Maternité (Jours ${matSpan.startDay} à ${matSpan.endDay}) - Cellule fusionnée`}
                      >
                        <div className="flex items-center justify-center gap-1.5 py-0.5">
                          <span className="font-semibold text-black tracking-normal">
                            {matSpan.label || 'Congé de Maternité'}
                          </span>
                          {!readOnly && (
                            <span className="no-print text-[9px] text-rose-700 bg-rose-100 font-normal px-1 py-0.2 rounded border border-rose-200">
                              J{matSpan.startDay}-J{matSpan.endDay}
                            </span>
                          )}
                        </div>
                      </td>
                    );

                    cIdx = walkIdx;
                    continue;
                  }

                  // Standard Day Cell
                  const cellVal = staff.dailyActivity[col.day] ?? 'N';
                  const isBlack = col.isBlackColumn;
                  const isHoliday = !!col.isHoliday && !isBlack;
                  const isFerie = cellVal === 'F';
                  const isConge = cellVal === 'C' || cellVal === 'CA';
                  const isLeave = isStaffOnLeaveOnDay(staff, col.day).onLeave;
                  const dayConflictKey = `${staff.teamGroup}_${col.day}`;
                  const dayConflict = showTeamColumn ? guardConflicts?.conflictsByDayAndTeam[dayConflictKey] : undefined;
                  const isCellConflicted = Boolean(dayConflict && isLeave);

                  const dayCellBg = isBlack
                    ? 'bg-black text-white border-[#222222] print:bg-black print:text-white'
                    : isCellConflicted
                      ? 'bg-amber-100 text-amber-950 border-amber-400 font-bold ring-1 ring-amber-400'
                      : isFerie
                        ? 'bg-red-50 text-red-900 border-red-300 font-bold'
                        : isConge
                          ? 'bg-amber-50 text-amber-900 border-[#CCCCCC] font-bold'
                          : isHoliday
                            ? 'bg-red-50 text-red-950 border-red-300'
                            : 'bg-white text-black border-[#CCCCCC]';

                  const dayCellTextClass = isBlack
                    ? 'font-bold text-white print:text-white'
                    : isFerie
                      ? 'font-bold text-red-700'
                      : isConge
                        ? 'font-bold text-amber-800'
                        : '';

                  if (readOnly) {
                    cells.push(
                      <td
                        key={col.day}
                        className={`border px-0.5 select-none ${dayCellBg}`}
                        title={
                          isCellConflicted
                            ? `⚠️ Conflit de congés : ${dayConflict!.conflictingStaff.map((s) => s.fullName).join(' & ')} (Équipe ${staff.teamGroup}) sont en congé le Jour ${col.day}`
                            : isFerie
                              ? `Jour ${col.day} : Férié (F)`
                              : undefined
                        }
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          <span className={dayCellTextClass}>
                            {cellVal}
                          </span>
                          {isCellConflicted && (
                            <span className="no-print text-amber-600 inline-block">
                              <AlertTriangle className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  } else if (activePaintCode !== null) {
                    cells.push(
                      <td
                        key={col.day}
                        onMouseDown={() => {
                          setIsMouseDown(true);
                          onUpdateStaffDayCell(staff.id, col.day, activePaintCode);
                        }}
                        onMouseEnter={() => {
                          if (isMouseDown) {
                            onUpdateStaffDayCell(staff.id, col.day, activePaintCode);
                          }
                        }}
                        title={
                          isCellConflicted
                            ? `⚠️ Conflit de congés : ${dayConflict!.conflictingStaff.map((s) => s.fullName).join(' & ')} (Équipe ${staff.teamGroup}) sont simultanément en congé le Jour ${col.day}`
                            : `Peindre "${activePaintCode}" (Jour ${col.day}${isHoliday ? ' — Férié' : ''})`
                        }
                        className={`border cursor-crosshair px-0.5 transition-transform active:scale-95 ${dayCellBg} ${
                          isBlack
                            ? 'hover:bg-neutral-800'
                            : isHoliday
                              ? 'hover:bg-red-100'
                              : 'hover:bg-amber-100'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          <span className={dayCellTextClass}>
                            {cellVal}
                          </span>
                          {isCellConflicted && (
                            <span className="no-print text-amber-600 inline-block">
                              <AlertTriangle className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  } else {
                    cells.push(
                      <td
                        key={col.day}
                        className={`border px-0.5 relative ${dayCellBg}`}
                        title={
                          isCellConflicted
                            ? `⚠️ Conflit de congés : ${dayConflict!.conflictingStaff.map((s) => s.fullName).join(' & ')} (Équipe ${staff.teamGroup}) ont des congés simultanés le Jour ${col.day}`
                            : isFerie
                              ? `Jour ${col.day} : Férié (F)`
                              : undefined
                        }
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          <EditableText
                            value={cellVal}
                            darkSurface={isBlack}
                            readOnly={readOnly}
                            className={dayCellTextClass}
                            onChange={(v) => onUpdateStaffDayCell(staff.id, col.day, v)}
                          />
                          {isCellConflicted && (
                            <span className="no-print text-amber-600 inline-block shrink-0">
                              <AlertTriangle className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  }

                  cIdx++;
                }

                return cells;
              })()}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export const LandscapePdfSheets: React.FC<LandscapePdfSheetsProps> = ({
  activeSubPage,
  config,
  staffList,
  activePaintCode,
  readOnly = false,
  validationStatus = 'draft',
  showOfficialStamp = false,
  showQrCode = false,
  onUpdateConfig,
  onUpdateStaffField,
  onUpdateStaffDayCell,
  onAddStaff,
  onDeleteStaff,
  onOpenGuardRotationModal,
  onOpenLeaveTypesModal,
  onOpenMaternityModal,
  onOpenStaffLeaveModal,
  onToggleTableModificatif,
  onOpenAddNoteModal,
  onOpenOrganizer,
  onOpenSignaturesModal,
  onExportSingleTable,
}) => {
  const medicalRows = staffList
    .filter((s) => s.category === 'medical')
    .sort((a, b) => a.landscapeOrder - b.landscapeOrder || a.id - b.id);

  const paramedicalDayRows = staffList
    .filter((s) => s.category === 'paramedical_day')
    .sort((a, b) => a.landscapeOrder - b.landscapeOrder || a.id - b.id);

  const paramedicalGuardRows = staffList
    .filter((s) => s.category === 'paramedical_guard')
    .sort((a, b) => a.landscapeOrder - b.landscapeOrder || a.id - b.id);

  const hygieneRows = staffList
    .filter((s) => s.category === 'hygiene')
    .sort((a, b) => a.landscapeOrder - b.landscapeOrder || a.id - b.id);

  const emptyWeekly = {
    dimanche: 'SERVICE',
    lundi: 'SERVICE',
    mardi: 'SERVICE',
    mercredi: 'SERVICE',
    jeudi: 'SERVICE',
  };

  const chunkArray = <T,>(items: T[], size: number): T[][] => {
    if (items.length === 0) return [[]];
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
      chunks.push(items.slice(i, i + size));
    }
    return chunks;
  };

  const medicalChunks = chunkArray(medicalRows, 12);
  const paramedicalDayChunks = chunkArray(paramedicalDayRows, 12);
  const paramedicalGuardChunks = chunkArray(paramedicalGuardRows, 20);
  const hygieneChunks = chunkArray(hygieneRows, 12);
  const cw = getColumnWidths(config);

  return (
    <div className="flex flex-col items-center gap-8 print-only-container">
      {/* =====================================================================
          PDF 2 — PAGE 1: TABLEAU D'ACTIVITÉ | 08h–16h — Personnel Médical
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p1') &&
        medicalChunks.map((chunk, chunkIdx) => (
          <div key={`med-page-${chunkIdx}`} className="flex flex-col items-center">
            <TableQuickActionToolbar
              title="Tableau d'Activité Médicale (08h-16h)"
              category="medical"
              sheetId={`doc-sheet-l1-${chunkIdx}`}
              filename="EH_AinElTurck_Tableau_Activite_Medical_08h-16h.pdf"
              orientation="landscape"
              readOnly={readOnly}
              showTeamSort={false}
              onOpenOrganizer={onOpenOrganizer}
              onExportSingleTable={onExportSingleTable}
              onOpenStaffLeaveModal={onOpenStaffLeaveModal}
            />
            <section
              id={`doc-sheet-l1-${chunkIdx}`}
              aria-label={`PDF 2 Page 1 - Tableau d'activité Personnel Médical ${
                chunkIdx > 0 ? `(Suite ${chunkIdx + 1})` : ''
              }`}
              className="a4-landscape-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-between font-pdf scroll-mt-20"
            >
              <div className="flex flex-col">
                <OfficialLandscapeHeader
                config={config}
                onUpdateConfig={onUpdateConfig}
                readOnly={readOnly}
              />

              <div className="mt-3 mb-2 text-center">
                <h2 className="text-[21px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                  <EditableText
                    value={
                      chunkIdx === 0
                        ? config.pdf2Page1Title
                        : `${config.pdf2Page1Title} (Suite)`
                    }
                    readOnly={readOnly}
                    onChange={(v) => {
                      if (chunkIdx === 0) {
                        onUpdateConfig({ pdf2Page1Title: v });
                      }
                    }}
                  />
                  {isTableModificatif(config, 'pdf2Page1') && !/\(Modificatif\)/i.test(config.pdf2Page1Title) && (
                    <strong className="font-bold text-black font-pdf">
                      (Modificatif)
                    </strong>
                  )}
                  {chunkIdx > 0 && (
                    <span className="text-xs font-semibold text-slate-700 font-sans ml-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                      Suite {chunkIdx + 1}/{medicalChunks.length} — Lignes {chunkIdx * 12 + 1} à{' '}
                      {Math.min((chunkIdx + 1) * 12, medicalRows.length)}
                    </span>
                  )}
                </h2>
                {!readOnly && onToggleTableModificatif && chunkIdx === 0 && (
                  <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                    <div className="absolute -top-0.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTableModificatif('pdf2Page1')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                        isTableModificatif(config, 'pdf2Page1')
                          ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                      }`}
                      title="Activer ou désactiver (Modificatif) sur ce tableau"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf2Page1') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                      <span>Modificatif : {isTableModificatif(config, 'pdf2Page1') ? 'Oui' : 'Non'}</span>
                    </button>
                    </div>
                  </div>
                )}
              </div>

              <ActivityGridTable
                rows={chunk}
                showTeamColumn={false}
                nameColWidth={cw.landscapeMedical.name}
                gradeColWidth={cw.landscapeMedical.grade}
                config={config}
                activePaintCode={activePaintCode}
                readOnly={readOnly}
                onUpdateConfig={onUpdateConfig}
                onUpdateStaffField={onUpdateStaffField}
                onUpdateStaffDayCell={onUpdateStaffDayCell}
                onDeleteStaff={onDeleteStaff}
                onOpenMaternityModal={onOpenMaternityModal}
              />

              {!readOnly && chunkIdx === medicalChunks.length - 1 && (
                <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                  <div className="absolute top-0.5 right-0">
                  <button
                    type="button"
                    onClick={() =>
                      onAddStaff({
                        fullName: 'Nouveau Médecin',
                        category: 'medical',
                        rolePortrait: 'Médecin Généraliste',
                        gradeLandscape: 'Médecin',
                        obsPortrait: '08h-16h',
                        horaireBlock: '08h-16h',
                        teamGroup: '',
                        portraitOrder: medicalRows.length + 1,
                        landscapeOrder: medicalRows.length + 1,
                        weeklySchedule: { ...emptyWeekly },
                        dailyActivity: buildStandard08h16hActivity(),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-sans font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter ligne</span>
                  </button>
                  </div>
                </div>
              )}

              {/* Juste sous le tableau : Légende, Notes N.B. et Fait à Aïn el Türck */}
              <OfficialLandscapeTableUnderbar
                config={config}
                onUpdateConfig={onUpdateConfig}
                showNb
                readOnly={readOnly}
                showQrCode={showQrCode}
                validationStatus={validationStatus}
                onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                tableKey="pdf2Page1"
                onOpenAddNoteModal={onOpenAddNoteModal}
              />
            </div>

            {/* En bas de la page paysage : Signatures officielles et zone cachets / griffe tampon */}
            <OfficialLandscapeSignaturesFooter
              config={config}
              onUpdateConfig={onUpdateConfig}
              readOnly={readOnly}
              showOfficialStamp={showOfficialStamp}
              pageKey="pdf2Page1"
              onOpenSignaturesModal={onOpenSignaturesModal}
            />
            </section>
          </div>
        ))}

      {/* =====================================================================
          PDF 2 — PAGE 2: TABLEAU D'ACTIVITÉ | 08h–16h (Paramédical Jour)
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p2') &&
        paramedicalDayChunks.map((chunk, chunkIdx) => (
          <div key={`pday-page-${chunkIdx}`} className="flex flex-col items-center">
            <TableQuickActionToolbar
              title="Tableau d'Activité Paramédicale Jour (08h-16h)"
              category="paramedical_day"
              sheetId={`doc-sheet-l2-${chunkIdx}`}
              filename="EH_AinElTurck_Tableau_Activite_Paramedical_Jour_08h-16h.pdf"
              orientation="landscape"
              readOnly={readOnly}
              showTeamSort={false}
              onOpenOrganizer={onOpenOrganizer}
              onExportSingleTable={onExportSingleTable}
              onOpenStaffLeaveModal={onOpenStaffLeaveModal}
            />
            <section
              id={`doc-sheet-l2-${chunkIdx}`}
              aria-label={`PDF 2 Page 2 - Tableau d'activité 08h-16h ${
                chunkIdx > 0 ? `(Suite ${chunkIdx + 1})` : ''
              }`}
              className="a4-landscape-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-between font-pdf scroll-mt-20"
            >
              <div className="flex flex-col">
                <OfficialLandscapeHeader
                config={config}
                onUpdateConfig={onUpdateConfig}
                readOnly={readOnly}
              />

              <div className="mt-3 mb-2 text-center">
                <h2 className="text-[21px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                  <EditableText
                    value={
                      chunkIdx === 0
                        ? config.pdf2Page2Title
                        : `${config.pdf2Page2Title} (Suite)`
                    }
                    readOnly={readOnly}
                    onChange={(v) => {
                      if (chunkIdx === 0) {
                        onUpdateConfig({ pdf2Page2Title: v });
                      }
                    }}
                  />
                  {isTableModificatif(config, 'pdf2Page2') && !/\(Modificatif\)/i.test(config.pdf2Page2Title) && (
                    <strong className="font-bold text-black font-pdf">
                      (Modificatif)
                    </strong>
                  )}
                  {chunkIdx > 0 && (
                    <span className="text-xs font-semibold text-slate-700 font-sans ml-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                      Suite {chunkIdx + 1}/{paramedicalDayChunks.length} — Lignes {chunkIdx * 12 + 1} à{' '}
                      {Math.min((chunkIdx + 1) * 12, paramedicalDayRows.length)}
                    </span>
                  )}
                </h2>
                {!readOnly && onToggleTableModificatif && chunkIdx === 0 && (
                  <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                    <div className="absolute -top-0.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTableModificatif('pdf2Page2')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                        isTableModificatif(config, 'pdf2Page2')
                          ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                      }`}
                      title="Activer ou désactiver (Modificatif) sur ce tableau"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf2Page2') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                      <span>Modificatif : {isTableModificatif(config, 'pdf2Page2') ? 'Oui' : 'Non'}</span>
                    </button>
                    </div>
                  </div>
                )}
              </div>

              <ActivityGridTable
                rows={chunk}
                showTeamColumn={false}
                nameColWidth={cw.landscapeParamedicalDay.name}
                gradeColWidth={cw.landscapeParamedicalDay.grade}
                config={config}
                activePaintCode={activePaintCode}
                readOnly={readOnly}
                onUpdateConfig={onUpdateConfig}
                onUpdateStaffField={onUpdateStaffField}
                onUpdateStaffDayCell={onUpdateStaffDayCell}
                onDeleteStaff={onDeleteStaff}
                onOpenMaternityModal={onOpenMaternityModal}
              />

              {!readOnly && chunkIdx === paramedicalDayChunks.length - 1 && (
                <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                  <div className="absolute top-0.5 right-0">
                  <button
                    type="button"
                    onClick={() =>
                      onAddStaff({
                        fullName: 'Nouvel Agent 08h-16h',
                        category: 'paramedical_day',
                        rolePortrait: 'ATS',
                        gradeLandscape: 'ATS',
                        obsPortrait: '',
                        horaireBlock: '08h-16h',
                        teamGroup: '',
                        portraitOrder: paramedicalDayRows.length + 1,
                        landscapeOrder: paramedicalDayRows.length + 1,
                        weeklySchedule: { ...emptyWeekly },
                        dailyActivity: buildStandard08h16hActivity(),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-sans font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter ligne</span>
                  </button>
                  </div>
                </div>
              )}

              {/* Juste sous le tableau : Légende, Notes N.B. et Fait à Aïn el Türck */}
              <OfficialLandscapeTableUnderbar
                config={config}
                onUpdateConfig={onUpdateConfig}
                showNb
                readOnly={readOnly}
                showQrCode={showQrCode}
                validationStatus={validationStatus}
                onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                tableKey="pdf2Page2"
                onOpenAddNoteModal={onOpenAddNoteModal}
              />
            </div>

            {/* En bas de la page paysage : Signatures officielles et zone cachets / griffe tampon */}
            <OfficialLandscapeSignaturesFooter
              config={config}
              onUpdateConfig={onUpdateConfig}
              readOnly={readOnly}
              showOfficialStamp={showOfficialStamp}
              pageKey="pdf2Page2"
              onOpenSignaturesModal={onOpenSignaturesModal}
            />
            </section>
          </div>
        ))}

      {/* =====================================================================
          PDF 2 — PAGE 3: TABLEAU D'ACTIVITÉ | 16h (Équipes A, B, C, D, E)
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p3') &&
        paramedicalGuardChunks.map((chunk, chunkIdx) => (
          <div key={`pguard-page-${chunkIdx}`} className="flex flex-col items-center">
            <TableQuickActionToolbar
              title="Tableau de Garde Paramédicale (16h — Équipes A-E)"
              category="paramedical_guard"
              sheetId={`doc-sheet-l3-${chunkIdx}`}
              filename="EH_AinElTurck_Tableau_Garde_Paramedicale_16h.pdf"
              orientation="landscape"
              readOnly={readOnly}
              showTeamSort={true}
              onOpenOrganizer={onOpenOrganizer}
              onExportSingleTable={onExportSingleTable}
              onOpenStaffLeaveModal={onOpenStaffLeaveModal}
              onOpenGuardRotationModal={onOpenGuardRotationModal}
            />
            <section
              id={`doc-sheet-l3-${chunkIdx}`}
              aria-label={`PDF 2 Page 3 - Tableau d'activité 16h Équipes A-E ${
                chunkIdx > 0 ? `(Suite ${chunkIdx + 1})` : ''
              }`}
              className="a4-landscape-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-between font-pdf scroll-mt-20"
            >
              <div className="flex flex-col">
                <OfficialLandscapeHeader
                config={config}
                onUpdateConfig={onUpdateConfig}
                compact
                readOnly={readOnly}
              />

              <div className="mt-1.5 mb-1 text-center">
                <h2 className="text-[17px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                  <EditableText
                    value={
                      chunkIdx === 0
                        ? config.pdf2Page3Title
                        : `${config.pdf2Page3Title} (Suite)`
                    }
                    readOnly={readOnly}
                    onChange={(v) => {
                      if (chunkIdx === 0) {
                        onUpdateConfig({ pdf2Page3Title: v });
                      }
                    }}
                  />
                  {isTableModificatif(config, 'pdf2Page3') && !/\(Modificatif\)/i.test(config.pdf2Page3Title) && (
                    <strong className="font-bold text-black font-pdf">
                      (Modificatif)
                    </strong>
                  )}
                  {chunkIdx > 0 && (
                    <span className="text-xs font-semibold text-slate-700 font-sans ml-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                      Suite {chunkIdx + 1}/{paramedicalGuardChunks.length} — Lignes {chunkIdx * 20 + 1} à{' '}
                      {Math.min((chunkIdx + 1) * 20, paramedicalGuardRows.length)}
                    </span>
                  )}
                </h2>
                {!readOnly && onToggleTableModificatif && chunkIdx === 0 && (
                  <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                    <div className="absolute -top-0.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTableModificatif('pdf2Page3')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                        isTableModificatif(config, 'pdf2Page3')
                          ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                      }`}
                      title="Activer ou désactiver (Modificatif) sur ce tableau"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf2Page3') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                      <span>Modificatif : {isTableModificatif(config, 'pdf2Page3') ? 'Oui' : 'Non'}</span>
                    </button>
                    </div>
                  </div>
                )}
              </div>

              <ActivityGridTable
                rows={chunk}
                showTeamColumn={true}
                teamColWidth={cw.landscapeGuard.team}
                nameColWidth={cw.landscapeGuard.name}
                gradeColWidth={cw.landscapeGuard.grade}
                compactRows
                config={config}
                activePaintCode={activePaintCode}
                readOnly={readOnly}
                onUpdateConfig={onUpdateConfig}
                onUpdateStaffField={onUpdateStaffField}
                onUpdateStaffDayCell={onUpdateStaffDayCell}
                onDeleteStaff={onDeleteStaff}
                onOpenMaternityModal={onOpenMaternityModal}
              />

              {!readOnly && chunkIdx === paramedicalGuardChunks.length - 1 && (
                <div className="no-print relative h-0 overflow-visible z-20">
                  <div className="absolute top-0.5 left-0 right-0 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {onOpenMaternityModal && (
                      <button
                        type="button"
                        onClick={() => {
                          const bakhouche = staffList.find((s) =>
                            s.fullName.toLowerCase().includes('bakhouche')
                          );
                          onOpenMaternityModal(bakhouche || undefined);
                        }}
                        title="Gérer le congé de maternité (cellule fusionnée J1-J26)"
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded shadow-xs transition-colors"
                      >
                        <HeartHandshake className="w-3.5 h-3.5 text-rose-600" />
                        <span>Congé de Maternité (Cellule Fusionnée)</span>
                      </button>
                    )}
                    {onOpenGuardRotationModal && (
                      <button
                        type="button"
                        onClick={onOpenGuardRotationModal}
                        title="Gérer la rotation des équipes (période ou perpétuelle)"
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-sans font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-300 rounded shadow-xs transition-colors"
                      >
                        <Repeat className="w-3.5 h-3.5 text-sky-600" />
                        <span>Rotation des Équipes</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onAddStaff({
                        fullName: 'Nouvel Agent 16h',
                        category: 'paramedical_guard',
                        rolePortrait: 'ATS',
                        gradeLandscape: 'ATS',
                        obsPortrait: '',
                        horaireBlock: '16h',
                        teamGroup: 'A',
                        portraitOrder: paramedicalGuardRows.length + 1,
                        landscapeOrder: paramedicalGuardRows.length + 1,
                        weeklySchedule: { ...emptyWeekly },
                        dailyActivity: buildGuard16hActivity('A'),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-sans font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter ligne</span>
                  </button>
                  </div>
                </div>
              )}

              {/* Juste sous le tableau : Légende, Notes N.B. et Fait à Aïn el Türck */}
              <OfficialLandscapeTableUnderbar
                config={config}
                onUpdateConfig={onUpdateConfig}
                showNb={true}
                readOnly={readOnly}
                showQrCode={showQrCode}
                validationStatus={validationStatus}
                onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                tableKey="pdf2Page3"
                onOpenAddNoteModal={onOpenAddNoteModal}
              />
            </div>

            {/* En bas de la page paysage : Signatures officielles et zone cachets / griffe tampon */}
            <OfficialLandscapeSignaturesFooter
              config={config}
              onUpdateConfig={onUpdateConfig}
              readOnly={readOnly}
              showOfficialStamp={showOfficialStamp}
              pageKey="pdf2Page3"
              onOpenSignaturesModal={onOpenSignaturesModal}
            />
            </section>
          </div>
        ))}

      {/* =====================================================================
          PDF 2 — PAGE 4: TABLEAU D'ACTIVITÉ | Agents d'Hygiène — 12h
         ===================================================================== */}
      {(activeSubPage === 'all' || activeSubPage === 'p4' || (activeSubPage as string) === 'p5') &&
        hygieneChunks.map((chunk, chunkIdx) => (
          <div key={`hyg-page-${chunkIdx}`} className="flex flex-col items-center">
            <TableQuickActionToolbar
              title="Tableau d'Activité Agents d'Hygiène (12h)"
              category="hygiene"
              sheetId={`doc-sheet-l4-${chunkIdx}`}
              filename="EH_AinElTurck_Tableau_Activite_Hygiene.pdf"
              orientation="landscape"
              readOnly={readOnly}
              showTeamSort={false}
              onOpenOrganizer={onOpenOrganizer}
              onExportSingleTable={onExportSingleTable}
              onOpenStaffLeaveModal={onOpenStaffLeaveModal}
            />
            <section
              id={`doc-sheet-l4-${chunkIdx}`}
              aria-label={`PDF 2 Page 4 - Tableau d'activité Agents d'Hygiène 12h ${
                chunkIdx > 0 ? `(Suite ${chunkIdx + 1})` : ''
              }`}
              className="a4-landscape-sheet shadow-xl border border-slate-300 p-[1.27cm] flex flex-col justify-between font-pdf scroll-mt-20"
            >
              <div className="flex flex-col">
                <OfficialLandscapeHeader
                config={config}
                onUpdateConfig={onUpdateConfig}
                readOnly={readOnly}
              />

              <div className="mt-5 mb-2 text-center">
                <h2 className="text-[20px] font-semibold tracking-tight text-black inline-flex items-center justify-center flex-wrap gap-1.5">
                  <EditableText
                    value={
                      chunkIdx === 0
                        ? config.pdf2Page5Title
                        : `${config.pdf2Page5Title} (Suite)`
                    }
                    readOnly={readOnly}
                    onChange={(v) => {
                      if (chunkIdx === 0) {
                        onUpdateConfig({ pdf2Page5Title: v });
                      }
                    }}
                  />
                  {isTableModificatif(config, 'pdf2Page5') && !/\(Modificatif\)/i.test(config.pdf2Page5Title) && (
                    <strong className="font-bold text-black font-pdf">
                      (Modificatif)
                    </strong>
                  )}
                  {chunkIdx > 0 && (
                    <span className="text-xs font-semibold text-slate-700 font-sans ml-1 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                      Suite {chunkIdx + 1}/{hygieneChunks.length} — Lignes {chunkIdx * 12 + 1} à{' '}
                      {Math.min((chunkIdx + 1) * 12, hygieneRows.length)}
                    </span>
                  )}
                </h2>
                {!readOnly && onToggleTableModificatif && chunkIdx === 0 && (
                  <div className="no-print relative h-0 overflow-visible z-20 flex justify-center">
                    <div className="absolute -top-0.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTableModificatif('pdf2Page5')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-bold transition-all border shadow-2xs ${
                        isTableModificatif(config, 'pdf2Page5')
                          ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                      }`}
                      title="Activer ou désactiver (Modificatif) sur ce tableau"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isTableModificatif(config, 'pdf2Page5') ? 'bg-amber-600' : 'bg-slate-400'}`} />
                      <span>Modificatif : {isTableModificatif(config, 'pdf2Page5') ? 'Oui' : 'Non'}</span>
                    </button>
                    </div>
                  </div>
                )}
              </div>

              <ActivityGridTable
                rows={chunk}
                showTeamColumn={false}
                nameColWidth={cw.landscapeHygiene.name}
                gradeColWidth={cw.landscapeHygiene.grade}
                config={config}
                activePaintCode={activePaintCode}
                readOnly={readOnly}
                onUpdateConfig={onUpdateConfig}
                onUpdateStaffField={onUpdateStaffField}
                onUpdateStaffDayCell={onUpdateStaffDayCell}
                onDeleteStaff={onDeleteStaff}
                onOpenMaternityModal={onOpenMaternityModal}
              />

              {!readOnly && chunkIdx === hygieneChunks.length - 1 && (
                <div className="no-print relative h-0 overflow-visible z-20 flex justify-end">
                  <div className="absolute top-0.5 right-0">
                  <button
                    type="button"
                    onClick={() =>
                      onAddStaff({
                        fullName: "Nouvel Agent d'Hygiène",
                        category: 'hygiene',
                        rolePortrait: "Agent d'hygiène",
                        gradeLandscape: "Agent d'hygiène",
                        obsPortrait: '',
                        horaireBlock: '12h',
                        teamGroup: '',
                        portraitOrder: hygieneRows.length + 1,
                        landscapeOrder: hygieneRows.length + 1,
                        weeklySchedule: { ...emptyWeekly },
                        dailyActivity: buildHygiene12hActivity(hygieneRows.length % 2 === 0),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-sans font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Ajouter ligne</span>
                  </button>
                  </div>
                </div>
              )}

              {/* Juste sous le tableau : Légende, Notes N.B. et Fait à Aïn el Türck */}
              <OfficialLandscapeTableUnderbar
                config={config}
                onUpdateConfig={onUpdateConfig}
                showNb
                readOnly={readOnly}
                showQrCode={showQrCode}
                validationStatus={validationStatus}
                onOpenLeaveTypesModal={onOpenLeaveTypesModal}
                tableKey="pdf2Page5"
                onOpenAddNoteModal={onOpenAddNoteModal}
              />
            </div>

            {/* En bas de la page paysage : Signatures officielles et zone cachets / griffe tampon */}
            <OfficialLandscapeSignaturesFooter
              config={config}
              onUpdateConfig={onUpdateConfig}
              readOnly={readOnly}
              showOfficialStamp={showOfficialStamp}
              pageKey="pdf2Page5"
              onOpenSignaturesModal={onOpenSignaturesModal}
            />
            </section>
          </div>
        ))}
    </div>
  );
};

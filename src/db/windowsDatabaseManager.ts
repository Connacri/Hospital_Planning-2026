/**
 * Gestionnaire d'intégrité de la base de données (Mode Supabase Unique)
 * Établissement Hospitalier d'Aïn El Türck — Dr. Medjber Tami
 *
 * Toutes les bases locales (LocalStorage, Miroir, IndexedDB, disque Windows)
 * ont été supprimées pour éviter tout conflit de synchronisation.
 * Supabase PostgreSQL + Realtime constitue l'unique source de vérité.
 */

import { ObjectBoxDatabaseSnapshot, createOctober2026Snapshot } from './objectboxEngine';

const LEGACY_LOCAL_DB_KEYS = [
  'eh_ain_el_turck_objectbox_store_v1',
  'eh_ain_el_turck_objectbox_store_v2',
  'eh_ain_el_turck_objectbox_store_v3',
  'eh_ain_el_turck_objectbox_store_v4',
  'eh_ain_el_turck_objectbox_store_v5',
  'eh_ain_el_turck_objectbox_store_v6',
  'eh_ain_el_turck_objectbox_store_v7',
  'eh_ain_el_turck_objectbox_backup_mirror_v7',
  'eh_ain_el_turck_global_leaves_v1',
  'eh_ain_el_turck_month_history_v1',
  'eh_ain_el_turck_month_history_v2',
  'eh_ain_el_turck_month_history_v3',
  'eh_ain_el_turck_monthly_archives',
  'eh_ain_el_turck_validation_status_v1',
  'eh_ain_el_turck_supabase_pending_v1',
];

const LEGACY_IDB_NAME = 'EH_AinElTurck_HospitalDB_v1';

/**
 * Supprime définitivement toute ancienne base de données locale du navigateur
 * (en conservant uniquement les paramètres de connexion Supabase).
 */
export function purgeAllLegacyLocalDb(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage) {
      for (const key of LEGACY_LOCAL_DB_KEYS) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage access errors
  }

  try {
    if (window.indexedDB && typeof window.indexedDB.deleteDatabase === 'function') {
      window.indexedDB.deleteDatabase(LEGACY_IDB_NAME);
    }
  } catch {
    // ignore IndexedDB access errors
  }
}

// No-op stubs kept strictly for module compatibility — zero local DB writes.
export async function saveToIndexedDB(_snapshot: ObjectBoxDatabaseSnapshot): Promise<boolean> {
  return false;
}

export async function loadFromIndexedDB(): Promise<ObjectBoxDatabaseSnapshot | null> {
  return null;
}

export async function syncWithWindowsLauncherDisk(_snapshot: ObjectBoxDatabaseSnapshot): Promise<boolean> {
  return false;
}

export async function fetchWindowsDiskBackup(): Promise<ObjectBoxDatabaseSnapshot | null> {
  return null;
}

export function saveMirrorBackup(_snapshot: ObjectBoxDatabaseSnapshot): void {
  // Désactivé : stockage exclusif Supabase
}

export function loadMirrorBackup(): ObjectBoxDatabaseSnapshot | null {
  return null;
}

export interface DatabaseIntegrityReport {
  isHealthy: boolean;
  staffCount: number;
  monthName: string;
  storageLayers: {
    supabaseOnly: boolean;
    localStorage: boolean;
    mirrorKey: boolean;
    indexedDbAvailable: boolean;
    windowsDiskAvailable: boolean;
  };
  repairedIssues: string[];
}

export function auditAndRepairSnapshot(
  snapshot: ObjectBoxDatabaseSnapshot
): { snapshot: ObjectBoxDatabaseSnapshot; report: DatabaseIntegrityReport } {
  const repairedIssues: string[] = [];
  const s = { ...snapshot };

  if (!s.config) {
    const baseline = createOctober2026Snapshot();
    s.config = baseline.config;
    repairedIssues.push('Configuration principale rétablie aux normes hospitalières');
  }

  if (!Array.isArray(s.staffBox) || s.staffBox.length === 0) {
    const baseline = createOctober2026Snapshot();
    s.staffBox = baseline.staffBox;
    repairedIssues.push("Liste du personnel restaurée depuis l'état officiel (34 agents)");
  }

  const validStaff = s.staffBox.map((staff, idx) => {
    let modified = false;
    const item = { ...staff };

    if (!item.id || item.id <= 0) {
      item.id = idx + 1;
      modified = true;
    }
    if (!item.fullName || !item.fullName.trim()) {
      item.fullName = `Agent Hospitalier #${item.id}`;
      modified = true;
    }
    if (!item.category) {
      item.category = 'paramedical_day';
      modified = true;
    }
    if (!item.dailyActivity || typeof item.dailyActivity !== 'object') {
      item.dailyActivity = {};
      modified = true;
    }
    if (modified) {
      repairedIssues.push(`Propriétés requises régénérées pour ${item.fullName}`);
    }
    return item;
  });

  s.staffBox = validStaff;

  const report: DatabaseIntegrityReport = {
    isHealthy: repairedIssues.length === 0,
    staffCount: s.staffBox.length,
    monthName: s.config.guardMonthName || 'Octobre 2026',
    storageLayers: {
      supabaseOnly: true,
      localStorage: false,
      mirrorKey: false,
      indexedDbAvailable: false,
      windowsDiskAvailable: false,
    },
    repairedIssues,
  };

  return { snapshot: s, report };
}

/**
 * Synchronisation immédiate du snapshot ObjectBox vers Supabase.
 * Un snapshot stable par mois évite de créer une archive à chaque frappe.
 */

import { ObjectBoxDatabaseSnapshot } from '../db/objectboxEngine';

export const STORAGE_KEY_SUPABASE = 'eh_ain_el_turck_supabase_config_v1';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  tableNameConfig: string;
  tableNameStaff: string;
  tableNameSnapshots: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
}

export function getSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env?.VITE_SUPABASE_URL as string) || 'https://vjwmocxrqxdybaijhsuo.supabase.co';
  const envAnon =
    (import.meta.env?.VITE_SUPABASE_ANON_KEY as string) ||
    (import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY as string) ||
    (import.meta.env?.VITE_SUPABASE_PUBLISH_KEY as string) ||
    '';

  try {
    const raw = localStorage.getItem(STORAGE_KEY_SUPABASE);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        url: parsed.url || envUrl,
        anonKey: parsed.anonKey || envAnon,
        tableNameConfig: parsed.tableNameConfig || 'hospital_config',
        tableNameStaff: parsed.tableNameStaff || 'staff_members',
        tableNameSnapshots: parsed.tableNameSnapshots || 'objectbox_sync_snapshots',
        autoSync: true,
        lastSyncedAt: parsed.lastSyncedAt || null,
      };
    }
  } catch {
    // Configuration locale invalide : utiliser les valeurs par défaut.
  }

  return {
    url: envUrl,
    anonKey: envAnon,
    tableNameConfig: 'hospital_config',
    tableNameStaff: 'staff_members',
    tableNameSnapshots: 'objectbox_sync_snapshots',
    autoSync: true,
    lastSyncedAt: null,
  };
}

export function isSupabaseConfigured(): boolean {
  const cfg = getSupabaseConfig();
  return Boolean(cfg.url?.trim() && cfg.anonKey?.trim());
}

export function isSecretSupabaseKey(apiKey: string): boolean {
  return apiKey.trim().startsWith('sb_secret_');
}

export function buildSupabaseHeaders(
  apiKey: string,
  extra?: Record<string, string>
): Record<string, string> {
  const key = apiKey.trim();
  const headers: Record<string, string> = { apikey: key, ...(extra || {}) };
  if (key.startsWith('eyJ') && key.split('.').length === 3) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function stableMonthUuid(monthName: string): string {
  const hash32 = (value: string, seed: number): string => {
    let hash = seed >>> 0;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  };
  const hex = [
    hash32(monthName, 2166136261),
    hash32(monthName, 2246822519),
    hash32(monthName, 3266489917),
    hash32(monthName, 668265263),
  ].join('').split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

async function postUpsert(
  baseUrl: string,
  tableName: string,
  rows: Record<string, unknown> | Record<string, unknown>[],
  apiKey: string,
  conflictColumn: string
): Promise<void> {
  const url = `${baseUrl}/rest/v1/${encodeURIComponent(tableName)}?on_conflict=${encodeURIComponent(conflictColumn)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: buildSupabaseHeaders(apiKey, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify(rows),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Supabase ${tableName}: HTTP ${response.status} ${detail}`.trim());
  }
}

let syncQueue: Promise<unknown> = Promise.resolve();

/**
 * Pousse le snapshot complet : archive mensuelle upsertée, configuration singleton
 * et personnel. Les écritures sont vérifiées ; aucun faux succès n'est retourné.
 */
export function syncActiveMonthToSupabase(
  snapshot: ObjectBoxDatabaseSnapshot
): Promise<{ success: boolean; message: string; configured: boolean }> {
  const cfg = getSupabaseConfig();
  if (!cfg.url?.trim() || !cfg.anonKey?.trim()) {
    return Promise.resolve({
      success: false,
      configured: false,
      message: 'Supabase non configuré : les modifications restent sauvegardées localement.',
    });
  }

  const run = async () => {
    const cleanUrl = cfg.url.trim().replace(/\/+$/, '');
    const now = new Date().toISOString();
    const monthName = snapshot.config.guardMonthName || 'Mois Hospitalier';

    const snapshotPayload = {
      id: stableMonthUuid(monthName),
      month_name: monthName,
      snapshot_data: snapshot,
      version: snapshot.version || 7,
      staff_count: snapshot.staffBox?.length || 0,
      updated_at: now,
    };

    const configPayload = {
      id: 1,
      republic_header: snapshot.config.republicHeader,
      ministry_header: snapshot.config.ministryHeader,
      hospital_header: snapshot.config.hospitalHeader,
      unit_title: snapshot.config.unitTitle,
      guard_month_name: monthName,
      guard_month_offset_days: snapshot.config.guardMonthOffsetDays || 0,
      is_modificatif: !!snapshot.config.isModificatif,
      city_date_portrait: snapshot.config.cityDatePortrait,
      city_date_landscape: snapshot.config.cityDateLandscape,
      signatures_portrait: snapshot.config.signaturesPortrait,
      signatures_landscape: snapshot.config.signaturesLandscape,
      legend_items: snapshot.config.legendItems,
      leave_types: snapshot.config.leaveTypes || [],
      days_columns: snapshot.config.daysColumns,
      modificatif_overrides: snapshot.config.modificatifOverrides || {},
      table_notes: snapshot.config.tableNotes || {},
      document_notes: snapshot.config.documentNotes || [],
      column_widths: snapshot.config.columnWidths || {},
      metadata: snapshot.config,
      updated_at: now,
    };

    const staffRows = (snapshot.staffBox || []).map((staff) => ({
      id: staff.id,
      full_name: staff.fullName,
      category: staff.category,
      role_portrait: staff.rolePortrait,
      grade_landscape: staff.gradeLandscape,
      obs_portrait: staff.obsPortrait || '',
      horaire_block: staff.horaireBlock,
      team_group: staff.teamGroup || '',
      portrait_order: staff.portraitOrder,
      landscape_order: staff.landscapeOrder,
      weekly_schedule: staff.weeklySchedule,
      daily_activity: staff.dailyActivity,
      maternity_leave: staff.maternityLeave || null,
      updated_at: now,
    }));

    try {
      // Le même UUID mensuel est réutilisé : une modification remplace le snapshot,
      // elle ne crée pas une nouvelle archive à chaque frappe.
      await postUpsert(cleanUrl, cfg.tableNameSnapshots, snapshotPayload, cfg.anonKey, 'id');
      await postUpsert(cleanUrl, cfg.tableNameConfig, configPayload, cfg.anonKey, 'id');
      if (staffRows.length > 0) {
        await postUpsert(cleanUrl, cfg.tableNameStaff, staffRows, cfg.anonKey, 'id');
      }

      const nowStr = new Date().toLocaleString('fr-FR');
      try {
        localStorage.setItem(
          STORAGE_KEY_SUPABASE,
          JSON.stringify({ ...cfg, lastSyncedAt: nowStr, autoSync: true })
        );
      } catch {
        // La sauvegarde cloud est déjà confirmée ; le cache de configuration est secondaire.
      }

      return {
        success: true,
        configured: true,
        message: `« ${monthName} » synchronisé sur Supabase (${staffRows.length} agents, ${nowStr}).`,
      };
    } catch (err) {
      console.warn('[Supabase Sync Warning]', err);
      return {
        success: false,
        configured: true,
        message: err instanceof Error ? err.message : 'Échec de synchronisation Supabase.',
      };
    }
  };

  // Sérialise les envois afin qu'une requête plus ancienne ne termine pas après
  // une requête plus récente et ne réécrive pas un état obsolète.
  const current = syncQueue.then(run, run);
  syncQueue = current.then(() => undefined, () => undefined);
  return current;
}

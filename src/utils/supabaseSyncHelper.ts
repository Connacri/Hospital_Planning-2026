/**
 * Moteur de persistance directe & Realtime Supabase (Source de vérité unique).
 * Aucune base de données locale n'est utilisée : toutes les lectures et écritures
 * passent directement par Supabase PostgreSQL avec synchronisation WebSocket Realtime.
 */

import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  objectBoxStore,
  ObjectBoxDatabaseSnapshot,
  HospitalDocumentConfig,
  StaffEntity,
  StaffLeaveRecord,
  MonthHistoryItem,
} from '../db/objectboxEngine';

// Seule clé conservée localement : les paramètres de connexion Supabase (URL + clé publique)
export const STORAGE_KEY_SUPABASE = 'eh_ain_el_turck_supabase_config_v1';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  tableNameConfig: string;
  tableNameStaff: string;
  tableNameSnapshots: string;
  tableNameLeaves: string;
  lastSyncedAt: string | null;
}

export type SupabaseSyncPhase =
  | 'unconfigured'
  | 'connecting'
  | 'loading'
  | 'saving'
  | 'synced'
  | 'error';

export interface SupabaseSyncStatus {
  phase: SupabaseSyncPhase;
  realtimeConnected: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  lastEventLabel: string | null;
}

export interface FullCloudEnvelope {
  __cloudEnvelope: 'eh_full_v1';
  __originSessionId: string;
  __revision: number;
  exportedAt: string;
  snapshot: ObjectBoxDatabaseSnapshot;
  globalLeaves: StaffLeaveRecord[];
  monthHistory: MonthHistoryItem[];
  monthlyArchives: unknown[];
  validationStatus: string | null;
}

export interface SupabasePullResult {
  success: boolean;
  configured: boolean;
  seeded?: boolean;
  message: string;
  summary?: {
    monthName: string;
    staffCount: number;
    historyCount: number;
    leavesCount: number;
    archivesCount: number;
    validationStatus: string | null;
    updatedAt: string | null;
  };
}

// Identifiant unique de cet onglet/session pour ignorer ses propres échos Realtime
const CLIENT_SESSION_ID: string =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const DEFAULT_SUPABASE_URL = 'https://vjwmocxrqxdybaijhsuo.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_EMyrGkcPTnHhA_6koqbaUQ_hh04MM_s';

function resolveClientSupabaseUrl(): string {
  const candidate = ((import.meta.env?.VITE_SUPABASE_URL as string) || '').trim().replace(/\/+$/, '');
  if (
    candidate &&
    /^https:\/\//i.test(candidate) &&
    !/YOUR_PROJECT|YOUR_REF|EXAMPLE\.COM|<|>/i.test(candidate)
  ) {
    return candidate;
  }
  return DEFAULT_SUPABASE_URL;
}

function resolveClientSupabaseKey(): string {
  const candidates = [
    import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined,
    import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
    import.meta.env?.VITE_SUPABASE_PUBLISH_KEY as string | undefined,
  ];
  for (const raw of candidates) {
    const candidate = (raw || '').trim();
    if (
      candidate &&
      !candidate.startsWith('sb_secret_') &&
      !/YOUR_|ANON_KEY|PLACEHOLDER|<|>/i.test(candidate) &&
      (candidate.startsWith('sb_publishable_') ||
        (candidate.startsWith('eyJ') && candidate.split('.').length === 3))
    ) {
      return candidate;
    }
  }
  return DEFAULT_SUPABASE_PUBLISHABLE_KEY;
}

export function getSupabaseConfig(): SupabaseConfig {
  const envUrl = resolveClientSupabaseUrl();
  const envAnon = resolveClientSupabaseKey();

  let lastSyncedAt: string | null = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SUPABASE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      lastSyncedAt = typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null;
      // Nettoie toute ancienne URL/clé obsolète qui pourrait provoquer Failed to fetch
      if (parsed.url !== envUrl || parsed.anonKey !== envAnon) {
        localStorage.setItem(
          STORAGE_KEY_SUPABASE,
          JSON.stringify({
            url: envUrl,
            anonKey: envAnon,
            tableNameConfig: 'hospital_config',
            tableNameStaff: 'staff_members',
            tableNameSnapshots: 'objectbox_sync_snapshots',
            tableNameLeaves: 'staff_leaves',
            lastSyncedAt,
          })
        );
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    url: envUrl,
    anonKey: envAnon,
    tableNameConfig: 'hospital_config',
    tableNameStaff: 'staff_members',
    tableNameSnapshots: 'objectbox_sync_snapshots',
    tableNameLeaves: 'staff_leaves',
    lastSyncedAt,
  };
}

export function saveSupabaseConfig(partial: Partial<SupabaseConfig>): SupabaseConfig {
  const next: SupabaseConfig = {
    ...getSupabaseConfig(),
    ...partial,
  };
  try {
    localStorage.setItem(STORAGE_KEY_SUPABASE, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  if (!isSupabaseConfigured()) {
    updateSyncStatus({
      phase: 'unconfigured',
      realtimeConnected: false,
      lastError: null,
    });
  }
  return next;
}

export function isSecretSupabaseKey(apiKey: string): boolean {
  return apiKey.trim().startsWith('sb_secret_');
}

export function isSupabaseConfigured(): boolean {
  const cfg = getSupabaseConfig();
  return Boolean(cfg.url && cfg.anonKey && !isSecretSupabaseKey(cfg.anonKey));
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

// =====================================================================
// État réactif global de synchronisation Supabase & Realtime
// =====================================================================
let syncStatus: SupabaseSyncStatus = {
  phase: isSupabaseConfigured() ? 'connecting' : 'unconfigured',
  realtimeConnected: false,
  lastSyncedAt: null,
  lastError: null,
  lastEventLabel: null,
};

const statusListeners = new Set<(status: SupabaseSyncStatus) => void>();

function updateSyncStatus(partial: Partial<SupabaseSyncStatus>): void {
  syncStatus = { ...syncStatus, ...partial };
  statusListeners.forEach((fn) => fn(syncStatus));
}

export function getSupabaseSyncStatus(): SupabaseSyncStatus {
  return syncStatus;
}

export function subscribeSupabaseSyncStatus(
  listener: (status: SupabaseSyncStatus) => void
): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

// =====================================================================
// Client Supabase Singleton
// =====================================================================
let cachedClient: SupabaseClient | null = null;
let cachedClientSignature = '';

function shouldPreferSameOriginProxy(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const proto = window.location.protocol;
  if (proto !== 'http:' && proto !== 'https:') return false;
  if (host.endsWith('github.io')) return false;
  return true;
}

function createSupabaseSafeFetch(baseUrl: string, apiKey: string): typeof fetch {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const isPublishable = apiKey.trim().startsWith('sb_publishable_');
  let proxyAvailable: boolean | null = shouldPreferSameOriginProxy() ? null : false;

  return async (input, init) => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined)
    );
    if (!headers.has('apikey')) {
      headers.set('apikey', apiKey.trim());
    }
    if (isPublishable) {
      const authVal = headers.get('authorization') || '';
      if (authVal.toLowerCase().includes('sb_publishable_')) {
        headers.delete('authorization');
      }
    }
    headers.delete('x-client-info');

    const baseInit: RequestInit = {
      ...init,
      headers,
      cache: 'no-store',
    };

    const isSupabaseRestCall = rawUrl.startsWith(`${cleanBase}/`);
    const subPath = isSupabaseRestCall ? rawUrl.slice(cleanBase.length) : '';
    const proxiedUrl = isSupabaseRestCall ? `/api/supabase${subPath}` : '';

    // 1. Priorité au proxy same-origin /api/supabase (évite CORS / iframe / pare-feu Failed to fetch)
    if (isSupabaseRestCall && proxyAvailable !== false) {
      try {
        const proxyRes = await fetch(proxiedUrl, {
          ...baseInit,
          credentials: 'same-origin',
        });
        const ct = (proxyRes.headers.get('content-type') || '').toLowerCase();
        // Si hébergement statique (404 ou index.html), bascule vers appel direct
        if (proxyRes.status === 404 && ct.includes('text/html')) {
          proxyAvailable = false;
        } else if (proxyRes.status === 405 && ct.includes('text/html')) {
          proxyAvailable = false;
        } else {
          proxyAvailable = true;
          return proxyRes;
        }
      } catch {
        // Proxy absent/indisponible -> essai direct ci-dessous
        proxyAvailable = false;
      }
    }

    // 2. Appel direct Supabase (hébergement statique / fallback)
    const directInit: RequestInit = {
      ...baseInit,
      mode: 'cors',
      credentials: 'omit',
    };
    try {
      return await fetch(input, directInit);
    } catch (directErr) {
      // Si l'appel direct échoue alors qu'un proxy n'a pas encore été réessayé, tenter le proxy
      if (isSupabaseRestCall) {
        try {
          const retryProxy = await fetch(proxiedUrl, {
            ...baseInit,
            credentials: 'same-origin',
          });
          const ct = (retryProxy.headers.get('content-type') || '').toLowerCase();
          if (!(retryProxy.status === 404 && ct.includes('text/html'))) {
            proxyAvailable = true;
            return retryProxy;
          }
        } catch {
          // ignore
        }
      }
      throw directErr;
    }
  };
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey || isSecretSupabaseKey(cfg.anonKey)) {
    return null;
  }
  const cleanUrl = cfg.url.replace(/\/+$/, '');
  const sig = `${cleanUrl}::${cfg.anonKey}`;
  if (cachedClient && cachedClientSignature === sig) {
    return cachedClient;
  }
  cachedClient = createClient(cleanUrl, cfg.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: createSupabaseSafeFetch(cleanUrl, cfg.anonKey),
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });
  cachedClientSignature = sig;
  return cachedClient;
}

// =====================================================================
// Utilitaires de sérialisation & identifiant compatible base existante
// =====================================================================
function stableSnapshotId(monthName: string): string {
  const slug = monthName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `snapshot_${slug || 'planning'}`;
}

function isIsoDate(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw);
}

let lastRevision = Date.now();
function nextRevision(): number {
  const now = Date.now();
  lastRevision = now > lastRevision ? now : lastRevision + 1;
  return lastRevision;
}

export function buildFullCloudEnvelope(snapshot?: ObjectBoxDatabaseSnapshot): FullCloudEnvelope {
  const activeSnapshot = JSON.parse(
    JSON.stringify(snapshot || objectBoxStore.getSnapshot())
  ) as ObjectBoxDatabaseSnapshot;

  const globalLeaves = JSON.parse(
    JSON.stringify(objectBoxStore.getAllStaffLeaves())
  ) as StaffLeaveRecord[];
  activeSnapshot.config = {
    ...activeSnapshot.config,
    staffLeaves: globalLeaves,
  };

  const monthHistory = JSON.parse(
    JSON.stringify(objectBoxStore.getMonthHistory())
  ) as MonthHistoryItem[];
  const monthlyArchives = JSON.parse(
    JSON.stringify(objectBoxStore.getMonthlyArchives())
  ) as unknown[];
  const validationStatus = objectBoxStore.getValidationStatus();

  return {
    __cloudEnvelope: 'eh_full_v1',
    __originSessionId: CLIENT_SESSION_ID,
    __revision: nextRevision(),
    exportedAt: new Date().toISOString(),
    snapshot: activeSnapshot,
    globalLeaves,
    monthHistory,
    monthlyArchives,
    validationStatus,
  };
}

function formatSupabaseError(table: string, error: { message?: string; code?: string; details?: string } | null): string {
  if (!error) return `Erreur Supabase sur ${table}.`;
  const code = error.code ? ` (${error.code})` : '';
  if (error.code === 'PGRST205' || /does not exist|relation/i.test(error.message || '')) {
    return `Table « ${table} » introuvable sur Supabase. Exécutez le script SQL dans l'onglet Supabase.`;
  }
  return `Supabase ${table}${code}: ${error.message || 'Erreur inconnue'}`;
}

function extractMissingColumnFromPGRST204(
  error: { code?: string; message?: string } | null
): string | null {
  if (!error || error.code !== 'PGRST204' || !error.message) return null;
  const match = error.message.match(/Could not find the '([^']+)' column/i);
  return match ? match[1] : null;
}

async function upsertWithSchemaFallback(
  client: SupabaseClient,
  table: string,
  payload: Record<string, unknown> | Record<string, unknown>[],
  onConflict: string,
  protectedColumns: string[] = ['id']
): Promise<{ message?: string; code?: string; details?: string } | null> {
  const isArray = Array.isArray(payload);
  let working: Record<string, unknown>[] = isArray
    ? payload.map((row) => ({ ...row }))
    : [{ ...payload }];
  const stripped = new Set<string>();

  for (let attempt = 0; attempt < 12; attempt++) {
    const body = isArray ? working : working[0];
    const { error } = await client.from(table).upsert(body, { onConflict });
    if (!error) return null;

    const missingCol = extractMissingColumnFromPGRST204(error);
    if (!missingCol || protectedColumns.includes(missingCol) || stripped.has(missingCol)) {
      return error;
    }

    const hadCol = working.some((row) => Object.prototype.hasOwnProperty.call(row, missingCol));
    if (!hadCol) return error;

    stripped.add(missingCol);
    console.warn(`[Supabase Schema Fallback] Colonne optionnelle « ${missingCol} » absente sur « ${table} » — ignorée.`);
    working = working.map((row) => {
      const next = { ...row };
      delete next[missingCol];
      return next;
    });
  }

  return { code: 'PGRST204', message: `Trop de colonnes manquantes dans le schéma de « ${table} ».` };
}

// =====================================================================
// File d'écriture séquentielle directe vers Supabase (anti-conflits)
// =====================================================================
let saveQueue: Promise<unknown> = Promise.resolve();
let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let activeSavesCount = 0;
let pendingRemoteRefreshAfterSave = false;
let hasHydratedFromSupabase = false;
let remoteRefreshHandler: (() => void) | null = null;

export function markHydratedFromSupabase(value: boolean): void {
  hasHydratedFromSupabase = value;
}

export function isHydratedFromSupabase(): boolean {
  return hasHydratedFromSupabase;
}

export function scheduleSupabaseSave(reason?: string, immediate = false): void {
  if (!isSupabaseConfigured()) {
    updateSyncStatus({ phase: 'unconfigured', lastError: null });
    return;
  }
  // Évite d'écraser Supabase avec la seed initiale avant le premier chargement distant
  if (!hasHydratedFromSupabase) return;

  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }

  updateSyncStatus({
    phase: 'saving',
    lastError: null,
    lastEventLabel: reason || 'Enregistrement Supabase…',
  });

  if (immediate) {
    void pushFullStateToSupabase(objectBoxStore.getSnapshot(), reason);
    return;
  }

  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    void pushFullStateToSupabase(objectBoxStore.getSnapshot(), reason);
  }, 350);
}

export function pushFullStateToSupabase(
  snapshot?: ObjectBoxDatabaseSnapshot,
  reason?: string
): Promise<{ success: boolean; message: string; configured: boolean }> {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) {
    updateSyncStatus({ phase: 'unconfigured', lastError: null });
    return Promise.resolve({
      success: false,
      configured: false,
      message: "Supabase non configuré : renseignez l'URL et la clé publique dans l'onglet Supabase.",
    });
  }

  if (isSecretSupabaseKey(cfg.anonKey)) {
    const msg =
      'Clé secrète (sb_secret_...) interdite dans le navigateur : utilisez la clé publique anon ou sb_publishable_...';
    updateSyncStatus({ phase: 'error', lastError: msg });
    return Promise.resolve({ success: false, configured: false, message: msg });
  }

  const client = getSupabaseClient();
  if (!client) {
    return Promise.resolve({
      success: false,
      configured: false,
      message: 'Impossible d’initialiser le client Supabase.',
    });
  }

  const run = async () => {
    activeSavesCount += 1;
    updateSyncStatus({
      phase: 'saving',
      lastError: null,
      lastEventLabel: reason || 'Enregistrement sur Supabase…',
    });

    try {
      const now = new Date().toISOString();
      const envelope = buildFullCloudEnvelope(snapshot);
      const fullSnapshot = envelope.snapshot;
      const monthName = fullSnapshot.config.guardMonthName || 'Mois Hospitalier';

      // 1. Source canonique atomique : snapshot intégral (config, personnel, notes, congés, historique, archives, validation)
      const snapshotPayload = {
        id: stableSnapshotId(monthName),
        month_name: monthName,
        snapshot_data: envelope,
        version: fullSnapshot.version || 7,
        staff_count: fullSnapshot.staffBox?.length || 0,
        updated_at: now,
      };

      const snapErr = await upsertWithSchemaFallback(
        client,
        cfg.tableNameSnapshots,
        snapshotPayload,
        'id',
        ['id', 'snapshot_data']
      );
      if (snapErr) {
        throw new Error(formatSupabaseError(cfg.tableNameSnapshots, snapErr));
      }

      // 2. Table relationnelle hospital_config
      const configPayload = {
        id: 1,
        republic_header: fullSnapshot.config.republicHeader,
        ministry_header: fullSnapshot.config.ministryHeader,
        hospital_header: fullSnapshot.config.hospitalHeader,
        unit_title: fullSnapshot.config.unitTitle,
        guard_month_name: monthName,
        guard_month_offset_days: fullSnapshot.config.guardMonthOffsetDays || 0,
        is_modificatif: !!fullSnapshot.config.isModificatif,
        city_date_portrait: fullSnapshot.config.cityDatePortrait,
        city_date_landscape: fullSnapshot.config.cityDateLandscape,
        signatures_portrait: fullSnapshot.config.signaturesPortrait,
        signatures_landscape: fullSnapshot.config.signaturesLandscape,
        legend_items: fullSnapshot.config.legendItems,
        leave_types: fullSnapshot.config.leaveTypes || [],
        days_columns: fullSnapshot.config.daysColumns,
        modificatif_overrides: fullSnapshot.config.modificatifOverrides || {},
        table_notes: fullSnapshot.config.tableNotes || {},
        document_notes: fullSnapshot.config.documentNotes || [],
        column_widths: fullSnapshot.config.columnWidths || {},
        metadata: {
          ...fullSnapshot.config,
          __originSessionId: CLIENT_SESSION_ID,
          __revision: envelope.__revision,
          __globalLeavesCount: envelope.globalLeaves.length,
          __monthHistoryCount: envelope.monthHistory.length,
          __monthlyArchivesCount: envelope.monthlyArchives.length,
          __validationStatus: envelope.validationStatus,
        },
        updated_at: now,
      };

      const cfgErr = await upsertWithSchemaFallback(
        client,
        cfg.tableNameConfig,
        configPayload,
        'id',
        ['id']
      );
      if (cfgErr) {
        throw new Error(formatSupabaseError(cfg.tableNameConfig, cfgErr));
      }

      // 3. Table relationnelle staff_members (avec suppression des agents retirés)
      const staffRows = (fullSnapshot.staffBox || []).map((staff) => ({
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

      if (staffRows.length > 0) {
        const staffErr = await upsertWithSchemaFallback(
          client,
          cfg.tableNameStaff,
          staffRows,
          'id',
          ['id']
        );
        if (staffErr) {
          throw new Error(formatSupabaseError(cfg.tableNameStaff, staffErr));
        }

        // Supprime proprement les anciens agents qui ne sont plus dans le tableau
        const activeIds = new Set(staffRows.map((r) => Number(r.id)));
        const { data: existingStaffIds } = await client
          .from(cfg.tableNameStaff)
          .select('id');
        if (Array.isArray(existingStaffIds)) {
          const toDelete = existingStaffIds
            .map((row: { id: number }) => Number(row.id))
            .filter((id) => Number.isFinite(id) && !activeIds.has(id));
          if (toDelete.length > 0) {
            await client.from(cfg.tableNameStaff).delete().in('id', toDelete);
          }
        }
      }

      // 4. Table relationnelle staff_leaves (synchronisation best-effort si la table existe)
      try {
        const validStaffIds = new Set((fullSnapshot.staffBox || []).map((s) => Number(s.id)));
        const leaveRows = envelope.globalLeaves
          .filter(
            (l) =>
              l &&
              l.id &&
              validStaffIds.has(Number(l.staffId)) &&
              isIsoDate(l.startDate) &&
              isIsoDate(l.endDate)
          )
          .map((l) => ({
            id: l.id,
            staff_id: Number(l.staffId),
            staff_name: l.staffName || '',
            category: l.category || null,
            leave_code: l.leaveCode,
            leave_label: l.leaveLabel || l.leaveCode,
            start_date: l.startDate,
            end_date: l.endDate,
            duration_days: Math.max(1, Number(l.durationDays) || 1),
            is_merged_span: !!l.isMergedSpan,
            dates_text: l.datesText || '',
          }));

        if (leaveRows.length > 0) {
          await client.from(cfg.tableNameLeaves).upsert(leaveRows, { onConflict: 'id' });
        }

        const activeLeaveIds = new Set(leaveRows.map((r) => r.id));
        const { data: existingLeaves } = await client.from(cfg.tableNameLeaves).select('id');
        if (Array.isArray(existingLeaves)) {
          const removedLeaves = existingLeaves
            .map((row: { id: string }) => String(row.id))
            .filter((id) => !activeLeaveIds.has(id));
          if (removedLeaves.length > 0) {
            await client.from(cfg.tableNameLeaves).delete().in('id', removedLeaves);
          }
        }
      } catch {
        // La table staff_leaves est optionnelle si non créée ; l'enveloppe JSONB contient déjà 100% des congés.
      }

      hasHydratedFromSupabase = true;
      saveSupabaseConfig({ lastSyncedAt: now });
      updateSyncStatus({
        phase: 'synced',
        lastSyncedAt: now,
        lastError: null,
        lastEventLabel: reason || `Enregistré : « ${monthName} »`,
      });

      return {
        success: true,
        configured: true,
        message: `Enregistré sur Supabase : « ${monthName} » (${staffRows.length} agents, ${envelope.monthHistory.length} mois, ${envelope.globalLeaves.length} congés, ${envelope.monthlyArchives.length} archives).`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Échec de sauvegarde Supabase.';
      console.warn('[Supabase Direct Save Error]', err);
      updateSyncStatus({
        phase: 'error',
        lastError: msg,
        lastEventLabel: 'Échec de sauvegarde Supabase',
      });
      return {
        success: false,
        configured: true,
        message: msg,
      };
    } finally {
      activeSavesCount = Math.max(0, activeSavesCount - 1);
      if (activeSavesCount === 0 && pendingRemoteRefreshAfterSave) {
        pendingRemoteRefreshAfterSave = false;
        remoteRefreshHandler?.();
      }
    }
  };

  const current = saveQueue.then(run, run);
  saveQueue = current.then(() => undefined, () => undefined);
  return current;
}

export const syncActiveMonthToSupabase = pushFullStateToSupabase;

function isFullCloudEnvelope(value: unknown): value is FullCloudEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.__cloudEnvelope === 'eh_full_v1' &&
    typeof candidate.snapshot === 'object' &&
    candidate.snapshot !== null
  );
}

/**
 * Charge l'intégralité de l'état directement depuis Supabase (source unique).
 * Si Supabase est vide et `seedIfEmpty` est vrai, y initialise automatiquement les données de départ.
 */
export async function pullFullStateFromSupabase(options?: {
  seedIfEmpty?: boolean;
  silent?: boolean;
}): Promise<SupabasePullResult> {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) {
    updateSyncStatus({ phase: 'unconfigured', lastError: null });
    return {
      success: false,
      configured: false,
      message: "Supabase non configuré : renseignez l'URL et la clé publique dans l'onglet Supabase.",
    };
  }

  if (isSecretSupabaseKey(cfg.anonKey)) {
    const msg =
      'Clé secrète (sb_secret_...) interdite dans le navigateur : utilisez la clé publique anon ou sb_publishable_...';
    updateSyncStatus({ phase: 'error', lastError: msg });
    return { success: false, configured: false, message: msg };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      configured: false,
      message: 'Impossible d’initialiser le client Supabase.',
    };
  }

  if (!options?.silent) {
    updateSyncStatus({
      phase: 'loading',
      lastError: null,
      lastEventLabel: 'Chargement depuis Supabase…',
    });
  }

  try {
    // 1. Source prioritaire atomique : dernier snapshot intégral
    const { data: snapRows, error: snapErr } = await client
      .from(cfg.tableNameSnapshots)
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1);

    if (snapErr) {
      throw new Error(formatSupabaseError(cfg.tableNameSnapshots, snapErr));
    }

    if (Array.isArray(snapRows) && snapRows.length > 0 && snapRows[0]?.snapshot_data) {
      const rawData = snapRows[0].snapshot_data as unknown;
      const updatedAt = typeof snapRows[0].updated_at === 'string' ? snapRows[0].updated_at : new Date().toISOString();

      if (isFullCloudEnvelope(rawData)) {
        const ok = objectBoxStore.importFullCloudState({
          snapshot: rawData.snapshot,
          globalLeaves: rawData.globalLeaves,
          monthHistory: rawData.monthHistory,
          monthlyArchives: rawData.monthlyArchives,
          validationStatus: rawData.validationStatus,
        });
        if (!ok) {
          throw new Error('Le snapshot distant Supabase est invalide.');
        }
        hasHydratedFromSupabase = true;
        saveSupabaseConfig({ lastSyncedAt: updatedAt });
        updateSyncStatus({
          phase: 'synced',
          lastSyncedAt: updatedAt,
          lastError: null,
          lastEventLabel: `Synchronisé : « ${rawData.snapshot.config.guardMonthName || 'Planning'} »`,
        });

        const summary = {
          monthName: rawData.snapshot.config.guardMonthName || 'Mois Hospitalier',
          staffCount: rawData.snapshot.staffBox?.length || 0,
          historyCount: rawData.monthHistory?.length || 0,
          leavesCount: rawData.globalLeaves?.length || 0,
          archivesCount: rawData.monthlyArchives?.length || 0,
          validationStatus: rawData.validationStatus || null,
          updatedAt,
        };
        return {
          success: true,
          configured: true,
          summary,
          message: `Chargé depuis Supabase : « ${summary.monthName} » (${summary.staffCount} agents, ${summary.historyCount} mois, ${summary.leavesCount} congés, ${summary.archivesCount} archives).`,
        };
      }

      // Format legacy
      const legacy = rawData as ObjectBoxDatabaseSnapshot;
      if (legacy && legacy.config && Array.isArray(legacy.staffBox)) {
        const ok = objectBoxStore.importFullCloudState({
          snapshot: legacy,
          globalLeaves: legacy.config.staffLeaves || [],
        });
        if (!ok) {
          throw new Error('Le snapshot legacy Supabase est invalide.');
        }
        hasHydratedFromSupabase = true;
        saveSupabaseConfig({ lastSyncedAt: updatedAt });
        updateSyncStatus({
          phase: 'synced',
          lastSyncedAt: updatedAt,
          lastError: null,
          lastEventLabel: `Synchronisé : « ${legacy.config.guardMonthName || 'Planning'} »`,
        });

        const summary = {
          monthName: legacy.config.guardMonthName || 'Mois Hospitalier',
          staffCount: legacy.staffBox.length,
          historyCount: objectBoxStore.getMonthHistory().length,
          leavesCount: (legacy.config.staffLeaves || []).length,
          archivesCount: objectBoxStore.getMonthlyArchives().length,
          validationStatus: objectBoxStore.getValidationStatus(),
          updatedAt,
        };
        return {
          success: true,
          configured: true,
          summary,
          message: `Chargé depuis Supabase : « ${summary.monthName} » (${summary.staffCount} agents).`,
        };
      }
    }

    // 2. Fallback relationnel (hospital_config + staff_members + staff_leaves)
    const [configRes, staffRes] = await Promise.all([
      client.from(cfg.tableNameConfig).select('*').eq('id', 1).limit(1),
      client.from(cfg.tableNameStaff).select('*').order('id', { ascending: true }),
    ]);

    if (configRes.error) {
      throw new Error(formatSupabaseError(cfg.tableNameConfig, configRes.error));
    }
    if (staffRes.error) {
      throw new Error(formatSupabaseError(cfg.tableNameStaff, staffRes.error));
    }

    const configRows = configRes.data || [];
    const staffRows = staffRes.data || [];

    if (staffRows.length === 0) {
      // Base Supabase vide : si demandé, on y déploie automatiquement la configuration initiale
      if (options?.seedIfEmpty) {
        hasHydratedFromSupabase = true;
        const pushRes = await pushFullStateToSupabase(
          objectBoxStore.getSnapshot(),
          'Initialisation de la base Supabase'
        );
        if (pushRes.success) {
          const snap = objectBoxStore.getSnapshot();
          return {
            success: true,
            configured: true,
            seeded: true,
            summary: {
              monthName: snap.config.guardMonthName || 'Octobre 2026',
              staffCount: snap.staffBox.length,
              historyCount: objectBoxStore.getMonthHistory().length,
              leavesCount: objectBoxStore.getAllStaffLeaves().length,
              archivesCount: objectBoxStore.getMonthlyArchives().length,
              validationStatus: objectBoxStore.getValidationStatus(),
              updatedAt: new Date().toISOString(),
            },
            message: 'Base Supabase initialisée avec le planning de départ.',
          };
        }
        return {
          success: false,
          configured: true,
          message: pushRes.message,
        };
      }

      const emptyMsg = 'Aucune donnée trouvée sur Supabase.';
      updateSyncStatus({ phase: 'synced', lastError: null, lastEventLabel: emptyMsg });
      return {
        success: false,
        configured: true,
        message: emptyMsg,
      };
    }

    const currentSnap = objectBoxStore.getSnapshot();
    let nextConfig: HospitalDocumentConfig = JSON.parse(JSON.stringify(currentSnap.config));
    let validationStatus: string | null = null;

    if (configRows.length > 0) {
      const row = configRows[0] as Record<string, any>;
      const metadata = (row.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, any>;
      if (typeof metadata.__validationStatus === 'string') {
        validationStatus = metadata.__validationStatus;
      }
      nextConfig = {
        ...nextConfig,
        ...metadata,
        republicHeader: row.republic_header ?? nextConfig.republicHeader,
        ministryHeader: row.ministry_header ?? nextConfig.ministryHeader,
        hospitalHeader: row.hospital_header ?? nextConfig.hospitalHeader,
        unitTitle: row.unit_title ?? nextConfig.unitTitle,
        guardMonthName: row.guard_month_name ?? nextConfig.guardMonthName,
        guardMonthOffsetDays: row.guard_month_offset_days ?? nextConfig.guardMonthOffsetDays,
        isModificatif: typeof row.is_modificatif === 'boolean' ? row.is_modificatif : nextConfig.isModificatif,
        cityDatePortrait: row.city_date_portrait ?? nextConfig.cityDatePortrait,
        cityDateLandscape: row.city_date_landscape ?? nextConfig.cityDateLandscape,
        signaturesPortrait: row.signatures_portrait ?? nextConfig.signaturesPortrait,
        signaturesLandscape: row.signatures_landscape ?? nextConfig.signaturesLandscape,
        legendItems: row.legend_items ?? nextConfig.legendItems,
        leaveTypes: row.leave_types ?? nextConfig.leaveTypes,
        daysColumns: row.days_columns ?? nextConfig.daysColumns,
        modificatifOverrides: row.modificatif_overrides ?? nextConfig.modificatifOverrides,
        tableNotes: row.table_notes ?? nextConfig.tableNotes,
        documentNotes: row.document_notes ?? nextConfig.documentNotes,
        columnWidths: row.column_widths ?? nextConfig.columnWidths,
      };
    }

    const mappedStaff: StaffEntity[] = staffRows.map((row: any) => ({
      id: Number(row.id),
      fullName: row.full_name,
      category: row.category,
      rolePortrait: row.role_portrait,
      gradeLandscape: row.grade_landscape,
      obsPortrait: row.obs_portrait || '',
      horaireBlock: row.horaire_block || '08h-16h',
      teamGroup: row.team_group || '',
      portraitOrder: row.portrait_order ?? 0,
      landscapeOrder: row.landscape_order ?? 0,
      weeklySchedule: row.weekly_schedule || {},
      dailyActivity: row.daily_activity || {},
      maternityLeave: row.maternity_leave || undefined,
    }));

    // Chargement optionnel de staff_leaves
    let leavesFromTable: StaffLeaveRecord[] = nextConfig.staffLeaves || [];
    try {
      const leavesRes = await client.from(cfg.tableNameLeaves).select('*');
      if (!leavesRes.error && Array.isArray(leavesRes.data) && leavesRes.data.length > 0) {
        leavesFromTable = leavesRes.data.map((r: any) => ({
          id: String(r.id),
          staffId: Number(r.staff_id),
          staffName: r.staff_name || '',
          category: r.category || undefined,
          leaveCode: r.leave_code,
          leaveLabel: r.leave_label || r.leave_code,
          startDate: r.start_date,
          endDate: r.end_date,
          durationDays: Number(r.duration_days) || 1,
          isMergedSpan: !!r.is_merged_span,
          datesText: r.dates_text || '',
          createdAt: r.created_at || undefined,
        }));
      }
    } catch {
      // optionnel
    }

    const nowIso = new Date().toISOString();
    const rebuiltSnapshot: ObjectBoxDatabaseSnapshot = {
      version: currentSnap.version || 7,
      updatedAt: nowIso,
      config: nextConfig,
      staffBox: mappedStaff,
    };

    const ok = objectBoxStore.importFullCloudState({
      snapshot: rebuiltSnapshot,
      globalLeaves: leavesFromTable,
      validationStatus,
    });
    if (!ok) {
      throw new Error('Impossible de restaurer les tables distantes Supabase.');
    }

    hasHydratedFromSupabase = true;
    saveSupabaseConfig({ lastSyncedAt: nowIso });
    updateSyncStatus({
      phase: 'synced',
      lastSyncedAt: nowIso,
      lastError: null,
      lastEventLabel: `Synchronisé : « ${nextConfig.guardMonthName || 'Planning'} »`,
    });

    return {
      success: true,
      configured: true,
      summary: {
        monthName: nextConfig.guardMonthName || 'Mois Hospitalier',
        staffCount: mappedStaff.length,
        historyCount: objectBoxStore.getMonthHistory().length,
        leavesCount: leavesFromTable.length,
        archivesCount: objectBoxStore.getMonthlyArchives().length,
        validationStatus,
        updatedAt: nowIso,
      },
      message: `Chargé depuis Supabase : ${mappedStaff.length} agents et configuration restaurés.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Échec de lecture depuis Supabase.';
    console.warn('[Supabase Pull Error]', err);
    updateSyncStatus({
      phase: 'error',
      lastError: msg,
      lastEventLabel: 'Erreur de connexion Supabase',
    });
    return {
      success: false,
      configured: true,
      message: msg,
    };
  }
}

// =====================================================================
// Abonnement Supabase Realtime (WebSocket postgres_changes)
// =====================================================================
let activeRealtimeChannel: RealtimeChannel | null = null;
let realtimeReloadTimer: ReturnType<typeof setTimeout> | null = null;
let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
let lastKnownRemoteUpdatedAt: string | null = null;
let realtimeCallbacksRef: {
  onRemoteUpdate?: (result: SupabasePullResult) => void;
} = {};

export function stopSupabaseRealtime(): void {
  if (realtimeReloadTimer) {
    clearTimeout(realtimeReloadTimer);
    realtimeReloadTimer = null;
  }
  if (fallbackPollTimer) {
    clearInterval(fallbackPollTimer);
    fallbackPollTimer = null;
  }
  const client = cachedClient;
  if (activeRealtimeChannel && client) {
    try {
      void client.removeChannel(activeRealtimeChannel);
    } catch {
      // ignore
    }
  }
  activeRealtimeChannel = null;
  remoteRefreshHandler = null;
  updateSyncStatus({ realtimeConnected: false });
}

export function startSupabaseRealtime(callbacks?: {
  onRemoteUpdate?: (result: SupabasePullResult) => void;
}): void {
  realtimeCallbacksRef = callbacks || {};
  stopSupabaseRealtime();

  const cfg = getSupabaseConfig();
  const client = getSupabaseClient();
  if (!client || !cfg.url || !cfg.anonKey || isSecretSupabaseKey(cfg.anonKey)) {
    updateSyncStatus({ phase: 'unconfigured', realtimeConnected: false });
    return;
  }

  lastKnownRemoteUpdatedAt = syncStatus.lastSyncedAt;

  const triggerRemoteReload = (notifyOnlyIfChanged = false) => {
    if (activeSavesCount > 0 || saveDebounceTimer !== null) {
      pendingRemoteRefreshAfterSave = true;
      return;
    }
    if (realtimeReloadTimer) clearTimeout(realtimeReloadTimer);
    realtimeReloadTimer = setTimeout(async () => {
      realtimeReloadTimer = null;
      if (activeSavesCount > 0 || saveDebounceTimer !== null) {
        pendingRemoteRefreshAfterSave = true;
        return;
      }
      const res = await pullFullStateFromSupabase({ silent: true });
      if (res.success) {
        const remoteTs = res.summary?.updatedAt || null;
        if (!notifyOnlyIfChanged || (remoteTs && remoteTs !== lastKnownRemoteUpdatedAt)) {
          lastKnownRemoteUpdatedAt = remoteTs;
          realtimeCallbacksRef.onRemoteUpdate?.(res);
        }
      }
    }, 250);
  };

  remoteRefreshHandler = () => triggerRemoteReload(true);

  const isSelfPayload = (payload: any): boolean => {
    const newRow = payload?.new;
    if (!newRow || typeof newRow !== 'object') return false;
    const snapOrigin = newRow?.snapshot_data?.__originSessionId;
    if (snapOrigin && snapOrigin === CLIENT_SESSION_ID) return true;
    const metaOrigin = newRow?.metadata?.__originSessionId;
    if (metaOrigin && metaOrigin === CLIENT_SESSION_ID) return true;
    return false;
  };

  // Fallback discret si le WebSocket Realtime est bloqué dans un aperçu/pare-feu
  const startFallbackPoll = () => {
    if (fallbackPollTimer) return;
    fallbackPollTimer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (syncStatus.realtimeConnected) {
        if (fallbackPollTimer) {
          clearInterval(fallbackPollTimer);
          fallbackPollTimer = null;
        }
        return;
      }
      if (activeSavesCount > 0 || saveDebounceTimer !== null) return;
      try {
        const { data } = await client
          .from(cfg.tableNameSnapshots)
          .select('updated_at')
          .order('updated_at', { ascending: false })
          .limit(1);
        const remoteTs = Array.isArray(data) && data[0]?.updated_at ? String(data[0].updated_at) : null;
        if (remoteTs && lastKnownRemoteUpdatedAt && remoteTs !== lastKnownRemoteUpdatedAt) {
          triggerRemoteReload(true);
        } else if (remoteTs && !lastKnownRemoteUpdatedAt) {
          lastKnownRemoteUpdatedAt = remoteTs;
        }
      } catch {
        // silent fallback check
      }
    }, 8000);
  };

  try {
    const channel = client
      .channel('eh-hospital-planning-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: cfg.tableNameSnapshots },
        (payload) => {
          if (isSelfPayload(payload)) return;
          triggerRemoteReload(false);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: cfg.tableNameConfig },
        (payload) => {
          if (isSelfPayload(payload)) return;
          triggerRemoteReload(false);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: cfg.tableNameStaff },
        () => {
          if (activeSavesCount > 0 || saveDebounceTimer !== null) return;
          triggerRemoteReload(false);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: cfg.tableNameLeaves },
        () => {
          if (activeSavesCount > 0 || saveDebounceTimer !== null) return;
          triggerRemoteReload(false);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (fallbackPollTimer) {
            clearInterval(fallbackPollTimer);
            fallbackPollTimer = null;
          }
          updateSyncStatus({
            realtimeConnected: true,
            lastEventLabel: 'Realtime Supabase actif',
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          updateSyncStatus({
            realtimeConnected: false,
          });
          startFallbackPoll();
        }
      });

    activeRealtimeChannel = channel;
    // Lance un check discret si le WS met plus de 6s à se connecter
    setTimeout(() => {
      if (!syncStatus.realtimeConnected) {
        startFallbackPoll();
      }
    }, 6000);
  } catch {
    updateSyncStatus({ realtimeConnected: false });
    startFallbackPoll();
  }
}

export function restartSupabaseRealtime(callbacks?: {
  onRemoteUpdate?: (result: SupabasePullResult) => void;
}): void {
  const nextCallbacks = callbacks || realtimeCallbacksRef;
  startSupabaseRealtime(nextCallbacks);
}

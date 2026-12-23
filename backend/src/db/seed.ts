import {
  AppOperationalState,
  DispatchDocuments,
  TransactionDocument,
} from '../models/Inventory';
import { ClientRecord, resolveClientColorStyle } from '../models/Client';
import {
  DEFAULT_STORAGE_CONFIG,
  FloatingStorageRecord,
  createDefaultFloatingStorage,
} from '../models/StorageConfig';

const toUpperName = (n: unknown): string =>
  String(n || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

function sanitizeDocument(raw: any): TransactionDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  const dataUrl = String(raw.dataUrl || '').trim();
  if (!name || !dataUrl) return null;
  return {
    name,
    mimeType: String(raw.mimeType || 'application/octet-stream').trim(),
    size: Math.max(0, Number(raw.size) || 0),
    dataUrl,
    uploadedAt: String(raw.uploadedAt || new Date().toISOString()),
  };
}

function sanitizeDispatchDocuments(raw: any): DispatchDocuments | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const bunkerRequest = sanitizeDocument(raw.bunkerRequest);
  const bunkerPermit = sanitizeDocument(raw.bunkerPermit);
  const bdn = sanitizeDocument(raw.bdn);
  if (!bunkerRequest && !bunkerPermit && !bdn) return undefined;
  return {
    bunkerRequest,
    bunkerPermit,
    bdn,
  };
}

/**
 * Clean Initial Operational State
 * Starts with a single default Floating Storage and clean empty arrays (no hardcoded clients).
 */
export function createCleanInitialState(): AppOperationalState {
  const defaultStorage = createDefaultFloatingStorage(DEFAULT_STORAGE_CONFIG);
  return {
    storageConfig: { ...DEFAULT_STORAGE_CONFIG },
    storages: [defaultStorage],
    clients: [],
    bunkerings: [],
    soundings: [],
    topups: [],
    forecastDispatches: [],
    forecastTopups: [],
    shoreTankDailyRobs: {},
  };
}

export function sanitizeOperationalState(
  raw: Partial<AppOperationalState> | null | undefined
): AppOperationalState {
  const base = createCleanInitialState();
  if (!raw || typeof raw !== 'object') return base;

  const nowIso = new Date().toISOString();

  const baseConfig = {
    ...base.storageConfig,
    ...(raw.storageConfig || {}),
  };

  if (
    !baseConfig.vesselName ||
    baseConfig.vesselName === 'MT TANGGUH ENERGY I'
  ) {
    baseConfig.vesselName = 'SPOB TRANS BILGIT';
  }

  // Sanitize dynamic multi-floating storages array
  let storages: FloatingStorageRecord[] = [];
  if (Array.isArray(raw.storages) && raw.storages.length > 0) {
    const seenIds = new Set<string>();
    raw.storages.forEach((s, idx) => {
      if (!s || typeof s !== 'object') return;
      const id = String(s.id || `storage_${idx + 1}`).trim();
      if (!id || seenIds.has(id)) return;
      seenIds.add(id);

      const clientInitialRobs: Record<string, number> = {};
      if (s.clientInitialRobs && typeof s.clientInitialRobs === 'object') {
        Object.entries(s.clientInitialRobs).forEach(([k, v]) => {
          const upper = toUpperName(k);
          const num = Math.max(0, Number(v) || 0);
          if (upper && num > 0) {
            clientInitialRobs[upper] = (clientInitialRobs[upper] || 0) + num;
          }
        });
      }

      const rawName = String(s.name || '').trim();
      storages.push({
        id,
        name:
          rawName && rawName !== 'MT TANGGUH ENERGY I'
            ? rawName
            : idx === 0
            ? baseConfig.vesselName
            : `STORAGE ${idx + 1}`,
        totalCapacity: Math.max(0, Number(s.totalCapacity) || 0),
        deadstock: Math.max(0, Number(s.deadstock) || 0),
        initialOpeningRob: Math.max(0, Number(s.initialOpeningRob) || 0),
        clientInitialRobs,
        cargoType: String(s.cargoType || '').trim(),
        location: String(s.location || '').trim(),
        createdAt: String(s.createdAt || nowIso),
        updatedAt: String(s.updatedAt || nowIso),
      });
    });
  }

  if (storages.length === 0) {
    storages = [createDefaultFloatingStorage(baseConfig)];
  }

  // Keep legacy storageConfig aligned with storages[0] while preserving shore tank settings
  const primaryStorage = storages[0];
  const primaryStorageId = primaryStorage.id;
  const validStorageIds = new Set(storages.map((s) => s.id));
  const resolveStorageId = (candidate?: string): string => {
    const clean = String(candidate || '').trim();
    return clean && validStorageIds.has(clean) ? clean : primaryStorageId;
  };

  const storageConfig = {
    ...baseConfig,
    vesselName: primaryStorage.name,
    totalCapacity: primaryStorage.totalCapacity,
    deadstock: primaryStorage.deadstock,
    initialOpeningRob: primaryStorage.initialOpeningRob,
  };

  // Client names are always stored in UPPERCASE for system-wide consistency
  const clients: ClientRecord[] = [];
  (Array.isArray(raw.clients) ? raw.clients : []).forEach((c) => {
    if (!c) return;
    const upper = toUpperName(c.name);
    if (!upper || clients.some((x) => x.name === upper)) return;
    clients.push({ ...c, name: upper });
  });

  const bunkerings = (Array.isArray(raw.bunkerings) ? raw.bunkerings : []).map(
    (b) => ({
      ...b,
      storageId: resolveStorageId(b?.storageId),
      contractor: toUpperName(b?.contractor),
      cargoType: String(b?.cargoType || '').trim(),
      documents: sanitizeDispatchDocuments(b?.documents),
    })
  );

  const soundings = (Array.isArray(raw.soundings) ? raw.soundings : []).map(
    (s) => ({
      ...s,
      storageId: resolveStorageId(s?.storageId),
    })
  );

  const topups = (Array.isArray(raw.topups) ? raw.topups : []).map((t) => ({
    ...t,
    storageId: resolveStorageId(t?.storageId),
    client: toUpperName(t?.client),
    cargoType: String(t?.cargoType || '').trim(),
  }));

  const forecastDispatches = (
    Array.isArray(raw.forecastDispatches) ? raw.forecastDispatches : []
  ).map((fd) => ({
    ...fd,
    storageId: resolveStorageId(fd?.storageId),
    client: toUpperName(fd?.client),
    cargoType: String(fd?.cargoType || '').trim(),
  }));

  const forecastTopups = (
    Array.isArray(raw.forecastTopups) ? raw.forecastTopups : []
  ).map((ft) => ({
    ...ft,
    storageId: resolveStorageId(ft?.storageId),
    client: toUpperName(ft?.client),
    cargoType: String(ft?.cargoType || '').trim(),
  }));

  const shoreTankDailyRobs =
    raw.shoreTankDailyRobs && typeof raw.shoreTankDailyRobs === 'object'
      ? raw.shoreTankDailyRobs
      : {};

  // Ensure any client referenced in transactions, forecasts, or opening ROBs is registered in clients
  const referencedNames = new Set<string>();
  const addRef = (n?: string) => {
    const clean = toUpperName(n);
    if (clean && clean !== 'UNASSIGNED') referencedNames.add(clean);
  };
  bunkerings.forEach((b) => addRef(b.contractor));
  topups.forEach((t) => addRef(t.client));
  forecastDispatches.forEach((fd) => addRef(fd.client));
  forecastTopups.forEach((ft) => addRef(ft.client));
  storages.forEach((s) => {
    Object.keys(s.clientInitialRobs || {}).forEach((k) => addRef(k));
  });

  referencedNames.forEach((refName) => {
    const exists = clients.some(
      (c) => (c?.name || '').toLowerCase() === refName.toLowerCase()
    );
    if (!exists) {
      const style = resolveClientColorStyle(clients.length);
      clients.push({
        id: `cli_auto_${clients.length + 1}_${refName
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')}`,
        name: refName,
        color: style.color,
        badgeClass: style.badgeClass,
        dotClass: style.dotClass,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });

  return {
    storageConfig,
    storages,
    clients,
    bunkerings,
    soundings,
    topups,
    forecastDispatches,
    forecastTopups,
    shoreTankDailyRobs,
  };
}

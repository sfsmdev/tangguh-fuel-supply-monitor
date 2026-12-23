import { AppOperationalState, SoundingRecord } from '../models/Inventory';
import {
  FloatingStorageRecord,
  createDefaultFloatingStorage,
} from '../models/StorageConfig';

export interface ClientStockBreakdown {
  clientName: string;
  openingRob: number;
  totalTopup: number;
  totalDispatched: number;
  remainingRob: number;
}

export interface StorageSummaryItem {
  id: string;
  name: string;
  location: string;
  cargoType: string;
  totalCapacity: number;
  deadstock: number;
  initialRob: number;
  totalTopup: number;
  totalDispatched: number;
  bookRob: number;
  usableRob: number;
  fillPct: number;
  clientStocks: Record<string, ClientStockBreakdown>;
}

export interface InventorySummary {
  totalCapacity: number;
  deadstock: number;
  initialRob: number;
  totalTopup: number;
  completedTopupCount: number;
  totalDispatched: number;
  todayDispatched: number;
  bookRob: number;
  usableRob: number;
  latestSounding: number | null;
  variance: number | null;
  clientTotals: Record<string, number>;
  clientStocks: Record<string, ClientStockBreakdown>;
  storageSummaries: StorageSummaryItem[];
  latestSoundingObj: SoundingRecord | null;
}

const toUpperClient = (name: unknown): string =>
  String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

/**
 * Resolve all active floating storages from state (falls back to legacy storageConfig).
 */
export function resolveStorages(
  state: AppOperationalState
): FloatingStorageRecord[] {
  if (Array.isArray(state.storages) && state.storages.length > 0) {
    return state.storages;
  }
  return [createDefaultFloatingStorage(state.storageConfig)];
}

/**
 * Returns a normalized storageId matching an existing storage, defaulting to storages[0].id.
 */
export function resolveRecordStorageId(
  storages: FloatingStorageRecord[],
  candidateId?: string
): string {
  const clean = String(candidateId || '').trim();
  if (clean && storages.some((s) => s.id === clean)) return clean;
  return storages[0].id;
}

/**
 * Returns current Date adjusted to WIT (Eastern Indonesia Time, UTC+9)
 */
export function getNowWIT(): Date {
  const now = new Date();
  const utcTime = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcTime + 3600000 * 9);
}

export function formatTimeWIT(d: Date): string {
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s} WIT`;
}

export function formatDateWIT(d: Date): string {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const day = String(d.getDate()).padStart(2, '0');
  const mon = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${mon} ${year}`;
}

export function getWITIsoDate(): string {
  const d = getNowWIT();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function getWITIsoTime(): string {
  const d = getNowWIT();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getWITIsoDateTime(): string {
  return `${getWITIsoDate()}T${getWITIsoTime()}`;
}

export function formatNumber(num: number | null | undefined): string {
  if (num === null || num === undefined || isNaN(Number(num))) return '0';
  return Math.round(Number(num)).toLocaleString('en-US');
}

export function calculateFlowRate(
  volume: number,
  startTime: string,
  endTime: string
): number {
  if (!volume || !startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 0;

  let durationMinutes = eh * 60 + em - (sh * 60 + sm);
  if (durationMinutes <= 0) {
    durationMinutes += 24 * 60;
  }

  const durationHours = durationMinutes / 60;
  return durationHours > 0 ? Math.round(volume / durationHours) : 0;
}

/**
 * Safely converts Excel serial dates (e.g. 46334) or date strings (DD/MM/YYYY, YYYY-MM-DD)
 * into ISO YYYY-MM-DD format so PostgreSQL DATE columns and timeline sorting never fail.
 */
export function normalizeExcelDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') {
    return getWITIsoDate();
  }

  if (typeof raw === 'number' && !isNaN(raw) && raw > 20000 && raw < 90000) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  const str = String(raw).trim();
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    if (serial > 20000 && serial < 90000) {
      const utcDays = Math.floor(serial - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
        2,
        '0'
      )}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
  }

  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }

  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  return getWITIsoDate();
}

/**
 * Safely converts Excel fractional day times (e.g. 0.333333 -> "08:00") or time strings
 * into HH:mm format.
 */
export function normalizeExcelTime(
  raw: unknown,
  fallback: string = '08:00'
): string {
  if (raw === null || raw === undefined || raw === '') return fallback;

  if (typeof raw === 'number' && !isNaN(raw) && raw >= 0 && raw < 1) {
    const totalMinutes = Math.round(raw * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  const str = String(raw).trim();
  const numVal = Number(str);
  if (!isNaN(numVal) && str !== '' && numVal >= 0 && numVal < 1) {
    const totalMinutes = Math.round(numVal * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  const match = str.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    const h = Math.min(23, Math.max(0, Number(match[1])));
    const m = Math.min(59, Math.max(0, Number(match[2])));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  return fallback;
}

/**
 * Compute per-client stock breakdown across a given set of storages, topups, and dispatches.
 */
function buildClientStocksMap(
  registeredClientNames: string[],
  targetStorages: FloatingStorageRecord[],
  completedTopups: AppOperationalState['topups'],
  dispatches: AppOperationalState['bunkerings']
): Record<string, ClientStockBreakdown> {
  const clientStocks: Record<string, ClientStockBreakdown> = {};

  const ensureClient = (rawName: string): ClientStockBreakdown | null => {
    const name = toUpperClient(rawName);
    if (!name || name === 'UNASSIGNED') return null;
    if (!clientStocks[name]) {
      clientStocks[name] = {
        clientName: name,
        openingRob: 0,
        totalTopup: 0,
        totalDispatched: 0,
        remainingRob: 0,
      };
    }
    return clientStocks[name];
  };

  registeredClientNames.forEach((n) => ensureClient(n));

  targetStorages.forEach((s) => {
    if (s.clientInitialRobs && typeof s.clientInitialRobs === 'object') {
      Object.entries(s.clientInitialRobs).forEach(([k, v]) => {
        const entry = ensureClient(k);
        if (entry) {
          entry.openingRob += Math.max(0, Number(v) || 0);
        }
      });
    }
  });

  completedTopups.forEach((t) => {
    const entry = ensureClient(t.client || '');
    if (entry) {
      entry.totalTopup += Math.max(0, Number(t.volume) || 0);
    }
  });

  dispatches.forEach((b) => {
    const entry = ensureClient(b.contractor || '');
    if (entry) {
      entry.totalDispatched += Math.max(0, Number(b.volume) || 0);
    }
  });

  Object.values(clientStocks).forEach((cs) => {
    cs.remainingRob = cs.openingRob + cs.totalTopup - cs.totalDispatched;
  });

  return clientStocks;
}

/**
 * Returns remaining available ROB (Liters) for a specific client on a specific storage.
 * Optionally excludes an existing dispatch record ID (for edit validation).
 */
export function getClientAvailableStock(
  state: AppOperationalState,
  storageId: string,
  clientName: string,
  excludeDispatchId?: string
): number {
  const cleanClient = toUpperClient(clientName);
  if (!cleanClient) return 0;

  const allStorages = resolveStorages(state);
  const targetStorageId = resolveRecordStorageId(allStorages, storageId);
  const storage = allStorages.find((s) => s.id === targetStorageId);
  if (!storage) return 0;

  let opening = 0;
  if (storage.clientInitialRobs) {
    Object.entries(storage.clientInitialRobs).forEach(([k, v]) => {
      if (toUpperClient(k) === cleanClient) {
        opening += Math.max(0, Number(v) || 0);
      }
    });
  }

  const completedTopup = state.topups
    .filter(
      (t) =>
        t.status === 'Completed' &&
        resolveRecordStorageId(allStorages, t.storageId) === targetStorageId &&
        toUpperClient(t.client) === cleanClient
    )
    .reduce((acc, item) => acc + Math.max(0, Number(item.volume) || 0), 0);

  const dispatched = state.bunkerings
    .filter(
      (b) =>
        b.id !== excludeDispatchId &&
        resolveRecordStorageId(allStorages, b.storageId) === targetStorageId &&
        toUpperClient(b.contractor) === cleanClient
    )
    .reduce((acc, item) => acc + Math.max(0, Number(item.volume) || 0), 0);

  return opening + completedTopup - dispatched;
}

/**
 * Computes the theoretical Book ROB as of a specific historical date (and optional time),
 * optionally scoped to a single Floating Storage (`storageId !== 'ALL'`).
 */
export function calculateBookRobAtDate(
  state: AppOperationalState,
  targetDate: string,
  targetTime?: string,
  storageId: string = 'ALL'
): number {
  const allStorages = resolveStorages(state);
  const isAll = !storageId || storageId === 'ALL';
  const targetStorages = isAll
    ? allStorages
    : allStorages.filter((s) => s.id === storageId);

  const initialRob = targetStorages.reduce(
    (acc, s) => acc + (Number(s.initialOpeningRob) || 0),
    0
  );
  const cleanDate = (targetDate || '').slice(0, 10);
  if (!cleanDate) {
    return calculateSummary(state, storageId).bookRob;
  }

  const cleanTime =
    targetTime && /^\d{2}:\d{2}/.test(targetTime)
      ? targetTime.slice(0, 5)
      : '23:59';

  const completedTopupsUpToDate = state.topups.filter((t) => {
    if (t.status !== 'Completed') return false;
    if (!isAll && resolveRecordStorageId(allStorages, t.storageId) !== storageId) {
      return false;
    }
    const refDt = (t.ata || t.eta || t.etd || '').trim();
    if (!refDt) return true;
    const topupDate = refDt.slice(0, 10);
    if (topupDate < cleanDate) return true;
    if (topupDate > cleanDate) return false;
    const topupTime = refDt.includes('T') ? refDt.slice(11, 16) : '00:00';
    return topupTime <= cleanTime;
  });

  const totalTopupAtDate = completedTopupsUpToDate.reduce(
    (acc, item) => acc + (Number(item.volume) || 0),
    0
  );

  const dispatchesUpToDate = state.bunkerings.filter((b) => {
    if (!isAll && resolveRecordStorageId(allStorages, b.storageId) !== storageId) {
      return false;
    }
    const bDate = (b.date || '').slice(0, 10);
    if (!bDate) return true;
    if (bDate < cleanDate) return true;
    if (bDate > cleanDate) return false;
    const bEndTime = (b.endTime || b.startTime || '00:00').slice(0, 5);
    return bEndTime <= cleanTime;
  });

  const totalDispatchedAtDate = dispatchesUpToDate.reduce(
    (acc, item) => acc + (Number(item.volume) || 0),
    0
  );

  return initialRob + totalTopupAtDate - totalDispatchedAtDate;
}

export function calculateSummary(
  state: AppOperationalState,
  storageId: string = 'ALL'
): InventorySummary {
  const allStorages = resolveStorages(state);
  const clientNames = state.clients.map((c) => toUpperClient(c.name));

  // Build per-storage summaries for all floating storages
  const storageSummaries: StorageSummaryItem[] = allStorages.map((s) => {
    const sTopups = state.topups.filter(
      (t) =>
        t.status === 'Completed' &&
        resolveRecordStorageId(allStorages, t.storageId) === s.id
    );
    const sBunkerings = state.bunkerings.filter(
      (b) => resolveRecordStorageId(allStorages, b.storageId) === s.id
    );
    const sTopupTotal = sTopups.reduce(
      (acc, item) => acc + (Number(item.volume) || 0),
      0
    );
    const sDispTotal = sBunkerings.reduce(
      (acc, item) => acc + (Number(item.volume) || 0),
      0
    );
    const sInitial = Number(s.initialOpeningRob) || 0;
    const sCap = Number(s.totalCapacity) || 0;
    const sDead = Number(s.deadstock) || 0;
    const sBook = sInitial + sTopupTotal - sDispTotal;
    const sUsable = Math.max(0, sBook - sDead);
    const sFillPct =
      sCap > 0 ? Math.min(100, Math.max(0, (Math.max(0, sBook) / sCap) * 100)) : 0;

    return {
      id: s.id,
      name: s.name,
      location: s.location || '',
      cargoType: s.cargoType || '',
      totalCapacity: sCap,
      deadstock: sDead,
      initialRob: sInitial,
      totalTopup: sTopupTotal,
      totalDispatched: sDispTotal,
      bookRob: sBook,
      usableRob: sUsable,
      fillPct: sFillPct,
      clientStocks: buildClientStocksMap(
        clientNames,
        [s],
        sTopups,
        sBunkerings
      ),
    };
  });

  // Scope target data by storageId
  const isAll = !storageId || storageId === 'ALL' || !allStorages.some((s) => s.id === storageId);
  const targetStorages = isAll
    ? allStorages
    : allStorages.filter((s) => s.id === storageId);

  const totalCapacity = targetStorages.reduce(
    (acc, s) => acc + (Number(s.totalCapacity) || 0),
    0
  );
  const deadstock = targetStorages.reduce(
    (acc, s) => acc + (Number(s.deadstock) || 0),
    0
  );
  const initialRob = targetStorages.reduce(
    (acc, s) => acc + (Number(s.initialOpeningRob) || 0),
    0
  );

  const completedTopups = state.topups.filter(
    (t) =>
      t.status === 'Completed' &&
      (isAll || resolveRecordStorageId(allStorages, t.storageId) === storageId)
  );
  const totalTopup = completedTopups.reduce(
    (acc, item) => acc + (Number(item.volume) || 0),
    0
  );

  const scopedBunkerings = state.bunkerings.filter(
    (b) =>
      isAll || resolveRecordStorageId(allStorages, b.storageId) === storageId
  );
  const totalDispatched = scopedBunkerings.reduce(
    (acc, item) => acc + (Number(item.volume) || 0),
    0
  );

  const todayIso = getWITIsoDate();
  const todayDispatched = scopedBunkerings
    .filter((item) => item.date === todayIso)
    .reduce((acc, item) => acc + (Number(item.volume) || 0), 0);

  const bookRob = initialRob + totalTopup - totalDispatched;
  const usableRob = Math.max(0, bookRob - deadstock);

  const scopedSoundings = state.soundings.filter(
    (s) =>
      isAll || resolveRecordStorageId(allStorages, s.storageId) === storageId
  );
  const sortedSoundings = [...scopedSoundings].sort(
    (a, b) =>
      new Date(`${b.date}T${b.time || '00:00'}`).getTime() -
      new Date(`${a.date}T${a.time || '00:00'}`).getTime()
  );

  let latestSounding: number | null = null;
  let latestSoundingObj: SoundingRecord | null = sortedSoundings[0] || null;
  if (isAll && allStorages.length > 1) {
    // When viewing ALL storages, sum latest sounding per storage that has one
    let sum = 0;
    let count = 0;
    allStorages.forEach((st) => {
      const stSounds = scopedSoundings
        .filter((s) => resolveRecordStorageId(allStorages, s.storageId) === st.id)
        .sort(
          (a, b) =>
            new Date(`${b.date}T${b.time || '00:00'}`).getTime() -
            new Date(`${a.date}T${a.time || '00:00'}`).getTime()
        );
      if (stSounds.length > 0) {
        sum += Number(stSounds[0].liters) || 0;
        count += 1;
      }
    });
    latestSounding = count > 0 ? sum : null;
  } else {
    latestSounding =
      sortedSoundings.length > 0 ? Number(sortedSoundings[0].liters) : null;
  }

  const variance = latestSounding !== null ? latestSounding - bookRob : null;

  const clientStocks = buildClientStocksMap(
    clientNames,
    targetStorages,
    completedTopups,
    scopedBunkerings
  );

  // Backwards-compatible cumulative dispatched totals per client
  const clientTotals: Record<string, number> = {};
  state.clients.forEach((c) => {
    clientTotals[c.name] = 0;
  });
  scopedBunkerings.forEach((b) => {
    const clientName = toUpperClient(b.contractor);
    if (!clientName) return;
    if (clientTotals.hasOwnProperty(clientName)) {
      clientTotals[clientName] += Number(b.volume) || 0;
    } else {
      const matchedClient = state.clients.find(
        (c) => c.name.toLowerCase() === clientName.toLowerCase()
      );
      if (matchedClient) {
        clientTotals[matchedClient.name] += Number(b.volume) || 0;
      } else {
        clientTotals[clientName] =
          (clientTotals[clientName] || 0) + (Number(b.volume) || 0);
      }
    }
  });

  return {
    totalCapacity,
    deadstock,
    initialRob,
    totalTopup,
    completedTopupCount: completedTopups.length,
    totalDispatched,
    todayDispatched,
    bookRob,
    usableRob,
    latestSounding,
    variance,
    clientTotals,
    clientStocks,
    storageSummaries,
    latestSoundingObj,
  };
}

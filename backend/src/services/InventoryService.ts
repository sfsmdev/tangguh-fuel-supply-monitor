import {
  AppOperationalState,
  BunkeringRecord,
  ForecastDispatch,
  ForecastTopup,
  SoundingRecord,
  TopupRecord,
} from '../models/Inventory';
import {
  FloatingStorageRecord,
  StorageConfig,
  createDefaultFloatingStorage,
} from '../models/StorageConfig';
import {
  calculateFlowRate,
  formatNumber,
  getClientAvailableStock,
  getWITIsoDateTime,
  resolveRecordStorageId,
  resolveStorages,
} from './CalculationEngine';

const toUpperName = (n: unknown): string =>
  String(n || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

export class InventoryService {
  // ---------------------------------------------------------------------------
  // FLOATING STORAGE MANAGEMENT (Dynamic & Unlimited)
  // ---------------------------------------------------------------------------
  static saveStorage(
    state: AppOperationalState,
    payload: Omit<FloatingStorageRecord, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ): { state: AppOperationalState; storage: FloatingStorageRecord } {
    const cleanName = String(payload.name || '').trim();
    if (!cleanName) {
      throw new Error('Nama Storage / Kapal wajib diisi.');
    }
    const totalCapacity = Math.max(0, Number(payload.totalCapacity) || 0);
    if (totalCapacity <= 0) {
      throw new Error('Kapasitas Maksimal harus lebih besar dari 0 L.');
    }
    const deadstock = Math.max(0, Number(payload.deadstock) || 0);

    const clientInitialRobs: Record<string, number> = {};
    let clientSum = 0;
    if (payload.clientInitialRobs && typeof payload.clientInitialRobs === 'object') {
      Object.entries(payload.clientInitialRobs).forEach(([k, v]) => {
        const upper = toUpperName(k);
        const val = Math.max(0, Number(v) || 0);
        if (upper && val > 0) {
          clientInitialRobs[upper] = val;
          clientSum += val;
        }
      });
    }

    const rawOpening = Math.max(0, Number(payload.initialOpeningRob) || 0);
    const initialOpeningRob = Math.max(rawOpening, clientSum);
    const cargoType = String(payload.cargoType || '').trim();
    const location = String(payload.location || '').trim();

    const currentStorages = resolveStorages(state);
    const nowIso = new Date().toISOString();

    let savedStorage: FloatingStorageRecord;
    let nextStorages: FloatingStorageRecord[];

    if (payload.id) {
      const idx = currentStorages.findIndex((s) => s.id === payload.id);
      if (idx === -1) {
        throw new Error('Floating storage tidak ditemukan.');
      }
      const existing = currentStorages[idx];
      savedStorage = {
        ...existing,
        name: cleanName,
        totalCapacity,
        deadstock,
        initialOpeningRob,
        clientInitialRobs,
        cargoType,
        location,
        updatedAt: nowIso,
      };
      nextStorages = currentStorages.map((s) =>
        s.id === payload.id ? savedStorage : s
      );
    } else {
      savedStorage = {
        id: `stg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: cleanName,
        totalCapacity,
        deadstock,
        initialOpeningRob,
        clientInitialRobs,
        cargoType,
        location,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextStorages = [...currentStorages, savedStorage];
    }

    const primary = nextStorages[0];
    return {
      state: {
        ...state,
        storages: nextStorages,
        storageConfig: {
          ...state.storageConfig,
          vesselName: primary.name,
          totalCapacity: primary.totalCapacity,
          deadstock: primary.deadstock,
          initialOpeningRob: primary.initialOpeningRob,
        },
      },
      storage: savedStorage,
    };
  }

  static deleteStorage(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    const currentStorages = resolveStorages(state);
    if (currentStorages.length <= 1) {
      throw new Error(
        'Tidak dapat menghapus satu-satunya Floating Storage yang aktif.'
      );
    }
    const target = currentStorages.find((s) => s.id === id);
    if (!target) {
      throw new Error('Floating storage tidak ditemukan.');
    }

    const hasDispatch = state.bunkerings.some(
      (b) => resolveRecordStorageId(currentStorages, b.storageId) === id
    );
    const hasTopup = state.topups.some(
      (t) => resolveRecordStorageId(currentStorages, t.storageId) === id
    );
    const hasSounding = state.soundings.some(
      (s) => resolveRecordStorageId(currentStorages, s.storageId) === id
    );
    const hasForecast =
      state.forecastDispatches.some(
        (fd) => resolveRecordStorageId(currentStorages, fd.storageId) === id
      ) ||
      state.forecastTopups.some(
        (ft) => resolveRecordStorageId(currentStorages, ft.storageId) === id
      );

    if (hasDispatch || hasTopup || hasSounding || hasForecast) {
      throw new Error(
        `Storage "${target.name}" masih digunakan oleh transaksi/forecast aktif. Hapus atau pindahkan transaksi terkait terlebih dahulu.`
      );
    }

    const nextStorages = currentStorages.filter((s) => s.id !== id);
    const primary = nextStorages[0];
    return {
      ...state,
      storages: nextStorages,
      storageConfig: {
        ...state.storageConfig,
        vesselName: primary.name,
        totalCapacity: primary.totalCapacity,
        deadstock: primary.deadstock,
        initialOpeningRob: primary.initialOpeningRob,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // BUNKER DISPATCH (With Strict Client Stock Validation & 3 Documents)
  // ---------------------------------------------------------------------------
  static saveBunkering(
    state: AppOperationalState,
    payload: Omit<BunkeringRecord, 'id' | 'flowRate'> & { id?: string }
  ): AppOperationalState {
    const volume = Number(payload.volume) || 0;
    if (volume <= 0) {
      throw new Error('Dispatched volume must be greater than 0 L.');
    }
    if (!payload.date) {
      throw new Error('Dispatch date is required.');
    }
    const contractor = toUpperName(payload.contractor);
    if (!contractor) {
      throw new Error('Please select a valid client.');
    }

    const storages = resolveStorages(state);
    const storageId = resolveRecordStorageId(storages, payload.storageId);
    const targetStorage = storages.find((s) => s.id === storageId);
    const storageName = targetStorage?.name || 'Floating Storage';

    // Strict Validation: Dispatch cannot exceed Client's remaining stock in selected storage
    const availableStock = getClientAvailableStock(
      state,
      storageId,
      contractor,
      payload.id
    );
    if (volume > availableStock) {
      throw new Error(
        `Stock tidak mencukupi: Sisa saldo ${contractor} di ${storageName} hanya ${formatNumber(
          availableStock
        )} L (diminta ${formatNumber(
          volume
        )} L). Tambahkan Top-Up Completed atau Opening ROB Client terlebih dahulu.`
      );
    }

    const cargoType =
      String(payload.cargoType || '').trim() || targetStorage?.cargoType || '';

    const flowRate = calculateFlowRate(
      volume,
      payload.startTime,
      payload.endTime
    );

    if (payload.id) {
      return {
        ...state,
        bunkerings: state.bunkerings.map((b) =>
          b.id === payload.id
            ? {
                ...b,
                storageId,
                date: payload.date,
                contractor,
                vesselName: payload.vesselName,
                cargoType,
                volume,
                startTime: payload.startTime,
                endTime: payload.endTime,
                flowRate,
                documents:
                  payload.documents !== undefined
                    ? payload.documents
                    : b.documents,
              }
            : b
        ),
      };
    }

    const newItem: BunkeringRecord = {
      id: `bnk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      storageId,
      date: payload.date,
      contractor,
      vesselName: payload.vesselName,
      cargoType,
      volume,
      startTime: payload.startTime,
      endTime: payload.endTime,
      flowRate,
      documents: payload.documents,
    };

    return {
      ...state,
      bunkerings: [newItem, ...state.bunkerings],
    };
  }

  static deleteBunkering(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    return {
      ...state,
      bunkerings: state.bunkerings.filter((b) => b.id !== id),
    };
  }

  // ---------------------------------------------------------------------------
  // PHYSICAL SOUNDING
  // ---------------------------------------------------------------------------
  static saveSounding(
    state: AppOperationalState,
    payload: Omit<SoundingRecord, 'id'> & { id?: string }
  ): AppOperationalState {
    const storages = resolveStorages(state);
    const storageId = resolveRecordStorageId(storages, payload.storageId);

    if (payload.id) {
      return {
        ...state,
        soundings: state.soundings.map((s) =>
          s.id === payload.id
            ? {
                ...s,
                ...payload,
                id: payload.id,
                storageId,
                liters: Number(payload.liters) || 0,
              }
            : s
        ),
      };
    }

    const newItem: SoundingRecord = {
      ...payload,
      id: `snd_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      storageId,
      liters: Number(payload.liters) || 0,
    };

    return {
      ...state,
      soundings: [newItem, ...state.soundings],
    };
  }

  static deleteSounding(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    return {
      ...state,
      soundings: state.soundings.filter((s) => s.id !== id),
    };
  }

  // ---------------------------------------------------------------------------
  // CARGO TOP-UP (Client & Storage Allocated)
  // ---------------------------------------------------------------------------
  static saveTopup(
    state: AppOperationalState,
    payload: Omit<TopupRecord, 'id'> & { id?: string }
  ): AppOperationalState {
    const volume = Number(payload.volume) || 0;
    if (volume <= 0) {
      throw new Error('Cargo volume must be greater than 0 L.');
    }
    if (!String(payload.vessel || '').trim()) {
      throw new Error('Performing vessel name is required.');
    }
    if (payload.etd && payload.eta && payload.eta < payload.etd) {
      throw new Error('Planned ETA cannot be earlier than Planned ETD.');
    }
    if (payload.atd && payload.ata && payload.ata < payload.atd) {
      throw new Error('Actual ATA cannot be earlier than Actual ATD.');
    }

    const storages = resolveStorages(state);
    const storageId = resolveRecordStorageId(storages, payload.storageId);
    const targetStorage = storages.find((s) => s.id === storageId);
    const client = toUpperName(payload.client);
    const cargoType =
      String(payload.cargoType || '').trim() || targetStorage?.cargoType || '';

    const normalized: Omit<TopupRecord, 'id'> = {
      ...payload,
      storageId,
      client,
      cargoType,
      vessel: String(payload.vessel).trim(),
      dischPort:
        String(payload.dischPort || '').trim() ||
        targetStorage?.name ||
        'Tangguh Offshore',
      volume,
      ata:
        payload.status === 'Completed' && !payload.ata
          ? getWITIsoDateTime()
          : payload.ata,
    };

    if (payload.id) {
      return {
        ...state,
        topups: state.topups.map((t) =>
          t.id === payload.id
            ? {
                ...t,
                ...normalized,
                id: payload.id!,
              }
            : t
        ),
      };
    }

    const newItem: TopupRecord = {
      ...normalized,
      id: `top_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    };

    return {
      ...state,
      topups: [newItem, ...state.topups],
    };
  }

  static receiveTopup(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    const nowDt = getWITIsoDateTime();
    return {
      ...state,
      topups: state.topups.map((t) =>
        t.id === id
          ? {
              ...t,
              status: 'Completed',
              ata: t.ata || nowDt,
            }
          : t
      ),
    };
  }

  static deleteTopup(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    return {
      ...state,
      topups: state.topups.filter((t) => t.id !== id),
    };
  }

  // ---------------------------------------------------------------------------
  // FORECAST DISPATCH & TOP-UP
  // ---------------------------------------------------------------------------
  static saveForecastDispatch(
    state: AppOperationalState,
    payload: Omit<ForecastDispatch, 'id'> & { id?: string }
  ): AppOperationalState {
    const storages = resolveStorages(state);
    const storageId = resolveRecordStorageId(storages, payload.storageId);
    const targetStorage = storages.find((s) => s.id === storageId);
    const client = toUpperName(payload.client);
    const cargoType =
      String(payload.cargoType || '').trim() || targetStorage?.cargoType || '';

    if (payload.id) {
      return {
        ...state,
        forecastDispatches: state.forecastDispatches.map((fd) =>
          fd.id === payload.id
            ? {
                ...fd,
                storageId,
                date: payload.date,
                client,
                vessel: payload.vessel,
                cargoType,
                volume: Number(payload.volume) || 0,
              }
            : fd
        ),
      };
    }

    const newItem: ForecastDispatch = {
      id: `fcd_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      storageId,
      date: payload.date,
      client,
      vessel: payload.vessel,
      cargoType,
      volume: Number(payload.volume) || 0,
    };

    return {
      ...state,
      forecastDispatches: [...state.forecastDispatches, newItem],
    };
  }

  static deleteForecastDispatch(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    return {
      ...state,
      forecastDispatches: state.forecastDispatches.filter((fd) => fd.id !== id),
    };
  }

  static saveForecastTopup(
    state: AppOperationalState,
    payload: Omit<ForecastTopup, 'id'> & { id?: string }
  ): AppOperationalState {
    const storages = resolveStorages(state);
    const storageId = resolveRecordStorageId(storages, payload.storageId);
    const targetStorage = storages.find((s) => s.id === storageId);
    const client = toUpperName(payload.client);
    const cargoType =
      String(payload.cargoType || '').trim() || targetStorage?.cargoType || '';

    if (payload.id) {
      return {
        ...state,
        forecastTopups: state.forecastTopups.map((ft) =>
          ft.id === payload.id
            ? {
                ...ft,
                storageId,
                client,
                cargoType,
                date: payload.date,
                vessel: payload.vessel,
                floatingVolume: Number(payload.floatingVolume) || 0,
                shoreVolume: Number(payload.shoreVolume) || 0,
              }
            : ft
        ),
      };
    }

    const newItem: ForecastTopup = {
      id: `fct_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      storageId,
      client,
      cargoType,
      date: payload.date,
      vessel: payload.vessel,
      floatingVolume: Number(payload.floatingVolume) || 0,
      shoreVolume: Number(payload.shoreVolume) || 0,
    };

    return {
      ...state,
      forecastTopups: [...state.forecastTopups, newItem],
    };
  }

  static deleteForecastTopup(
    state: AppOperationalState,
    id: string
  ): AppOperationalState {
    return {
      ...state,
      forecastTopups: state.forecastTopups.filter((ft) => ft.id !== id),
    };
  }

  static updateStorageConfig(
    state: AppOperationalState,
    updates: Partial<StorageConfig>
  ): AppOperationalState {
    const nextConfig: StorageConfig = {
      ...state.storageConfig,
      ...updates,
    };
    const storages = resolveStorages(state);
    const updatedStorages = storages.map((s, idx) =>
      idx === 0
        ? {
            ...s,
            name: updates.vesselName ?? s.name,
            totalCapacity:
              updates.totalCapacity !== undefined
                ? Math.max(0, Number(updates.totalCapacity) || 0)
                : s.totalCapacity,
            deadstock:
              updates.deadstock !== undefined
                ? Math.max(0, Number(updates.deadstock) || 0)
                : s.deadstock,
            initialOpeningRob:
              updates.initialOpeningRob !== undefined
                ? Math.max(0, Number(updates.initialOpeningRob) || 0)
                : s.initialOpeningRob,
            updatedAt: new Date().toISOString(),
          }
        : s
    );

    return {
      ...state,
      storageConfig: nextConfig,
      storages:
        updatedStorages.length > 0
          ? updatedStorages
          : [createDefaultFloatingStorage(nextConfig)],
    };
  }

  static setShoreTankDailyRob(
    state: AppOperationalState,
    dateIso: string,
    robLiters: number | null
  ): AppOperationalState {
    const nextDailyRobs = { ...(state.shoreTankDailyRobs || {}) };
    if (
      robLiters === null ||
      robLiters === undefined ||
      isNaN(Number(robLiters))
    ) {
      delete nextDailyRobs[dateIso];
    } else {
      nextDailyRobs[dateIso] = Math.max(0, Number(robLiters));
    }
    return {
      ...state,
      shoreTankDailyRobs: nextDailyRobs,
    };
  }

  /**
   * Converts a scheduled ForecastDispatch into an actual BunkeringRecord and removes the forecast plan.
   */
  static executeForecastDispatch(
    state: AppOperationalState,
    id: string,
    startTime: string = '08:00',
    endTime: string = '10:00'
  ): { state: AppOperationalState; executed: BunkeringRecord | null } {
    const target = state.forecastDispatches.find((fd) => fd.id === id);
    if (!target) {
      return { state, executed: null };
    }

    const withBunkering = this.saveBunkering(state, {
      storageId: target.storageId,
      date: target.date,
      contractor: target.client,
      vesselName: target.vessel,
      cargoType: target.cargoType,
      volume: Number(target.volume) || 0,
      startTime,
      endTime,
    });

    const finalState = this.deleteForecastDispatch(withBunkering, id);
    return {
      state: finalState,
      executed: finalState.bunkerings[0] || null,
    };
  }

  /**
   * Converts a scheduled ForecastTopup into an actual Completed TopupRecord (for Floating Storage)
   * and/or updates Shore Tank Base ROB (for Onshore Storage), then removes the forecast plan.
   */
  static executeForecastTopup(
    state: AppOperationalState,
    id: string
  ): { state: AppOperationalState; executed: ForecastTopup | null } {
    const target = state.forecastTopups.find((ft) => ft.id === id);
    if (!target) {
      return { state, executed: null };
    }

    let nextState = { ...state };
    const storages = resolveStorages(nextState);
    const storageId = resolveRecordStorageId(storages, target.storageId);
    const targetStorage = storages.find((s) => s.id === storageId);
    const floatingVol = Number(target.floatingVolume) || 0;
    const shoreVol = Number(target.shoreVolume) || 0;
    const dtIso = `${target.date}T12:00`;

    if (floatingVol > 0) {
      nextState = this.saveTopup(nextState, {
        storageId,
        client: target.client || '',
        cargoType: target.cargoType || targetStorage?.cargoType || '',
        vessel: target.vessel,
        volume: floatingVol,
        loadPort: 'Balikpapan',
        dischPort: targetStorage?.name || nextState.storageConfig.vesselName || 'Tangguh Offshore',
        etd: dtIso,
        eta: dtIso,
        atd: dtIso,
        ata: getWITIsoDateTime(),
        status: 'Completed',
      });
    }

    if (shoreVol > 0) {
      const currentShoreBase =
        Number(nextState.storageConfig.shoreTankInitialRob) || 0;
      nextState = this.updateStorageConfig(nextState, {
        shoreTankInitialRob: currentShoreBase + shoreVol,
      });
    }

    nextState = this.deleteForecastTopup(nextState, id);
    return { state: nextState, executed: target };
  }
}

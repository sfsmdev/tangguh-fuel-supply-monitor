export const DEFAULT_STORAGE_ID = 'storage_default';

export interface FloatingStorageRecord {
  id: string;
  name: string;
  totalCapacity: number;
  deadstock: number;
  initialOpeningRob: number;
  clientInitialRobs?: Record<string, number>;
  cargoType?: string;
  location?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StorageConfig {
  vesselName: string;
  totalCapacity: number;
  deadstock: number;
  initialOpeningRob: number;
  shoreTankName: string;
  shoreTankInitialRob: number;
}

export const DEFAULT_STORAGE_CONFIG: StorageConfig = {
  vesselName: 'SPOB TRANS BILGIT',
  totalCapacity: 5000000,
  deadstock: 0,
  initialOpeningRob: 0,
  shoreTankName: 'SHORE TANK COMBO',
  shoreTankInitialRob: 0,
};

export function createDefaultFloatingStorage(
  cfg?: Partial<StorageConfig>
): FloatingStorageRecord {
  const now = new Date().toISOString();
  return {
    id: DEFAULT_STORAGE_ID,
    name: (cfg?.vesselName || DEFAULT_STORAGE_CONFIG.vesselName).trim(),
    totalCapacity: Math.max(
      0,
      Number(cfg?.totalCapacity ?? DEFAULT_STORAGE_CONFIG.totalCapacity) || 0
    ),
    deadstock: Math.max(
      0,
      Number(cfg?.deadstock ?? DEFAULT_STORAGE_CONFIG.deadstock) || 0
    ),
    initialOpeningRob: Math.max(
      0,
      Number(
        cfg?.initialOpeningRob ?? DEFAULT_STORAGE_CONFIG.initialOpeningRob
      ) || 0
    ),
    clientInitialRobs: {},
    cargoType: '',
    location: '',
    createdAt: now,
    updatedAt: now,
  };
}

import { ClientRecord } from './Client';
import { FloatingStorageRecord, StorageConfig } from './StorageConfig';

export interface TransactionDocument {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface DispatchDocuments {
  bunkerRequest?: TransactionDocument | null;
  bunkerPermit?: TransactionDocument | null;
  bdn?: TransactionDocument | null;
}

export interface BunkeringRecord {
  id: string;
  storageId?: string;
  date: string; // YYYY-MM-DD
  contractor: string; // Dynamic Client Name from ClientRecord
  vesselName: string;
  cargoType?: string; // Dynamic free-text / selectable cargo specification
  volume: number; // Liters (L)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  flowRate: number; // L/Hr
  documents?: DispatchDocuments;
}

export interface SoundingRecord {
  id: string;
  storageId?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  liters: number;
  draftFwd?: number | null;
  draftAft?: number | null;
  remarks?: string;
  docName?: string | null;
  docDataUrl?: string | null;
}

export type TopupStatus =
  | 'Planned'
  | 'Loading'
  | 'In Transit'
  | 'Discharging'
  | 'Completed';

export interface TopupRecord {
  id: string;
  storageId?: string;
  client?: string; // Dynamic Client Name owning the inbound stock
  cargoType?: string; // Dynamic cargo specification
  vessel: string;
  volume: number; // Liters (L)
  loadPort: string;
  dischPort: string;
  etd: string;
  eta: string;
  atd?: string;
  ata?: string;
  status: TopupStatus;
}

export interface ForecastDispatch {
  id: string;
  storageId?: string;
  date: string; // YYYY-MM-DD
  client: string; // Dynamic Client Name from ClientRecord
  vessel: string;
  cargoType?: string;
  volume: number; // Liters (L)
}

export interface ForecastTopup {
  id: string;
  storageId?: string;
  client?: string; // Client owner for floating top-up forecast
  cargoType?: string;
  date: string; // YYYY-MM-DD
  vessel: string;
  floatingVolume: number; // Liters (L)
  shoreVolume: number; // Liters (L)
}

export interface AppOperationalState {
  storageConfig: StorageConfig;
  storages: FloatingStorageRecord[];
  clients: ClientRecord[]; // Clean empty array by default
  bunkerings: BunkeringRecord[];
  soundings: SoundingRecord[];
  topups: TopupRecord[];
  forecastDispatches: ForecastDispatch[];
  forecastTopups: ForecastTopup[];
  shoreTankDailyRobs: Record<string, number>;
}

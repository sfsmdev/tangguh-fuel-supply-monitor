import {
  ClientService,
  ForecastService,
  InventoryService,
  calculateSummary,
  createCleanInitialState,
  getClientAvailableStock,
  sanitizeOperationalState,
} from '../backend/src/index';

function assert(cond: unknown, msg: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function run() {
  console.log('--- Verifying Multi-Storage, Client Stock, CargoType & Documents Upgrade ---');

  // 1. Legacy migration check
  const legacy = sanitizeOperationalState({
    storageConfig: {
      vesselName: 'SPOB TRANS BILGIT',
      totalCapacity: 5000000,
      deadstock: 200000,
      initialOpeningRob: 1000000,
      shoreTankName: 'SHORE TANK COMBO',
      shoreTankInitialRob: 500000,
    },
    clients: [],
    bunkerings: [
      {
        id: 'old_b1',
        date: '2026-12-01',
        contractor: 'jgc',
        vesselName: 'TB ALPHA',
        volume: 100000,
        startTime: '08:00',
        endTime: '10:00',
        flowRate: 50000,
      },
    ],
    soundings: [],
    topups: [
      {
        id: 'old_t1',
        vessel: 'MT BETA',
        volume: 500000,
        loadPort: 'Balikpapan',
        dischPort: 'SPOB TRANS BILGIT',
        etd: '2026-12-01T00:00',
        eta: '2026-12-02T00:00',
        status: 'Completed',
      },
    ],
    forecastDispatches: [],
    forecastTopups: [],
    shoreTankDailyRobs: {},
  });
  assert(legacy.storages.length === 1, 'Legacy state migrates to 1 default storage');
  assert(legacy.storages[0].id === 'storage_default', 'Default storage id is storage_default');
  assert(legacy.bunkerings[0].storageId === 'storage_default', 'Legacy dispatch mapped to storage_default');
  assert(legacy.bunkerings[0].contractor === 'JGC', 'Legacy client normalized to UPPERCASE');
  assert(legacy.clients.some((c) => c.name === 'JGC'), 'Legacy client auto-registered');
  console.log('✓ Test 1 Passed: Legacy state migrates cleanly to multi-storage architecture.');

  // 2. Clean state + add clients + add second storage
  let st = createCleanInitialState();
  st = ClientService.addClient(st, 'JGC').state;
  st = ClientService.addClient(st, 'SAIPEM').state;

  const stg1 = st.storages[0];
  st = InventoryService.saveStorage(st, {
    id: stg1.id,
    name: 'SPOB TRANS BILGIT',
    totalCapacity: 5000000,
    deadstock: 200000,
    initialOpeningRob: 1000000,
    clientInitialRobs: { JGC: 600000, SAIPEM: 400000 },
    cargoType: 'HSD / Solar',
    location: 'Tangguh Jetty 1',
  }).state;

  const addStg2 = InventoryService.saveStorage(st, {
    name: 'LCT SAMUDERA 2',
    totalCapacity: 2000000,
    deadstock: 100000,
    initialOpeningRob: 300000,
    clientInitialRobs: { JGC: 300000 },
    cargoType: 'MGO',
    location: 'Offshore Anchorage',
  });
  st = addStg2.state;
  const stg2 = addStg2.storage;

  assert(st.storages.length === 2, 'Two dynamic floating storages present');
  const sumAll = calculateSummary(st, 'ALL');
  assert(sumAll.totalCapacity === 7000000, 'Combined capacity = 7,000,000 L');
  assert(sumAll.bookRob === 1300000, 'Combined opening ROB = 1,300,000 L');
  assert(sumAll.clientStocks['JGC'].remainingRob === 900000, 'JGC total stock across storages = 900,000 L');
  assert(sumAll.clientStocks['SAIPEM'].remainingRob === 400000, 'SAIPEM total stock across storages = 400,000 L');
  console.log('✓ Test 2 Passed: Multi-storage addition and combined/per-client ROB summaries accurate.');

  // 3. Top-Up status logic (Planned must NOT credit stock, Completed MUST credit stock)
  st = InventoryService.saveTopup(st, {
    storageId: stg2.id,
    client: 'SAIPEM',
    cargoType: 'MGO',
    vessel: 'MT SUPPLY 1',
    volume: 500000,
    loadPort: 'Balikpapan',
    dischPort: stg2.name,
    etd: '2026-12-20T08:00',
    eta: '2026-12-22T08:00',
    status: 'Planned',
  });
  assert(
    getClientAvailableStock(st, stg2.id, 'SAIPEM') === 0,
    'Planned top-up must NOT increase available stock'
  );
  const topId = st.topups[0].id;
  st = InventoryService.receiveTopup(st, topId);
  assert(
    getClientAvailableStock(st, stg2.id, 'SAIPEM') === 500000,
    'Completed top-up MUST credit SAIPEM on LCT SAMUDERA 2'
  );
  console.log('✓ Test 3 Passed: Top-Up credits target client & storage strictly on Completed.');

  // 4. Strict Client Stock Validation on Dispatch + 3 Documents Persistence
  let blocked = false;
  try {
    InventoryService.saveBunkering(st, {
      storageId: stg2.id,
      date: '2026-12-23',
      contractor: 'JGC',
      vesselName: 'TB TOO BIG',
      cargoType: 'MGO',
      volume: 350000, // JGC only has 300,000 L on stg2!
      startTime: '08:00',
      endTime: '10:00',
    });
  } catch (err: any) {
    blocked = String(err?.message || '').includes('Insufficient client inventory');
  }
  assert(blocked, 'Strict validation must block dispatch exceeding client stock in selected storage');

  st = InventoryService.saveBunkering(st, {
    storageId: stg2.id,
    date: '2026-12-23',
    contractor: 'JGC',
    vesselName: 'TB VALID',
    cargoType: 'MGO',
    volume: 100000,
    startTime: '08:00',
    endTime: '10:00',
    documents: {
      bunkerRequest: {
        name: 'req.pdf',
        mimeType: 'application/pdf',
        size: 1200,
        dataUrl: 'data:application/pdf;base64,JVBERi0x',
        uploadedAt: '2026-12-23T06:00:00Z',
      },
      bunkerPermit: {
        name: 'permit.png',
        mimeType: 'image/png',
        size: 2400,
        dataUrl: 'data:image/png;base64,iVBORw0K',
        uploadedAt: '2026-12-23T06:00:00Z',
      },
      bdn: {
        name: 'bdn.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: 3600,
        dataUrl: 'data:application/octet-stream;base64,UEsDBAoA',
        uploadedAt: '2026-12-23T06:00:00Z',
      },
    },
  });
  assert(getClientAvailableStock(st, stg2.id, 'JGC') === 200000, 'JGC remaining on stg2 = 200,000 L');
  const savedDocCheck = sanitizeOperationalState(st).bunkerings[0];
  assert(savedDocCheck.documents?.bunkerRequest?.name === 'req.pdf', 'REQ doc preserved');
  assert(savedDocCheck.documents?.bunkerPermit?.name === 'permit.png', 'PRM doc preserved');
  assert(savedDocCheck.documents?.bdn?.name === 'bdn.docx', 'BDN doc preserved');
  assert(savedDocCheck.cargoType === 'MGO', 'CargoType preserved');
  console.log('✓ Test 4 Passed: Strict dispatch validation and 3-document archive preservation work.');

  // 5. Prevent deleting storage that has active records
  let deleteBlocked = false;
  try {
    InventoryService.deleteStorage(st, stg2.id);
  } catch {
    deleteBlocked = true;
  }
  assert(deleteBlocked, 'Cannot delete storage with active transactions');
  console.log('✓ Test 5 Passed: Storage deletion protection prevents orphaned records.');

  // 6. Forecast simulation per-client and total storage
  const today = new Date();
  const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  st = InventoryService.saveForecastDispatch(st, {
    storageId: stg2.id,
    date: isoToday,
    client: 'JGC',
    vessel: 'TB PLAN',
    cargoType: 'MGO',
    volume: 50000,
  });
  const fc = ForecastService.simulateForecast(st, 10, stg2.id, 'ALL');
  assert(fc.liveFloatingRob === 700000, 'stg2 live ROB = 200k (JGC) + 500k (SAIPEM) = 700k');
  assert(fc.floatingTimeline[0].clientClosingRobs['JGC'] === 150000, 'JGC day-0 projected ROB = 150k');
  assert(fc.floatingTimeline[0].clientClosingRobs['SAIPEM'] === 500000, 'SAIPEM day-0 projected ROB = 500k');
  console.log('✓ Test 6 Passed: Multi-client & per-storage Forecast projection accurate.');

  console.log('--- ALL UPGRADE VERIFICATION TESTS PASSED! ---');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

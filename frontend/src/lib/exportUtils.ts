'use client';

import * as XLSX from 'xlsx';
import {
  AppOperationalState,
  calculateSummary,
  formatDateWIT,
  formatNumber,
  formatTimeWIT,
  getNowWIT,
  getWITIsoDate,
  resolveRecordStorageId,
  resolveStorages,
} from '@backend/index';

export function exportFullReportToExcel(state: AppOperationalState) {
  const storages = resolveStorages(state);
  const summary = calculateSummary(state, 'ALL');
  const wb = XLSX.utils.book_new();

  const getStorageName = (id?: string) => {
    const resolved = resolveRecordStorageId(storages, id);
    return storages.find((s) => s.id === resolved)?.name || 'Storage';
  };

  // Sheet 1: Executive Summary & Client Stock Breakdown
  const clientSummaryRows: (string | number)[][] = [
    [
      'CLIENT / CONTRACTOR',
      'OPENING ROB (L)',
      'TOP-UP RECEIVED (L)',
      'TOTAL DISPATCHED (L)',
      'REMAINING ROB (L)',
      'DISPATCH SHARE (%)',
    ],
  ];

  if (state.clients.length === 0) {
    clientSummaryRows.push(['No clients registered', 0, 0, 0, 0, '0.0%']);
  } else {
    state.clients.forEach((c) => {
      const stock = summary.clientStocks[c.name] || {
        openingRob: 0,
        totalTopup: 0,
        totalDispatched: 0,
        remainingRob: 0,
      };
      const pct =
        summary.totalDispatched > 0
          ? ((stock.totalDispatched / summary.totalDispatched) * 100).toFixed(1)
          : '0.0';
      clientSummaryRows.push([
        c.name,
        stock.openingRob,
        stock.totalTopup,
        stock.totalDispatched,
        stock.remainingRob,
        `${pct}%`,
      ]);
    });
  }

  const summaryData: (string | number)[][] = [
    ['SAMUDERA ENERGI TANGGUH — FUEL SUPPLY MONITORING REPORT'],
    ['Generated At (WIT)', `${formatDateWIT(getNowWIT())} ${formatTimeWIT(getNowWIT())}`],
    ['Total Floating Storages', storages.length],
    ['Total Combined Capacity (L)', summary.totalCapacity],
    ['Combined Deadstock Floor (L)', summary.deadstock],
    [],
    ['COMBINED INVENTORY RECONCILIATION', 'VOLUME (L)'],
    ['Initial Opening ROB', summary.initialRob],
    ['Total Completed Cargo Top-Up', summary.totalTopup],
    ['Total Bunker Dispatched', summary.totalDispatched],
    ['Calculated Total Book ROB', summary.bookRob],
    ['Usable ROB (Above Deadstock)', summary.usableRob],
    [
      'Latest Physical Sounding',
      summary.latestSounding !== null ? summary.latestSounding : 'N/A',
    ],
    [
      'Variance (Physical - Book)',
      summary.variance !== null ? summary.variance : 'N/A',
    ],
    [],
    ...clientSummaryRows,
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

  // Sheet 2: Floating Storages
  const storagesData = [
    [
      'Storage ID',
      'Storage / Vessel Name',
      'Cargo Grade',
      'Location',
      'Capacity (L)',
      'Deadstock (L)',
      'Opening ROB (L)',
      'Completed Top-Up (L)',
      'Total Dispatched (L)',
      'Current Book ROB (L)',
    ],
    ...summary.storageSummaries.map((st) => [
      st.id,
      st.name,
      st.cargoType || '-',
      st.location || '-',
      st.totalCapacity,
      st.deadstock,
      st.initialRob,
      st.totalTopup,
      st.totalDispatched,
      st.bookRob,
    ]),
  ];
  const wsStorages = XLSX.utils.aoa_to_sheet(storagesData);
  XLSX.utils.book_append_sheet(wb, wsStorages, 'Floating Storages');

  // Sheet 3: Client Master List
  const clientsData = [
    ['Client ID', 'Client Name', 'Theme Color', 'Created At', 'Updated At'],
    ...state.clients.map((c) => [
      c.id,
      c.name,
      c.color,
      c.createdAt,
      c.updatedAt,
    ]),
  ];
  const wsClients = XLSX.utils.aoa_to_sheet(clientsData);
  XLSX.utils.book_append_sheet(wb, wsClients, 'Client Master');

  // Sheet 4: Bunker Dispatches (with Storage, Cargo Type, and Document Status)
  const dispatchData = [
    [
      'Date',
      'Floating Storage',
      'Client / Contractor',
      'Receiving Vessel',
      'Cargo Grade',
      'Volume (L)',
      'Start Time',
      'End Time',
      'Flow Rate (L/Hr)',
      'Bunker Request Doc',
      'Bunker Permit Doc',
      'BDN Doc',
    ],
    ...state.bunkerings.map((b) => [
      b.date,
      getStorageName(b.storageId),
      b.contractor,
      b.vesselName,
      b.cargoType || '-',
      b.volume,
      b.startTime,
      b.endTime,
      b.flowRate,
      b.documents?.bunkerRequest?.name || 'Missing',
      b.documents?.bunkerPermit?.name || 'Missing',
      b.documents?.bdn?.name || 'Missing',
    ]),
  ];
  const wsDispatch = XLSX.utils.aoa_to_sheet(dispatchData);
  XLSX.utils.book_append_sheet(wb, wsDispatch, 'Bunker Dispatches');

  // Sheet 5: Physical Soundings
  const soundingData = [
    [
      'Date',
      'Time',
      'Floating Storage',
      'Physical Sounding (L)',
      'Draft Fwd (m)',
      'Draft Aft (m)',
      'Remarks',
    ],
    ...state.soundings.map((s) => [
      s.date,
      s.time,
      getStorageName(s.storageId),
      s.liters,
      s.draftFwd ?? '',
      s.draftAft ?? '',
      s.remarks ?? '',
    ]),
  ];
  const wsSounding = XLSX.utils.aoa_to_sheet(soundingData);
  XLSX.utils.book_append_sheet(wb, wsSounding, 'Physical Soundings');

  // Sheet 6: Cargo Top-Ups
  const topupData = [
    [
      'Destination Storage',
      'Cargo Owner (Client)',
      'Performing Vessel',
      'Cargo Grade',
      'Volume (L)',
      'Loading Port',
      'Discharge Port',
      'ETD',
      'ETA',
      'ATD',
      'ATA',
      'Status',
    ],
    ...state.topups.map((t) => [
      getStorageName(t.storageId),
      t.client || 'UNALLOCATED',
      t.vessel,
      t.cargoType || '-',
      t.volume,
      t.loadPort,
      t.dischPort,
      t.etd,
      t.eta,
      t.atd ?? '',
      t.ata ?? '',
      t.status,
    ]),
  ];
  const wsTopup = XLSX.utils.aoa_to_sheet(topupData);
  XLSX.utils.book_append_sheet(wb, wsTopup, 'Cargo Top-Ups');

  // Sheet 7: Forecast Dispatches
  const forecastDispatchData = [
    [
      'Planned Date',
      'Floating Storage',
      'Client / Contractor',
      'Receiving Vessel',
      'Cargo Grade',
      'Planned Volume (L)',
    ],
    ...state.forecastDispatches.map((fd) => [
      fd.date,
      getStorageName(fd.storageId),
      fd.client,
      fd.vessel,
      fd.cargoType || '-',
      fd.volume,
    ]),
  ];
  const wsFcDispatch = XLSX.utils.aoa_to_sheet(forecastDispatchData);
  XLSX.utils.book_append_sheet(wb, wsFcDispatch, 'Forecast Dispatches');

  // Sheet 8: Forecast Top-Ups
  const forecastTopupData = [
    [
      'Planned Date',
      'Floating Storage',
      'Cargo Owner (Client)',
      'Supply Tanker',
      'Cargo Grade',
      'Floating Storage Volume (L)',
      'Shore Tank Volume (L)',
    ],
    ...state.forecastTopups.map((ft) => [
      ft.date,
      getStorageName(ft.storageId),
      ft.client || '-',
      ft.vessel,
      ft.cargoType || '-',
      ft.floatingVolume,
      ft.shoreVolume,
    ]),
  ];
  const wsFcTopup = XLSX.utils.aoa_to_sheet(forecastTopupData);
  XLSX.utils.book_append_sheet(wb, wsFcTopup, 'Forecast Top-Ups');

  XLSX.writeFile(wb, `Samudera_Energi_Tangguh_Fuel_Report_${getWITIsoDate()}.xlsx`);
}

export function downloadBunkeringExcelTemplate(sampleClientName: string = 'JGC') {
  const wb = XLSX.utils.book_new();
  const today = getWITIsoDate();
  const rows = [
    ['Date', 'Client', 'Vessel', 'Cargo Grade', 'Volume', 'Start Time', 'End Time'],
    [today, sampleClientName || 'JGC', 'TB HIGHLIGHT', 'HSD (High-Speed Diesel)', 25000, '08:00', '10:00'],
    [today, 'SAIPEM', 'CB PACIFIC', 'MGO (Marine Gas Oil)', 40000, '13:00', '15:30'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Bunker Dispatch Template');
  XLSX.writeFile(wb, `Tangguh_Bunker_Import_Template_${today}.xlsx`);
}

export function printExecutivePdfReport(
  state: AppOperationalState,
  storageId: string = 'ALL'
) {
  const storages = resolveStorages(state);
  const summary = calculateSummary(state, storageId);
  const now = getNowWIT();
  const isAll = !storageId || storageId === 'ALL';
  const activeStorage = isAll
    ? null
    : storages.find((s) => s.id === storageId) || null;
  const scopeLabel = activeStorage
    ? activeStorage.name
    : `All Floating Storages (${storages.length} Units)`;

  const getStorageName = (id?: string) => {
    const resolved = resolveRecordStorageId(storages, id);
    return storages.find((s) => s.id === resolved)?.name || 'Storage';
  };

  const clientRowsHtml =
    state.clients.length === 0
      ? `<tr><td colspan="5" style="padding: 8px; border: 1px solid #cbd5e1; text-align: center; color: #64748b;">No clients available</td></tr>`
      : state.clients
          .map((c) => {
            const stock = summary.clientStocks[c.name] || {
              openingRob: 0,
              totalTopup: 0,
              totalDispatched: 0,
              remainingRob: 0,
            };
            return `
            <tr>
              <td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: 700;">${c.name}</td>
              <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace;">${formatNumber(stock.openingRob)} L</td>
              <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace; color: #047857;">+${formatNumber(stock.totalTopup)} L</td>
              <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace; color: #b45309;">-${formatNumber(stock.totalDispatched)} L</td>
              <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace; font-weight: 800;">${formatNumber(stock.remainingRob)} L</td>
            </tr>
          `;
          })
          .join('');

  const scopedDispatches = state.bunkerings
    .filter(
      (b) => isAll || resolveRecordStorageId(storages, b.storageId) === storageId
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 25);

  const dispatchRowsHtml =
    scopedDispatches.length === 0
      ? `<tr><td colspan="7" style="padding: 8px; border: 1px solid #cbd5e1; text-align: center; color: #64748b;">No dispatch records logged</td></tr>`
      : scopedDispatches
          .map((b) => {
            const docs = [
              b.documents?.bunkerRequest ? 'REQ' : null,
              b.documents?.bunkerPermit ? 'PRM' : null,
              b.documents?.bdn ? 'BDN' : null,
            ]
              .filter(Boolean)
              .join(', ');
            return `
          <tr>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1; font-family: monospace;">${b.date}</td>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${getStorageName(b.storageId)}</td>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1; font-weight: 700;">${b.contractor}</td>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${b.vesselName}</td>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${b.cargoType || '-'}</td>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace;">${formatNumber(b.volume)} L</td>
            <td style="padding: 6px 8px; border: 1px solid #cbd5e1; text-align: center; font-family: monospace; font-size: 10px;">${docs || 'None'}</td>
          </tr>
        `;
          })
          .join('');

  const printWindow = window.open('', '_blank', 'width=1024,height=800');
  if (!printWindow) return;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Samudera Energi Tangguh - Fuel Supply Report - ${getWITIsoDate()}</title>
      <style>
        body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; padding: 32px; }
        h1 { font-size: 20px; margin: 0; text-transform: uppercase; letter-spacing: -0.5px; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0; }
        .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #f8fafc; }
        .card-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
        .card-val { font-size: 16px; font-weight: 800; font-family: monospace; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 24px; }
        th { background: #e2e8f0; padding: 8px; border: 1px solid #cbd5e1; text-align: left; }
        .footer { margin-top: 24px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
      </style>
    </head>
    <body>
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px;">
        <div>
          <h1>Samudera Energi Tangguh — Fuel Supply Monitoring</h1>
          <div style="font-size: 12px; color: #475569; margin-top: 4px;">Marine &amp; Industrial Fuel Supply • Scope: <strong>${scopeLabel}</strong></div>
        </div>
        <div style="text-align: right; font-size: 12px; font-family: monospace;">
          <strong>Report Date:</strong> ${formatDateWIT(now)} ${formatTimeWIT(now)}
        </div>
      </div>

      <div class="grid">
        <div class="card">
          <div class="card-label">Initial Opening ROB</div>
          <div class="card-val">${formatNumber(summary.initialRob)} L</div>
        </div>
        <div class="card">
          <div class="card-label">Cargo Top-Up Received</div>
          <div class="card-val" style="color: #047857;">${formatNumber(summary.totalTopup)} L</div>
        </div>
        <div class="card">
          <div class="card-label">Total Dispatched</div>
          <div class="card-val" style="color: #b45309;">${formatNumber(summary.totalDispatched)} L</div>
        </div>
        <div class="card">
          <div class="card-label">Current Book ROB</div>
          <div class="card-val" style="color: #0369a1;">${formatNumber(summary.bookRob)} L</div>
        </div>
      </div>

      <h3 style="font-size: 12px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px;">Client Stock Balance Summary</h3>
      <table>
        <thead>
          <tr>
            <th>Client Name</th>
            <th style="text-align: right;">Opening ROB</th>
            <th style="text-align: right;">Top-Up Completed</th>
            <th style="text-align: right;">Total Dispatched</th>
            <th style="text-align: right;">Remaining ROB</th>
          </tr>
        </thead>
        <tbody>${clientRowsHtml}</tbody>
      </table>

      <h3 style="font-size: 12px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px;">Recent Bunker Dispatch Logs</h3>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Storage</th>
            <th>Client</th>
            <th>Vessel Name</th>
            <th>Cargo Grade</th>
            <th style="text-align: right;">Volume (L)</th>
            <th style="text-align: center;">Docs</th>
          </tr>
        </thead>
        <tbody>${dispatchRowsHtml}</tbody>
      </table>

      <div class="footer">
        <span>Samudera Energi Tangguh • Tangguh Fuel Supply Monitoring</span>
        <span>Printed: ${formatDateWIT(now)} ${formatTimeWIT(now)}</span>
      </div>
      <script>
        window.onload = function() { window.print(); };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

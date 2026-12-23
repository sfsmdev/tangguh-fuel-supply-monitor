'use client';

import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { useAppStore } from '@/store/useAppStore';
import {
  BunkeringRecord,
  calculateFlowRate,
  calculateSummary,
  DispatchDocuments,
  formatNumber,
  getClientAvailableStock,
  getWITIsoDate,
  getWITIsoDateTime,
  getWITIsoTime,
  normalizeExcelDate,
  normalizeExcelTime,
  resolveRecordStorageId,
  resolveStorages,
  TopupStatus,
  TransactionDocument,
} from '@backend/index';
import { CargoTypeInput } from '@/components/common/CargoTypeInput';
import {
  collectDispatchDocuments,
  downloadDocumentsAsZip,
  downloadSingleDocument,
  formatFileSize,
} from '@/lib/zipUtils';
import { downloadBunkeringExcelTemplate } from '@/lib/exportUtils';
import {
  X,
  Plus,
  Users,
  Fuel,
  Ship,
  Pencil,
  Trash2,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Info,
  Eye,
  EyeOff,
  FileText,
} from 'lucide-react';

export function OperationalModals() {
  const store = useAppStore();
  const {
    state,
    currentUser,
    isSwitchUserModalOpen,
    setSwitchUserModalOpen,
    isQuickRobModalOpen,
    setQuickRobModalOpen,
    isBulkImportModalOpen,
    setBulkImportModalOpen,
    selectedStorageId,
    forecastStorageId,
    storageModal,
    setStorageModal,
    dispatchDocsModal,
    setDispatchDocsModal,
    dispatchModal,
    setDispatchModal,
    soundingModal,
    setSoundingModal,
    topupModal,
    setTopupModal,
    docPreviewModal,
    setDocPreviewModal,
    forecastDispatchModal,
    setForecastDispatchModal,
    forecastTopupModal,
    setForecastTopupModal,
    floatingChooserModal,
    setFloatingChooserModal,
    recordManageModal,
    setRecordManageModal,
    setClientModalOpen,
    confirmDialog,
    closeConfirm,
    toasts,
    removeToast,
  } = store;

  const isAdmin = Boolean(
    currentUser?.canManageClients ||
      currentUser?.roleCode === 'admin' ||
      currentUser?.canEditOperations ||
      currentUser?.canEditForecast ||
      currentUser?.canEdit
  );
  const canEditOperations = Boolean(
    currentUser?.canEditOperations || currentUser?.roleCode === 'admin'
  );
  const canDeleteOperations = Boolean(
    currentUser?.canDeleteOperations || currentUser?.roleCode === 'admin'
  );
  const canEditForecast = Boolean(
    currentUser?.canEditForecast || currentUser?.roleCode === 'admin'
  );
  const canDeleteForecast = Boolean(
    currentUser?.canDeleteForecast || currentUser?.roleCode === 'admin'
  );
  const canDelete = Boolean(
    currentUser?.canDelete || canDeleteOperations || canDeleteForecast
  );

  // Helper: resolve storage list
  const storages = resolveStorages(state);
  const defaultActiveStorageId =
    selectedStorageId && selectedStorageId !== 'ALL' && storages.some((s) => s.id === selectedStorageId)
      ? selectedStorageId
      : storages[0].id;
  const defaultForecastStorageId =
    forecastStorageId && forecastStorageId !== 'ALL' && storages.some((s) => s.id === forecastStorageId)
      ? forecastStorageId
      : defaultActiveStorageId;

  // --- 0. MULTI-FLOATING STORAGE MODAL STATE ---
  const [stgName, setStgName] = useState('');
  const [stgCapacity, setStgCapacity] = useState('5000000');
  const [stgDeadstock, setStgDeadstock] = useState('0');
  const [stgOpeningRob, setStgOpeningRob] = useState('0');
  const [stgCargoType, setStgCargoType] = useState('');
  const [stgLocation, setStgLocation] = useState('');
  const [stgClientOpenings, setStgClientOpenings] = useState<Record<string, string>>({});

  useEffect(() => {
    if (storageModal.isOpen) {
      const item = storageModal.editItem;
      if (item) {
        setStgName(item.name || '');
        setStgCapacity(String(item.totalCapacity || 0));
        setStgDeadstock(String(item.deadstock || 0));
        setStgOpeningRob(String(item.initialOpeningRob || 0));
        setStgCargoType(item.cargoType || '');
        setStgLocation(item.location || '');
        const mapped: Record<string, string> = {};
        if (item.clientInitialRobs) {
          Object.entries(item.clientInitialRobs).forEach(([k, v]) => {
            mapped[k] = String(v || 0);
          });
        }
        setStgClientOpenings(mapped);
      } else {
        setStgName('');
        setStgCapacity('5000000');
        setStgDeadstock('0');
        setStgOpeningRob('0');
        setStgCargoType('');
        setStgLocation('');
        setStgClientOpenings({});
      }
    }
  }, [storageModal]);

  // --- 1. SWITCH USER STATE ---
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showSwitchPass, setShowSwitchPass] = useState(false);

  // --- 2. QUICK OPENING ROB STATE ---
  const [quickRobVal, setQuickRobVal] = useState('');
  useEffect(() => {
    if (isQuickRobModalOpen) {
      setQuickRobVal(String(state.storageConfig.initialOpeningRob || 0));
    }
  }, [isQuickRobModalOpen, state.storageConfig.initialOpeningRob]);

  // --- 3. DAILY BUNKER DISPATCH FORM STATE ---
  const [dispStorageId, setDispStorageId] = useState('');
  const [dispDate, setDispDate] = useState('');
  const [dispClient, setDispClient] = useState('');
  const [dispVessel, setDispVessel] = useState('');
  const [dispCargoType, setDispCargoType] = useState('');
  const [dispVolume, setDispVolume] = useState('');
  const [dispStart, setDispStart] = useState('08:00');
  const [dispEnd, setDispEnd] = useState('10:00');
  const [dispDocs, setDispDocs] = useState<DispatchDocuments>({});

  useEffect(() => {
    if (dispatchModal.isOpen) {
      const item = dispatchModal.editItem;
      if (item) {
        setDispStorageId(resolveRecordStorageId(storages, item.storageId));
        setDispDate(item.date);
        setDispClient(item.contractor);
        setDispVessel(item.vesselName);
        setDispCargoType(item.cargoType || '');
        setDispVolume(String(item.volume));
        setDispStart(item.startTime);
        setDispEnd(item.endTime);
        setDispDocs({
          bunkerRequest: item.documents?.bunkerRequest || null,
          bunkerPermit: item.documents?.bunkerPermit || null,
          bdn: item.documents?.bdn || null,
        });
      } else {
        const stg = storages.find((s) => s.id === defaultActiveStorageId) || storages[0];
        setDispStorageId(stg.id);
        setDispDate(getWITIsoDate());
        setDispClient(state.clients[0]?.name || '');
        setDispVessel('');
        setDispCargoType(stg.cargoType || '');
        setDispVolume('');
        setDispStart('08:00');
        setDispEnd('10:00');
        setDispDocs({});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatchModal]);

  const handleDispatchDocUpload = (
    slot: keyof DispatchDocuments,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedExt = /\.(pdf|jpg|jpeg|png|docx)$/i;
    if (!allowedExt.test(file.name)) {
      store.showToast(
        'Unsupported file format. Please upload PDF, JPG, PNG, or DOCX.',
        'error'
      );
      return;
    }
    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      store.showToast(
        'File size exceeds the 5 MB limit per document.',
        'error'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      if (!dataUrl) return;
      const docObj: TransactionDocument = {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        uploadedAt: new Date().toISOString(),
      };
      setDispDocs((prev) => ({ ...prev, [slot]: docObj }));
    };
    reader.readAsDataURL(file);
  };

  // Live available stock for selected Client on selected Storage
  const dispAvailableStock = dispClient
    ? getClientAvailableStock(
        state,
        dispStorageId || defaultActiveStorageId,
        dispClient,
        dispatchModal.editItem?.id
      )
    : 0;
  const dispExceedsStock = (Number(dispVolume) || 0) > dispAvailableStock;

  // Keep dispClient synchronized when clients are added/renamed/deleted while modal is open
  useEffect(() => {
    if (!dispatchModal.isOpen) return;
    if (state.clients.length === 0) {
      setDispClient('');
    } else if (!state.clients.some((c) => c.name === dispClient)) {
      setDispClient(state.clients[state.clients.length - 1].name);
    }
  }, [state.clients, dispatchModal.isOpen, dispClient]);

  const previewFlowRate = calculateFlowRate(
    Number(dispVolume) || 0,
    dispStart,
    dispEnd
  );

  // --- 4. BULK EXCEL IMPORT STATE ---
  const [pendingImportRows, setPendingImportRows] = useState<
    Omit<BunkeringRecord, 'id'>[]
  >([]);
  const [importFileName, setImportFileName] = useState('');

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet);
        const parsed: Omit<BunkeringRecord, 'id'>[] = rows
          .map((r) => {
            const date = normalizeExcelDate(r.Date ?? r.date);
            const contractor = String(
              r.Client ||
                r.Contractor ||
                r['Client / Contractor'] ||
                r.client ||
                r.contractor ||
                state.clients[0]?.name ||
                'UNASSIGNED'
            )
              .trim()
              .toUpperCase();
            const vesselName = String(
              r.Vessel ||
                r['Receiving Vessel'] ||
                r['Vessel Name'] ||
                r.vesselName ||
                'VESSEL'
            ).trim();
            const volume = Number(
              r.Volume || r['Volume (L)'] || r['Dispatched Volume'] || r.volume || 0
            );
            const startTime = normalizeExcelTime(
              r['Start Time'] ?? r.startTime,
              '08:00'
            );
            const endTime = normalizeExcelTime(
              r['End Time'] ?? r.endTime,
              '10:00'
            );
            return {
              storageId: defaultActiveStorageId,
              date,
              contractor,
              vesselName,
              cargoType: String(
                r['Cargo Grade'] || r['Cargo Type'] || r['Jenis Cargo'] || r.cargoType || ''
              ).trim(),
              volume,
              startTime,
              endTime,
              flowRate: calculateFlowRate(volume, startTime, endTime),
            };
          })
          .filter((item) => item.volume > 0);
        setPendingImportRows(parsed);
      } catch {
        store.showToast('Failed to parse Excel file.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // --- 5. SOUNDING FORM STATE ---
  const [sndStorageId, setSndStorageId] = useState('');
  const [sndDate, setSndDate] = useState('');
  const [sndTime, setSndTime] = useState('');
  const [sndLiters, setSndLiters] = useState('');
  const [sndFwd, setSndFwd] = useState('');
  const [sndAft, setSndAft] = useState('');
  const [sndRemarks, setSndRemarks] = useState('');
  const [sndDocName, setSndDocName] = useState<string | null>(null);
  const [sndDocDataUrl, setSndDocDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (soundingModal.isOpen) {
      const item = soundingModal.editItem;
      if (item) {
        setSndStorageId(resolveRecordStorageId(storages, item.storageId));
        setSndDate(item.date);
        setSndTime(item.time);
        setSndLiters(String(item.liters));
        setSndFwd(item.draftFwd !== null && item.draftFwd !== undefined ? String(item.draftFwd) : '');
        setSndAft(item.draftAft !== null && item.draftAft !== undefined ? String(item.draftAft) : '');
        setSndRemarks(item.remarks || '');
        setSndDocName(item.docName || null);
        setSndDocDataUrl(item.docDataUrl || null);
      } else {
        setSndStorageId(defaultActiveStorageId);
        setSndDate(getWITIsoDate());
        setSndTime(getWITIsoTime());
        setSndLiters('');
        setSndFwd('');
        setSndAft('');
        setSndRemarks('');
        setSndDocName(null);
        setSndDocDataUrl(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundingModal]);

  // --- 6. TOPUP FORM STATE ---
  const [topStorageId, setTopStorageId] = useState('');
  const [topClient, setTopClient] = useState('');
  const [topCargoType, setTopCargoType] = useState('');
  const [topVessel, setTopVessel] = useState('');
  const [topVolume, setTopVolume] = useState('');
  const [topLoadPort, setTopLoadPort] = useState('Balikpapan');
  const [topDischPort, setTopDischPort] = useState('Tangguh Offshore');
  const [topEtd, setTopEtd] = useState('');
  const [topEta, setTopEta] = useState('');
  const [topAtd, setTopAtd] = useState('');
  const [topAta, setTopAta] = useState('');
  const [topStatus, setTopStatus] = useState<TopupStatus>('Planned');

  useEffect(() => {
    if (topupModal.isOpen) {
      const item = topupModal.editItem;
      if (item) {
        setTopStorageId(resolveRecordStorageId(storages, item.storageId));
        setTopClient(item.client || '');
        setTopCargoType(item.cargoType || '');
        setTopVessel(item.vessel);
        setTopVolume(String(item.volume));
        setTopLoadPort(item.loadPort);
        setTopDischPort(item.dischPort);
        setTopEtd(item.etd);
        setTopEta(item.eta);
        setTopAtd(item.atd || '');
        setTopAta(item.ata || '');
        setTopStatus(item.status);
      } else {
        const dt = getWITIsoDateTime();
        const initialStatus = topupModal.defaultStatus || 'Planned';
        const stg = storages.find((s) => s.id === defaultActiveStorageId) || storages[0];
        setTopStorageId(stg.id);
        setTopClient(state.clients[0]?.name || '');
        setTopCargoType(stg.cargoType || '');
        setTopVessel('');
        setTopVolume('');
        setTopLoadPort('Balikpapan');
        setTopDischPort(stg.name || 'Tangguh Offshore');
        setTopEtd(dt);
        setTopEta(dt);
        setTopAtd(initialStatus === 'Completed' ? dt : '');
        setTopAta(initialStatus === 'Completed' ? dt : '');
        setTopStatus(initialStatus);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topupModal]);

  // --- 7. FORECAST DISTRIBUTION FORM STATE ---
  const [fcDispStorageId, setFcDispStorageId] = useState('');
  const [fcDispDate, setFcDispDate] = useState('');
  const [fcDispClient, setFcDispClient] = useState('');
  const [fcDispVessel, setFcDispVessel] = useState('');
  const [fcDispCargoType, setFcDispCargoType] = useState('');
  const [fcDispVolume, setFcDispVolume] = useState('');

  useEffect(() => {
    if (forecastDispatchModal.isOpen) {
      const item = forecastDispatchModal.editItem;
      if (item) {
        setFcDispStorageId(resolveRecordStorageId(storages, item.storageId));
        setFcDispDate(item.date);
        setFcDispClient(item.client);
        setFcDispVessel(item.vessel);
        setFcDispCargoType(item.cargoType || '');
        setFcDispVolume(String(item.volume));
      } else {
        const stg = storages.find((s) => s.id === defaultForecastStorageId) || storages[0];
        setFcDispStorageId(stg.id);
        setFcDispDate(forecastDispatchModal.defaultDate || getWITIsoDate());
        setFcDispClient(
          forecastDispatchModal.defaultClient || state.clients[0]?.name || ''
        );
        setFcDispVessel('');
        setFcDispCargoType(stg.cargoType || '');
        setFcDispVolume('');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastDispatchModal]);

  // Keep fcDispClient synchronized when clients are added/renamed/deleted while modal is open
  useEffect(() => {
    if (!forecastDispatchModal.isOpen) return;
    if (state.clients.length === 0) {
      setFcDispClient('');
    } else if (!state.clients.some((c) => c.name === fcDispClient)) {
      setFcDispClient(state.clients[state.clients.length - 1].name);
    }
  }, [state.clients, forecastDispatchModal.isOpen, fcDispClient]);

  // --- 8. FORECAST TOP-UP FORM STATE ---
  const [fcTopStorageId, setFcTopStorageId] = useState('');
  const [fcTopClient, setFcTopClient] = useState('');
  const [fcTopCargoType, setFcTopCargoType] = useState('');
  const [fcTopDate, setFcTopDate] = useState('');
  const [fcTopVessel, setFcTopVessel] = useState('');
  const [fcTopTarget, setFcTopTarget] = useState<'floating' | 'shore' | 'both'>(
    'floating'
  );
  const [fcTopFloatingVol, setFcTopFloatingVol] = useState('');
  const [fcTopShoreVol, setFcTopShoreVol] = useState('');

  useEffect(() => {
    if (forecastTopupModal.isOpen) {
      const item = forecastTopupModal.editItem;
      if (item) {
        setFcTopStorageId(resolveRecordStorageId(storages, item.storageId));
        setFcTopClient(item.client || '');
        setFcTopCargoType(item.cargoType || '');
        setFcTopDate(item.date);
        setFcTopVessel(item.vessel);
        const hasF = Number(item.floatingVolume) > 0;
        const hasS = Number(item.shoreVolume) > 0;
        setFcTopTarget(
          hasF && hasS ? 'both' : hasS ? 'shore' : 'floating'
        );
        setFcTopFloatingVol(String(item.floatingVolume || ''));
        setFcTopShoreVol(String(item.shoreVolume || ''));
      } else {
        const stg = storages.find((s) => s.id === defaultForecastStorageId) || storages[0];
        setFcTopStorageId(stg.id);
        setFcTopClient(state.clients[0]?.name || '');
        setFcTopCargoType(stg.cargoType || '');
        setFcTopDate(forecastTopupModal.defaultDate || getWITIsoDate());
        setFcTopVessel('');
        setFcTopTarget(forecastTopupModal.defaultTarget || 'floating');
        setFcTopFloatingVol('');
        setFcTopShoreVol('');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastTopupModal]);

  return (
    <>
      {/* 1. SWITCH USER / AUTHENTICATE MODAL */}
      {isSwitchUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <img
                  src="/logos/samudera-logo.png"
                  alt="Samudera Energi Tangguh"
                  className="h-7 max-w-[120px] object-contain"
                />
                <span className="text-xs font-bold text-slate-600">
                  | Switch Account
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSwitchUserModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await store.login(loginUser, loginPass)) {
                  setLoginUser('');
                  setLoginPass('');
                }
              }}
              className="p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  Authenticate User
                </h3>
                <p className="text-xs text-slate-500">
                  Sign in with an authorized marine bunkering account.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="e.g. admin, management, staff, jgc..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showSwitchPass ? 'text' : 'password'}
                    required
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3 pr-9 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSwitchPass(!showSwitchPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    title={showSwitchPass ? 'Hide password' : 'Show password'}
                  >
                    {showSwitchPass ? (
                      <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-sky-800 hover:bg-sky-900 text-white rounded-xl text-xs font-semibold shadow-xs transition flex items-center justify-center gap-1.5"
              >
                <i className="fa-solid fa-right-to-bracket" />
                <span>Authenticate &amp; Switch</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 2. QUICK EDIT INITIAL OPENING ROB MODAL */}
      {isQuickRobModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Adjust Initial Opening ROB
              </h3>
              <button
                type="button"
                onClick={() => setQuickRobModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                store.updateStorageConfig({
                  initialOpeningRob: Math.max(0, Number(quickRobVal) || 0),
                });
                setQuickRobModalOpen(false);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Initial Opening Stock (Liters)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={quickRobVal}
                  onChange={(e) => setQuickRobVal(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickRobModalOpen(false)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800"
                >
                  Save ROB
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. DAILY BUNKER DISPATCH ENTRY/EDIT MODAL */}
      {dispatchModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900">
                {dispatchModal.editItem
                  ? 'Edit Bunker Dispatch Log & Documents'
                  : 'New Bunker Dispatch Log'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDispatchModal({ isOpen: false, editItem: null })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!dispClient) {
                  store.showToast('Please select a valid client.', 'error');
                  return;
                }
                const volume = Number(dispVolume) || 0;
                if (volume <= 0) {
                  store.showToast('Dispatched volume must be greater than 0 L.', 'error');
                  return;
                }
                if (volume > dispAvailableStock) {
                  store.showToast(
                    `Dispatch volume (${formatNumber(
                      volume
                    )} L) exceeds ${dispClient}'s available balance (${formatNumber(
                      dispAvailableStock
                    )} L) on the selected storage.`,
                    'error'
                  );
                  return;
                }

                const ok = store.saveBunkering({
                  id: dispatchModal.editItem?.id,
                  storageId: dispStorageId || defaultActiveStorageId,
                  date: dispDate,
                  contractor: dispClient,
                  vesselName: dispVessel.trim(),
                  cargoType: dispCargoType.trim(),
                  volume,
                  startTime: dispStart,
                  endTime: dispEnd,
                  documents: dispDocs,
                });
                if (ok) {
                  setDispatchModal({ isOpen: false, editItem: null });
                }
              }}
              className="p-5 space-y-4 overflow-y-auto"
            >
              {/* Source Storage & Client */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Source Floating Storage
                  </label>
                  <select
                    required
                    value={dispStorageId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setDispStorageId(nextId);
                      const stg = storages.find((s) => s.id === nextId);
                      if (!dispatchModal.editItem && stg?.cargoType) {
                        setDispCargoType(stg.cargoType);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-800 bg-white"
                  >
                    {storages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Client
                    </label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setClientModalOpen(true)}
                        className="text-[10px] font-bold text-sky-700 hover:underline"
                      >
                        + Manage Clients
                      </button>
                    )}
                  </div>

                  {state.clients.length === 0 ? (
                    <div className="p-2 rounded-xl border border-dashed border-amber-300 bg-amber-50 text-[11px] text-amber-800 space-y-1">
                      <div>No clients available. Add one first.</div>
                    </div>
                  ) : (
                    <select
                      required
                      value={dispClient}
                      onChange={(e) => setDispClient(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-800 bg-white"
                    >
                      {state.clients.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Date & Cargo Grade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dispatch Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dispDate}
                    onChange={(e) => setDispDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cargo Grade
                  </label>
                  <CargoTypeInput
                    value={dispCargoType}
                    onChange={setDispCargoType}
                    placeholder="e.g. HSD, MGO..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Receiving Vessel Name
                  </label>
                  <input
                    type="text"
                    required
                    value={dispVessel}
                    onChange={(e) => setDispVessel(e.target.value)}
                    placeholder="e.g. TB HIGHLIGHT / CB PACIFIC"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dispatched Volume (Liters)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={dispVolume}
                    onChange={(e) => setDispVolume(e.target.value)}
                    placeholder="0"
                    className={`w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border ${
                      dispExceedsStock
                        ? 'border-rose-400 bg-rose-50 text-rose-800 focus:ring-rose-500'
                        : 'border-slate-300'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Start Pumping Time
                  </label>
                  <input
                    type="time"
                    required
                    value={dispStart}
                    onChange={(e) => setDispStart(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Complete Time
                  </label>
                  <input
                    type="time"
                    required
                    value={dispEnd}
                    onChange={(e) => setDispEnd(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {/* Live Client Stock Validation & Impact Preview */}
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  dispExceedsStock
                    ? 'bg-rose-50 border-rose-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex justify-between text-slate-600">
                  <span>
                    Available Balance for <strong>{dispClient || '-'}</strong> on Storage:
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatNumber(dispAvailableStock)} L
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                  <span className="font-semibold text-slate-700">
                    Projected Client Balance After Dispatch:
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      dispExceedsStock
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {formatNumber(
                      dispAvailableStock - (Number(dispVolume) || 0)
                    )}{' '}
                    L
                  </span>
                </div>
                {dispExceedsStock && (
                  <div className="flex items-start gap-1.5 text-[11px] font-bold text-rose-700 pt-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Dispatch volume exceeds the client&apos;s available balance
                      on this storage. Record a Completed Top-Up or allocate
                      client opening ROB first.
                    </span>
                  </div>
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-900">
                  Calculated Flow Rate:
                </span>
                <span className="font-mono font-bold text-sky-800">
                  {formatNumber(previewFlowRate)} L/Hr
                </span>
              </div>

              {/* 3 Document Upload Slots */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-sky-600" />
                    <span>Bunkering Documents (PDF, JPG, PNG, DOCX • max 5 MB)</span>
                  </h4>
                </div>

                {(
                  [
                    {
                      key: 'bunkerRequest' as const,
                      label: '1. Bunker Request Form',
                    },
                    {
                      key: 'bunkerPermit' as const,
                      label: '2. Bunker Permit',
                    },
                    {
                      key: 'bdn' as const,
                      label: '3. BDN (Bunker Delivery Note)',
                    },
                  ] as const
                ).map(({ key, label }) => {
                  const doc = dispDocs[key];
                  return (
                    <div
                      key={key}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800 text-[11px]">
                          {label}
                        </div>
                        {doc ? (
                          <div className="text-[10px] text-emerald-700 font-semibold truncate">
                            ✓ {doc.name} ({formatFileSize(doc.size)})
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400">
                            No document uploaded
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {doc && (
                          <>
                            <button
                              type="button"
                              onClick={() => downloadSingleDocument(doc)}
                              className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
                              title="Download file"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDispDocs((prev) => ({
                                  ...prev,
                                  [key]: null,
                                }))
                              }
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                              title="Remove file"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold transition">
                          <Upload className="w-3 h-3" />
                          <span>{doc ? 'Replace' : 'Upload'}</span>
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.docx"
                            onChange={(e) => handleDispatchDocUpload(key, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setDispatchModal({ isOpen: false, editItem: null })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={state.clients.length === 0 || dispExceedsStock}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Save Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. BULK IMPORT EXCEL MODAL */}
      {isBulkImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Import Daily Bunker Dispatches (.xlsx)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setBulkImportModalOpen(false);
                  setPendingImportRows([]);
                  setImportFileName('');
                }}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 text-xs">
                <span className="text-sky-900 font-medium">
                  Need the standard import format?
                </span>
                <button
                  type="button"
                  onClick={() =>
                    downloadBunkeringExcelTemplate(state.clients[0]?.name || 'JGC')
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-sky-100 text-sky-800 border border-sky-300 font-bold text-[11px] transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template (.xlsx)</span>
                </button>
              </div>

              <label className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-sky-500 cursor-pointer block transition">
                <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <div className="text-xs font-bold text-slate-700">
                  Click to choose Excel (.xlsx) file
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Columns: Date, Client, Vessel, Volume, Start Time, End Time
                </div>
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleExcelUpload}
                  className="hidden"
                />
              </label>

              {importFileName && (
                <div className="text-xs bg-emerald-50 text-emerald-800 p-3 rounded-xl border border-emerald-200 flex items-center justify-between">
                  <span className="truncate font-semibold">
                    {importFileName}
                  </span>
                  <span className="font-mono font-bold">
                    {pendingImportRows.length} valid rows
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkImportModalOpen(false)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={pendingImportRows.length === 0}
                  onClick={() => {
                    store.bulkImportBunkerings(pendingImportRows);
                    setBulkImportModalOpen(false);
                    setPendingImportRows([]);
                    setImportFileName('');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50"
                >
                  Import Rows
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. PHYSICAL SOUNDING RECORD MODAL */}
      {soundingModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {soundingModal.editItem
                  ? 'Edit Physical Tank Sounding'
                  : 'Record Physical Tank Sounding'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setSoundingModal({ isOpen: false, editItem: null })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                store.saveSounding({
                  id: soundingModal.editItem?.id,
                  storageId: sndStorageId || defaultActiveStorageId,
                  date: sndDate,
                  time: sndTime,
                  liters: Number(sndLiters) || 0,
                  draftFwd: sndFwd ? Number(sndFwd) : null,
                  draftAft: sndAft ? Number(sndAft) : null,
                  remarks: sndRemarks.trim(),
                  docName: sndDocName,
                  docDataUrl: sndDocDataUrl,
                });
                setSoundingModal({ isOpen: false, editItem: null });
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Floating Storage
                </label>
                <select
                  required
                  value={sndStorageId}
                  onChange={(e) => setSndStorageId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-800 bg-white"
                >
                  {storages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sounding Date
                  </label>
                  <input
                    type="date"
                    required
                    value={sndDate}
                    onChange={(e) => setSndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sounding Time (WIT)
                  </label>
                  <input
                    type="time"
                    required
                    value={sndTime}
                    onChange={(e) => setSndTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Physical Sounding Volume (Liters)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={sndLiters}
                  onChange={(e) => setSndLiters(e.target.value)}
                  placeholder="Enter total physical sounding in Liters"
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Forward Draft (m)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={sndFwd}
                    onChange={(e) => setSndFwd(e.target.value)}
                    placeholder="e.g. 4.25"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Aft Draft (m)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={sndAft}
                    onChange={(e) => setSndAft(e.target.value)}
                    placeholder="e.g. 4.80"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Attach Chief Officer Sounding Sheet (Optional)
                </label>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setSndDocName(f.name);
                    const reader = new FileReader();
                    reader.onload = (ev) =>
                      setSndDocDataUrl(String(ev.target?.result || ''));
                    reader.readAsDataURL(f);
                  }}
                  className="w-full text-xs text-slate-500"
                />
                {sndDocName && (
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1 rounded">
                    <span className="truncate">{sndDocName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSndDocName(null);
                        setSndDocDataUrl(null);
                      }}
                      className="text-rose-600 font-bold"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Operational Remarks
                </label>
                <textarea
                  rows={2}
                  value={sndRemarks}
                  onChange={(e) => setSndRemarks(e.target.value)}
                  placeholder="e.g. Calm sea state, water cut 0 cm..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setSoundingModal({ isOpen: false, editItem: null })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800"
                >
                  Save Sounding
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. INBOUND CARGO TOP-UP PLAN MODAL */}
      {topupModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {topupModal.editItem
                  ? 'Edit Inbound Cargo Voyage'
                  : topupModal.defaultStatus === 'Completed'
                  ? 'Entry Cargo Top-Up Received'
                  : 'Add Inbound Cargo Voyage'}
              </h3>
              <button
                type="button"
                onClick={() => setTopupModal({ isOpen: false, editItem: null })}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const volume = Number(topVolume) || 0;
                if (volume <= 0) {
                  store.showToast('Cargo volume must be greater than 0 L.', 'error');
                  return;
                }
                if (!topVessel.trim()) {
                  store.showToast('Performing vessel name is required.', 'error');
                  return;
                }
                if (topEtd && topEta && topEta < topEtd) {
                  store.showToast('Planned ETA cannot be earlier than Planned ETD.', 'error');
                  return;
                }
                if (topAtd && topAta && topAta < topAtd) {
                  store.showToast('Actual ATA cannot be earlier than Actual ATD.', 'error');
                  return;
                }
                const finalAta =
                  topStatus === 'Completed' && !topAta
                    ? getWITIsoDateTime()
                    : topAta;

                store.saveTopup({
                  id: topupModal.editItem?.id,
                  storageId: topStorageId || defaultActiveStorageId,
                  client: topClient,
                  cargoType: topCargoType.trim(),
                  vessel: topVessel.trim(),
                  volume,
                  loadPort: topLoadPort.trim(),
                  dischPort: topDischPort.trim(),
                  etd: topEtd,
                  eta: topEta,
                  atd: topAtd || undefined,
                  ata: finalAta || undefined,
                  status: topStatus,
                });
                setTopupModal({ isOpen: false, editItem: null });
              }}
              className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Destination Storage
                  </label>
                  <select
                    required
                    value={topStorageId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTopStorageId(nextId);
                      const stg = storages.find((s) => s.id === nextId);
                      if (stg) {
                        setTopDischPort(stg.name);
                        if (!topupModal.editItem && stg.cargoType) {
                          setTopCargoType(stg.cargoType);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-800 bg-white"
                  >
                    {storages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Cargo Owner (Client)
                    </label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setClientModalOpen(true)}
                        className="text-[10px] font-bold text-sky-700 hover:underline"
                      >
                        + Manage
                      </button>
                    )}
                  </div>
                  <select
                    value={topClient}
                    onChange={(e) => setTopClient(e.target.value)}
                    required={state.clients.length > 0}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-800 bg-white"
                  >
                    <option value="">
                      {state.clients.length === 0
                        ? 'No clients available'
                        : '-- Select Client --'}
                    </option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cargo Grade
                </label>
                <CargoTypeInput
                  value={topCargoType}
                  onChange={setTopCargoType}
                  placeholder="e.g. HSD, MGO..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Performing Vessel
                  </label>
                  <input
                    type="text"
                    required
                    value={topVessel}
                    onChange={(e) => setTopVessel(e.target.value)}
                    placeholder="e.g. MT PACIFIC VOYAGER"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cargo Volume (Liters)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={topVolume}
                    onChange={(e) => setTopVolume(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Loading Port
                  </label>
                  <input
                    type="text"
                    required
                    value={topLoadPort}
                    onChange={(e) => setTopLoadPort(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Discharge Port
                  </label>
                  <input
                    type="text"
                    required
                    value={topDischPort}
                    onChange={(e) => setTopDischPort(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Planned ETD
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={topEtd}
                    onChange={(e) => setTopEtd(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Planned ETA
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={topEta}
                    onChange={(e) => setTopEta(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Actual ATD (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={topAtd}
                    onChange={(e) => setTopAtd(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Actual ATA (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={topAta}
                    onChange={(e) => setTopAta(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Voyage Status
                </label>
                <select
                  value={topStatus}
                  onChange={(e) => setTopStatus(e.target.value as TopupStatus)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                >
                  <option value="Planned">Planned</option>
                  <option value="Loading">Loading</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Discharging">Discharging</option>
                  <option value="Completed">
                    Completed (Adds to Live Book ROB)
                  </option>
                </select>
              </div>

              {/* Live Impact Preview */}
              {topStatus === 'Completed' && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                  <div className="flex justify-between text-emerald-800">
                    <span>Current Storage Book ROB:</span>
                    <span className="font-mono font-bold">
                      {formatNumber(
                        calculateSummary(
                          state,
                          topStorageId || defaultActiveStorageId
                        ).bookRob
                      )}{' '}
                      L
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-950 font-bold pt-1 border-t border-emerald-200">
                    <span>Projected ROB After Receiving:</span>
                    <span className="font-mono">
                      {formatNumber(
                        calculateSummary(
                          state,
                          topStorageId || defaultActiveStorageId
                        ).bookRob + (Number(topVolume) || 0)
                      )}{' '}
                      L
                    </span>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setTopupModal({ isOpen: false, editItem: null })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800"
                >
                  Save Voyage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. DOCUMENT PREVIEW MODAL */}
      {docPreviewModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {docPreviewModal.title}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDocPreviewModal({ isOpen: false, title: '', dataUrl: '' })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 p-4 overflow-y-auto flex items-center justify-center bg-slate-100">
              {docPreviewModal.dataUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={docPreviewModal.dataUrl}
                  className="w-full h-[65vh] rounded border"
                />
              ) : (
                <img
                  src={docPreviewModal.dataUrl}
                  alt={docPreviewModal.title}
                  className="max-h-[65vh] object-contain rounded shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* 8. FORECAST DISTRIBUTION MODAL (FLOATING STORAGE) */}
      {forecastDispatchModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {forecastDispatchModal.editItem
                  ? 'Edit Distribution Plan (Floating Storage)'
                  : 'Add Distribution Plan (Floating Storage)'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setForecastDispatchModal({ isOpen: false, editItem: null })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!fcDispClient) {
                  store.showToast('Please select a client.', 'error');
                  return;
                }
                store.saveForecastDispatch({
                  id: forecastDispatchModal.editItem?.id,
                  storageId: fcDispStorageId || defaultForecastStorageId,
                  date: fcDispDate,
                  client: fcDispClient,
                  vessel: fcDispVessel.trim(),
                  cargoType: fcDispCargoType.trim(),
                  volume: Number(fcDispVolume) || 0,
                });
                setForecastDispatchModal({ isOpen: false, editItem: null });
              }}
              className="p-5 space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Floating Storage
                  </label>
                  <select
                    required
                    value={fcDispStorageId}
                    onChange={(e) => setFcDispStorageId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-900 bg-white"
                  >
                    {storages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Planned Date
                  </label>
                  <input
                    type="date"
                    required
                    value={fcDispDate}
                    onChange={(e) => setFcDispDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cargo Grade
                </label>
                <CargoTypeInput
                  value={fcDispCargoType}
                  onChange={setFcDispCargoType}
                  placeholder="e.g. HSD, MGO..."
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Client / Contractor
                  </label>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setClientModalOpen(true)}
                      className="text-[10px] font-bold text-sky-700 hover:underline flex items-center gap-1"
                    >
                      <Users className="w-3 h-3" />
                      <span>Manage Clients</span>
                    </button>
                  )}
                </div>

                {state.clients.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-amber-300 bg-amber-50 text-xs text-amber-900 space-y-2">
                    <div>
                      No clients available. Click &apos;Add Client&apos; to
                      create one.
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setClientModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Client</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <select
                    required
                    value={fcDispClient}
                    onChange={(e) => setFcDispClient(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold text-slate-900"
                  >
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Receiving Vessel / Unit Name
                </label>
                <input
                  type="text"
                  required
                  value={fcDispVessel}
                  onChange={(e) => setFcDispVessel(e.target.value)}
                  placeholder="e.g. TB HIGHLIGHT / CB PACIFIC"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Planned Distribution Volume (Liters)
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={fcDispVolume}
                  onChange={(e) => setFcDispVolume(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setForecastDispatchModal({ isOpen: false, editItem: null })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={state.clients.length === 0}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50"
                >
                  Save Distribution Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. FORECAST TOP-UP MODAL (DUAL STORAGE) */}
      {forecastTopupModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {forecastTopupModal.editItem
                  ? 'Edit Top-Up Plan (Dual Storage)'
                  : 'Add Top-Up Plan (Dual Storage)'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setForecastTopupModal({ isOpen: false, editItem: null })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fVol =
                  fcTopTarget === 'floating' || fcTopTarget === 'both'
                    ? Number(fcTopFloatingVol) || 0
                    : 0;
                const sVol =
                  fcTopTarget === 'shore' || fcTopTarget === 'both'
                    ? Number(fcTopShoreVol) || 0
                    : 0;
                store.saveForecastTopup({
                  id: forecastTopupModal.editItem?.id,
                  storageId: fcTopStorageId || defaultForecastStorageId,
                  client: fcTopClient,
                  cargoType: fcTopCargoType.trim(),
                  date: fcTopDate,
                  vessel: fcTopVessel.trim(),
                  floatingVolume: fVol,
                  shoreVolume: sVol,
                });
                setForecastTopupModal({ isOpen: false, editItem: null });
              }}
              className="p-5 space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Destination Floating Storage
                  </label>
                  <select
                    required
                    value={fcTopStorageId}
                    onChange={(e) => setFcTopStorageId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    {storages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cargo Owner (Client)
                  </label>
                  <select
                    value={fcTopClient}
                    onChange={(e) => setFcTopClient(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                  >
                    <option value="">-- Select Client --</option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cargo Grade
                </label>
                <CargoTypeInput
                  value={fcTopCargoType}
                  onChange={setFcTopCargoType}
                  placeholder="e.g. HSD, MGO..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Planned Top-Up Date
                </label>
                <input
                  type="date"
                  required
                  value={fcTopDate}
                  onChange={(e) => setFcTopDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Supply Tanker / Carrier Name
                </label>
                <input
                  type="text"
                  required
                  value={fcTopVessel}
                  onChange={(e) => setFcTopVessel(e.target.value)}
                  placeholder="e.g. MT PACIFIC VOYAGER"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Target Storage Facility
                </label>
                <select
                  value={fcTopTarget}
                  onChange={(e) =>
                    setFcTopTarget(
                      e.target.value as 'floating' | 'shore' | 'both'
                    )
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold"
                >
                  <option value="floating">
                    Floating Storage Only ({state.storageConfig.vesselName})
                  </option>
                  <option value="shore">
                    Onshore Tank Only ({state.storageConfig.shoreTankName})
                  </option>
                  <option value="both">
                    Split / Dual Allocation (Floating + Shore Tank)
                  </option>
                </select>
              </div>

              {(fcTopTarget === 'floating' || fcTopTarget === 'both') && (
                <div>
                  <label className="block text-xs font-bold text-teal-800 mb-1">
                    {state.storageConfig.vesselName} Top-Up Volume (Liters)
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={fcTopFloatingVol}
                    onChange={(e) => setFcTopFloatingVol(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                  />
                </div>
              )}

              {(fcTopTarget === 'shore' || fcTopTarget === 'both') && (
                <div>
                  <label className="block text-xs font-bold text-emerald-800 mb-1">
                    {state.storageConfig.shoreTankName} Top-Up Volume (Liters)
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={fcTopShoreVol}
                    onChange={(e) => setFcTopShoreVol(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setForecastTopupModal({ isOpen: false, editItem: null })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-teal-700 hover:bg-teal-800"
                >
                  Save Top-Up Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 10. FLOATING STORAGE INTERACTIVE ACTION CHOOSER MODAL */}
      {floatingChooserModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Select Forecast Action
                </h3>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Date:{' '}
                  <span className="font-bold text-sky-700">
                    {floatingChooserModal.date}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFloatingChooserModal({ isOpen: false, date: '' })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Choose the forecast operation to record for{' '}
                <span className="font-bold text-slate-900">
                  {state.storageConfig.vesselName}
                </span>
                :
              </p>

              <button
                type="button"
                onClick={() => {
                  const dt = floatingChooserModal.date;
                  const cli =
                    floatingChooserModal.preselectedClient ||
                    state.clients[0]?.name ||
                    '';
                  setFloatingChooserModal({ isOpen: false, date: '' });
                  setForecastDispatchModal({
                    isOpen: true,
                    editItem: null,
                    defaultDate: dt,
                    defaultClient: cli,
                  });
                }}
                className="w-full p-3.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-left transition flex items-center gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <Fuel className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-amber-950">
                    Add Client Distribution
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Schedule fuel dispatch to a client vessel
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const dt = floatingChooserModal.date;
                  setFloatingChooserModal({ isOpen: false, date: '' });
                  setForecastTopupModal({
                    isOpen: true,
                    editItem: null,
                    defaultDate: dt,
                    defaultTarget: 'floating',
                  });
                }}
                className="w-full p-3.5 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-left transition flex items-center gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                  <Ship className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-teal-950">
                    Add Inbound Top-Up
                  </div>
                  <div className="text-[11px] text-teal-800">
                    Schedule cargo replenishment for storage
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. RECORD MANAGE MODAL (EDIT / DELETE / ADD ANOTHER) */}
      {recordManageModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Manage Scheduled Record
                </h3>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Date: {recordManageModal.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRecordManageModal({
                    isOpen: false,
                    type: 'dispatch',
                    id: '',
                    date: '',
                  })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {recordManageModal.type === 'dispatch' ? (
                (() => {
                  const item = state.forecastDispatches.find(
                    (d) => d.id === recordManageModal.id
                  );
                  if (!item) return null;
                  return (
                    <>
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                        <div>
                          <span className="text-slate-500">Client:</span>{' '}
                          <span className="font-bold text-slate-900">
                            {item.client}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Vessel:</span>{' '}
                          <span className="font-bold text-slate-900">
                            {item.vessel}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Volume:</span>{' '}
                          <span className="font-mono font-bold text-amber-700">
                            {formatNumber(item.volume)} L
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRecordManageModal({
                              isOpen: false,
                              type: 'dispatch',
                              id: '',
                              date: '',
                            });
                            setForecastDispatchModal({
                              isOpen: true,
                              editItem: item,
                            });
                          }}
                          className="py-2.5 px-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              const idToDelete = item.id;
                              setRecordManageModal({
                                isOpen: false,
                                type: 'dispatch',
                                id: '',
                                date: '',
                              });
                              store.openConfirm(
                                'Delete Scheduled Distribution',
                                `Remove ${item.vessel} (${formatNumber(
                                  item.volume
                                )} L) on ${item.date}?`,
                                () => store.deleteForecastDispatch(idToDelete),
                                'Delete'
                              );
                            }}
                            className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const idToExecute = item.id;
                          setRecordManageModal({
                            isOpen: false,
                            type: 'dispatch',
                            id: '',
                            date: '',
                          });
                          store.openConfirm(
                            'Execute Forecast Distribution as Actual Dispatch',
                            `Record ${item.vessel} (${formatNumber(
                              item.volume
                            )} L for ${item.client}) on ${
                              item.date
                            } into actual Daily Bunker Dispatch Log and deduct from live Book ROB?`,
                            () => store.executeForecastDispatch(idToExecute),
                            'Record Actual'
                          );
                        }}
                        className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Record as Actual Dispatch</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const dt = recordManageModal.date;
                          const cli =
                            recordManageModal.clientHint || item.client;
                          setRecordManageModal({
                            isOpen: false,
                            type: 'dispatch',
                            id: '',
                            date: '',
                          });
                          setForecastDispatchModal({
                            isOpen: true,
                            editItem: null,
                            defaultDate: dt,
                            defaultClient: cli,
                          });
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                      >
                        + Add Another Distribution on {recordManageModal.date}
                      </button>
                    </>
                  );
                })()
              ) : (
                (() => {
                  const item = state.forecastTopups.find(
                    (t) => t.id === recordManageModal.id
                  );
                  if (!item) return null;
                  return (
                    <>
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                        <div>
                          <span className="text-slate-500">Vessel:</span>{' '}
                          <span className="font-bold text-slate-900">
                            {item.vessel}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Floating Vol:</span>{' '}
                          <span className="font-mono font-bold text-teal-700">
                            +{formatNumber(item.floatingVolume)} L
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Shore Vol:</span>{' '}
                          <span className="font-mono font-bold text-emerald-700">
                            +{formatNumber(item.shoreVolume)} L
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRecordManageModal({
                              isOpen: false,
                              type: 'topup',
                              id: '',
                              date: '',
                            });
                            setForecastTopupModal({
                              isOpen: true,
                              editItem: item,
                            });
                          }}
                          className="py-2.5 px-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              const idToDelete = item.id;
                              setRecordManageModal({
                                isOpen: false,
                                type: 'topup',
                                id: '',
                                date: '',
                              });
                              store.openConfirm(
                                'Delete Scheduled Top-Up',
                                `Remove scheduled top-up for ${item.vessel} on ${item.date}?`,
                                () => store.deleteForecastTopup(idToDelete),
                                'Delete'
                              );
                            }}
                            className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const idToExecute = item.id;
                          setRecordManageModal({
                            isOpen: false,
                            type: 'topup',
                            id: '',
                            date: '',
                          });
                          store.openConfirm(
                            'Execute Forecast Top-Up as Actual Replenishment',
                            `Record top-up from ${item.vessel} (Floating: +${formatNumber(
                              item.floatingVolume
                            )} L, Shore: +${formatNumber(
                              item.shoreVolume
                            )} L) on ${
                              item.date
                            } into actual storage inventory?`,
                            () => store.executeForecastTopup(idToExecute),
                            'Receive Actual'
                          );
                        }}
                        className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Record as Actual Top-Up Received</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const dt = recordManageModal.date;
                          setRecordManageModal({
                            isOpen: false,
                            type: 'topup',
                            id: '',
                            date: '',
                          });
                          setForecastTopupModal({
                            isOpen: true,
                            editItem: null,
                            defaultDate: dt,
                            defaultTarget: 'floating',
                          });
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                      >
                        + Add Another Top-Up on {recordManageModal.date}
                      </button>
                    </>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}

      {/* 12. CUSTOM CONFIRMATION MODAL */}
      {confirmDialog.isOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmDialog.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeConfirm}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDialog.onConfirm) {
                    confirmDialog.onConfirm();
                  }
                  closeConfirm();
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700"
              >
                {confirmDialog.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12.5 ADD / EDIT FLOATING STORAGE MODAL */}
      {storageModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Ship className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  {storageModal.editItem
                    ? `Edit Floating Storage — ${storageModal.editItem.name}`
                    : 'Add Floating Storage'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  setStorageModal({ isOpen: false, editItem: null })
                }
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clientInitialRobs: Record<string, number> = {};
                let clientSum = 0;
                Object.entries(stgClientOpenings).forEach(([k, v]) => {
                  const num = Math.max(0, Number(v) || 0);
                  if (num > 0) {
                    clientInitialRobs[k] = num;
                    clientSum += num;
                  }
                });
                const saved = store.saveStorage({
                  id: storageModal.editItem?.id,
                  name: stgName.trim(),
                  totalCapacity: Math.max(0, Number(stgCapacity) || 0),
                  deadstock: Math.max(0, Number(stgDeadstock) || 0),
                  initialOpeningRob: Math.max(
                    Number(stgOpeningRob) || 0,
                    clientSum
                  ),
                  clientInitialRobs,
                  cargoType: stgCargoType.trim(),
                  location: stgLocation.trim(),
                });
                if (saved) {
                  setStorageModal({ isOpen: false, editItem: null });
                }
              }}
              className="p-5 space-y-4 overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Storage Vessel / Facility Name *
                </label>
                <input
                  type="text"
                  required
                  value={stgName}
                  onChange={(e) => setStgName(e.target.value)}
                  placeholder="e.g. SPOB TRANS BILGIT / LCT SAMUDERA 2"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Maximum Capacity (Liters) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={stgCapacity}
                    onChange={(e) => setStgCapacity(e.target.value)}
                    placeholder="5000000"
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cargo Grade
                  </label>
                  <CargoTypeInput
                    value={stgCargoType}
                    onChange={setStgCargoType}
                    placeholder="e.g. HSD, MGO..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deadstock Floor (Liters)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stgDeadstock}
                    onChange={(e) => setStgDeadstock(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Initial Opening ROB Total (Liters)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stgOpeningRob}
                    onChange={(e) => setStgOpeningRob(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Location / Berth Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={stgLocation}
                  onChange={(e) => setStgLocation(e.target.value)}
                  placeholder="e.g. Tangguh Jetty 2 / Offshore Anchorage"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              {/* Optional Per-Client Initial Opening ROB Allocation */}
              {state.clients.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      Client Opening ROB Allocation (Optional)
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      Total:{' '}
                      {formatNumber(
                        Object.values(stgClientOpenings).reduce(
                          (acc, v) => acc + Math.max(0, Number(v) || 0),
                          0
                        )
                      )}{' '}
                      L
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {state.clients.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: c.color }}
                          />
                          <span className="font-bold text-slate-700 truncate">
                            {c.name}
                          </span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={stgClientOpenings[c.name] ?? ''}
                          onChange={(e) =>
                            setStgClientOpenings((prev) => ({
                              ...prev,
                              [c.name]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="w-28 px-2 py-1 text-right font-mono text-xs rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    If specified, total Opening ROB will be at least the sum of
                    all client opening balances on this storage.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setStorageModal({ isOpen: false, editItem: null })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-700 hover:bg-sky-800"
                >
                  {storageModal.editItem ? 'Save Changes' : 'Add Storage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 12.6 DISPATCH TRANSACTION DOCUMENTS ARCHIVE MODAL */}
      {dispatchDocsModal.isOpen && dispatchDocsModal.record && (() => {
        const rec =
          state.bunkerings.find((b) => b.id === dispatchDocsModal.record?.id) ||
          dispatchDocsModal.record;
        const uploadedList = collectDispatchDocuments(rec.documents);
        const slots: {
          key: keyof DispatchDocuments;
          slot: 'REQ' | 'PRM' | 'BDN';
          label: string;
        }[] = [
          { key: 'bunkerRequest', slot: 'REQ', label: '1. Bunker Request Form' },
          { key: 'bunkerPermit', slot: 'PRM', label: '2. Bunker Permit' },
          {
            key: 'bdn',
            slot: 'BDN',
            label: '3. BDN (Bunker Delivery Note)',
          },
        ];

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-sky-700" />
                    <span>Dispatch Transaction Documents</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {rec.date} • {rec.contractor} • {rec.vesselName} (
                    {formatNumber(rec.volume)} L)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDispatchDocsModal({ isOpen: false, record: null })
                  }
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3">
                {slots.map(({ key, slot, label }) => {
                  const doc = rec.documents?.[key];
                  const canPreview = Boolean(
                    doc?.dataUrl &&
                      (doc.mimeType?.startsWith('image/') ||
                        doc.mimeType === 'application/pdf' ||
                        /\.(pdf|jpg|jpeg|png)$/i.test(doc.name || ''))
                  );

                  return (
                    <div
                      key={key}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                              doc?.dataUrl
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {slot}
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            {label}
                          </span>
                        </div>
                        {doc?.dataUrl ? (
                          <div className="text-[11px] text-slate-600 mt-1 truncate">
                            {doc.name} ({formatFileSize(doc.size)})
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400 italic mt-1">
                            Not uploaded yet
                          </div>
                        )}
                      </div>

                      {doc?.dataUrl && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canPreview && (
                            <button
                              type="button"
                              onClick={() =>
                                setDocPreviewModal({
                                  isOpen: true,
                                  title: `${label} — ${doc.name}`,
                                  dataUrl: doc.dataUrl,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadSingleDocument(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                  {canEditOperations ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDispatchDocsModal({ isOpen: false, record: null });
                        setDispatchModal({ isOpen: true, editItem: rec });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload / Manage Documents</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    {uploadedList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          downloadDocumentsAsZip(
                            uploadedList.map((item) => ({
                              name: `${item.slot}_${item.doc.name}`,
                              dataUrl: item.doc.dataUrl,
                            })),
                            `Dispatch_Docs_${rec.date}_${rec.contractor}_${rec.vesselName}.zip`
                          );
                          store.showToast(
                            `Downloading archive (${uploadedList.length} document${uploadedList.length > 1 ? 's' : ''})...`,
                            'success'
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          Download All ({uploadedList.length})
                          {uploadedList.length > 1 ? ' .zip' : ''}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDispatchDocsModal({ isOpen: false, record: null })
                      }
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 13. TOAST NOTIFICATIONS CONTAINER */}
      <div className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => {
          const bg =
            t.type === 'success'
              ? 'bg-emerald-800 text-white border-emerald-700'
              : t.type === 'error'
              ? 'bg-rose-800 text-white border-rose-700'
              : t.type === 'warning'
              ? 'bg-amber-700 text-white border-amber-600'
              : 'bg-slate-900 text-white border-slate-700';

          return (
            <div
              key={t.id}
              onClick={() => removeToast(t.id)}
              className={`pointer-events-auto px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition ${bg}`}
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : t.type === 'error' || t.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-sky-300 shrink-0" />
              )}
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}


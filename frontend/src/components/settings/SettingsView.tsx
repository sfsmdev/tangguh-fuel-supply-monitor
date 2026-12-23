'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import {
  calculateSummary,
  formatNumber,
  getWITIsoDate,
} from '@backend/index';
import {
  exportFullReportToExcel,
  printExecutivePdfReport,
} from '@/lib/exportUtils';
import {
  Settings,
  Users,
  FileSpreadsheet,
  FileText,
  Download,
  Upload,
  Trash2,
  Save,
  Plus,
  Pencil,
  Ship,
} from 'lucide-react';

export function SettingsView() {
  const {
    state,
    updateStorageConfig,
    setStorageModal,
    deleteStorage,
    setClientModalOpen,
    restoreFullState,
    resetAllData,
    openConfirm,
    showToast,
  } = useAppStore();

  const summary = calculateSummary(state, 'ALL');

  const [shoreTankName, setShoreTankName] = useState(
    state.storageConfig.shoreTankName
  );
  const [shoreTankInitialRob, setShoreTankInitialRob] = useState(
    String(state.storageConfig.shoreTankInitialRob)
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShoreTankName(state.storageConfig.shoreTankName);
    setShoreTankInitialRob(String(state.storageConfig.shoreTankInitialRob));
  }, [state.storageConfig]);

  const handleSaveShore = (e: React.FormEvent) => {
    e.preventDefault();
    updateStorageConfig({
      shoreTankName: shoreTankName.trim() || 'SHORE TANK COMBO',
      shoreTankInitialRob: Math.max(0, Number(shoreTankInitialRob) || 0),
    });
  };

  const handleBackupJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Tangguh_Fuel_State_Backup_${getWITIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON database backup downloaded.', 'success');
  };

  const handleRestoreJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        restoreFullState(parsed);
      } catch {
        showToast('Invalid JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Multi-Floating Storage &amp; System Configuration
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Samudera Energi Tangguh — Manage floating storages, onshore tank
          specifications, client master list, and database maintenance
        </p>
      </div>

      {/* Admin Client Management Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Centralized Client Master Management (Full CRUD)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Currently registered clients:{' '}
              <span className="font-mono font-bold text-slate-800">
                {state.clients.length}
              </span>
              . Changes synchronize across Multi-Storage ROB, Top-Up, Dispatch,
              and Forecast Matrix.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setClientModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-sm transition shrink-0"
        >
          <Users className="w-4 h-4" />
          <span>Manage Clients</span>
        </button>
      </div>

      {/* Multi-Floating Storages CRUD Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Ship className="w-4 h-4 text-sky-600" />
              <span>
                Floating Storages ({summary.storageSummaries.length} Units)
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              Add and manage unlimited floating storage vessels or facilities
              dynamically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStorageModal({ isOpen: true, editItem: null })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Floating Storage</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {summary.storageSummaries.map((st) => {
            const raw = (state.storages || []).find((s) => s.id === st.id);
            return (
              <div
                key={st.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {st.name}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {st.location || 'Location not specified'}
                      </p>
                    </div>
                    {st.cargoType && (
                      <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold shrink-0">
                        {st.cargoType}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-3 text-[11px] font-mono">
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="text-slate-400 block">Capacity</span>
                      <span className="font-bold text-slate-800">
                        {formatNumber(st.totalCapacity)} L
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="text-slate-400 block">Book ROB</span>
                      <span className="font-bold text-sky-700">
                        {formatNumber(st.bookRob)} L
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="text-slate-400 block">Opening</span>
                      <span className="font-bold text-slate-700">
                        {formatNumber(st.initialRob)} L
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="text-slate-400 block">Deadstock</span>
                      <span className="font-bold text-slate-700">
                        {formatNumber(st.deadstock)} L
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() =>
                      raw && setStorageModal({ isOpen: true, editItem: raw })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold transition"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {summary.storageSummaries.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        openConfirm(
                          'Delete Floating Storage',
                          `Delete floating storage "${st.name}"? Ensure no active transactions or forecasts are linked to this storage.`,
                          () => deleteStorage(st.id),
                          'Delete'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Onshore Tank Specs (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2 mb-4">
            <Settings className="w-4 h-4 text-sky-600" />
            <span>Onshore Tank (Shore Tank) Specifications</span>
          </h2>

          <form onSubmit={handleSaveShore} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Shore Tank Name
                </label>
                <input
                  type="text"
                  required
                  value={shoreTankName}
                  onChange={(e) => setShoreTankName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Shore Tank Baseline ROB (Liters)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={shoreTankInitialRob}
                  onChange={(e) => setShoreTankInitialRob(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition"
              >
                <Save className="w-4 h-4" />
                <span>Save Shore Tank Settings</span>
              </button>
            </div>
          </form>
        </div>

        {/* Reports & Database Maintenance (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-800 mb-2">
            Reports &amp; Database Maintenance
          </h2>

          <button
            type="button"
            onClick={() => exportFullReportToExcel(state)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Full Report (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => printExecutivePdfReport(state, 'ALL')}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition shadow-xs"
          >
            <FileText className="w-4 h-4 text-rose-400" />
            <span>Print / Save PDF Summary</span>
          </button>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleBackupJson}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Restore JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleRestoreJsonFile}
              className="hidden"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              openConfirm(
                'Reset All Operational Data',
                'Clear ALL storages (reset to default), clients, dispatches, top-ups, soundings, and forecasts?',
                () => resetAllData(),
                'Reset System'
              )
            }
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition mt-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Factory Reset Database</span>
          </button>
        </div>
      </div>
    </section>
  );
}

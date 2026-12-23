'use client';

import React from 'react';
import { useAppStore } from '@/store/useAppStore';
import { calculateSummary, formatNumber } from '@backend/index';

export function HullVisualizer() {
  const {
    state,
    currentUser,
    selectedStorageId,
    setSelectedStorageId,
    setStorageModal,
  } = useAppStore();

  const summary = calculateSummary(state, selectedStorageId);
  const canManageStorage = Boolean(
    currentUser?.canManageStorage || currentUser?.roleCode === 'admin'
  );

  const isAll = selectedStorageId === 'ALL';
  const activeStorage = isAll
    ? null
    : (state.storages || []).find((s) => s.id === selectedStorageId) || null;

  const capacity = Math.max(1, Number(summary.totalCapacity) || 5000000);
  const deadstock = Math.max(0, Number(summary.deadstock) || 0);
  const currentRob = Math.max(0, summary.bookRob);
  const usableRob = Math.max(0, currentRob - deadstock);

  const fillPct = Math.min(100, Math.max(0, (currentRob / capacity) * 100));
  const deadstockPct = Math.min(100, Math.max(0, (deadstock / capacity) * 100));

  let statusLabel = 'SAFE LEVEL';
  let statusClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (summary.bookRob < 0) {
    statusLabel = 'NEGATIVE BOOK ROB';
    statusClass = 'bg-rose-100 text-rose-800 border-rose-300';
  } else if (currentRob > capacity) {
    statusLabel = 'OVER CAPACITY';
    statusClass = 'bg-rose-100 text-rose-800 border-rose-300';
  } else if (deadstock > 0 && currentRob <= deadstock) {
    statusLabel = 'AT / BELOW DEADSTOCK';
    statusClass = 'bg-amber-100 text-amber-800 border-amber-300';
  }

  const latestSoundingObj = summary.latestSoundingObj;
  const fwdDraft =
    latestSoundingObj?.draftFwd !== undefined &&
    latestSoundingObj?.draftFwd !== null
      ? `${latestSoundingObj.draftFwd} m`
      : '-- m';
  const aftDraft =
    latestSoundingObj?.draftAft !== undefined &&
    latestSoundingObj?.draftAft !== null
      ? `${latestSoundingObj.draftAft} m`
      : '-- m';

  const headerTitle = activeStorage
    ? activeStorage.name
    : `All Floating Storages (${summary.storageSummaries.length} Units)`;
  const cargoLabel = activeStorage?.cargoType?.trim() || 'multi-cargo fuel';

  return (
    <div className="w-full bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <i className="fa-solid fa-water text-sky-500" />
            <span>Floating Storage Tanker Hull Cross-Section</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dynamic <span className="font-semibold text-slate-700">{cargoLabel}</span> liquid level relative to total storage capacity.
            {activeStorage?.location && (
              <span className="ml-1.5 text-slate-600">
                • <i className="fa-solid fa-location-dot text-[10px] mr-0.5" />
                {activeStorage.location}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeStorage && canManageStorage && (
            <button
              type="button"
              onClick={() =>
                setStorageModal({ isOpen: true, editItem: activeStorage })
              }
              className="text-[11px] font-bold px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              title="Edit Storage"
            >
              <i className="fa-solid fa-pen mr-1" />
              Edit
            </button>
          )}
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusClass}`}
          >
            {statusLabel}
          </span>
          <span className="font-mono text-sm font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
            {fillPct.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Hull Simulation Diagram */}
      <div className="bg-gradient-to-b from-sky-50 to-slate-100 border border-slate-200 rounded-xl p-4 sm:p-6 my-2 relative overflow-hidden flex flex-col items-center">
        {/* Superstructure / Wheelhouse Deck Structure */}
        <div className="flex flex-col items-end w-full max-w-md pr-10">
          <div className="w-1.5 h-3 bg-slate-500 rounded-t mr-7" />
          <div className="w-8 h-1 bg-slate-600 rounded mr-4" />
          <div className="bg-slate-700 text-white text-[9px] font-mono font-bold px-3 py-1 rounded-t border-b border-slate-600 flex items-center space-x-1 shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>BRIDGE / ACCOM</span>
          </div>
          <div className="w-28 h-6 bg-slate-300 border-x border-slate-400 flex items-center justify-around px-2">
            <div className="w-2 h-2 rounded bg-sky-200 border border-slate-500" />
            <div className="w-2 h-2 rounded bg-sky-200 border border-slate-500" />
            <div className="w-2 h-2 rounded bg-sky-200 border border-slate-500" />
          </div>
        </div>

        {/* Main Hull Tank Container */}
        <div className="w-full max-w-md relative">
          {/* Deck Line */}
          <div className="w-full h-3 bg-slate-800 rounded-t-sm flex items-center justify-between px-3 text-[9px] font-mono text-slate-300">
            <span className="truncate">{headerTitle}</span>
            <span className="shrink-0 ml-2">
              {activeStorage?.cargoType
                ? activeStorage.cargoType.toUpperCase()
                : 'STORAGE CARGO TANK'}
            </span>
          </div>

          {/* Hull Tank Cross Section Polygon */}
          <div className="w-full h-44 sm:h-52 bg-slate-800 p-2 hull-mask relative shadow-inner">
            <div className="w-full h-full bg-slate-900 relative rounded-b-xl overflow-hidden flex flex-col justify-end">
              <div className="absolute inset-0 grid grid-rows-4 pointer-events-none z-10 border-dashed border-slate-700/60 opacity-60">
                <div className="border-b border-slate-700/60 flex items-end justify-between px-2 text-[9px] font-mono text-slate-400">
                  <span>75%</span>
                  <span>HIGH LVL</span>
                </div>
                <div className="border-b border-slate-700/60 flex items-end justify-between px-2 text-[9px] font-mono text-slate-400">
                  <span>50%</span>
                  <span>MID TANK</span>
                </div>
                <div className="border-b border-slate-700/60 flex items-end justify-between px-2 text-[9px] font-mono text-slate-400">
                  <span>25%</span>
                  <span>LOW LVL</span>
                </div>
                <div className="flex items-end justify-between px-2 text-[9px] font-mono text-amber-400">
                  <span>DEADSTOCK</span>
                  <span>BASE</span>
                </div>
              </div>

              <div
                style={{ height: `${deadstockPct}%` }}
                className="absolute bottom-0 inset-x-0 bg-rose-500/20 border-t border-rose-500/40 z-10 pointer-events-none flex items-center justify-center"
              >
                <span className="text-[9px] font-mono text-rose-300 bg-rose-950/80 px-1 rounded">
                  Deadstock
                </span>
              </div>

              <div
                style={{ height: `${fillPct}%` }}
                className="w-full bg-gradient-to-t from-amber-600 via-amber-500 to-amber-400 transition-all duration-700 ease-out relative liquid-wave"
              >
                <div className="absolute -top-1.5 inset-x-0 h-2 bg-amber-300/60 rounded-full blur-[1px]" />
                <div className="absolute top-1 right-2 text-[10px] font-mono font-bold text-amber-950/80">
                  {formatNumber(currentRob)} L
                </div>
              </div>
            </div>
          </div>

          <div className="w-2/5 h-1.5 bg-slate-600 mx-auto rounded-b" />

          <div className="absolute -left-6 bottom-4 text-[9px] font-mono text-slate-500 flex flex-col items-center">
            <span>FWD</span>
            <span>{fwdDraft}</span>
          </div>
          <div className="absolute -right-6 bottom-4 text-[9px] font-mono text-slate-500 flex flex-col items-center">
            <span>AFT</span>
            <span>{aftDraft}</span>
          </div>
        </div>
      </div>

      {/* Multi-Storage Quick Comparison Grid when viewing ALL */}
      {isAll && summary.storageSummaries.length > 1 && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {summary.storageSummaries.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedStorageId(st.id)}
              className="text-left p-3 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 transition"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800 truncate">
                  {st.name}
                </span>
                <span className="font-mono font-bold text-sky-700 shrink-0">
                  {st.fillPct.toFixed(0)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500 mt-0.5">
                <span className="truncate">
                  {st.cargoType || 'Unspecified Cargo'}
                  {st.location ? ` • ${st.location}` : ''}
                </span>
                <span className="font-mono font-semibold text-slate-700 shrink-0 ml-2">
                  {formatNumber(st.bookRob)} / {formatNumber(st.totalCapacity)} L
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all"
                  style={{ width: `${st.fillPct}%` }}
                />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Hull Footer Metrics */}
      <div className="grid grid-cols-2 gap-3 pt-3 text-center text-xs">
        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
            Total Capacity
          </span>
          <span className="font-mono font-bold text-slate-800">
            {formatNumber(capacity)} L
          </span>
        </div>
        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
            Usable ROB
          </span>
          <span className="font-mono font-bold text-emerald-600">
            {formatNumber(usableRob)} L
          </span>
        </div>
      </div>
    </div>
  );
}

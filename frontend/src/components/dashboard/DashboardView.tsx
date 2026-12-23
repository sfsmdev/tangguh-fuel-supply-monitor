'use client';

import React from 'react';
import { useAppStore } from '@/store/useAppStore';
import { calculateSummary, formatNumber } from '@backend/index';
import { printExecutivePdfReport } from '@/lib/exportUtils';
import { HullVisualizer } from './HullVisualizer';
import {
  ContractorDistributionCard,
  DispatchTrendlineCard,
} from './DashboardCharts';

export function DashboardView() {
  const {
    state,
    currentUser,
    selectedStorageId,
    setSelectedStorageId,
    setStorageModal,
    setTopupModal,
    setDispatchModal,
    setQuickRobModalOpen,
    setClientModalOpen,
  } = useAppStore();

  const summary = calculateSummary(state, selectedStorageId);
  const canEdit = Boolean(
    currentUser?.canEditOperations || currentUser?.roleCode === 'admin'
  );
  const canManageStorage = Boolean(
    currentUser?.canManageStorage || currentUser?.roleCode === 'admin'
  );

  const isAll = selectedStorageId === 'ALL';
  const activeStorage = isAll
    ? null
    : (state.storages || []).find((s) => s.id === selectedStorageId) || null;

  let varianceBadgeText = '--';
  let varianceBadgeClass =
    'font-mono font-bold px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-500';
  if (summary.latestSounding !== null && summary.variance !== null) {
    const sign = summary.variance >= 0 ? '+' : '';
    varianceBadgeText = `${sign}${formatNumber(summary.variance)} L (${
      summary.variance >= 0 ? 'Gain' : 'Loss'
    })`;
    varianceBadgeClass =
      summary.variance >= 0
        ? 'font-mono font-bold px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800'
        : 'font-mono font-bold px-1.5 py-0.5 rounded text-[10px] bg-rose-100 text-rose-800';
  }

  const totalPositiveClientRob = state.clients.reduce(
    (acc, c) => acc + Math.max(0, summary.clientStocks[c.name]?.remainingRob || 0),
    0
  );

  return (
    <section className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Real-Time Fuel Monitoring Dashboard
            </h1>
            {activeStorage?.cargoType && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-sky-100 text-sky-800 border border-sky-300">
                {activeStorage.cargoType}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Live reconciliation of Floating Storage ROB, Client Stock Balances,
            Bunker Dispatches, and Cargo Reception.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() =>
                  setTopupModal({
                    isOpen: true,
                    editItem: null,
                    defaultStatus: 'Completed',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition"
                title="Record an inbound replenishment directly into storage"
              >
                <i className="fa-solid fa-ship" />
                <span>Entry Cargo Top-Up Received</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDispatchModal({ isOpen: true, editItem: null })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition"
                title="Record an offshore bunker dispatch directly"
              >
                <i className="fa-solid fa-gas-pump" />
                <span>Entry Total Bunker Dispatched</span>
              </button>

              <button
                type="button"
                onClick={() => setQuickRobModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-semibold border border-sky-200 transition"
              >
                <i className="fa-solid fa-pen-to-square" />
                <span>Edit Initial ROB</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => printExecutivePdfReport(state, selectedStorageId)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-white hover:bg-slate-900 text-xs font-semibold shadow-xs transition"
          >
            <i className="fa-solid fa-file-pdf text-rose-400" />
            <span>Export PDF Summary</span>
          </button>
        </div>
      </div>

      {/* Multi-Floating Storage Selector Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1.5">
            <i className="fa-solid fa-layer-group text-sky-600" />
            <span>Storage:</span>
          </span>

          <button
            type="button"
            onClick={() => setSelectedStorageId('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 flex items-center gap-1.5 ${
              isAll
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>All Storages</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                isAll ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {summary.storageSummaries.length}
            </span>
          </button>

          {summary.storageSummaries.map((st) => {
            const active = selectedStorageId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStorageId(st.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 flex items-center gap-2 ${
                  active
                    ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50 hover:border-sky-200'
                }`}
              >
                <i className="fa-solid fa-ship text-[11px]" />
                <span>{st.name}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-sky-100 text-sky-800'
                  }`}
                >
                  {st.fillPct.toFixed(0)}%
                </span>
              </button>
            );
          })}
        </div>

        {canManageStorage && (
          <button
            type="button"
            onClick={() => setStorageModal({ isOpen: true, editItem: null })}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold transition shrink-0"
          >
            <i className="fa-solid fa-plus" />
            <span>Add Floating Storage</span>
          </button>
        )}
      </div>

      {/* 4 KPI Performance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Initial Opening ROB */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-sky-300 transition relative overflow-hidden group">
          <div className="absolute -right-3 -top-3 w-14 h-14 bg-sky-50 rounded-full flex items-center justify-center text-sky-300 group-hover:scale-110 transition">
            <i className="fa-solid fa-box-archive text-xl" />
          </div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>Initial Opening ROB</span>
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-slate-900 mt-2">
            {formatNumber(summary.initialRob)} L
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {activeStorage
              ? activeStorage.name
              : `Combined (${summary.storageSummaries.length} Storages)`}
          </div>
        </div>

        {/* Card 2: Total Top-Up */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-300 transition relative overflow-hidden group">
          <div className="absolute -right-3 -top-3 w-14 h-14 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-300 group-hover:scale-110 transition">
            <i className="fa-solid fa-ship text-xl" />
          </div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Cargo Top-Up Received
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-emerald-700 mt-2">
            {formatNumber(summary.totalTopup)} L
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.completedTopupCount} Completed Voyages
          </div>
        </div>

        {/* Card 3: Bunker Dispatched */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-amber-300 transition relative overflow-hidden group">
          <div className="absolute -right-3 -top-3 w-14 h-14 bg-amber-50 rounded-full flex items-center justify-center text-amber-300 group-hover:scale-110 transition">
            <i className="fa-solid fa-gas-pump text-xl" />
          </div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Total Bunker Dispatched
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-amber-600 mt-2">
            {formatNumber(summary.totalDispatched)} L
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Today:{' '}
            <span className="font-bold text-slate-700">
              {formatNumber(summary.todayDispatched)} L
            </span>
          </div>
        </div>

        {/* Card 4: Book ROB vs Physical Sounding & Variance */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-blue-300 transition relative overflow-hidden group">
          <div className="absolute -right-3 -top-3 w-14 h-14 bg-sky-50 rounded-full flex items-center justify-center text-sky-400 group-hover:scale-110 transition">
            <i className="fa-solid fa-scale-balanced text-xl" />
          </div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Total ROB (Book ROB)
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-slate-900 mt-2">
            {formatNumber(summary.bookRob)} L
          </div>
          <div className="flex items-center justify-between text-xs mt-1 border-t border-slate-100 pt-1">
            <span className="text-slate-500 text-[11px]">
              Sounding:{' '}
              <span className="font-mono font-semibold">
                {summary.latestSounding !== null
                  ? `${formatNumber(summary.latestSounding)} L`
                  : 'No records'}
              </span>
            </span>
            <span className={varianceBadgeClass}>{varianceBadgeText}</span>
          </div>
        </div>
      </div>

      {/* Per-Client Stock Breakdown Overview */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <i className="fa-solid fa-users text-sky-600" />
              <span>
                Client Inventory Balance Breakdown (
                {activeStorage ? activeStorage.name : 'All Storages'})
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              Per-client ROB inventory ledger: Opening ROB + Completed Top-Up
              − Dispatched Volume.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
              Total Allocated: {formatNumber(totalPositiveClientRob)} L
            </span>
            {canManageStorage && (
              <button
                type="button"
                onClick={() => setClientModalOpen(true)}
                className="text-sky-700 hover:text-sky-900 font-bold"
              >
                <i className="fa-solid fa-users-gear mr-1" />
                Manage Clients
              </button>
            )}
          </div>
        </div>

        {state.clients.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
            No clients registered yet. Add a client to begin tracking per-client
            cargo inventory balances.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {state.clients.map((client) => {
              const stock = summary.clientStocks[client.name] || {
                clientName: client.name,
                openingRob: 0,
                totalTopup: 0,
                totalDispatched: 0,
                remainingRob: 0,
              };
              const sharePct =
                summary.totalCapacity > 0
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        (Math.max(0, stock.remainingRob) /
                          summary.totalCapacity) *
                          100
                      )
                    )
                  : 0;
              return (
                <div
                  key={client.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-sky-300 transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: client.color }}
                      />
                      <span className="text-xs font-extrabold text-slate-800 truncate">
                        {client.name}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {sharePct.toFixed(1)}% cap
                    </span>
                  </div>

                  <div
                    className={`text-lg font-mono font-black ${
                      stock.remainingRob < 0
                        ? 'text-rose-600'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatNumber(stock.remainingRob)} L
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                    Remaining ROB
                  </div>

                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mb-2">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${sharePct}%`,
                        backgroundColor: client.color,
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono pt-1.5 border-t border-slate-200/70">
                    <div>
                      <span className="text-slate-400 block">Open</span>
                      <span className="font-bold text-slate-700">
                        {formatNumber(stock.openingRob)}
                      </span>
                    </div>
                    <div>
                      <span className="text-emerald-600 block">Top-Up</span>
                      <span className="font-bold text-emerald-700">
                        +{formatNumber(stock.totalTopup)}
                      </span>
                    </div>
                    <div>
                      <span className="text-amber-600 block">Out</span>
                      <span className="font-bold text-amber-700">
                        -{formatNumber(stock.totalDispatched)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ship Visualizer (7 cols) & Client Stock/Share (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex">
          <HullVisualizer />
        </div>
        <div className="lg:col-span-5 flex">
          <ContractorDistributionCard />
        </div>
      </div>

      {/* 14-Day Bunker Dispatch Trendline */}
      <DispatchTrendlineCard />
    </section>
  );
}

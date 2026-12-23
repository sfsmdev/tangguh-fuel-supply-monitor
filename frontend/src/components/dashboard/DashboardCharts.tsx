'use client';

import React, { useState } from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Filler,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import { useAppStore } from '@/store/useAppStore';
import {
  calculateSummary,
  formatNumber,
  getNowWIT,
  resolveRecordStorageId,
  resolveStorages,
} from '@backend/index';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Filler
);

export function ContractorDistributionCard() {
  const { state, currentUser, selectedStorageId, setClientModalOpen } =
    useAppStore();
  const [chartMode, setChartMode] = useState<'stock' | 'dispatched'>('stock');

  const summary = calculateSummary(state, selectedStorageId);
  const canManageClients = Boolean(
    currentUser?.canManageClients ||
      currentUser?.roleCode === 'admin' ||
      currentUser?.canEdit ||
      currentUser?.canEditForecast ||
      currentUser?.canEditOperations
  );

  const clientValues = state.clients.map((c) => {
    if (chartMode === 'stock') {
      return Math.max(0, summary.clientStocks[c.name]?.remainingRob || 0);
    }
    return summary.clientTotals[c.name] || 0;
  });
  const totalChartValue = clientValues.reduce((a, b) => a + b, 0);

  const doughnutData = {
    labels: state.clients.map((c) => c.name),
    datasets: [
      {
        data: clientValues,
        backgroundColor: state.clients.map((c) => c.color),
        borderWidth: 2,
        borderColor: '#FFFFFF',
        hoverOffset: 6,
      },
    ],
  };

  return (
    <div className="w-full bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <i className="fa-solid fa-chart-pie text-sky-500" />
            <span>Client Stock &amp; Share</span>
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {state.clients.length} Clients
            </span>
            {canManageClients && (
              <button
                type="button"
                onClick={() => setClientModalOpen(true)}
                className="text-[11px] font-bold text-sky-700 hover:text-sky-900"
              >
                <i className="fa-solid fa-users-gear mr-1" />
                Manage
              </button>
            )}
          </div>
        </div>

        {/* Toggle Mode: Remaining Stock vs Cumulative Dispatched */}
        <div className="flex items-center justify-between gap-2 mt-2">
          <p className="text-xs text-slate-500">
            {chartMode === 'stock'
              ? 'Remaining ROB balance per client.'
              : 'Cumulative bunker dispatch distribution.'}
          </p>
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-bold shrink-0">
            <button
              type="button"
              onClick={() => setChartMode('stock')}
              className={`px-2 py-0.5 rounded-md transition ${
                chartMode === 'stock'
                  ? 'bg-sky-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Remaining ROB
            </button>
            <button
              type="button"
              onClick={() => setChartMode('dispatched')}
              className={`px-2 py-0.5 rounded-md transition ${
                chartMode === 'dispatched'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dispatched
            </button>
          </div>
        </div>

        {/* Doughnut Chart Container */}
        <div className="relative h-48 sm:h-52 mt-4 flex items-center justify-center">
          {state.clients.length > 0 && totalChartValue > 0 ? (
            <Doughnut
              data={doughnutData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '70%',
                plugins: {
                  legend: { display: false },
                },
              }}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 text-slate-400 text-xs text-center p-4">
              {state.clients.length === 0 ? (
                <>
                  <i className="fa-solid fa-users text-3xl mb-2 text-slate-300" />
                  <span>
                    No clients available. Click &apos;Add Client&apos; to create
                    one.
                  </span>
                  {canManageClients && (
                    <button
                      type="button"
                      onClick={() => setClientModalOpen(true)}
                      className="mt-3 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition"
                    >
                      + Add Client
                    </button>
                  )}
                </>
              ) : (
                <>
                  <i className="fa-solid fa-gas-pump text-3xl mb-2 text-slate-300" />
                  <span>
                    {chartMode === 'stock'
                      ? 'No allocated client stock balance yet.'
                      : 'No bunker dispatches recorded yet.'}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Dynamic Legend Table */}
      <div className="space-y-2.5 mt-4 pt-3 border-t border-slate-100 max-h-56 overflow-y-auto pr-1">
        {state.clients.map((client) => {
          const stock = summary.clientStocks[client.name];
          const remaining = stock?.remainingRob ?? 0;
          const dispatched = summary.clientTotals[client.name] || 0;
          const displayVal = chartMode === 'stock' ? remaining : dispatched;
          const pct =
            totalChartValue > 0 && displayVal > 0
              ? ((displayVal / totalChartValue) * 100).toFixed(0)
              : '0';
          return (
            <div key={client.id} className="space-y-0.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: client.color }}
                  />
                  <span className="font-bold text-slate-700 truncate">
                    {client.name}
                  </span>
                </div>
                <span
                  className={`font-mono font-bold shrink-0 ${
                    chartMode === 'stock' && remaining < 0
                      ? 'text-rose-600'
                      : 'text-slate-900'
                  }`}
                >
                  {formatNumber(displayVal)} L ({pct}%)
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 pl-4 font-mono">
                <span>
                  Top-Up: +{formatNumber(stock?.totalTopup || 0)} L
                </span>
                <span>
                  Out: -{formatNumber(dispatched)} L
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DispatchTrendlineCard() {
  const { state, selectedStorageId } = useAppStore();
  const storages = resolveStorages(state);
  const isAll = selectedStorageId === 'ALL';

  const scopedBunkerings = state.bunkerings.filter(
    (b) => isAll || resolveRecordStorageId(storages, b.storageId) === selectedStorageId
  );

  // Build 14-day historical window in WIT
  const days: { iso: string; label: string }[] = [];
  const now = getNowWIT();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(
      d.getMonth() + 1
    ).padStart(2, '0')}`;
    days.push({ iso, label });
  }

  const datasets = state.clients.map((client) => ({
    label: client.name,
    data: days.map((day) =>
      scopedBunkerings
        .filter(
          (b) =>
            b.date === day.iso &&
            (b.contractor || '').toLowerCase() === client.name.toLowerCase()
        )
        .reduce((acc, item) => acc + (Number(item.volume) || 0), 0)
    ),
    borderColor: client.color,
    backgroundColor: `${client.color}1A`,
    fill: true,
    tension: 0.3,
    borderWidth: 2,
  }));

  const hasTrendData = scopedBunkerings.some((b) =>
    days.some((d) => d.iso === b.date)
  );

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <i className="fa-solid fa-chart-line text-sky-500" />
            <span>Daily Bunkering Dispatch Trend</span>
          </h2>
          <p className="text-xs text-slate-500">
            Daily fuel consumption volume per client vessel.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap text-xs max-h-20 overflow-y-auto">
          {state.clients.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-600"
            >
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: c.color }}
              />
              <span>{c.name}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="h-64 relative">
        <Line
          data={{
            labels: days.map((d) => d.label),
            datasets,
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
            },
            scales: {
              y: {
                beginAtZero: true,
              },
            },
          }}
        />
        {!hasTrendData && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/75 text-slate-400 text-xs font-medium pointer-events-none">
            No bunkering dispatches in the last 14 days for this storage scope.
          </div>
        )}
      </div>
    </div>
  );
}

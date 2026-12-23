'use client';

import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
  ClientRecord,
  FloatingTimelineDay,
  formatNumber,
  ShoreTimelineDay,
} from '@backend/index';
import { TrendingUp } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export function FloatingForecastChart({
  vesselName,
  timeline,
  clients = [],
  clientFilter = 'ALL',
  totalCapacity = 0,
  safetyThreshold = 300000,
}: {
  vesselName: string;
  timeline: FloatingTimelineDay[];
  clients?: ClientRecord[];
  clientFilter?: string;
  totalCapacity?: number;
  safetyThreshold?: number;
}) {
  const labels = timeline.map((t) => t.dayLabel);
  const datasets: any[] = [];

  if (clientFilter === 'ALL') {
    datasets.push({
      label: 'Total Floating Storage ROB (L)',
      data: timeline.map((t) => t.closingRob),
      borderColor: '#0284C7',
      backgroundColor: 'rgba(2, 132, 199, 0.1)',
      borderWidth: 3,
      pointRadius: 3,
      fill: true,
      tension: 0.25,
    });

    clients.forEach((client) => {
      const upper = client.name.trim().toUpperCase();
      datasets.push({
        label: `${client.name} ROB (L)`,
        data: timeline.map((t) => t.clientClosingRobs?.[upper] ?? 0),
        borderColor: client.color,
        backgroundColor: 'transparent',
        borderWidth: 1.8,
        borderDash: [4, 3],
        pointRadius: 2,
        fill: false,
        tension: 0.25,
      });
    });

    if (totalCapacity > 0) {
      datasets.push({
        label: 'Max Capacity (L)',
        data: timeline.map(() => totalCapacity),
        borderColor: '#64748B',
        borderWidth: 1.2,
        borderDash: [3, 3],
        pointRadius: 0,
        fill: false,
      });
    }

    datasets.push({
      label: 'Safety Threshold (L)',
      data: timeline.map(() => safetyThreshold),
      borderColor: '#F43F5E',
      borderWidth: 1.5,
      borderDash: [6, 4],
      pointRadius: 0,
      fill: false,
    });
  } else {
    const matched = clients.find(
      (c) => c.name.toUpperCase() === clientFilter.toUpperCase()
    );
    const upper = clientFilter.toUpperCase();
    datasets.push({
      label: `${upper} Projected ROB (L)`,
      data: timeline.map((t) => t.clientClosingRobs?.[upper] ?? 0),
      borderColor: matched?.color || '#0284C7',
      backgroundColor: `${matched?.color || '#0284C7'}22`,
      borderWidth: 2.5,
      pointRadius: 3,
      fill: true,
      tension: 0.25,
    });
    datasets.push({
      label: 'Zero Stock Floor (0 L)',
      data: timeline.map(() => 0),
      borderColor: '#F43F5E',
      borderWidth: 1.5,
      borderDash: [6, 4],
      pointRadius: 0,
      fill: false,
    });
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-sky-600" />
          <span>
            {vesselName} —{' '}
            {clientFilter === 'ALL'
              ? 'Total & Per-Client Projected ROB Trajectory (Liters)'
              : `${clientFilter} Projected ROB Trajectory (Liters)`}
          </span>
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          {clientFilter === 'ALL' ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-sky-700">
                <span className="w-3 h-1 bg-sky-600 rounded-full" />
                <span>Total ROB</span>
              </span>
              {clients.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1 text-slate-600"
                >
                  <span
                    className="w-2.5 h-0.5 border-t-2 border-dashed"
                    style={{ borderColor: c.color }}
                  />
                  <span>{c.name}</span>
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 text-rose-600">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-rose-500" />
                <span>Threshold ({formatNumber(safetyThreshold)} L)</span>
              </span>
            </>
          ) : (
            <span className="text-slate-600">
              Dedicated client stock forecast (0 L minimum)
            </span>
          )}
        </div>
      </div>

      <div className="h-72">
        <Line
          data={{
            labels,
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
      </div>
    </div>
  );
}

export function ShoreForecastChart({
  shoreName,
  timeline,
}: {
  shoreName: string;
  timeline: ShoreTimelineDay[];
}) {
  const labels = timeline.map((t) => t.dayLabel);
  const robData = timeline.map((t) => t.dynamicRobL);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          <span>
            {shoreName} — Cumulative Carry-Over ROB Projection (Liters)
          </span>
        </h3>
      </div>

      <div className="h-60">
        <Line
          data={{
            labels,
            datasets: [
              {
                label: 'Running ROB (L)',
                data: robData,
                borderColor: '#059669',
                backgroundColor: 'rgba(5, 150, 105, 0.1)',
                borderWidth: 2.5,
                pointRadius: 3,
                fill: true,
                tension: 0.2,
              },
            ],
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
      </div>
    </div>
  );
}

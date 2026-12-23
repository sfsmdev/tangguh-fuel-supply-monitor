'use client';

import React, { useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import {
  formatNumber,
  resolveRecordStorageId,
  resolveStorages,
} from '@backend/index';
import {
  Ship,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  ArrowDownToLine,
} from 'lucide-react';

export function TopupView() {
  const {
    state,
    currentUser,
    selectedStorageId,
    setSelectedStorageId,
    setTopupModal,
    receiveTopup,
    deleteTopup,
    openConfirm,
  } = useAppStore();

  const [clientFilter, setClientFilter] = useState('ALL');
  const storages = resolveStorages(state);

  const canEdit = Boolean(
    currentUser?.canEditOperations || currentUser?.roleCode === 'admin'
  );
  const canDelete = Boolean(
    currentUser?.canDeleteOperations || currentUser?.roleCode === 'admin'
  );

  const getStorageName = (storageId?: string) => {
    const resolved = resolveRecordStorageId(storages, storageId);
    return storages.find((s) => s.id === resolved)?.name || 'Storage';
  };

  const getClientBadge = (clientName?: string) => {
    if (!clientName) return 'bg-slate-100 text-slate-500 border-slate-200';
    const found = state.clients.find(
      (c) => c.name.toLowerCase() === clientName.toLowerCase()
    );
    return found
      ? found.badgeClass
      : 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'Discharging':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'In Transit':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'Loading':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const filteredTopups = state.topups.filter((t) => {
    const matchesStorage =
      selectedStorageId === 'ALL' ||
      resolveRecordStorageId(storages, t.storageId) === selectedStorageId;
    const matchesClient =
      clientFilter === 'ALL' ||
      (t.client || '').toLowerCase() === clientFilter.toLowerCase();
    return matchesStorage && matchesClient;
  });

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Cargo Top-Up Inbound Plan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Client-allocated inbound cargo replenishment voyages, destination
            floating storages, cargo grades, and reception schedules
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() =>
              setTopupModal({
                isOpen: true,
                editItem: null,
                defaultStatus: 'Planned',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Inbound Cargo Voyage</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedStorageId}
            onChange={(e) => setSelectedStorageId(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="ALL">All Floating Storages ({storages.length})</option>
            {storages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="ALL">All Clients</option>
            {state.clients.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs font-mono text-slate-500">
          {filteredTopups.length} voyages
        </span>
      </div>

      {/* Top-up Voyages Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Ship className="w-4 h-4 text-emerald-600" />
            <span>Inbound Replenishment Voyages</span>
          </h2>
          <span className="text-xs text-slate-500 font-mono">
            {filteredTopups.length} voyages
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Destination Storage</th>
                <th className="p-3.5">Cargo Owner (Client)</th>
                <th className="p-3.5">Performing Vessel</th>
                <th className="p-3.5">Cargo Grade</th>
                <th className="p-3.5 text-right">Cargo Volume</th>
                <th className="p-3.5">Route (Load → Disch)</th>
                <th className="p-3.5">ETD / ETA</th>
                <th className="p-3.5">ATD / ATA</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-center">Reception Action</th>
                {(canEdit || canDelete) && (
                  <th className="p-3.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTopups.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-10 text-center text-slate-400">
                    <Ship className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <div className="text-xs font-semibold text-slate-500">
                      No inbound cargo replenishment voyages recorded yet.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTopups.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition">
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold">
                        <Ship className="w-3 h-3" />
                        <span>{getStorageName(t.storageId)}</span>
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${getClientBadge(
                          t.client
                        )}`}
                      >
                        {t.client || 'UNALLOCATED'}
                      </span>
                    </td>
                    <td className="p-3.5 font-bold text-slate-900">
                      {t.vessel}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      {t.cargoType ? (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                          {t.cargoType}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">-</span>
                      )}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      +{formatNumber(t.volume)} L
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">
                        {t.loadPort}
                      </span>{' '}
                      →{' '}
                      <span className="font-semibold text-slate-800">
                        {t.dischPort}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      <div>ETD: {t.etd ? t.etd.replace('T', ' ') : '--'}</div>
                      <div>ETA: {t.eta ? t.eta.replace('T', ' ') : '--'}</div>
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      <div>ATD: {t.atd ? t.atd.replace('T', ' ') : '--'}</div>
                      <div>ATA: {t.ata ? t.ata.replace('T', ' ') : '--'}</div>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${getStatusBadge(
                          t.status
                        )}`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      {t.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Credited</span>
                        </span>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() =>
                            openConfirm(
                              'Receive Cargo Top-Up',
                              `Mark voyage "${t.vessel}" (+${formatNumber(
                                t.volume
                              )} L) as Completed for ${
                                t.client || 'storage'
                              } at ${getStorageName(t.storageId)}?`,
                              () => receiveTopup(t.id),
                              'Confirm Receive'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition shadow-2xs"
                        >
                          <ArrowDownToLine className="w-3 h-3" />
                          <span>Receive</span>
                        </button>
                      ) : (
                        <span className="text-slate-400 text-[11px]">
                          Pending
                        </span>
                      )}
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="p-3.5 text-right whitespace-nowrap space-x-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setTopupModal({ isOpen: true, editItem: t })
                            }
                            className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 transition"
                            title="Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              openConfirm(
                                'Delete Top-Up Voyage',
                                `Remove cargo top-up voyage "${t.vessel}" (${formatNumber(
                                  t.volume
                                )} L)?`,
                                () => deleteTopup(t.id),
                                'Delete'
                              )
                            }
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 transition"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

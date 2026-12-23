'use client';

import React, { useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import {
  formatNumber,
  resolveRecordStorageId,
  resolveStorages,
} from '@backend/index';
import {
  collectDispatchDocuments,
  downloadDocumentsAsZip,
} from '@/lib/zipUtils';
import {
  Fuel,
  Search,
  Upload,
  Plus,
  Pencil,
  Trash2,
  Users,
  Download,
  FileText,
  Ship,
} from 'lucide-react';

export function DispatchView() {
  const {
    state,
    currentUser,
    selectedStorageId,
    setSelectedStorageId,
    setDispatchModal,
    setDispatchDocsModal,
    setBulkImportModalOpen,
    setClientModalOpen,
    deleteBunkering,
    openConfirm,
    showToast,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [clientFilter, setClientFilter] = useState('ALL');

  const storages = resolveStorages(state);
  const canEdit = Boolean(
    currentUser?.canEditOperations || currentUser?.roleCode === 'admin'
  );
  const canDelete = Boolean(
    currentUser?.canDeleteOperations || currentUser?.roleCode === 'admin'
  );
  const isAdmin = Boolean(
    currentUser?.canManageClients || currentUser?.roleCode === 'admin'
  );

  const getStorageName = (storageId?: string) => {
    const resolved = resolveRecordStorageId(storages, storageId);
    return storages.find((s) => s.id === resolved)?.name || 'Storage';
  };

  const filteredDispatches = [...state.bunkerings]
    .filter((b) => {
      const q = searchQuery.toLowerCase();
      const matchesVessel =
        (b.vesselName || '').toLowerCase().includes(q) ||
        (b.cargoType || '').toLowerCase().includes(q);
      const matchesClient =
        clientFilter === 'ALL' ||
        (b.contractor || '').toLowerCase() === clientFilter.toLowerCase();
      const matchesStorage =
        selectedStorageId === 'ALL' ||
        resolveRecordStorageId(storages, b.storageId) === selectedStorageId;
      return matchesVessel && matchesClient && matchesStorage;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const getClientBadge = (clientName: string) => {
    const found = state.clients.find(
      (c) => c.name.toLowerCase() === (clientName || '').toLowerCase()
    );
    return found
      ? found.badgeClass
      : 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const handleQuickDownloadAll = (b: (typeof state.bunkerings)[number]) => {
    const docs = collectDispatchDocuments(b.documents);
    if (docs.length === 0) {
      showToast('No documents have been uploaded for this transaction yet.', 'info');
      return;
    }
    downloadDocumentsAsZip(
      docs.map((item) => ({
        name: `${item.slot}_${item.doc.name}`,
        dataUrl: item.doc.dataUrl,
      })),
      `Dispatch_Docs_${b.date}_${b.contractor}_${b.vesselName}.zip`
    );
    showToast(`Downloading ${docs.length} transaction document(s)...`, 'success');
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Daily Bunker Dispatch Log
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Client &amp; floating storage fuel distributions, cargo grades,
            pumping flow rates, and bunkering document archive (Request, Permit, BDN)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setClientModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Manage Clients</span>
            </button>
          )}

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setBulkImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk Import (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDispatchModal({ isOpen: true, editItem: null })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Bunker Dispatch</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vessel or cargo type..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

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

        <span className="text-xs font-mono text-slate-500 shrink-0">
          {filteredDispatches.length} records
        </span>
      </div>

      {/* Dispatches Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Source Storage</th>
                <th className="p-3.5">Client</th>
                <th className="p-3.5">Receiving Vessel</th>
                <th className="p-3.5">Cargo Grade</th>
                <th className="p-3.5 text-right">Volume (L)</th>
                <th className="p-3.5 text-center">Duration / Flow Rate</th>
                <th className="p-3.5 text-center">Documents (REQ/PRM/BDN)</th>
                {(canEdit || canDelete) && (
                  <th className="p-3.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDispatches.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-slate-400">
                    <Fuel className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <div className="text-xs font-semibold text-slate-500">
                      No bunker dispatch records found.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredDispatches.map((b) => {
                  const hasReq = Boolean(b.documents?.bunkerRequest?.dataUrl);
                  const hasPrm = Boolean(b.documents?.bunkerPermit?.dataUrl);
                  const hasBdn = Boolean(b.documents?.bdn?.dataUrl);
                  const docCount = [hasReq, hasPrm, hasBdn].filter(Boolean).length;

                  return (
                    <tr key={b.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {b.date}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold">
                          <Ship className="w-3 h-3" />
                          <span>{getStorageName(b.storageId)}</span>
                        </span>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${getClientBadge(
                            b.contractor
                          )}`}
                        >
                          {b.contractor}
                        </span>
                      </td>
                      <td className="p-3.5 font-bold text-slate-900">
                        {b.vesselName}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        {b.cargoType ? (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                            {b.cargoType}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-amber-700 whitespace-nowrap">
                        {formatNumber(b.volume)} L
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        <div className="font-mono text-[11px] text-slate-700">
                          {b.startTime} - {b.endTime}
                        </div>
                        <div className="font-mono text-[10px] font-bold text-sky-700">
                          {formatNumber(b.flowRate)} L/Hr
                        </div>
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDispatchDocsModal({ isOpen: true, record: b })
                            }
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition"
                            title="View & download transaction documents"
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                hasReq
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              REQ
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                hasPrm
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              PRM
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                hasBdn
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              BDN
                            </span>
                            <FileText className="w-3 h-3 text-slate-400 ml-0.5" />
                          </button>

                          {docCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleQuickDownloadAll(b)}
                              className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition"
                              title={`Download All (${docCount} file${docCount > 1 ? 's' : ''})`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      {(canEdit || canDelete) && (
                        <td className="p-3.5 text-right whitespace-nowrap space-x-1">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                setDispatchModal({ isOpen: true, editItem: b })
                              }
                              className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 transition"
                              title="Edit Dispatch & Upload Documents"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                openConfirm(
                                  'Delete Bunker Dispatch',
                                  `Remove dispatch to "${b.vesselName}" (${formatNumber(
                                    b.volume
                                  )} L) for ${b.contractor}?`,
                                  () => deleteBunkering(b.id),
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

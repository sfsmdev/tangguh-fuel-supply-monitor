import {
  AppOperationalState,
  ForecastDispatch,
  ForecastTopup,
} from '../models/Inventory';
import {
  calculateSummary,
  getNowWIT,
  resolveRecordStorageId,
  resolveStorages,
} from './CalculationEngine';

export interface FloatingTimelineDay {
  iso: string;
  dayLabel: string;
  closingRob: number;
  totalDispatch: number;
  totalTopup: number;
  clientGroups: Record<string, ForecastDispatch[]>;
  clientClosingRobs: Record<string, number>;
  clientTopups: Record<string, ForecastTopup[]>;
  topups: ForecastTopup[];
}

export interface ShoreTimelineDay {
  iso: string;
  dayLabel: string;
  totalTopupL: number;
  dynamicRobL: number;
  isOverridden?: boolean;
  topups: ForecastTopup[];
}

export interface DlahHorizonMetric {
  horizonDays: number;
  projectedRob: number;
  usableRob: number;
  daysUntilThreshold: number | null;
  isWarning: boolean;
}

export interface ForecastSimulationResult {
  storageLabel: string;
  totalCapacity: number;
  liveFloatingRob: number;
  liveClientRobs: Record<string, number>;
  shoreBaselineRobL: number;
  safetyThreshold: number;
  floatingTimeline: FloatingTimelineDay[];
  shoreTimeline: ShoreTimelineDay[];
  dlahMetrics: Record<number, DlahHorizonMetric>;
}

const toUpperClient = (name: unknown): string =>
  String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

export class ForecastService {
  static simulateForecast(
    state: AppOperationalState,
    horizonDays: number = 14,
    storageId: string = 'ALL',
    clientFilter: string = 'ALL'
  ): ForecastSimulationResult {
    const allStorages = resolveStorages(state);
    const isAllStorages =
      !storageId ||
      storageId === 'ALL' ||
      !allStorages.some((s) => s.id === storageId);
    const selectedStorage = isAllStorages
      ? null
      : allStorages.find((s) => s.id === storageId) || null;
    const storageLabel = selectedStorage
      ? selectedStorage.name
      : `All Floating Storages (${allStorages.length})`;

    const cleanClientFilter =
      !clientFilter || clientFilter === 'ALL'
        ? 'ALL'
        : toUpperClient(clientFilter);

    const summary = calculateSummary(state, isAllStorages ? 'ALL' : storageId);
    const totalCapacity = summary.totalCapacity || 5000000;
    const liveFloatingRob = Math.max(0, summary.bookRob);
    const shoreBaselineRobL =
      Number(state.storageConfig.shoreTankInitialRob) || 0;
    const configuredDeadstock = Number(summary.deadstock) || 0;
    const safetyThreshold =
      configuredDeadstock > 0 ? configuredDeadstock : 300000;

    // Initialize live client ROBs
    const liveClientRobs: Record<string, number> = {};
    state.clients.forEach((c) => {
      const upper = toUpperClient(c.name);
      liveClientRobs[upper] = summary.clientStocks[upper]?.remainingRob || 0;
    });
    Object.values(summary.clientStocks).forEach((cs) => {
      if (liveClientRobs[cs.clientName] === undefined) {
        liveClientRobs[cs.clientName] = cs.remainingRob;
      }
    });

    const timelineDates: { iso: string; dayLabel: string; dayIndex: number }[] =
      [];
    const baseDate = getNowWIT();

    for (let i = 0; i < horizonDays; i++) {
      const d = new Date(baseDate.getTime() + i * 86400000);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(d.getDate()).padStart(2, '0')}`;
      const dayLabel = `${String(d.getDate()).padStart(2, '0')}/${String(
        d.getMonth() + 1
      ).padStart(2, '0')}`;
      timelineDates.push({ iso, dayLabel, dayIndex: i });
    }

    // Filter forecast dispatches & topups by selected storage
    const scopedDispatches = state.forecastDispatches.filter(
      (fd) =>
        isAllStorages ||
        resolveRecordStorageId(allStorages, fd.storageId) === storageId
    );
    const scopedTopups = state.forecastTopups.filter(
      (ft) =>
        isAllStorages ||
        resolveRecordStorageId(allStorages, ft.storageId) === storageId
    );

    const fDispatchesByDate: Record<string, ForecastDispatch[]> = {};
    scopedDispatches.forEach((fd) => {
      if (!fDispatchesByDate[fd.date]) fDispatchesByDate[fd.date] = [];
      fDispatchesByDate[fd.date].push(fd);
    });

    const fTopupsByDate: Record<string, ForecastTopup[]> = {};
    scopedTopups.forEach((ft) => {
      if (!fTopupsByDate[ft.date]) fTopupsByDate[ft.date] = [];
      fTopupsByDate[ft.date].push(ft);
    });

    // All topups for Shore Tank (independent of floating storage filter)
    const shoreTopupsByDate: Record<string, ForecastTopup[]> = {};
    state.forecastTopups.forEach((ft) => {
      if (!shoreTopupsByDate[ft.date]) shoreTopupsByDate[ft.date] = [];
      shoreTopupsByDate[ft.date].push(ft);
    });

    const floatingTimeline: FloatingTimelineDay[] = [];
    let currentFloatingRunning = liveFloatingRob;
    const runningClientRobs: Record<string, number> = { ...liveClientRobs };

    timelineDates.forEach((td) => {
      const dayDispatches = fDispatchesByDate[td.iso] || [];
      const dayTopups = fTopupsByDate[td.iso] || [];

      const totalDayDispatch = dayDispatches.reduce(
        (acc, d) => acc + (Number(d.volume) || 0),
        0
      );
      const totalDayTopup = dayTopups.reduce(
        (acc, t) => acc + (Number(t.floatingVolume) || 0),
        0
      );

      currentFloatingRunning =
        currentFloatingRunning + totalDayTopup - totalDayDispatch;

      const clientGroups: Record<string, ForecastDispatch[]> = {};
      const clientTopups: Record<string, ForecastTopup[]> = {};

      state.clients.forEach((c) => {
        const upper = toUpperClient(c.name);
        const cDisps = dayDispatches.filter(
          (d) => toUpperClient(d.client) === upper
        );
        const cTops = dayTopups.filter(
          (t) => toUpperClient(t.client) === upper && (Number(t.floatingVolume) || 0) > 0
        );
        clientGroups[c.name] = cDisps;
        clientTopups[c.name] = cTops;

        const cDispSum = cDisps.reduce(
          (acc, d) => acc + (Number(d.volume) || 0),
          0
        );
        const cTopSum = cTops.reduce(
          (acc, t) => acc + (Number(t.floatingVolume) || 0),
          0
        );
        runningClientRobs[upper] =
          (runningClientRobs[upper] || 0) + cTopSum - cDispSum;
      });

      floatingTimeline.push({
        iso: td.iso,
        dayLabel: td.dayLabel,
        closingRob: currentFloatingRunning,
        totalDispatch: totalDayDispatch,
        totalTopup: totalDayTopup,
        clientGroups,
        clientClosingRobs: { ...runningClientRobs },
        clientTopups,
        topups: dayTopups,
      });
    });

    // Shore Tank Combo cumulative carry-over balance
    const shoreTimeline: ShoreTimelineDay[] = [];
    let currentRunningRobL = shoreBaselineRobL;
    const dailyOverrides = state.shoreTankDailyRobs || {};

    timelineDates.forEach((td) => {
      const dayTopups = shoreTopupsByDate[td.iso] || [];
      const dayShoreTopupL = dayTopups.reduce(
        (acc, t) => acc + (Number(t.shoreVolume) || 0),
        0
      );
      const hasOverride =
        dailyOverrides[td.iso] !== undefined &&
        dailyOverrides[td.iso] !== null &&
        !isNaN(Number(dailyOverrides[td.iso]));

      if (hasOverride) {
        currentRunningRobL = Math.max(0, Number(dailyOverrides[td.iso]));
      } else {
        currentRunningRobL = currentRunningRobL + dayShoreTopupL;
      }

      shoreTimeline.push({
        iso: td.iso,
        dayLabel: td.dayLabel,
        totalTopupL: dayShoreTopupL,
        dynamicRobL: currentRunningRobL,
        isOverridden: hasOverride,
        topups: dayTopups,
      });
    });

    // Multi-Horizon DLAH Metrics (10, 14, 30, 60, 90 Days)
    const horizons = [10, 14, 30, 60, 90];
    const dlahMetrics: Record<number, DlahHorizonMetric> = {};
    const metricStartRob =
      cleanClientFilter === 'ALL'
        ? liveFloatingRob
        : liveClientRobs[cleanClientFilter] || 0;
    const metricThreshold = cleanClientFilter === 'ALL' ? safetyThreshold : 0;

    horizons.forEach((h) => {
      let runningRob = metricStartRob;
      let daysUntilThreshold: number | null =
        metricStartRob <= metricThreshold ? 0 : null;

      for (let i = 0; i < h; i++) {
        const d = new Date(baseDate.getTime() + i * 86400000);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(d.getDate()).padStart(2, '0')}`;
        const dispatches = (fDispatchesByDate[iso] || []).filter(
          (item) =>
            cleanClientFilter === 'ALL' ||
            toUpperClient(item.client) === cleanClientFilter
        );
        const topups = (fTopupsByDate[iso] || []).filter(
          (item) =>
            cleanClientFilter === 'ALL' ||
            toUpperClient(item.client) === cleanClientFilter
        );
        const dVol = dispatches.reduce(
          (acc, item) => acc + (Number(item.volume) || 0),
          0
        );
        const tVol = topups.reduce(
          (acc, item) => acc + (Number(item.floatingVolume) || 0),
          0
        );
        runningRob = runningRob + tVol - dVol;
        if (daysUntilThreshold === null && runningRob <= metricThreshold) {
          daysUntilThreshold = i + 1;
        }
      }

      dlahMetrics[h] = {
        horizonDays: h,
        projectedRob: runningRob,
        usableRob: Math.max(0, runningRob - metricThreshold),
        daysUntilThreshold,
        isWarning: runningRob <= metricThreshold || daysUntilThreshold !== null,
      };
    });

    return {
      storageLabel,
      totalCapacity,
      liveFloatingRob,
      liveClientRobs,
      shoreBaselineRobL,
      safetyThreshold,
      floatingTimeline,
      shoreTimeline,
      dlahMetrics,
    };
  }
}

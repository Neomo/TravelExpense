import {
  InvoiceRecord,
  SubsidyRuleConfig,
  TrainLeg,
  TripRecord,
} from '../types/domain';
import { normalizeCityName } from './parserPipeline';
import { computeSubsidySnapshot, inferCityTier } from './subsidyEngine';

function makeTripId(): string {
  return `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getDateTimeSortKey(dateStr: string, timeStr: string): number {
  const d = dateStr || '9999-12-31';
  const t = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '00:00';
  const ts = Date.parse(`${d}T${t}:00`);
  return Number.isNaN(ts) ? Number.MAX_SAFE_INTEGER : ts;
}

function diffDays(d1: string, d2: string): number {
  if (!d1 || !d2) return 999;
  const t1 = Date.parse(`${d1}T00:00:00`);
  const t2 = Date.parse(`${d2}T00:00:00`);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 999;
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function buildTripFromInvoices(params: {
  id?: string;
  customName?: string;
  customNotes?: string;
  overrideSubsidyDays?: number;
  invoices: InvoiceRecord[];
  subsidyConfig: SubsidyRuleConfig;
  existingTrip?: TripRecord;
  extraReviewReasons?: string[];
}): { trip: TripRecord; updatedInvoices: InvoiceRecord[] } {
  const {
    id = params.existingTrip?.id || makeTripId(),
    customName,
    customNotes,
    overrideSubsidyDays,
    invoices,
    subsidyConfig,
    existingTrip,
    extraReviewReasons = [],
  } = params;

  const trainInvoices = invoices
    .filter((inv) => inv.typeKey === 'train')
    .sort((a, b) => {
      const ka = getDateTimeSortKey(String(a.fields.departDate || a.fields.issueDate || ''), String(a.fields.departTime || ''));
      const kb = getDateTimeSortKey(String(b.fields.departDate || b.fields.issueDate || ''), String(b.fields.departTime || ''));
      return ka - kb;
    });

  const allDates: string[] = [];
  for (const inv of invoices) {
    const d = String(inv.fields.departDate || inv.fields.checkInDate || inv.fields.issueDate || '');
    if (d) allDates.push(d);
    const dEnd = String(inv.fields.checkOutDate || '');
    if (dEnd) allDates.push(dEnd);
  }
  allDates.sort();

  const departDate =
    String(trainInvoices[0]?.fields.departDate || trainInvoices[0]?.fields.issueDate || allDates[0] || new Date().toISOString().slice(0, 10));
  const returnDate =
    String(trainInvoices[trainInvoices.length - 1]?.fields.departDate || allDates[allDates.length - 1] || departDate);

  const departTime = String(trainInvoices[0]?.fields.departTime || '08:00');
  const returnTime = String(trainInvoices[trainInvoices.length - 1]?.fields.departTime || '18:00');

  const legs: TrainLeg[] = trainInvoices.map((inv) => {
    const dStation = String(inv.fields.departStation || '').trim();
    const aStation = String(inv.fields.arriveStation || '').trim();
    return {
      invoiceId: inv.id,
      trainNo: String(inv.fields.trainNo || ''),
      departDate: String(inv.fields.departDate || inv.fields.issueDate || ''),
      departTime: String(inv.fields.departTime || ''),
      departStation: dStation,
      departCity: normalizeCityName(dStation),
      arriveStation: aStation,
      arriveCity: normalizeCityName(aStation),
      seatClass: String(inv.fields.seatClass || ''),
      amount: Number(inv.fields.amount || 0),
      direction: '',
    };
  });

  const origin = legs[0]?.departCity || normalizeCityName(String(invoices[0]?.normalizedCity || '出发地'));
  const lastCity = legs[legs.length - 1]?.arriveCity || origin;
  const isRoundTrip = legs.length >= 2 && Boolean(origin) && origin === lastCity;

  const waypoints: string[] = [];
  if (legs.length > 0) {
    for (let i = 0; i < legs.length; i++) {
      const arrCity = legs[i].arriveCity;
      if (!arrCity) continue;
      if (isRoundTrip && i === legs.length - 1 && arrCity === origin) {
        continue;
      }
      if (arrCity !== origin && waypoints[waypoints.length - 1] !== arrCity) {
        waypoints.push(arrCity);
      }
    }
  }

  const destination = isRoundTrip ? origin : (waypoints[waypoints.length - 1] || lastCity || origin);

  legs.forEach((leg, idx) => {
    if (!isRoundTrip) {
      leg.direction = '单程';
    } else if (idx === legs.length - 1 && leg.arriveCity === origin) {
      leg.direction = '返程';
    } else {
      leg.direction = '去程';
    }
  });

  let trainFee = 0;
  let localTransportFee = 0;
  let hotelFee = 0;
  let otherFee = 0;

  for (const inv of invoices) {
    const amt = Number(inv.fields.amount || 0);
    if (inv.expenseCategory === 'train_fee') trainFee += amt;
    else if (inv.expenseCategory === 'local_transport_fee') localTransportFee += amt;
    else if (inv.expenseCategory === 'hotel_fee') hotelFee += amt;
    else otherFee += amt;
  }

  trainFee = Number(trainFee.toFixed(2));
  localTransportFee = Number(localTransportFee.toFixed(2));
  hotelFee = Number(hotelFee.toFixed(2));
  otherFee = Number(otherFee.toFixed(2));
  const invoicePaidTotal = Number((trainFee + localTransportFee + hotelFee + otherFee).toFixed(2));

  const visitedCities = Array.from(new Set([origin, ...waypoints, destination].filter(Boolean)));
  const cityTier = existingTrip?.cityTier || inferCityTier(visitedCities);

  const existingAdjustments = existingTrip?.subsidySnapshot?.adjustments || [];
  const lastManualAdj =
    existingAdjustments.length > 0
      ? existingAdjustments[existingAdjustments.length - 1].adjustedAmount
      : undefined;

  const effectiveOverrideDays =
    typeof overrideSubsidyDays === 'number'
      ? overrideSubsidyDays
      : existingTrip?.customSubsidyDays;

  const subsidySnapshot = computeSubsidySnapshot({
    config: subsidyConfig,
    cityTier,
    departDate,
    returnDate,
    departTime,
    returnTime,
    overrideDays: effectiveOverrideDays,
    existingAdjustments,
    manualAdjustedTotal: lastManualAdj,
  });

  const subsidyTotal = subsidySnapshot.finalTotal;
  const grandTotal = Number((invoicePaidTotal + subsidyTotal).toFixed(2));

  let defaultName = `${departDate} 差旅行程`;
  if (origin && waypoints.length > 0) {
    if (isRoundTrip) {
      defaultName = waypoints.length === 1 ? `${origin} ⇄ ${waypoints[0]}` : `${origin} → ${waypoints.join(' → ')} → 返回${origin}`;
    } else {
      defaultName = `${origin} → ${waypoints.join(' → ')}`;
    }
  } else if (origin && destination && origin !== destination) {
    defaultName = `${origin} → ${destination}`;
  }

  const reviewReasons = [...extraReviewReasons];
  for (let i = 0; i < legs.length - 1; i++) {
    if (legs[i].arriveCity && legs[i + 1].departCity && legs[i].arriveCity !== legs[i + 1].departCity) {
      reviewReasons.push(`车次衔接断链：${legs[i].arriveCity} → ${legs[i + 1].departCity}`);
    }
  }
  if (invoices.some((inv) => inv.needsReview)) {
    reviewReasons.push('包含低置信度或待核对票据');
  }

  const now = new Date().toISOString();
  const trip: TripRecord = {
    id,
    name: customName || existingTrip?.name || defaultName,
    departDate,
    returnDate,
    origin,
    waypoints,
    destination,
    isRoundTrip,
    trainLegs: legs,
    invoiceIds: invoices.map((i) => i.id),
    trainFee,
    localTransportFee,
    hotelFee,
    otherFee,
    invoicePaidTotal,
    subsidyTotal,
    grandTotal,
    invoiceCount: invoices.length,
    travelDays: subsidySnapshot.eligibleDays,
    customSubsidyDays: effectiveOverrideDays,
    cityTier,
    subsidySnapshot,
    needsReview: reviewReasons.length > 0,
    reviewReasons: Array.from(new Set(reviewReasons)),
    notes: customNotes ?? existingTrip?.notes ?? '',
    createdAt: existingTrip?.createdAt || now,
    updatedAt: now,
  };

  const legDirMap = new Map<string, '去程' | '返程' | '单程' | ''>();
  legs.forEach((l) => legDirMap.set(l.invoiceId, l.direction));

  const updatedInvoices = invoices.map((inv) => ({
    ...inv,
    tripId: trip.id,
    direction: legDirMap.get(inv.id) ?? inv.direction ?? '',
    updatedAt: now,
  }));

  return { trip, updatedInvoices };
}

export function autoGroupInvoicesIntoTrips(
  allInvoices: InvoiceRecord[],
  subsidyConfig: SubsidyRuleConfig,
  existingTrips: TripRecord[] = []
): { trips: TripRecord[]; invoices: InvoiceRecord[] } {
  const maxGap = subsidyConfig.maxTripGapDays || 3;

  // Preserve previous non-train invoice -> tripId associations before regrouping
  const prevTripIdByInvoice = new Map<string, string>();
  for (const inv of allInvoices) {
    if (inv.typeKey !== 'train' && inv.tripId) {
      prevTripIdByInvoice.set(inv.id, inv.tripId);
    }
  }

  const trainTickets = allInvoices
    .filter((inv) => inv.typeKey === 'train')
    .sort((a, b) => {
      const ka = getDateTimeSortKey(String(a.fields.departDate || a.fields.issueDate || ''), String(a.fields.departTime || ''));
      const kb = getDateTimeSortKey(String(b.fields.departDate || b.fields.issueDate || ''), String(b.fields.departTime || ''));
      return ka - kb;
    });

  const clusters: { trains: InvoiceRecord[]; reasons: string[] }[] = [];

  for (const t of trainTickets) {
    const tDepartCity = normalizeCityName(String(t.fields.departStation || ''));
    const tDate = String(t.fields.departDate || t.fields.issueDate || '');

    const currentCluster = clusters[clusters.length - 1];
    if (!currentCluster) {
      clusters.push({ trains: [t], reasons: [] });
      continue;
    }

    const lastTrain = currentCluster.trains[currentCluster.trains.length - 1];
    const lastDepartCity = normalizeCityName(String(lastTrain.fields.departStation || ''));
    const lastArriveCity = normalizeCityName(String(lastTrain.fields.arriveStation || ''));
    const lastDate = String(lastTrain.fields.departDate || lastTrain.fields.issueDate || '');
    const firstDepartCity = normalizeCityName(String(currentCluster.trains[0].fields.departStation || ''));

    const gap = diffDays(lastDate, tDate);
    const isAlreadyClosedLoop = currentCluster.trains.length >= 2 && lastArriveCity === firstDepartCity;
    const isChained = Boolean(lastArriveCity && tDepartCity && lastArriveCity === tDepartCity);

    if (!isAlreadyClosedLoop && isChained && gap >= 0 && gap <= maxGap) {
      currentCluster.trains.push(t);
    } else if (!isAlreadyClosedLoop && gap >= 0 && gap <= maxGap && lastArriveCity && tDepartCity && lastArriveCity !== tDepartCity) {
      clusters.push({
        trains: [t],
        reasons: gap <= maxGap && lastDepartCity !== tDepartCity ? [`与前序车次(${lastArriveCity})存在时间相近但站点未衔接，请确认是否合并`] : [],
      });
    } else {
      const extraReason = isChained && gap > maxGap ? [`距上一段车次间隔 ${gap} 天（超过阈值 ${maxGap} 天），已拆分为独立行程`] : [];
      clusters.push({ trains: [t], reasons: extraReason });
    }
  }

  const attachedIds = new Set<string>();
  const trips: TripRecord[] = [];
  const invoiceMap = new Map<string, InvoiceRecord>(
    allInvoices.map((i) => [i.id, { ...i, tripId: undefined, direction: '' }])
  );
  const usedExistingTripIds = new Set<string>();

  for (const cluster of clusters) {
    const matchingExisting = existingTrips.find(
      (et) => !usedExistingTripIds.has(et.id) && cluster.trains.some((t) => et.invoiceIds.includes(t.id))
    );
    if (matchingExisting) {
      usedExistingTripIds.add(matchingExisting.id);
    }

    const clusterDates = cluster.trains
      .map((t) => String(t.fields.departDate || t.fields.issueDate || ''))
      .filter(Boolean)
      .sort();
    const minDate = clusterDates[0] || '';
    const maxDate = clusterDates[clusterDates.length - 1] || minDate;

    const clusterCities = new Set<string>();
    cluster.trains.forEach((t) => {
      const dc = normalizeCityName(String(t.fields.departStation || ''));
      const ac = normalizeCityName(String(t.fields.arriveStation || ''));
      if (dc) clusterCities.add(dc);
      if (ac) clusterCities.add(ac);
    });

    // Previous trip IDs whose train tickets are in this cluster
    const prevTripIdsInCluster = new Set<string>();
    if (matchingExisting) prevTripIdsInCluster.add(matchingExisting.id);
    cluster.trains.forEach((t) => {
      const oldTrip = existingTrips.find((et) => et.invoiceIds.includes(t.id));
      if (oldTrip) prevTripIdsInCluster.add(oldTrip.id);
    });

    const matchedOthers: InvoiceRecord[] = [];
    for (const inv of allInvoices) {
      if (inv.typeKey === 'train' || attachedIds.has(inv.id)) continue;

      const prevTripId = prevTripIdByInvoice.get(inv.id);

      // 1) Preserve previously bound non-train invoices (transport, hotel, etc.)
      if (prevTripId && prevTripIdsInCluster.has(prevTripId)) {
        matchedOthers.push(inv);
        attachedIds.add(inv.id);
        continue;
      }

      // 2) Only auto-attach if it was previously unlinked
      if (!prevTripId) {
        const invDate = String(inv.fields.checkInDate || inv.fields.issueDate || '');
        const invCity = normalizeCityName(String(inv.fields.city || inv.normalizedCity || ''));

        const inDateRange =
          invDate && minDate && maxDate && diffDays(minDate, invDate) >= -1 && diffDays(invDate, maxDate) >= -1;
        const cityMatches = !invCity || clusterCities.has(invCity);

        if (inDateRange && cityMatches) {
          matchedOthers.push(inv);
          attachedIds.add(inv.id);
        }
      }
    }

    cluster.trains.forEach((t) => attachedIds.add(t.id));
    const groupInvoices = [...cluster.trains, ...matchedOthers];

    const { trip, updatedInvoices } = buildTripFromInvoices({
      id: matchingExisting?.id,
      invoices: groupInvoices,
      subsidyConfig,
      existingTrip: matchingExisting,
      extraReviewReasons: cluster.reasons,
    });

    trips.push(trip);
    updatedInvoices.forEach((ui) => invoiceMap.set(ui.id, ui));
  }

  // Preserve any existing non-train-only trips (e.g. hotel/transport trips without train legs)
  for (const et of existingTrips) {
    if (usedExistingTripIds.has(et.id)) continue;
    const stillAttached = allInvoices.filter(
      (inv) => !attachedIds.has(inv.id) && prevTripIdByInvoice.get(inv.id) === et.id
    );
    if (stillAttached.length > 0) {
      stillAttached.forEach((i) => attachedIds.add(i.id));
      const { trip, updatedInvoices } = buildTripFromInvoices({
        id: et.id,
        invoices: stillAttached,
        subsidyConfig,
        existingTrip: et,
      });
      trips.push(trip);
      updatedInvoices.forEach((ui) => invoiceMap.set(ui.id, ui));
    }
  }

  return {
    trips,
    invoices: Array.from(invoiceMap.values()),
  };
}

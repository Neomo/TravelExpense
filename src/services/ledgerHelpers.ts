import {
  InvoiceLedgerRecord,
  InvoiceRecord,
  LedgerRecord,
  ReimbursementClaim,
  TrainLeg,
  TripRecord,
} from '../types/domain';
import { normalizeCityName } from './parserPipeline';
import { getInvoiceAmount, getInvoiceDate } from './exportService';

export type StatsDimension = 'all' | 'month' | 'week';

export interface DestinationStat {
  city: string;
  count: number;
  days: number;
}

export interface DimensionTripStats {
  dimension: StatsDimension;
  rangeLabel: string;
  tripCount: number;
  totalDays: number;
  destinations: DestinationStat[];
  invoicePaidTotal: number;
  subsidyTotal: number;
  grandTotal: number;
}

export interface TimelineMonthGroup {
  monthKey: string;
  monthLabel: string;
  totalDays: number;
  items: {
    record: LedgerRecord;
    indexInMonth: number;
  }[];
}

export interface CalendarTripEntry {
  record: LedgerRecord;
  colorIndex: number;
  legsToday: TrainLeg[];
  cellLabels: string[];
  stayCity?: string;
}

export interface TripColorStyle {
  name: string;
  // Classic UI classes (light + dark)
  classicCell: string;
  classicPill: string;
  classicDot: string;
  // Looseleaf UI classes
  looseleafCell: string;
  looseleafTag: string;
  looseleafDot: string;
}

export const TRIP_COLOR_PALETTE: TripColorStyle[] = [
  {
    name: 'sky',
    classicCell:
      'border-sky-300 bg-sky-50/90 hover:border-sky-400 dark:border-sky-700/70 dark:bg-sky-950/45 dark:hover:border-sky-500',
    classicPill: 'bg-sky-600/12 text-sky-800 dark:bg-sky-400/20 dark:text-sky-200',
    classicDot: 'bg-sky-500',
    looseleafCell: 'border-[#5a84b8]/65 bg-[#cfe3f5]/75 hover:border-[#2c4f9e] dark:bg-[#233a52]/75',
    looseleafTag: 'bg-[#bcd8f0]/85 text-[#1b3668] dark:bg-[#2c4f9e]/45 dark:text-[#d7e8fb]',
    looseleafDot: 'bg-[#2c4f9e] dark:bg-[#6da8e6]',
  },
  {
    name: 'emerald',
    classicCell:
      'border-emerald-300 bg-emerald-50/90 hover:border-emerald-400 dark:border-emerald-700/70 dark:bg-emerald-950/45 dark:hover:border-emerald-500',
    classicPill: 'bg-emerald-600/12 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200',
    classicDot: 'bg-emerald-500',
    looseleafCell: 'border-[#5a9265]/65 bg-[#d6ecc0]/80 hover:border-[#3b7a4b] dark:bg-[#223d2a]/75',
    looseleafTag: 'bg-[#cfe6a8]/90 text-[#224d2d] dark:bg-[#3b7a4b]/45 dark:text-[#cdebd3]',
    looseleafDot: 'bg-[#3b7a4b] dark:bg-[#6fc282]',
  },
  {
    name: 'amber',
    classicCell:
      'border-amber-300 bg-amber-50/90 hover:border-amber-400 dark:border-amber-700/70 dark:bg-amber-950/45 dark:hover:border-amber-500',
    classicPill: 'bg-amber-600/15 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200',
    classicDot: 'bg-amber-500',
    looseleafCell: 'border-[#c49b2d]/65 bg-[#faea9f]/80 hover:border-[#a87f0c] dark:bg-[#473c18]/75',
    looseleafTag: 'bg-[#f7e38a]/90 text-[#5c4304] dark:bg-[#a87f0c]/45 dark:text-[#faea9f]',
    looseleafDot: 'bg-[#b8860b] dark:bg-[#f0c74d]',
  },
  {
    name: 'rose',
    classicCell:
      'border-rose-300 bg-rose-50/90 hover:border-rose-400 dark:border-rose-700/70 dark:bg-rose-950/45 dark:hover:border-rose-500',
    classicPill: 'bg-rose-600/12 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200',
    classicDot: 'bg-rose-500',
    looseleafCell: 'border-[#c86a62]/65 bg-[#f9cac4]/80 hover:border-[#c2412d] dark:bg-[#4a2320]/75',
    looseleafTag: 'bg-[#f6b8b0]/90 text-[#6e1f15] dark:bg-[#c2412d]/45 dark:text-[#f9cac4]',
    looseleafDot: 'bg-[#c2412d] dark:bg-[#e87a6b]',
  },
  {
    name: 'violet',
    classicCell:
      'border-violet-300 bg-violet-50/90 hover:border-violet-400 dark:border-violet-700/70 dark:bg-violet-950/45 dark:hover:border-violet-500',
    classicPill: 'bg-violet-600/12 text-violet-800 dark:bg-violet-400/20 dark:text-violet-200',
    classicDot: 'bg-violet-500',
    looseleafCell: 'border-[#866bc4]/65 bg-[#e3daf8]/80 hover:border-[#6244ab] dark:bg-[#31264a]/75',
    looseleafTag: 'bg-[#d5c6f5]/90 text-[#3e2578] dark:bg-[#6e52b5]/45 dark:text-[#e3daf8]',
    looseleafDot: 'bg-[#7353c4] dark:bg-[#a88ee6]',
  },
  {
    name: 'orange',
    classicCell:
      'border-orange-300 bg-orange-50/90 hover:border-orange-400 dark:border-orange-700/70 dark:bg-orange-950/45 dark:hover:border-orange-500',
    classicPill: 'bg-orange-600/12 text-orange-900 dark:bg-orange-400/20 dark:text-orange-200',
    classicDot: 'bg-orange-500',
    looseleafCell: 'border-[#cc7d42]/65 bg-[#fad1ad]/80 hover:border-[#a4502a] dark:bg-[#4a2e18]/75',
    looseleafTag: 'bg-[#f7c08e]/90 text-[#6b3012] dark:bg-[#c4632b]/45 dark:text-[#fad1ad]',
    looseleafDot: 'bg-[#df6b3c] dark:bg-[#f59a2f]',
  },
  {
    name: 'teal',
    classicCell:
      'border-teal-300 bg-teal-50/90 hover:border-teal-400 dark:border-teal-700/70 dark:bg-teal-950/45 dark:hover:border-teal-500',
    classicPill: 'bg-teal-600/12 text-teal-800 dark:bg-teal-400/20 dark:text-teal-200',
    classicDot: 'bg-teal-500',
    looseleafCell: 'border-[#3d9488]/65 bg-[#c5ebe5]/80 hover:border-[#216e63] dark:bg-[#193d38]/75',
    looseleafTag: 'bg-[#b3e2da]/90 text-[#144c44] dark:bg-[#2a7d71]/45 dark:text-[#c5ebe5]',
    looseleafDot: 'bg-[#2fb1a3] dark:bg-[#5cd4c6]',
  },
  {
    name: 'indigo',
    classicCell:
      'border-indigo-300 bg-indigo-50/90 hover:border-indigo-400 dark:border-indigo-700/70 dark:bg-indigo-950/45 dark:hover:border-indigo-500',
    classicPill: 'bg-indigo-600/12 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200',
    classicDot: 'bg-indigo-500',
    looseleafCell: 'border-[#5c6ec2]/65 bg-[#d5dcf9]/80 hover:border-[#39499e] dark:bg-[#22294a]/75',
    looseleafTag: 'bg-[#c4cef5]/90 text-[#222e6e] dark:bg-[#4252a6]/45 dark:text-[#d5dcf9]',
    looseleafDot: 'bg-[#4f62bd] dark:bg-[#8c9df2]',
  },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getVisitedDestinations(rec: LedgerRecord): string[] {
  const cities: string[] = [];
  const pushCity = (c: string) => {
    const clean = normalizeCityName(c.trim());
    if (!clean) return;
    if (rec.isRoundTrip && clean === normalizeCityName(rec.origin || '')) return;
    if (!cities.includes(clean)) cities.push(clean);
  };

  if (Array.isArray(rec.waypoints)) {
    rec.waypoints.forEach(pushCity);
  }
  if (cities.length === 0 && rec.destination) {
    const cleanDest = normalizeCityName(rec.destination.trim());
    if (cleanDest && (!rec.isRoundTrip || cleanDest !== normalizeCityName(rec.origin || ''))) {
      cities.push(cleanDest);
    }
  }
  if (cities.length === 0 && rec.title) {
    const match = rec.title.match(/[⇄→]\s*([^\s（(→⇄]+)/);
    if (match?.[1]) {
      const parsed = normalizeCityName(match[1]);
      if (parsed && (!rec.isRoundTrip || parsed !== normalizeCityName(rec.origin || ''))) {
        cities.push(parsed);
      }
    }
  }
  if (cities.length === 0 && rec.destination) {
    cities.push(normalizeCityName(rec.destination.trim()) || rec.destination);
  }
  return cities;
}

export function getEffectiveDestination(rec: LedgerRecord): string {
  const visited = getVisitedDestinations(rec);
  return visited[visited.length - 1] || normalizeCityName(rec.destination || '') || rec.origin || '未填写';
}

export function getDestinationDisplay(rec: LedgerRecord): string {
  const visited = getVisitedDestinations(rec);
  if (visited.length > 0) return visited.join(' · ');
  return rec.destination || rec.origin || '-';
}

function diffDaysInclusive(startStr: string, endStr: string): number {
  const t1 = Date.parse(`${startStr}T00:00:00`);
  const t2 = Date.parse(`${endStr}T00:00:00`);
  if (Number.isNaN(t1) || Number.isNaN(t2) || t2 < t1) return 0;
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24)) + 1;
}

export function computeDimensionStats(
  ledger: LedgerRecord[],
  dimension: StatsDimension,
  referenceDate: Date = new Date()
): DimensionTripStats {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();

  let rangeStart = '';
  let rangeEnd = '';
  let rangeLabel = '全部历史记录';

  if (dimension === 'month') {
    const lastDay = new Date(y, m + 1, 0).getDate();
    rangeStart = `${y}-${pad2(m + 1)}-01`;
    rangeEnd = `${y}-${pad2(m + 1)}-${pad2(lastDay)}`;
    rangeLabel = `${y}年${m + 1}月`;
  } else if (dimension === 'week') {
    const dow = (referenceDate.getDay() + 6) % 7; // Monday = 0
    const monday = new Date(y, m, referenceDate.getDate() - dow);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    rangeStart = formatLocalDate(monday);
    rangeEnd = formatLocalDate(sunday);
    rangeLabel = `${rangeStart.slice(5)} ~ ${rangeEnd.slice(5)}`;
  }

  let tripCount = 0;
  let totalDays = 0;
  let invoicePaidTotal = 0;
  let subsidyTotal = 0;
  const destMap = new Map<string, { count: number; days: number }>();

  for (const r of ledger) {
    const start = r.departDate || '';
    const end = r.returnDate || start;

    let daysForPeriod = r.travelDays;
    if (dimension !== 'all') {
      if (!start || start > rangeEnd || end < rangeStart) {
        continue;
      }
      if (start >= rangeStart && end <= rangeEnd) {
        daysForPeriod = r.travelDays;
      } else {
        const overlapStart = start > rangeStart ? start : rangeStart;
        const overlapEnd = end < rangeEnd ? end : rangeEnd;
        daysForPeriod = Math.min(r.travelDays, diffDaysInclusive(overlapStart, overlapEnd));
      }
    }

    tripCount += 1;
    totalDays += daysForPeriod;
    invoicePaidTotal += r.invoicePaidTotal;
    subsidyTotal += r.subsidyTotal;

    const visited = getVisitedDestinations(r);
    const destKeys = visited.length > 0 ? visited : [getEffectiveDestination(r)];
    for (const city of destKeys) {
      if (!city || city === '未填写') continue;
      const cur = destMap.get(city) || { count: 0, days: 0 };
      destMap.set(city, {
        count: cur.count + 1,
        days: cur.days + daysForPeriod,
      });
    }
  }

  const destinations: DestinationStat[] = Array.from(destMap.entries())
    .map(([city, v]) => ({ city, count: v.count, days: v.days }))
    .sort((a, b) => b.count - a.count || b.days - a.days);

  return {
    dimension,
    rangeLabel,
    tripCount,
    totalDays,
    destinations,
    invoicePaidTotal: Number(invoicePaidTotal.toFixed(2)),
    subsidyTotal: Number(subsidyTotal.toFixed(2)),
    grandTotal: Number((invoicePaidTotal + subsidyTotal).toFixed(2)),
  };
}

export function groupLedgerByMonth(records: LedgerRecord[]): TimelineMonthGroup[] {
  const sorted = [...records].sort((a, b) => b.departDate.localeCompare(a.departDate));
  const map = new Map<string, LedgerRecord[]>();

  for (const r of sorted) {
    const key = (r.departDate || r.createdAt || '').slice(0, 7) || '未标注月份';
    const arr = map.get(key) || [];
    arr.push(r);
    map.set(key, arr);
  }

  return Array.from(map.entries()).map(([monthKey, list]) => {
    let monthLabel = monthKey;
    const match = monthKey.match(/^(\d{4})-(\d{2})$/);
    if (match) {
      monthLabel = `${match[1]}年${Number(match[2])}月`;
    }
    const totalDays = list.reduce((s, item) => s + item.travelDays, 0);
    return {
      monthKey,
      monthLabel,
      totalDays,
      items: list.map((record, idx) => ({
        record,
        indexInMonth: idx + 1,
      })),
    };
  });
}

function parseChainTextLegs(rec: LedgerRecord): TrainLeg[] {
  const raw = (rec.trainChainText || '').trim();
  if (!raw) return [];
  const parts = raw.split(/\s*\/\s*/).filter(Boolean);
  if (parts.length === 0) return [];

  return parts
    .map((part, idx) => {
      const m = part.match(/^(?:([A-Za-z]\d+)\s+)?([^\s→-]+)\s*[→-]\s*([^\s→-]+)$/);
      if (!m) return null;
      const trainNo = m[1] || '';
      const from = normalizeCityName(m[2]);
      const to = normalizeCityName(m[3]);
      let dDate = rec.departDate;
      if (parts.length > 1 && idx === parts.length - 1) {
        dDate = rec.returnDate || rec.departDate;
      }
      return {
        invoiceId: `parsed_${rec.id}_${idx}`,
        trainNo,
        departDate: dDate,
        departTime: '',
        departStation: from,
        departCity: from,
        arriveStation: to,
        arriveCity: to,
        seatClass: '',
        amount: 0,
        direction: idx === parts.length - 1 && rec.isRoundTrip ? '返程' : '去程',
      } as TrainLeg;
    })
    .filter((x): x is TrainLeg => x !== null);
}

export function buildLedgerTripLegsMap(
  ledger: LedgerRecord[],
  trips: TripRecord[],
  claims: ReimbursementClaim[],
  invoices: InvoiceRecord[],
  invoiceLedger: InvoiceLedgerRecord[]
): Map<string, TrainLeg[]> {
  const tripById = new Map<string, TripRecord>();
  for (const c of claims) {
    for (const t of c.trips || []) {
      tripById.set(t.id, t);
    }
  }
  for (const t of trips) {
    tripById.set(t.id, t);
  }

  const allTrainInvsByTripId = new Map<string, TrainLeg[]>();
  const seenInvIds = new Set<string>();
  const registerTrainSource = (
    id: string,
    typeKey: string,
    tripId: string | undefined,
    fields: Record<string, string | number>,
    direction?: '去程' | '返程' | '单程' | ''
  ) => {
    if (typeKey !== 'train' || !tripId || seenInvIds.has(id)) return;
    seenInvIds.add(id);
    const dStation = String(fields.departStation || '').trim();
    const aStation = String(fields.arriveStation || '').trim();
    const leg: TrainLeg = {
      invoiceId: id,
      trainNo: String(fields.trainNo || ''),
      departDate: String(fields.departDate || fields.issueDate || ''),
      departTime: String(fields.departTime || ''),
      departStation: dStation,
      departCity: normalizeCityName(dStation),
      arriveStation: aStation,
      arriveCity: normalizeCityName(aStation),
      seatClass: String(fields.seatClass || ''),
      amount: Number(fields.amount || 0),
      direction: direction || '',
    };
    const arr = allTrainInvsByTripId.get(tripId) || [];
    arr.push(leg);
    allTrainInvsByTripId.set(tripId, arr);
  };

  for (const inv of invoices) {
    registerTrainSource(inv.id, inv.typeKey, inv.tripId, inv.fields, inv.direction);
  }
  for (const c of claims) {
    for (const inv of c.invoices || []) {
      registerTrainSource(inv.id, inv.typeKey, inv.tripId, inv.fields, inv.direction);
    }
  }
  for (const ir of invoiceLedger) {
    registerTrainSource(ir.id, ir.typeKey, ir.tripId, ir.fields, ir.direction);
  }

  const result = new Map<string, TrainLeg[]>();
  for (const rec of ledger) {
    let legs: TrainLeg[] = [];
    if (rec.tripId) {
      const trip = tripById.get(rec.tripId);
      if (trip && trip.trainLegs.length > 0) {
        legs = [...trip.trainLegs];
      } else if (allTrainInvsByTripId.has(rec.tripId)) {
        legs = [...(allTrainInvsByTripId.get(rec.tripId) || [])];
      }
    }

    if (legs.length === 0) {
      legs = parseChainTextLegs(rec);
    }

    // Sort chronologically
    legs.sort((a, b) => {
      const ka = `${a.departDate || ''}T${a.departTime || '00:00'}`;
      const kb = `${b.departDate || ''}T${b.departTime || '00:00'}`;
      return ka.localeCompare(kb);
    });

    result.set(rec.id, legs);
  }

  return result;
}

export function buildClosedLoopColorMap(ledger: LedgerRecord[]): Map<string, number> {
  const ordered = [...ledger].sort(
    (a, b) => a.departDate.localeCompare(b.departDate) || a.id.localeCompare(b.id)
  );
  const map = new Map<string, number>();
  let idx = 0;
  for (const rec of ordered) {
    const key = rec.tripId || rec.id;
    if (!map.has(key)) {
      map.set(key, idx % TRIP_COLOR_PALETTE.length);
      idx += 1;
    }
    map.set(rec.id, map.get(key)!);
  }
  return map;
}

export function getCalendarEntriesForDate(
  dateStr: string,
  ledger: LedgerRecord[],
  legsByLedgerId: Map<string, TrainLeg[]>,
  colorMap: Map<string, number>
): CalendarTripEntry[] {
  const matching = ledger
    .filter((r) => r.departDate && r.departDate <= dateStr && (r.returnDate || r.departDate) >= dateStr)
    .sort((a, b) => a.departDate.localeCompare(b.departDate));

  return matching.map((record) => {
    const colorIndex = colorMap.get(record.tripId || record.id) ?? colorMap.get(record.id) ?? 0;
    const allLegs = legsByLedgerId.get(record.id) || [];
    const legsToday = allLegs.filter((l) => l.departDate === dateStr);
    const dest = getEffectiveDestination(record);

    if (legsToday.length > 0) {
      const cellLabels = legsToday.map((l) => {
        const from = l.departCity || normalizeCityName(l.departStation) || record.origin || '?';
        const to = l.arriveCity || normalizeCityName(l.arriveStation) || dest || '?';
        return `${from}-${to}`;
      });
      return {
        record,
        colorIndex,
        legsToday,
        cellLabels: Array.from(new Set(cellLabels)),
      };
    }

    // No explicit train leg on this exact date
    if (allLegs.length === 0) {
      if (dateStr === record.departDate && record.origin && dest && record.origin !== dest) {
        return {
          record,
          colorIndex,
          legsToday: [],
          cellLabels: [`${record.origin}-${dest}`],
        };
      }
      if (
        record.isRoundTrip &&
        dateStr === record.returnDate &&
        dateStr !== record.departDate &&
        record.origin &&
        dest
      ) {
        return {
          record,
          colorIndex,
          legsToday: [],
          cellLabels: [`${dest}-${record.origin}`],
        };
      }
    }

    // Layover / stay day inside multi-day closed-loop trip
    const priorLegs = allLegs.filter((l) => l.departDate && l.departDate < dateStr);
    const stayCity =
      (priorLegs.length > 0
        ? priorLegs[priorLegs.length - 1].arriveCity ||
          normalizeCityName(priorLegs[priorLegs.length - 1].arriveStation)
        : '') || dest;

    return {
      record,
      colorIndex,
      legsToday: [],
      cellLabels: [`驻留·${stayCity || '出差'}`],
      stayCity,
    };
  });
}

export function buildAllInvoicesIndex(
  invoices: InvoiceRecord[],
  claims: ReimbursementClaim[],
  invoiceLedger: InvoiceLedgerRecord[]
): Map<string, { id: string; title: string; categoryLabel: string; amount: number; date: string }[]> {
  const byDate = new Map<
    string,
    { id: string; title: string; categoryLabel: string; amount: number; date: string }[]
  >();
  const seenIds = new Set<string>();

  const pushInv = (
    id: string,
    typeKey: string,
    categoryLabel: string,
    fields: Record<string, string | number>,
    date: string,
    amount: number,
    fallbackName: string
  ) => {
    if (seenIds.has(id)) return;
    seenIds.add(id);
    let title = fallbackName;
    if (typeKey === 'train') {
      const dep = String(fields.departStation || '?');
      const arr = String(fields.arriveStation || '?');
      const no = String(fields.trainNo || '');
      title = `${dep} → ${arr} ${no}`.trim();
    } else if (typeKey === 'hotel') {
      const seller = String(fields.sellerName || '住宿');
      const nights = Number(fields.nights || 1);
      title = `${seller} (${nights}晚)`;
    } else {
      title = String(fields.sellerName || fields.remarks || fallbackName);
    }
    const list = byDate.get(date) || [];
    list.push({ id, title, categoryLabel, amount, date });
    byDate.set(date, list);
  };

  for (const inv of invoices) {
    pushInv(
      inv.id,
      inv.typeKey,
      inv.expenseCategoryLabel,
      inv.fields,
      getInvoiceDate(inv),
      getInvoiceAmount(inv),
      inv.fileName
    );
  }
  for (const c of claims) {
    for (const inv of c.invoices || []) {
      pushInv(
        inv.id,
        inv.typeKey,
        inv.expenseCategoryLabel,
        inv.fields,
        getInvoiceDate(inv),
        getInvoiceAmount(inv),
        inv.fileName
      );
    }
  }
  for (const ir of invoiceLedger) {
    const d = String(
      ir.fields.departDate || ir.fields.checkInDate || ir.fields.issueDate || ir.createdAt.slice(0, 10)
    );
    pushInv(
      ir.id,
      ir.typeKey,
      ir.expenseCategoryLabel,
      ir.fields,
      d,
      Number(ir.fields.amount || 0),
      ir.fileName
    );
  }

  return byDate;
}

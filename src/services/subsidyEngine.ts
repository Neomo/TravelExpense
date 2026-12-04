import {
  CityTier,
  DayCalcMode,
  StaffLevel,
  SubsidyAdjustment,
  SubsidyBreakdownItem,
  SubsidyRuleConfig,
  SubsidySnapshot,
} from '../types/domain';

export const CITY_TIER_LABELS: Record<CityTier, string> = {
  tier1: '一类城市（北上广深等）',
  tier2: '二类城市（省会/计划单列市）',
  other: '其他城市',
};

export const STAFF_LEVEL_LABELS: Record<StaffLevel, string> = {
  staff: '普通员工',
  manager: '主管 / 经理',
  executive: '总监 / 高管',
};

export const DAY_CALC_MODE_LABELS: Record<DayCalcMode, string> = {
  calendar_inclusive: '口径 A：含首尾自然日（返程-出发+1）',
  hours_24: '口径 B：24h 满勤折算',
};

export const DEFAULT_SUBSIDY_CONFIG: SubsidyRuleConfig = {
  cityTier: 'tier2',
  staffLevel: 'staff',
  dayCalcMode: 'calendar_inclusive',
  includeWeekends: true,
  dailyCap: 0,
  tripCap: 0,
  maxTripGapDays: 3,
  items: [
    {
      id: 'sub_meal',
      name: '餐补',
      enabled: true,
      rates: {
        tier1: { staff: 120, manager: 150, executive: 200 },
        tier2: { staff: 100, manager: 120, executive: 160 },
        other: { staff: 80, manager: 100, executive: 130 },
      },
    },
    {
      id: 'sub_city_transport',
      name: '市内交通补助',
      enabled: true,
      rates: {
        tier1: { staff: 80, manager: 100, executive: 120 },
        tier2: { staff: 60, manager: 80, executive: 100 },
        other: { staff: 50, manager: 60, executive: 80 },
      },
    },
    {
      id: 'sub_lodging',
      name: '住宿补贴',
      enabled: false,
      rates: {
        tier1: { staff: 0, manager: 50, executive: 100 },
        tier2: { staff: 0, manager: 40, executive: 80 },
        other: { staff: 0, manager: 30, executive: 60 },
      },
    },
  ],
};

const TIER1_CITIES = new Set(['北京', '上海', '广州', '深圳']);
const TIER2_CITIES = new Set([
  '武汉', '长沙', '成都', '杭州', '南京', '重庆', '西安', '苏州', '天津',
  '郑州', '青岛', '宁波', '厦门', '合肥', '福州', '济南', '大连', '沈阳',
  '昆明', '哈尔滨', '长春', '石家庄', '太原', '南昌', '南宁', '贵阳', '海口',
]);

export function inferCityTier(cities: string[]): CityTier {
  for (const city of cities) {
    if (TIER1_CITIES.has(city)) return 'tier1';
  }
  for (const city of cities) {
    if (TIER2_CITIES.has(city)) return 'tier2';
  }
  return 'other';
}

export function parseDateOnly(dateStr: string): Date | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function countWeekendDays(startStr: string, endStr: string): number {
  const s = parseDateOnly(startStr);
  const e = parseDateOnly(endStr);
  if (!s || !e || e < s) return 0;
  let weekends = 0;
  const cur = new Date(s);
  while (cur <= e) {
    const day = cur.getDay();
    if (day === 0 || day === 6) weekends += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return weekends;
}

export function calculateTravelDays(
  departDate: string,
  returnDate: string,
  departTime: string,
  returnTime: string,
  mode: DayCalcMode,
  includeWeekends: boolean
): { rawDays: number; eligibleDays: number } {
  const s = parseDateOnly(departDate);
  const e = parseDateOnly(returnDate || departDate);
  if (!s || !e) return { rawDays: 1, eligibleDays: 1 };

  const diffCalendar = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);

  let rawDays = diffCalendar;
  if (mode === 'hours_24') {
    const startDt = new Date(`${departDate}T${departTime && /^\d{2}:\d{2}$/.test(departTime) ? departTime : '08:00'}:00`);
    const endDt = new Date(`${returnDate || departDate}T${returnTime && /^\d{2}:\d{2}$/.test(returnTime) ? returnTime : '18:00'}:00`);
    const diffHours = Math.max(1, (endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60));
    rawDays = Math.max(1, Math.floor(diffHours / 24) || (diffHours >= 12 ? 1 : 1));
  }

  let eligibleDays = rawDays;
  if (!includeWeekends && mode === 'calendar_inclusive') {
    const wk = countWeekendDays(departDate, returnDate || departDate);
    eligibleDays = Math.max(0, rawDays - wk);
  }

  return { rawDays, eligibleDays };
}

export function computeSubsidySnapshot(params: {
  config: SubsidyRuleConfig;
  cityTier?: CityTier;
  departDate: string;
  returnDate: string;
  departTime?: string;
  returnTime?: string;
  extraDays?: number;
  overrideDays?: number;
  existingAdjustments?: SubsidyAdjustment[];
  manualAdjustedTotal?: number;
}): SubsidySnapshot {
  const {
    config,
    cityTier = config.cityTier,
    departDate,
    returnDate,
    departTime = '08:00',
    returnTime = '18:00',
    extraDays = 0,
    overrideDays,
    existingAdjustments = [],
    manualAdjustedTotal,
  } = params;

  const { rawDays, eligibleDays: baseDays } = calculateTravelDays(
    departDate,
    returnDate,
    departTime,
    returnTime,
    config.dayCalcMode,
    config.includeWeekends
  );

  const eligibleDays =
    typeof overrideDays === 'number' && !Number.isNaN(overrideDays)
      ? Math.max(0, overrideDays)
      : Math.max(0, baseDays + extraDays);

  let dailySum = 0;
  const rawBreakdown: SubsidyBreakdownItem[] = config.items
    .filter((item) => item.enabled)
    .map((item) => {
      const rate = item.rates[cityTier]?.[config.staffLevel] ?? 0;
      dailySum += rate;
      return {
        itemId: item.id,
        name: item.name,
        dailyRate: rate,
        days: eligibleDays,
        subtotal: Number((rate * eligibleDays).toFixed(2)),
      };
    });

  let calculatedTotal = Number((dailySum * eligibleDays).toFixed(2));

  // Apply daily cap if configured
  if (config.dailyCap > 0 && dailySum > config.dailyCap) {
    calculatedTotal = Number((config.dailyCap * eligibleDays).toFixed(2));
  }

  // Apply trip cap if configured
  if (config.tripCap > 0 && calculatedTotal > config.tripCap) {
    calculatedTotal = Number(config.tripCap.toFixed(2));
  }

  const finalTotal =
    typeof manualAdjustedTotal === 'number' && !Number.isNaN(manualAdjustedTotal)
      ? Number(manualAdjustedTotal.toFixed(2))
      : calculatedTotal;

  return {
    cityTier,
    staffLevel: config.staffLevel,
    dayCalcMode: config.dayCalcMode,
    includeWeekends: config.includeWeekends,
    eligibleDays,
    rawDays: rawDays + extraDays,
    dailyCap: config.dailyCap,
    tripCap: config.tripCap,
    breakdown: rawBreakdown,
    calculatedTotal,
    finalTotal,
    adjustments: existingAdjustments,
    snapshotAt: new Date().toISOString(),
  };
}

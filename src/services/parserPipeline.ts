import { InvoiceRecord, TicketTypeSchema, ValidationIssue } from '../types/domain';
import { getSchemaMeta } from './typeRegistry';

// Clean raw OCR / PDF text: normalize full-width symbols, collapse spaced Chinese labels & ¥ gaps
export function cleanOcrText(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/￥/g, '¥')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/：/g, ':')
    .replace(/，/g, ',')
    .replace(/仅供报销使用|仅供报销|国家税务总局监制|全国统一发票监制章|电子发票服务平台/g, ' ')
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

  // Normalize spaced-out Chinese e-invoice labels
  text = text
    .replace(/价\s*税\s*合\s*计/g, '价税合计')
    .replace(/\(\s*大\s*写\s*\)/g, '(大写)')
    .replace(/\(\s*小\s*写\s*\)/g, '(小写)')
    .replace(/发\s*票\s*号\s*码/g, '发票号码')
    .replace(/发\s*票\s*代\s*码/g, '发票代码')
    .replace(/开\s*票\s*日\s*期/g, '开票日期')
    .replace(/电\s*子\s*客\s*票\s*号/g, '电子客票号')
    .replace(/购\s*买\s*方\s*名\s*称/g, '购买方名称')
    .replace(/销\s*售\s*方\s*名\s*称/g, '销售方名称')
    .replace(/合\s+计/g, '合计')
    .replace(/金\s+额/g, '金额')
    .replace(/税\s+额/g, '税额')
    .replace(/备\s+注/g, '备注')
    .replace(/名\s+称/g, '名称')
    .replace(/单\s+价/g, '单价')
    .replace(/数\s+量/g, '数量');

  // Fix spacing between ¥ and digits e.g. "¥ 13.12" -> "¥13.12"
  text = text.replace(/¥\s+(-?\d)/g, '¥$1');

  // Fix spacing inside Chinese dates e.g. "2026 年 12 月 03 日" -> "2026年12月03日"
  text = text.replace(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, '$1年$2月$3日');

  // Fix "汉口 站" -> "汉口站"
  text = text.replace(/([\u4e00-\u9fa5]{2,5})\s+站\b/g, '$1站');

  return text;
}

export function normalizeDateString(input: string): string {
  if (!input) return '';
  const m1 = input.match(/(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*日?/);
  if (m1) {
    const y = m1[1];
    const m = m1[2].padStart(2, '0');
    const d = m1[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const mSpace = input.match(/\b(20\d{2})\s+(\d{1,2})\s+(\d{1,2})\b/);
  if (mSpace) {
    return `${mSpace[1]}-${mSpace[2].padStart(2, '0')}-${mSpace[3].padStart(2, '0')}`;
  }
  const m2 = input.match(/\b(20\d{2})(\d{2})(\d{2})\b/);
  if (m2) {
    return `${m2[1]}-${m2[2]}-${m2[3]}`;
  }
  return '';
}

export function normalizeAmountValue(input: string): number {
  if (!input) return 0;
  const cleaned = input.replace(/[,¥￥元\s]/g, '');
  const m = cleaned.match(/-?\d+(?:\.\d{1,2})?/);
  if (!m) return 0;
  const val = parseFloat(m[0]);
  return Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
}

export function parseChineseUppercaseRmb(cnStr: string): number {
  if (!cnStr) return 0;
  const digits: Record<string, number> = {
    零: 0, 壹: 1, 贰: 2, 叁: 3, 肆: 4, 伍: 5, 陆: 6, 柒: 7, 捌: 8, 玖: 9,
  };
  const smallUnits: Record<string, number> = { 拾: 10, 佰: 100, 仟: 1000 };

  const [intPart, decPart = ''] = cnStr.split(/[圆元]/);
  let totalInt = 0;

  if (intPart) {
    const sections = intPart.split('万');
    const parseSection = (sec: string) => {
      let sum = 0;
      let cur = 0;
      for (const ch of sec) {
        if (ch in digits) {
          cur = digits[ch];
        } else if (ch in smallUnits) {
          sum += (cur || 1) * smallUnits[ch];
          cur = 0;
        }
      }
      return sum + cur;
    };

    if (sections.length === 2) {
      totalInt = parseSection(sections[0]) * 10000 + parseSection(sections[1]);
    } else {
      totalInt = parseSection(sections[0]);
    }
  }

  let decVal = 0;
  const jiaoM = decPart.match(/([零壹贰叁肆伍陆柒捌玖])角/);
  const fenM = decPart.match(/([零壹贰叁肆伍陆柒捌玖])分/);
  if (jiaoM) decVal += (digits[jiaoM[1]] || 0) * 0.1;
  if (fenM) decVal += (digits[fenM[1]] || 0) * 0.01;

  const result = Number((totalInt + decVal).toFixed(2));
  return Number.isFinite(result) ? result : 0;
}

const STATION_CITY_MAP: Record<string, string> = {
  汉口: '武汉', 武昌: '武汉', 武汉: '武汉', 武汉东: '武汉',
  天门南: '天门', 天门: '天门', 仙桃西: '仙桃', 仙桃: '仙桃', 潜江: '潜江',
  宜昌东: '宜昌', 宜昌: '宜昌', 襄阳东: '襄阳', 襄阳: '襄阳',
  荆州: '荆州', 孝感东: '孝感', 孝感北: '孝感', 孝感: '孝感',
  咸宁北: '咸宁', 咸宁: '咸宁', 黄石北: '黄石', 黄石: '黄石', 鄂州: '鄂州',
  长沙南: '长沙', 长沙: '长沙', 长沙西: '长沙', 株洲西: '株洲', 岳阳东: '岳阳',
  深圳北: '深圳', 深圳东: '深圳', 深圳西: '深圳', 福田: '深圳', 坪山: '深圳', 光明城: '深圳', 深圳: '深圳',
  北京南: '北京', 北京西: '北京', 北京北: '北京', 北京东: '北京', 北京朝阳: '北京', 北京丰台: '北京', 清河: '北京', 北京: '北京',
  上海虹桥: '上海', 上海南: '上海', 上海西: '上海', 上海松江: '上海', 上海: '上海',
  广州南: '广州', 广州东: '广州', 广州北: '广州', 广州白云: '广州', 广州: '广州',
  杭州东: '杭州', 杭州南: '杭州', 杭州西: '杭州', 杭州: '杭州',
  成都东: '成都', 成都南: '成都', 成都西: '成都', 天府机场: '成都', 成都: '成都',
  重庆北: '重庆', 重庆西: '重庆', 沙坪坝: '重庆', 重庆: '重庆',
  西安北: '西安', 西安南: '西安', 西安: '西安',
  南京南: '南京', 南京: '南京',
  苏州北: '苏州', 苏州园区: '苏州', 苏州: '苏州',
  天津西: '天津', 天津南: '天津', 天津: '天津',
  郑州东: '郑州', 郑州航空港: '郑州', 郑州: '郑州',
  合肥南: '合肥', 合肥: '合肥',
  南昌西: '南昌', 南昌: '南昌',
  福州南: '福州', 福州: '福州',
  厦门北: '厦门', 厦门: '厦门',
  青岛北: '青岛', 青岛西: '青岛', 青岛: '青岛',
  济南西: '济南', 济南东: '济南', 济南: '济南',
  沈阳北: '沈阳', 沈阳南: '沈阳', 沈阳: '沈阳',
  大连北: '大连', 大连: '大连',
  哈尔滨西: '哈尔滨', 哈尔滨: '哈尔滨',
  昆明南: '昆明', 昆明: '昆明',
  贵阳北: '贵阳', 贵阳东: '贵阳', 贵阳: '贵阳',
  南宁东: '南宁', 南宁: '南宁',
  太原南: '太原', 太原: '太原',
};

const PINYIN_STATION_MAP: Record<string, string> = {
  hankou: '汉口', wuchang: '武昌', wuhan: '武汉',
  tianmennan: '天门南', tianmen: '天门', xiantaoxi: '仙桃西', qianjiang: '潜江',
  yichangdong: '宜昌东', xiangyangdong: '襄阳东', jingzhou: '荆州',
  changshanan: '长沙南', changsha: '长沙', shenzhenbei: '深圳北', shenzhen: '深圳',
  beijingxi: '北京西', beijingnan: '北京南', shanghaihongqiao: '上海虹桥', guangzhounan: '广州南',
};

export function normalizeCityName(stationOrText: string): string {
  if (!stationOrText) return '';
  let s = stationOrText.trim().replace(/[站市]$/g, '');
  if (STATION_CITY_MAP[s]) return STATION_CITY_MAP[s];

  const stripped = s.replace(/(东|南|西|北|机场|高铁|新)$/g, '');
  if (STATION_CITY_MAP[stripped]) return STATION_CITY_MAP[stripped];
  return s;
}

const KNOWN_CITIES = [
  '北京', '上海', '广州', '深圳', '武汉', '长沙', '成都', '杭州', '南京', '重庆',
  '西安', '苏州', '天津', '郑州', '青岛', '宁波', '厦门', '合肥', '福州', '济南',
  '大连', '沈阳', '昆明', '哈尔滨', '长春', '石家庄', '太原', '南昌', '南宁', '贵阳',
  '海口', '珠海', '佛山', '东莞', '无锡', '常州', '温州', '泉州', '烟台', '洛阳',
  '宜昌', '天门', '襄阳', '荆州', '黄石', '十堰', '孝感', '荆门', '鄂州', '黄冈',
  '咸宁', '随州', '恩施', '仙桃', '潜江', '岳阳', '株洲', '湘潭', '衡阳', '常德',
];

export function inferCityFromText(text: string): string {
  if (!text) return '';
  // Prefer explicit "XX市" pattern (excluding generic words like 城市/超市/门市)
  const cityMatches = Array.from(text.matchAll(/([\u4e00-\u9fa5]{2,4})市/g));
  for (const m of cityMatches) {
    const candidate = m[1];
    if (!['城市', '超市', '门市', '省市', '夜市', '集市'].includes(candidate) && !candidate.endsWith('省')) {
      return candidate;
    }
  }
  for (const city of KNOWN_CITIES) {
    if (text.includes(city)) return city;
  }
  return '';
}

function scoreSchemaMatch(text: string, schema: TicketTypeSchema): number {
  if (!schema.enabled || schema.rules.length === 0) return 0;
  let score = 0;
  for (const rule of schema.rules) {
    if (!rule.pattern) continue;
    if (rule.mode === 'keyword') {
      if (text.includes(rule.pattern)) {
        score += rule.weight;
      }
    } else {
      try {
        const rx = new RegExp(rule.pattern, 'i');
        if (rx.test(text)) {
          score += rule.weight;
        }
      } catch {
        // Ignore invalid user regex
      }
    }
  }
  return score;
}

export function matchTicketSchema(
  cleanedText: string,
  schemas: TicketTypeSchema[]
): { typeKey: string; matchScore: number } {
  const sorted = [...schemas].filter((s) => s.enabled).sort((a, b) => b.priority - a.priority);
  let bestKey = 'unclassified';
  let bestScore = 0;

  for (const schema of sorted) {
    const score = scoreSchemaMatch(cleanedText, schema);
    if (score >= 25 && score > bestScore) {
      bestScore = score;
      bestKey = schema.typeKey;
    }
  }
  return { typeKey: bestKey, matchScore: bestScore };
}

function cleanCompanyName(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\s*(?:统一社会信用代码|纳税人识别号|名称|购买方|销售方).*$/g, '')
    .trim();
}

function extractCommonInvoiceMeta(text: string) {
  // 发票代码 (10 or 12 digits)
  const codeMatch = text.match(/发票代码[:\s]*([0-9]{10,12})/);
  // 发票号码 (8 or 20 digits for 数电票)
  const numMatch =
    text.match(/发票号码[:\s]*([0-9]{8,20})/) ||
    text.match(/票号[:\s]*([0-9]{8,20})/) ||
    text.match(/\b(2[0-9]{19})\b/);
  // 校验码 / 电子客票号
  const checkMatch =
    text.match(/电子客票号[:\s]*([0-9]{15,30})/) ||
    text.match(/校验码[:\s]*([0-9\s]{6,25})/);
  // 开票日期
  const issueDateMatch =
    text.match(/开票日期[:\s]*(\d{4}\s*[年\-/.]\s*\d{1,2}\s*[月\-/.]\s*\d{1,2}\s*日?)/) ||
    text.match(/开票日期[:\s]*(\d{4}\s+\d{1,2}\s+\d{1,2})/) ||
    text.match(/(\d{4}年\d{1,2}月\d{1,2}日)/);

  // 1) 价税合计 (小写) — highest priority on Chinese VAT/e-invoices
  const lowercaseTotalMatch =
    text.match(/(?:价税合计[^\n]*?\(小写\)|\(小写\))\s*[¥￥]?\s*([0-9]+(?:\.[0-9]{1,2})?)/) ||
    text.match(/(?:价税合计|实付金额|票价)\s*[:：]?\s*[¥￥]?\s*([0-9]+(?:\.[0-9]{1,2})?)/);

  // 2) Chinese uppercase RMB cross-check
  const upperMatch = text.match(/价税合计\s*\(大写\)\s*([零壹贰叁肆伍陆柒捌玖拾佰仟万亿圆元角分整]+)/);
  const upperAmount = upperMatch ? parseChineseUppercaseRmb(upperMatch[1]) : 0;

  let amount = lowercaseTotalMatch ? normalizeAmountValue(lowercaseTotalMatch[1]) : 0;
  if (amount <= 0 && upperAmount > 0) {
    amount = upperAmount;
  }
  if (amount <= 0) {
    const allYen = Array.from(text.matchAll(/[¥￥]\s*([0-9]+(?:\.[0-9]{1,2})?)/g)).map((m) =>
      normalizeAmountValue(m[1])
    );
    if (allYen.length > 0) {
      // On VAT invoices, 价税合计 is typically the largest ¥ value
      amount = Math.max(...allYen);
    }
  }

  // 3) 不含税金额 & 税额 from "合计 ¥12.74 ¥0.38" or explicit labels
  let amountExclTax = 0;
  let taxAmount = 0;
  const summaryRowMatch = text.match(/合计\s*[¥￥]?\s*(-?[0-9]+\.[0-9]{2})\s+[¥￥]?\s*(-?[0-9]+\.[0-9]{2})/);
  if (summaryRowMatch) {
    amountExclTax = normalizeAmountValue(summaryRowMatch[1]);
    taxAmount = normalizeAmountValue(summaryRowMatch[2]);
  } else {
    const exclMatch = text.match(/(?:不含税金额|合计金额)\s*[:：]?\s*[¥￥]?\s*([0-9]+\.[0-9]{2})/);
    const taxMatch = text.match(/税额\s*[:：]?\s*[¥￥]?\s*([0-9]+\.[0-9]{2})/);
    amountExclTax = exclMatch ? normalizeAmountValue(exclMatch[1]) : 0;
    taxAmount = taxMatch ? normalizeAmountValue(taxMatch[1]) : 0;
  }

  // 4) Seller Name (strictly distinguish Buyer vs Seller in dual-column 数电票)
  let sellerName = '';
  const explicitSeller = text.match(/销售方名称[:\s]*([^\n\r]+)/);
  if (explicitSeller?.[1]) {
    sellerName = cleanCompanyName(explicitSeller[1]);
  } else {
    // Find all "名称:" occurrences NOT preceded by "购买方" (stopping before next 名称: or end of line)
    const nameMatches = Array.from(text.matchAll(/(?<!购买方)名称[:\s]*([^\n\r]+?)(?=\s+名称[:\s]|$)/gm))
      .map((m) => cleanCompanyName(m[1]))
      .filter(Boolean);
    if (nameMatches.length >= 2) {
      // On dual-column invoices, 1st is Buyer, 2nd is Seller
      sellerName = nameMatches[1];
    } else if (nameMatches.length === 1 && !text.includes(`购买方名称:${nameMatches[0]}`) && !text.includes(`购买方名称：${nameMatches[0]}`)) {
      sellerName = nameMatches[0];
    }
  }

  const remarksMatch = text.match(/备注[:\s]*([^\n\r]{2,120})/);
  const rawRemarks = remarksMatch?.[1]?.trim() || '';
  const remarks = /^开票人/.test(rawRemarks) ? '' : rawRemarks;

  return {
    invoiceCode: codeMatch?.[1]?.trim() || '',
    invoiceNumber: numMatch?.[1]?.trim() || '',
    checkCode: checkMatch?.[1]?.replace(/\s+/g, '') || '',
    issueDate: normalizeDateString(issueDateMatch?.[1] || ''),
    amount,
    amountExclTax,
    taxAmount,
    sellerName,
    remarks,
  };
}

function extractTrainFields(text: string): Record<string, string | number> {
  const common = extractCommonInvoiceMeta(text);

  // Train No e.g. D5941, G1012, C2001, K102
  const trainNoMatch = text.match(/\b([GDKZTCSYL]\d{1,4})\b/i);
  const trainNo = trainNoMatch ? trainNoMatch[1].toUpperCase() : '';

  // Departure date & time: prioritize line with "HH:MM开" so we don't confuse with 开票日期
  const departWithKai = text.match(
    /(\d{4}\s*[年\-/.]\s*\d{1,2}\s*[月\-/.]\s*\d{1,2}\s*日?)\s*(\d{1,2}:\d{2})\s*开/
  );
  const departSpaceWithTime = text.match(/(\d{4}\s+\d{1,2}\s+\d{1,2})\s+(\d{2}:\d{2})/);
  // Fallback: any date NOT immediately preceded by "开票日期:"
  const allDates = Array.from(
    text.matchAll(/(?<!开票日期[:\s]*)(\d{4}[年\-/.]\d{1,2}[月\-/.]\d{1,2}日?)/g)
  ).map((m) => normalizeDateString(m[1]));

  const departDate =
    normalizeDateString(departWithKai?.[1] || '') ||
    normalizeDateString(departSpaceWithTime?.[1] || '') ||
    allDates.find((d) => d && d !== common.issueDate) ||
    allDates[0] ||
    common.issueDate;

  const departTimeMatch = text.match(/(\d{2}:\d{2})\s*开/) || text.match(/(?:出发时间|乘车时间)\s*[:：]?\s*(\d{2}:\d{2})/) || text.match(/\b(\d{2}:\d{2})\b/);
  const departTime = departWithKai?.[2] || departSpaceWithTime?.[2] || departTimeMatch?.[1] || '';

  // Stations extraction:
  // Pattern 1: "汉口站 D5941 天门南站" or "汉口 D5941 天门南"
  let departStation = '';
  let arriveStation = '';
  const aroundTrain = text.match(
    /([\u4e00-\u9fa5]{2,6})\s*站?\s+[GDKZTCSYL]\d{1,4}\s+([\u4e00-\u9fa5]{2,6})\s*站?/i
  );
  if (aroundTrain) {
    departStation = aroundTrain[1].replace(/站$/, '');
    arriveStation = aroundTrain[2].replace(/站$/, '');
  }

  // Pattern 2: arrow / dash
  if (!departStation || !arriveStation) {
    const arrowStations = text.match(
      /([\u4e00-\u9fa5]{2,6}站?)\s*(?:->|→|——|—|-|至)\s*([\u4e00-\u9fa5]{2,6}站?)/
    );
    if (arrowStations) {
      departStation = arrowStations[1].replace(/站$/, '');
      arriveStation = arrowStations[2].replace(/站$/, '');
    }
  }

  // Pattern 3: "...站" tokens
  if (!departStation || !arriveStation) {
    const stationTokens = Array.from(text.matchAll(/([\u4e00-\u9fa5]{2,5})站/g)).map((m) => m[1]);
    if (stationTokens.length >= 2) {
      departStation = stationTokens[0];
      arriveStation = stationTokens[1];
    }
  }

  // Pattern 4: Pinyin fallback (if CJK font missing in OCR)
  if (!departStation || !arriveStation) {
    const lower = text.toLowerCase();
    const matchedPinyin: string[] = [];
    for (const [py, zh] of Object.entries(PINYIN_STATION_MAP)) {
      if (lower.includes(py)) matchedPinyin.push(zh);
    }
    if (matchedPinyin.length >= 2) {
      departStation = departStation || matchedPinyin[0];
      arriveStation = arriveStation || matchedPinyin[1];
    }
  }

  // Coach & seat: "02车16B号" or "02 16B"
  const coachSeat =
    text.match(/(\d{1,2})\s*车\s*(\d{1,3}[A-F]?号?)/) ||
    text.match(/\b(0?\d)\s+(\d{2}[A-F])\b/);
  const seatClassMatch = text.match(/(二等座|一等座|商务座|特等座|硬卧|软卧|硬座|无座)/);

  // Fare: handle "票价:\n￥31.00" or "￥31.00"
  const fareMatch =
    text.match(/票价[:\s\n]*[¥￥]?\s*([0-9]+(?:\.[0-9]{1,2})?)/) ||
    text.match(/[¥￥]\s*([0-9]+\.[0-9]{2})/);
  const amount = fareMatch ? normalizeAmountValue(fareMatch[1]) : common.amount;

  return {
    departDate,
    departTime,
    departStation,
    arriveStation,
    trainNo,
    coachNo: coachSeat?.[1] ? `${coachSeat[1]}车` : '',
    seatNo: coachSeat?.[2] || '',
    seatClass: seatClassMatch?.[1] || '二等座',
    amount,
    issueDate: common.issueDate || departDate,
    invoiceCode: common.invoiceCode,
    invoiceNumber: common.invoiceNumber,
    checkCode: common.checkCode,
  };
}

function extractHotelFields(text: string): Record<string, string | number> {
  const common = extractCommonInvoiceMeta(text);
  const checkInMatch = text.match(/(?:入住|入店|Check-in)[^\d]{0,8}(\d{4}[年\-/.]\d{1,2}[月\-/.]\d{1,2}日?)/i);
  const checkOutMatch = text.match(/(?:离店|退房|Check-out)[^\d]{0,8}(\d{4}[年\-/.]\d{1,2}[月\-/.]\d{1,2}日?)/i);

  let checkInDate = normalizeDateString(checkInMatch?.[1] || '');
  let checkOutDate = normalizeDateString(checkOutMatch?.[1] || '');

  if (!checkInDate || !checkOutDate) {
    const rangeMatch = text.match(/(\d{4}[年\-/.]\d{1,2}[月\-/.]\d{1,2}日?)\s*(?:至|—|-|~|到)\s*(\d{4}[年\-/.]\d{1,2}[月\-/.]\d{1,2}日?)/);
    if (rangeMatch) {
      checkInDate = normalizeDateString(rangeMatch[1]);
      checkOutDate = normalizeDateString(rangeMatch[2]);
    }
  }

  let nights = 1;
  const nightsMatch = text.match(/(?:住宿|共|住)\s*(\d{1,2})\s*(?:晚|天|夜)/);
  if (checkInDate && checkOutDate) {
    const d1 = new Date(checkInDate);
    const d2 = new Date(checkOutDate);
    const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    if (diff > 0) nights = diff;
  } else if (nightsMatch) {
    nights = Math.max(1, parseInt(nightsMatch[1], 10));
  }

  // Extract city strictly from sellerName & remarks first so Buyer's city doesn't pollute
  const city = inferCityFromText(`${common.sellerName} ${common.remarks}`) || inferCityFromText(text);

  return {
    issueDate: common.issueDate || checkOutDate || checkInDate,
    sellerName: common.sellerName,
    amount: common.amount,
    amountExclTax: common.amountExclTax,
    taxAmount: common.taxAmount,
    invoiceCode: common.invoiceCode,
    invoiceNumber: common.invoiceNumber,
    checkInDate: checkInDate || common.issueDate,
    checkOutDate: checkOutDate || common.issueDate,
    nights,
    city,
    remarks: common.remarks,
  };
}

function extractTransportFields(text: string): Record<string, string | number> {
  const common = extractCommonInvoiceMeta(text);
  // On 旅客运输服务, check sellerName + remarks (avoid buyer company city overriding if seller has city)
  const sellerOrRemarksCity = inferCityFromText(`${common.sellerName} ${common.remarks}`);
  const sellerFallback = common.sellerName || (text.includes('滴滴') ? '滴滴出行科技有限公司' : '');

  return {
    issueDate: common.issueDate,
    sellerName: sellerFallback,
    amount: common.amount,
    amountExclTax: common.amountExclTax,
    taxAmount: common.taxAmount,
    invoiceCode: common.invoiceCode,
    invoiceNumber: common.invoiceNumber,
    city: sellerOrRemarksCity,
    remarks: common.remarks,
  };
}

function extractCustomFields(text: string, schema: TicketTypeSchema): Record<string, string | number> {
  const common = extractCommonInvoiceMeta(text);
  const fields: Record<string, string | number> = {};

  for (const tpl of schema.fields) {
    let val: string | number = tpl.defaultValue ?? '';
    if (tpl.extractRegex) {
      try {
        const rx = new RegExp(tpl.extractRegex, 'i');
        const m = text.match(rx);
        if (m) {
          const captured = m[1] ?? m[0];
          if (tpl.fieldType === 'amount' || tpl.fieldType === 'number') {
            val = normalizeAmountValue(captured);
          } else if (tpl.fieldType === 'date') {
            val = normalizeDateString(captured) || captured;
          } else {
            val = captured.trim();
          }
        }
      } catch {
        // Ignore bad regex
      }
    } else {
      if (tpl.key === 'amount') val = common.amount;
      else if (tpl.key === 'issueDate') val = common.issueDate;
      else if (tpl.key === 'sellerName') val = common.sellerName;
      else if (tpl.key === 'invoiceCode') val = common.invoiceCode;
      else if (tpl.key === 'invoiceNumber') val = common.invoiceNumber;
      else if (tpl.key === 'remarks') val = common.remarks;
      else if (tpl.key === 'city') val = inferCityFromText(`${common.sellerName} ${common.remarks}`);
    }
    fields[tpl.key] = val;
  }
  return fields;
}

export function validateInvoiceFields(
  typeKey: string,
  fields: Record<string, string | number>,
  schema: TicketTypeSchema
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const tpl of schema.fields) {
    if (!tpl.required) continue;
    const v = fields[tpl.key];
    if (v === undefined || v === null || v === '' || (tpl.fieldType === 'amount' && Number(v) <= 0)) {
      issues.push({
        field: tpl.key,
        severity: 'warning',
        message: `缺少必填字段「${tpl.label}」`,
      });
    }
  }

  const amt = Number(fields.amount || 0);
  if (amt < 0) {
    issues.push({ field: 'amount', severity: 'error', message: '金额不能为负数' });
  }

  if (typeKey === 'hotel') {
    const nights = Number(fields.nights || 0);
    if (nights <= 0 || nights > 60) {
      issues.push({ field: 'nights', severity: 'warning', message: '住宿天数异常，请核对入住与离店日期' });
    }
    if (fields.checkInDate && fields.checkOutDate && String(fields.checkOutDate) < String(fields.checkInDate)) {
      issues.push({ field: 'checkOutDate', severity: 'error', message: '离店日期早于入住日期' });
    }
  }

  if (typeKey === 'train') {
    if (!fields.departStation || !fields.arriveStation) {
      issues.push({ field: 'departStation', severity: 'warning', message: '未能完整识别出发/到达站，影响行程串联' });
    }
  }

  return issues;
}

export function computeConfidenceScore(
  typeKey: string,
  matchScore: number,
  issues: ValidationIssue[],
  fields: Record<string, string | number>
): number {
  if (typeKey === 'unclassified') return Math.min(45, 25 + (Number(fields.amount) > 0 ? 15 : 0));
  let base = Math.min(96, 58 + Math.round(matchScore * 0.45));
  for (const issue of issues) {
    base -= issue.severity === 'error' ? 20 : 10;
  }
  return Math.max(15, Math.min(99, base));
}

export function checkDuplicateInvoice(
  candidate: { invoiceCode?: string; invoiceNumber?: string },
  existing: InvoiceRecord[],
  ignoreId?: string
): InvoiceRecord | undefined {
  const code = (candidate.invoiceCode || '').trim();
  const num = (candidate.invoiceNumber || '').trim();
  if (!num) return undefined;

  return existing.find((inv) => {
    if (ignoreId && inv.id === ignoreId) return false;
    const eCode = String(inv.fields.invoiceCode || '').trim();
    const eNum = String(inv.fields.invoiceNumber || '').trim();
    if (code && eCode) {
      return code === eCode && num === eNum;
    }
    return num.length >= 12 && num === eNum;
  });
}

export function parseRecognizedTextToInvoice(params: {
  id: string;
  fileName: string;
  fileType: 'image' | 'pdf';
  rawText: string;
  imageDataUrl?: string;
  preprocessedDataUrl?: string;
  schemas: TicketTypeSchema[];
  existingInvoices: InvoiceRecord[];
}): InvoiceRecord {
  const { id, fileName, fileType, rawText, imageDataUrl, preprocessedDataUrl, schemas, existingInvoices } = params;
  const cleanedText = cleanOcrText(rawText);
  const { typeKey, matchScore } = matchTicketSchema(cleanedText, schemas);
  const schema = getSchemaMeta(schemas, typeKey);

  let fields: Record<string, string | number>;
  if (typeKey === 'train') {
    fields = extractTrainFields(cleanedText);
  } else if (typeKey === 'hotel') {
    fields = extractHotelFields(cleanedText);
  } else if (typeKey === 'transport') {
    fields = extractTransportFields(cleanedText);
  } else {
    fields = extractCustomFields(cleanedText, schema);
  }

  const validationIssues = validateInvoiceFields(typeKey, fields, schema);
  const dup = checkDuplicateInvoice(
    {
      invoiceCode: String(fields.invoiceCode || ''),
      invoiceNumber: String(fields.invoiceNumber || ''),
    },
    existingInvoices
  );

  if (dup) {
    validationIssues.push({
      field: 'invoiceNumber',
      severity: 'error',
      message: `疑似重复票据（与「${dup.fileName}」发票代码/号码一致）`,
    });
  }

  const confidence = computeConfidenceScore(typeKey, matchScore, validationIssues, fields);
  const needsReview = typeKey === 'unclassified' || confidence < 70 || validationIssues.length > 0;

  const normalizedCity =
    typeKey === 'train'
      ? normalizeCityName(String(fields.arriveStation || fields.departStation || ''))
      : normalizeCityName(String(fields.city || ''));

  const now = new Date().toISOString();

  return {
    id,
    fileName,
    fileType,
    imageDataUrl,
    preprocessedDataUrl,
    rawOcrText: rawText,
    cleanedText,
    typeKey,
    expenseCategory: schema.expenseCategory,
    expenseCategoryLabel: schema.expenseCategoryLabel,
    confidence,
    needsReview,
    isDuplicate: Boolean(dup),
    duplicateOfId: dup?.id,
    fields,
    normalizedCity,
    validationIssues,
    createdAt: now,
    updatedAt: now,
  };
}

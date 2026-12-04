import { TicketTypeSchema } from '../types/domain';

export const BUILTIN_TICKET_SCHEMAS: TicketTypeSchema[] = [
  {
    typeKey: 'train',
    displayName: '铁路电子客票',
    icon: 'Train',
    color: '#2563EB',
    expenseCategory: 'train_fee',
    expenseCategoryLabel: '火车费用',
    priority: 100,
    enabled: true,
    isBuiltin: true,
    rules: [
      { id: 'r_train_1', mode: 'keyword', pattern: '铁路电子客票', weight: 50 },
      { id: 'r_train_2', mode: 'keyword', pattern: '电子客票号', weight: 45 },
      { id: 'r_train_3', mode: 'keyword', pattern: '中国铁路', weight: 30 },
      { id: 'r_train_4', mode: 'keyword', pattern: '12306', weight: 25 },
      { id: 'r_train_5', mode: 'regex', pattern: '[GDKZTCSYL]\\d{1,4}\\s*次?', weight: 25 },
      { id: 'r_train_6', mode: 'regex', pattern: '(二等座|一等座|商务座|硬卧|软卧|无座)', weight: 20 },
    ],
    fields: [
      { key: 'departDate', label: '出发日期', fieldType: 'date', required: true, isCore: true },
      { key: 'departTime', label: '出发时间', fieldType: 'text', required: true, isCore: true },
      { key: 'departStation', label: '出发站点', fieldType: 'text', required: true, isCore: true },
      { key: 'arriveStation', label: '到达站点', fieldType: 'text', required: true, isCore: true },
      { key: 'trainNo', label: '车次号', fieldType: 'text', required: true, isCore: true },
      { key: 'amount', label: '票面票价', fieldType: 'amount', required: true, isCore: true },
      { key: 'seatClass', label: '座位等级', fieldType: 'enum', enumOptions: ['二等座', '一等座', '商务座', '硬卧', '软卧', '硬座', '无座'], required: false, isCore: false },
      { key: 'coachNo', label: '车厢号', fieldType: 'text', required: false, isCore: false },
      { key: 'seatNo', label: '座位号', fieldType: 'text', required: false, isCore: false },
      { key: 'issueDate', label: '开票日期', fieldType: 'date', required: false, isCore: false },
      { key: 'invoiceCode', label: '发票代码', fieldType: 'text', required: false, isCore: false },
      { key: 'invoiceNumber', label: '发票号码', fieldType: 'text', required: false, isCore: false },
      { key: 'checkCode', label: '电子客票号/校验码', fieldType: 'text', required: false, isCore: false },
    ],
  },
  {
    typeKey: 'transport',
    displayName: '交通运输服务-客运服务费发票',
    icon: 'Car',
    color: '#0D9488',
    expenseCategory: 'local_transport_fee',
    expenseCategoryLabel: '短途交通费用',
    priority: 90,
    enabled: true,
    isBuiltin: true,
    rules: [
      { id: 'r_trans_1', mode: 'keyword', pattern: '交通运输服务', weight: 45 },
      { id: 'r_trans_2', mode: 'keyword', pattern: '旅客运输服务', weight: 40 },
      { id: 'r_trans_3', mode: 'keyword', pattern: '客运服务', weight: 40 },
      { id: 'r_trans_4', mode: 'keyword', pattern: '出租车', weight: 30 },
      { id: 'r_trans_5', mode: 'keyword', pattern: '网约车', weight: 35 },
      { id: 'r_trans_6', mode: 'regex', pattern: '(滴滴|高德打车|曹操出行|T3出行|首汽约车|通行费)', weight: 35 },
    ],
    fields: [
      { key: 'issueDate', label: '开票日期', fieldType: 'date', required: true, isCore: true },
      { key: 'sellerName', label: '销售方名称', fieldType: 'text', required: true, isCore: true },
      { key: 'amount', label: '价税合计', fieldType: 'amount', required: true, isCore: true },
      { key: 'city', label: '所属城市', fieldType: 'text', required: false, isCore: true },
      { key: 'amountExclTax', label: '不含税金额', fieldType: 'amount', required: false, isCore: false },
      { key: 'taxAmount', label: '税额', fieldType: 'amount', required: false, isCore: false },
      { key: 'invoiceCode', label: '发票代码', fieldType: 'text', required: false, isCore: false },
      { key: 'invoiceNumber', label: '发票号码', fieldType: 'text', required: false, isCore: false },
      { key: 'remarks', label: '备注', fieldType: 'text', required: false, isCore: false },
    ],
  },
  {
    typeKey: 'hotel',
    displayName: '生产生活服务-住宿服务发票',
    icon: 'Building2',
    color: '#D97706',
    expenseCategory: 'hotel_fee',
    expenseCategoryLabel: '住宿费用',
    priority: 95,
    enabled: true,
    isBuiltin: true,
    rules: [
      { id: 'r_hotel_1', mode: 'keyword', pattern: '住宿服务', weight: 55 },
      { id: 'r_hotel_2', mode: 'keyword', pattern: '住宿费', weight: 45 },
      { id: 'r_hotel_3', mode: 'keyword', pattern: '生产生活服务', weight: 30 },
      { id: 'r_hotel_4', mode: 'regex', pattern: '(酒店|宾馆|旅馆|民宿|亚朵|全季|汉庭|如家|华住|锦江|维也纳)', weight: 35 },
    ],
    fields: [
      { key: 'issueDate', label: '开票日期', fieldType: 'date', required: true, isCore: true },
      { key: 'sellerName', label: '销售方名称', fieldType: 'text', required: true, isCore: true },
      { key: 'amount', label: '价税合计', fieldType: 'amount', required: true, isCore: true },
      { key: 'checkInDate', label: '入住日期', fieldType: 'date', required: false, isCore: true },
      { key: 'checkOutDate', label: '离店日期', fieldType: 'date', required: false, isCore: true },
      { key: 'nights', label: '住宿天数', fieldType: 'number', required: false, defaultValue: '1', isCore: true },
      { key: 'city', label: '所在城市', fieldType: 'text', required: false, isCore: false },
      { key: 'amountExclTax', label: '不含税金额', fieldType: 'amount', required: false, isCore: false },
      { key: 'taxAmount', label: '税额', fieldType: 'amount', required: false, isCore: false },
      { key: 'invoiceCode', label: '发票代码', fieldType: 'text', required: false, isCore: false },
      { key: 'invoiceNumber', label: '发票号码', fieldType: 'text', required: false, isCore: false },
      { key: 'remarks', label: '备注', fieldType: 'text', required: false, isCore: false },
    ],
  },
];

export const UNCLASSIFIED_TYPE_META = {
  typeKey: 'unclassified',
  displayName: '待分类 / 其他票据',
  icon: 'FileQuestion',
  color: '#64748B',
  expenseCategory: 'other_fee',
  expenseCategoryLabel: '其他类别',
};

export const EXPENSE_CATEGORY_OPTIONS = [
  { key: 'train_fee', label: '火车费用' },
  { key: 'local_transport_fee', label: '短途交通费用' },
  { key: 'hotel_fee', label: '住宿费用' },
  { key: 'other_fee', label: '其他类别' },
];

export function getSchemaMeta(schemas: TicketTypeSchema[], typeKey: string) {
  const found = schemas.find((s) => s.typeKey === typeKey);
  if (found) return found;
  return {
    ...UNCLASSIFIED_TYPE_META,
    priority: 0,
    enabled: true,
    isBuiltin: false,
    rules: [],
    fields: [
      { key: 'issueDate', label: '日期', fieldType: 'date' as const, required: true, isCore: true },
      { key: 'sellerName', label: '收款方 / 商户', fieldType: 'text' as const, required: false, isCore: true },
      { key: 'amount', label: '金额', fieldType: 'amount' as const, required: true, isCore: true },
      { key: 'city', label: '城市', fieldType: 'text' as const, required: false, isCore: false },
      { key: 'invoiceCode', label: '发票代码', fieldType: 'text' as const, required: false, isCore: false },
      { key: 'invoiceNumber', label: '发票号码', fieldType: 'text' as const, required: false, isCore: false },
      { key: 'remarks', label: '备注', fieldType: 'text' as const, required: false, isCore: false },
    ],
  };
}

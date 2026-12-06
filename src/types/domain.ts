export type TicketFieldType = 'text' | 'amount' | 'date' | 'enum' | 'number';

export interface TicketFieldTemplate {
  key: string;
  label: string;
  fieldType: TicketFieldType;
  extractRegex?: string;
  required: boolean;
  defaultValue?: string;
  enumOptions?: string[];
  isCore?: boolean;
}

export interface TicketMatchRule {
  id: string;
  mode: 'keyword' | 'regex';
  pattern: string;
  weight: number;
}

export interface TicketTypeSchema {
  typeKey: string;
  displayName: string;
  icon: string;
  color: string;
  expenseCategory: string;
  expenseCategoryLabel: string;
  priority: number;
  enabled: boolean;
  isBuiltin: boolean;
  rules: TicketMatchRule[];
  fields: TicketFieldTemplate[];
}

export interface ValidationIssue {
  field?: string;
  severity: 'warning' | 'error';
  message: string;
}

export interface InvoiceRecord {
  id: string;
  ticketId?: string;
  fileName: string;
  fileType: 'image' | 'pdf';
  imageDataUrl?: string;
  preprocessedDataUrl?: string;
  rawOcrText: string;
  cleanedText: string;
  typeKey: string;
  expenseCategory: string;
  expenseCategoryLabel: string;
  confidence: number;
  needsReview: boolean;
  isDuplicate: boolean;
  duplicateOfId?: string;
  fields: Record<string, string | number>;
  tripId?: string;
  direction?: '去程' | '返程' | '单程' | '';
  normalizedCity?: string;
  validationIssues: ValidationIssue[];
  createdAt: string;
  updatedAt: string;
}

export type CityTier = 'tier1' | 'tier2' | 'other';
export type StaffLevel = 'staff' | 'manager' | 'executive';
export type DayCalcMode = 'calendar_inclusive' | 'hours_24';

export interface SubsidyItemConfig {
  id: string;
  name: string;
  enabled: boolean;
  rates: Record<CityTier, Record<StaffLevel, number>>;
}

export interface SubsidyRuleConfig {
  cityTier: CityTier;
  staffLevel: StaffLevel;
  dayCalcMode: DayCalcMode;
  includeWeekends: boolean;
  dailyCap: number; // 0 means no cap
  tripCap: number;  // 0 means no cap
  maxTripGapDays: number;
  items: SubsidyItemConfig[];
}

export interface SubsidyAdjustment {
  id: string;
  originalAmount: number;
  adjustedAmount: number;
  reason: string;
  adjustedAt: string;
}

export interface SubsidyBreakdownItem {
  itemId: string;
  name: string;
  dailyRate: number;
  days: number;
  subtotal: number;
}

export interface SubsidySnapshot {
  cityTier: CityTier;
  staffLevel: StaffLevel;
  dayCalcMode: DayCalcMode;
  includeWeekends: boolean;
  eligibleDays: number;
  rawDays: number;
  dailyCap: number;
  tripCap: number;
  breakdown: SubsidyBreakdownItem[];
  calculatedTotal: number;
  finalTotal: number;
  adjustments: SubsidyAdjustment[];
  snapshotAt: string;
}

export interface TrainLeg {
  invoiceId: string;
  trainNo: string;
  departDate: string;
  departTime: string;
  departStation: string;
  departCity: string;
  arriveStation: string;
  arriveCity: string;
  seatClass: string;
  amount: number;
  direction: '去程' | '返程' | '单程' | '';
}

export interface TripRecord {
  id: string;
  name: string;
  departDate: string;
  returnDate: string;
  origin: string;
  waypoints: string[];
  destination: string;
  isRoundTrip: boolean;
  trainLegs: TrainLeg[];
  invoiceIds: string[];
  trainFee: number;
  localTransportFee: number;
  hotelFee: number;
  otherFee: number;
  invoicePaidTotal: number;
  subsidyTotal: number;
  grandTotal: number;
  invoiceCount: number;
  travelDays: number;
  customSubsidyDays?: number;
  cityTier: CityTier;
  subsidySnapshot: SubsidySnapshot;
  needsReview: boolean;
  reviewReasons: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReimbursementClaim {
  id: string;
  claimNo: string;
  title: string;
  status: '待报销' | '已提交' | '已打款' | '已归档';
  tripIds: string[];
  trips: TripRecord[];
  invoices: InvoiceRecord[];
  invoiceCount: number;
  travelDays: number;
  trainFee: number;
  localTransportFee: number;
  hotelFee: number;
  otherFee: number;
  invoicePaidTotal: number;
  subsidyTotal: number;
  grandTotal: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerRecord {
  id: string;
  tripId?: string;
  claimId?: string;
  claimNo?: string;
  title: string;
  departDate: string;
  returnDate: string;
  origin: string;
  waypoints: string[];
  destination: string;
  isRoundTrip: boolean;
  trainChainText: string;
  travelDays: number;
  dayCalcMode: DayCalcMode;
  trainFee: number;
  localTransportFee: number;
  hotelFee: number;
  otherFee: number;
  invoicePaidTotal: number;
  subsidyTotal: number;
  grandTotal: number;
  invoiceCount: number;
  status: '待核对' | '待报销' | '已提交' | '已报销';
  subsidySnapshot: SubsidySnapshot;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type UiStyle = 'looseleaf' | 'classic';

export interface AppSettings {
  theme: 'light' | 'dark';
  uiStyle: UiStyle;
  includeSubsidyInSummary: boolean;
  chartIncludeSubsidy: boolean;
}

export interface InvoiceLedgerRecord {
  id: string;
  ticketId: string;
  fileName: string;
  fileType: 'image' | 'pdf';
  typeKey: string;
  expenseCategory: string;
  expenseCategoryLabel: string;
  confidence: number;
  needsReview: boolean;
  fields: Record<string, string | number>;
  direction?: '去程' | '返程' | '单程' | '';
  normalizedCity?: string;
  validationIssues: ValidationIssue[];
  tripId?: string;
  tripName?: string;
  claimId?: string;
  claimNo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyWorkItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export interface DailyWorkLog {
  date: string; // YYYY-MM-DD
  notes: string;
  workItems: DailyWorkItem[];
  updatedAt: string;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  schemas: TicketTypeSchema[];
  subsidyConfig: SubsidyRuleConfig;
  invoices: InvoiceRecord[];
  trips: TripRecord[];
  claims: ReimbursementClaim[];
  ledger: LedgerRecord[];
  invoiceLedger?: InvoiceLedgerRecord[];
  dailyWorkLogs?: DailyWorkLog[];
  settings: AppSettings;
}

export type ActiveTab =
  | 'workspace'
  | 'trips'
  | 'claims'
  | 'ledger'
  | 'invoiceLedger'
  | 'export'
  | 'settings';

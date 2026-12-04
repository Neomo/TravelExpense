import {
  AppSettings,
  BackupPayload,
  InvoiceRecord,
  LedgerRecord,
  ReimbursementClaim,
  SubsidyRuleConfig,
  TicketTypeSchema,
  TripRecord,
} from '../types/domain';
import { DEFAULT_SUBSIDY_CONFIG } from './subsidyEngine';
import { BUILTIN_TICKET_SCHEMAS } from './typeRegistry';

const DB_NAME = 'travel_expense_local_db';
const DB_VERSION = 3;
const STORE_STATE = 'app_state';
const LS_SETTINGS_KEY = 'travel_expense_settings_v3';
export const CURRENT_SCHEMA_VERSION = 3;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'light',
  includeSubsidyInSummary: false,
  chartIncludeSubsidy: false,
};

export interface PersistedWorkspaceState {
  schemaVersion: number;
  schemas: TicketTypeSchema[];
  subsidyConfig: SubsidyRuleConfig;
  invoices: InvoiceRecord[];
  trips: TripRecord[];
  claims: ReimbursementClaim[];
  ledger: LedgerRecord[];
}

export function loadSettingsFromLocalStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_APP_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveSettingsToLocalStorage(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

function openIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB 打开失败'));
  });
}

export async function loadWorkspaceState(): Promise<PersistedWorkspaceState> {
  const fallback: PersistedWorkspaceState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    schemas: BUILTIN_TICKET_SCHEMAS,
    subsidyConfig: DEFAULT_SUBSIDY_CONFIG,
    invoices: [],
    trips: [],
    claims: [],
    ledger: [],
  };

  try {
    const db = await openIndexedDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const store = tx.objectStore(STORE_STATE);
      const req = store.get('workspace');
      req.onsuccess = () => {
        const data = req.result as PersistedWorkspaceState | undefined;
        if (!data) {
          resolve(fallback);
          return;
        }
        const customSchemas = (data.schemas || []).filter((s) => !s.isBuiltin);
        const mergedSchemas = [...BUILTIN_TICKET_SCHEMAS, ...customSchemas];

        resolve({
          schemaVersion: CURRENT_SCHEMA_VERSION,
          schemas: mergedSchemas,
          subsidyConfig: data.subsidyConfig ? { ...DEFAULT_SUBSIDY_CONFIG, ...data.subsidyConfig } : DEFAULT_SUBSIDY_CONFIG,
          invoices: Array.isArray(data.invoices) ? data.invoices : [],
          trips: Array.isArray(data.trips) ? data.trips : [],
          claims: Array.isArray(data.claims) ? data.claims : [],
          ledger: Array.isArray(data.ledger) ? data.ledger : [],
        });
      };
      req.onerror = () => resolve(fallback);
    });
  } catch {
    return fallback;
  }
}

export async function saveWorkspaceState(state: PersistedWorkspaceState): Promise<void> {
  try {
    const db = await openIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      const store = tx.objectStore(STORE_STATE);
      const req = store.put({ ...state, schemaVersion: CURRENT_SCHEMA_VERSION }, 'workspace');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to persist workspace state locally:', err);
  }
}

export async function clearAllLocalStorageAndDB(): Promise<void> {
  localStorage.removeItem(LS_SETTINGS_KEY);
  try {
    const db = await openIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      const store = tx.objectStore(STORE_STATE);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }
}

export function buildBackupPayload(state: PersistedWorkspaceState, settings: AppSettings): BackupPayload {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    schemas: state.schemas,
    subsidyConfig: state.subsidyConfig,
    invoices: state.invoices,
    trips: state.trips,
    claims: state.claims,
    ledger: state.ledger,
    settings,
  };
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('备份文件格式无效');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schemaVersion !== 'number' || !Array.isArray(obj.invoices)) {
    throw new Error('备份文件缺少必要字段或版本不匹配');
  }
  return obj as unknown as BackupPayload;
}

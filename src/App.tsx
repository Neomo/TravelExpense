import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Menu,
  Moon,
  Palette,
  Receipt,
  Route,
  Settings,
  Sun,
  Ticket,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  DailyWorkLog,
  DayCalcMode,
  InvoiceLedgerRecord,
  InvoiceRecord,
  LedgerRecord,
  ReimbursementClaim,
  SubsidyRuleConfig,
  TicketTypeSchema,
  TripRecord,
} from './types/domain';
import { BUILTIN_TICKET_SCHEMAS, getSchemaMeta } from './services/typeRegistry';
import { computeSubsidySnapshot, DEFAULT_SUBSIDY_CONFIG } from './services/subsidyEngine';
import {
  buildBackupPayload,
  clearAllLocalStorageAndDB,
  loadSettingsFromLocalStorage,
  loadWorkspaceState,
  saveSettingsToLocalStorage,
  saveWorkspaceState,
  validateBackupPayload,
} from './services/storage';
import { OcrProgressEvent, runLocalRecognition } from './services/ocrEngine';
import { preprocessImageFile } from './services/imagePreprocessor';
import {
  parseRecognizedTextToInvoice,
  validateInvoiceFields,
} from './services/parserPipeline';
import { autoGroupInvoicesIntoTrips, buildTripFromInvoices } from './services/tripGrouper';
import { generateLocalSampleFiles } from './services/sampleGenerator';
import { generateReimbursementSummaryText, triggerDownload } from './services/exportService';
import { toInvoiceLedgerRecord } from './services/invoiceLedgerService';
import { WorkspaceView } from './components/WorkspaceView';
import { TripsView } from './components/TripsView';
import { ClaimsLedgerView } from './components/ClaimsLedgerView';
import { LedgerView } from './components/LedgerView';
import { InvoiceLedgerView } from './components/InvoiceLedgerView';
import { ExportView } from './components/ExportView';
import { SettingsView } from './components/SettingsView';
import { InvoicePreviewModal } from './components/InvoicePreviewModal';
import { ConfirmModal } from './components/ConfirmModal';
import { LooseleafShell } from './components/looseleaf/LooseleafShell';
import { LooseleafWorkspaceView } from './components/looseleaf/LooseleafWorkspaceView';
import { LooseleafTripsView } from './components/looseleaf/LooseleafTripsView';
import { LooseleafClaimsLedgerView } from './components/looseleaf/LooseleafClaimsLedgerView';
import { LooseleafLedgerView } from './components/looseleaf/LooseleafLedgerView';
import { LooseleafInvoiceLedgerView } from './components/looseleaf/LooseleafInvoiceLedgerView';
import { LooseleafExportView } from './components/looseleaf/LooseleafExportView';
import { LooseleafSettingsView } from './components/looseleaf/LooseleafSettingsView';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'workspace', label: '票据工作台', icon: Receipt },
  { id: 'trips', label: '行程编组与补贴', icon: Route },
  { id: 'claims', label: '报销台账', icon: FileCheck2 },
  { id: 'ledger', label: '差旅台账', icon: BookOpen },
  { id: 'invoiceLedger', label: '票据台账', icon: Ticket },
  { id: 'export', label: '导出与报销单', icon: Download },
  { id: 'settings', label: '规则与备份', icon: Settings },
];

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettingsFromLocalStorage());
  const [schemas, setSchemas] = useState<TicketTypeSchema[]>(BUILTIN_TICKET_SCHEMAS);
  const [subsidyConfig, setSubsidyConfig] = useState<SubsidyRuleConfig>(DEFAULT_SUBSIDY_CONFIG);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [claims, setClaims] = useState<ReimbursementClaim[]>([]);
  const [ledger, setLedger] = useState<LedgerRecord[]>([]);
  const [invoiceLedger, setInvoiceLedger] = useState<InvoiceLedgerRecord[]>([]);
  const [dailyWorkLogs, setDailyWorkLogs] = useState<DailyWorkLog[]>([]);

  const [activeTripsClaimId, setActiveTripsClaimId] = useState<string | null>(null);
  const [activeExportClaimId, setActiveExportClaimId] = useState<string | null>(null);

  const [ocrProgress, setOcrProgress] = useState<OcrProgressEvent | null>(null);
  const [isProcessingOcr, setIsProcessingOcr] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [quickSummaryOpen, setQuickSummaryOpen] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: '确认',
    onConfirm: () => {},
  });

  const pieRef = useRef<SVGSVGElement | null>(null);
  const trendRef = useRef<SVGSVGElement | null>(null);
  const routeRef = useRef<SVGSVGElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3400);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-ui-style', settings.uiStyle || 'looseleaf');
    saveSettingsToLocalStorage(settings);
  }, [settings]);

  useEffect(() => {
    loadWorkspaceState().then((state) => {
      setSchemas(state.schemas);
      setSubsidyConfig(state.subsidyConfig);
      setInvoices(state.invoices);
      setTrips(state.trips);
      setClaims(state.claims);
      setLedger(state.ledger);
      setInvoiceLedger(state.invoiceLedger || []);
      setDailyWorkLogs(state.dailyWorkLogs || []);
      if (state.claims.length > 0) {
        setActiveExportClaimId(state.claims[0].id);
        const wsTripIds = new Set(state.trips.map((t) => t.id));
        const linked = state.claims.find((c) => c.tripIds.some((tid) => wsTripIds.has(tid)));
        if (linked) {
          setActiveTripsClaimId(linked.id);
        }
      }
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveWorkspaceState({
      schemaVersion: 3,
      schemas,
      subsidyConfig,
      invoices,
      trips,
      claims,
      ledger,
      invoiceLedger,
      dailyWorkLogs,
    });
  }, [hydrated, schemas, subsidyConfig, invoices, trips, claims, ledger, invoiceLedger, dailyWorkLogs]);

  const recalcTripsWithInvoices = useCallback(
    (nextInvoices: InvoiceRecord[], currentTrips: TripRecord[], nextSubConfig: SubsidyRuleConfig) => {
      if (currentTrips.length === 0) {
        return autoGroupInvoicesIntoTrips(nextInvoices, nextSubConfig, []);
      }

      const rebuiltTrips: TripRecord[] = [];
      const invMap = new Map(nextInvoices.map((i) => [i.id, i]));

      for (const trip of currentTrips) {
        const members = nextInvoices.filter((inv) => inv.tripId === trip.id);
        if (members.length === 0) continue;
        const { trip: rebuilt, updatedInvoices } = buildTripFromInvoices({
          id: trip.id,
          customName: trip.name,
          customNotes: trip.notes,
          overrideSubsidyDays: trip.customSubsidyDays,
          invoices: members,
          subsidyConfig: nextSubConfig,
          existingTrip: trip,
        });
        rebuiltTrips.push(rebuilt);
        updatedInvoices.forEach((ui) => invMap.set(ui.id, ui));
      }

      const unassignedTrains = nextInvoices.filter((i) => !i.tripId && i.typeKey === 'train');
      if (unassignedTrains.length > 0) {
        return autoGroupInvoicesIntoTrips(nextInvoices, nextSubConfig, rebuiltTrips);
      }

      return {
        trips: rebuiltTrips,
        invoices: Array.from(invMap.values()),
      };
    },
    []
  );

  // Upsert invoices into 票据台账 (assigning collision-free ticketIds & stripping original image/PDF data)
  const upsertInvoicesIntoInvoiceLedger = useCallback(
    (
      targetInvoices: InvoiceRecord[],
      targetTrips: TripRecord[],
      claimMeta?: { id: string; claimNo: string }
    ): InvoiceRecord[] => {
      const tripNameMap = new Map(targetTrips.map((t) => [t.id, t.name]));
      const existingTicketIds = new Set<string>();
      invoiceLedger.forEach((r) => {
        if (r.ticketId) existingTicketIds.add(r.ticketId);
      });
      invoices.forEach((i) => {
        if (i.ticketId) existingTicketIds.add(i.ticketId);
      });
      claims.forEach((c) =>
        c.invoices.forEach((ci) => {
          if (ci.ticketId) existingTicketIds.add(ci.ticketId);
        })
      );

      const currentMap = new Map(invoiceLedger.map((r) => [r.id, r]));
      const enrichedInvoices = targetInvoices.map((inv) => {
        const existingRec = currentMap.get(inv.id);
        const ledgerRec = toInvoiceLedgerRecord(inv, {
          existingTicketIds,
          existingRecord: existingRec,
          tripName: inv.tripId ? tripNameMap.get(inv.tripId) : undefined,
          claimId: claimMeta?.id,
          claimNo: claimMeta?.claimNo,
        });
        currentMap.set(inv.id, ledgerRec);
        return inv.ticketId === ledgerRec.ticketId ? inv : { ...inv, ticketId: ledgerRec.ticketId };
      });

      setInvoiceLedger(Array.from(currentMap.values()));
      return enrichedInvoices;
    },
    [invoiceLedger, invoices, claims]
  );

  // Detect if current workbench invoices/trips have already been added to a claim (Requirement #9)
  const linkedClaimForWorkspace = useMemo(() => {
    if (trips.length === 0 && invoices.length === 0) return null;
    const wsTripIds = new Set(trips.map((t) => t.id));
    const wsInvIds = new Set(invoices.map((i) => i.id));
    return (
      claims.find(
        (c) =>
          c.tripIds.some((tid) => wsTripIds.has(tid)) ||
          c.invoices.some((ci) => wsInvIds.has(ci.id))
      ) || null
    );
  }, [claims, trips, invoices]);

  // Batch upload & local OCR
  const handleUploadFiles = async (files: File[]) => {
    setIsProcessingOcr(true);
    const newlyParsed: InvoiceRecord[] = [];
    let currentPool = [...invoices];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const ocrOut = await runLocalRecognition(file, (evt) => {
          setOcrProgress({
            ...evt,
            message: `[${i + 1}/${files.length}] ${evt.message}`,
          });
        });
        const rec = parseRecognizedTextToInvoice({
          id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileType: ocrOut.fileType,
          rawText: ocrOut.rawText,
          imageDataUrl: ocrOut.imageDataUrl,
          preprocessedDataUrl: ocrOut.preprocessedDataUrl,
          schemas,
          existingInvoices: currentPool,
        });
        newlyParsed.push(rec);
        currentPool = [...currentPool, rec];
      } catch {
        let fallbackImg = '';
        let fallbackPrep = '';
        try {
          if (file.type.startsWith('image/')) {
            const p = await preprocessImageFile(file);
            fallbackImg = p.originalDataUrl;
            fallbackPrep = p.preprocessedDataUrl;
          }
        } catch {
          // Ignore
        }
        const fallbackRec = parseRecognizedTextToInvoice({
          id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileType: /\.pdf$/i.test(file.name) ? 'pdf' : 'image',
          rawText: '',
          imageDataUrl: fallbackImg,
          preprocessedDataUrl: fallbackPrep,
          schemas,
          existingInvoices: currentPool,
        });
        newlyParsed.push(fallbackRec);
        currentPool = [...currentPool, fallbackRec];
      }
    }

    const grouped = autoGroupInvoicesIntoTrips(currentPool, subsidyConfig, trips);
    const enriched = upsertInvoicesIntoInvoiceLedger(grouped.invoices, grouped.trips);
    setInvoices(enriched);
    setTrips(grouped.trips);
    setActiveTripsClaimId(null);
    setOcrProgress(null);
    setIsProcessingOcr(false);
    showToast(`本地解析完成：成功导入 ${newlyParsed.length} 张票据并保存至票据台账`);
  };

  const handleLoadSamples = async () => {
    setIsProcessingOcr(true);
    const samples = generateLocalSampleFiles();
    let currentPool = [...invoices];

    for (let i = 0; i < samples.length; i++) {
      const { file, hintText } = samples[i];
      setOcrProgress({
        fileName: file.name,
        stage: 'preprocessing',
        progress: Math.round(((i + 0.4) / samples.length) * 100),
        message: `[${i + 1}/${samples.length}] 正在执行灰度预处理与本地解析...`,
      });
      const prep = await preprocessImageFile(file);

      const rec = parseRecognizedTextToInvoice({
        id: `inv_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        fileType: 'image',
        rawText: hintText,
        imageDataUrl: prep.originalDataUrl,
        preprocessedDataUrl: prep.preprocessedDataUrl,
        schemas,
        existingInvoices: currentPool,
      });
      currentPool = [...currentPool, rec];
    }

    const grouped = autoGroupInvoicesIntoTrips(currentPool, subsidyConfig, trips);
    const enriched = upsertInvoicesIntoInvoiceLedger(grouped.invoices, grouped.trips);
    setInvoices(enriched);
    setTrips(grouped.trips);
    setActiveTripsClaimId(null);
    setOcrProgress(null);
    setIsProcessingOcr(false);
    showToast('已本地生成并解析 5 张差旅示例票据（已归档至票据台账）');
  };

  const handleAddManualInvoice = () => {
    const schema = getSchemaMeta(schemas, 'transport');
    const now = new Date().toISOString();
    const blank: InvoiceRecord = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: '手动补录票据',
      fileType: 'image',
      rawOcrText: '',
      cleanedText: '',
      typeKey: 'transport',
      expenseCategory: schema.expenseCategory,
      expenseCategoryLabel: schema.expenseCategoryLabel,
      confidence: 100,
      needsReview: false,
      isDuplicate: false,
      fields: {
        issueDate: now.slice(0, 10),
        sellerName: '',
        amount: 0,
        city: '',
        remarks: '',
      },
      validationIssues: [],
      createdAt: now,
      updatedAt: now,
    };
    setPreviewInvoice(blank);
  };

  const handleSavePreviewInvoice = (updated: InvoiceRecord) => {
    const exists = invoices.some((i) => i.id === updated.id);
    const nextList = exists
      ? invoices.map((i) => (i.id === updated.id ? updated : i))
      : [...invoices, updated];
    const res = recalcTripsWithInvoices(nextList, trips, subsidyConfig);
    const enriched = upsertInvoicesIntoInvoiceLedger(res.invoices, res.trips);
    setInvoices(enriched);
    setTrips(res.trips);
    showToast('已保存票据字段并同步票据台账与所属行程');
  };

  const handleUpdateInvoiceInline = (id: string, patch: { amount?: number; date?: string }) => {
    const nextList = invoices.map((inv) => {
      if (inv.id !== id) return inv;
      const fields = { ...inv.fields };
      if (patch.amount !== undefined) fields.amount = patch.amount;
      if (patch.date !== undefined) {
        if (inv.typeKey === 'train') fields.departDate = patch.date;
        else if (inv.typeKey === 'hotel') fields.checkInDate = patch.date;
        else fields.issueDate = patch.date;
      }
      const schema = getSchemaMeta(schemas, inv.typeKey);
      const issues = validateInvoiceFields(inv.typeKey, fields, schema);
      return {
        ...inv,
        fields,
        validationIssues: issues,
        needsReview: inv.typeKey === 'unclassified' || issues.length > 0,
        updatedAt: new Date().toISOString(),
      };
    });
    const res = recalcTripsWithInvoices(nextList, trips, subsidyConfig);
    const enriched = upsertInvoicesIntoInvoiceLedger(res.invoices, res.trips);
    setInvoices(enriched);
    setTrips(res.trips);
    showToast('已更新票据并同步重算统计');
  };

  const handleDeleteInvoices = (ids: string[]) => {
    setConfirmState({
      open: true,
      title: `确认删除 ${ids.length} 张票据？`,
      description: '删除后将同步重算关联行程费用与图表统计，此操作不可撤销。',
      confirmLabel: '确认删除',
      onConfirm: () => {
        const idSet = new Set(ids);
        const remaining = invoices.filter((i) => !idSet.has(i.id));
        const res = recalcTripsWithInvoices(remaining, trips, subsidyConfig);
        setInvoices(res.invoices);
        setTrips(res.trips);
        setConfirmState((s) => ({ ...s, open: false }));
        showToast(`已删除 ${ids.length} 张票据`);
      },
    });
  };

  const handleAssignInvoicesToTrip = (ids: string[], targetTripId: string) => {
    const idSet = new Set(ids);
    const nextInvoices = invoices.map((inv) =>
      idSet.has(inv.id) ? { ...inv, tripId: targetTripId || undefined } : inv
    );
    const res = recalcTripsWithInvoices(nextInvoices, trips, subsidyConfig);
    const enriched = upsertInvoicesIntoInvoiceLedger(res.invoices, res.trips);
    setInvoices(enriched);
    setTrips(res.trips);
    showToast(targetTripId ? `已将 ${ids.length} 张票据绑定到行程` : '已解除行程绑定');
  };

  // Requirement #9: Clear only current workspace display without deleting generated claims or ledger records
  const handleClearWorkspaceOnly = () => {
    setInvoices([]);
    setTrips([]);
    setActiveTripsClaimId(null);
    showToast('已清空当前工作台票据，历史报销单、差旅台账与票据台账完整保留');
  };

  // Requirement #5: Pass existing `trips` so previously bound transport & hotel invoices are preserved!
  const handleRegroupTrips = () => {
    const res = autoGroupInvoicesIntoTrips(invoices, subsidyConfig, trips);
    const enriched = upsertInvoicesIntoInvoiceLedger(res.invoices, res.trips);
    setInvoices(enriched);
    setTrips(res.trips);
    showToast(`已完成智能编组（共 ${res.trips.length} 条行程），已关联的交通与住宿票据已保留`);
  };

  const handleChangeDayCalcMode = (mode: DayCalcMode) => {
    const nextCfg = { ...subsidyConfig, dayCalcMode: mode };
    setSubsidyConfig(nextCfg);
    const res = recalcTripsWithInvoices(invoices, trips, nextCfg);
    setInvoices(res.invoices);
    setTrips(res.trips);
    showToast('已切换天数计算口径并重算当前行程补贴');
  };

  const handleRenameTrip = (tripId: string, name: string, notes: string) => {
    const trimmed = name.trim();
    setTrips((prev) =>
      prev.map((t) =>
        t.id === tripId ? { ...t, name: trimmed || t.name, notes, updatedAt: new Date().toISOString() } : t
      )
    );
    if (trimmed) {
      setInvoiceLedger((prev) =>
        prev.map((r) => (r.tripId === tripId ? { ...r, tripName: trimmed } : r))
      );
    }
    showToast('行程信息已更新');
  };

  // Requirement #4: Adjust subsidy days on a trip and recalculate subsidy breakdown & total
  const handleChangeTripSubsidyDays = (tripId: string, days: number) => {
    const safeDays = Math.max(0, days);
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== tripId) return t;
        const members = invoices.filter((i) => t.invoiceIds.includes(i.id));
        const { trip: rebuilt } = buildTripFromInvoices({
          id: t.id,
          customName: t.name,
          customNotes: t.notes,
          overrideSubsidyDays: safeDays,
          invoices: members,
          subsidyConfig,
          existingTrip: { ...t, customSubsidyDays: safeDays, subsidySnapshot: { ...t.subsidySnapshot, adjustments: [] } },
        });
        return rebuilt;
      })
    );
    showToast(`已调整补贴计算天数为 ${safeDays} 天并重算补贴总额`);
  };

  const handleAdjustTripSubsidy = (tripId: string, newAmount: number, reason: string) => {
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== tripId) return t;
        const adjRecord = {
          id: `adj_${Date.now()}`,
          originalAmount: t.subsidySnapshot.finalTotal,
          adjustedAmount: newAmount,
          reason,
          adjustedAt: new Date().toISOString(),
        };
        const nextSnap = {
          ...t.subsidySnapshot,
          finalTotal: newAmount,
          adjustments: [...t.subsidySnapshot.adjustments, adjRecord],
        };
        return {
          ...t,
          subsidyTotal: newAmount,
          grandTotal: Number((t.invoicePaidTotal + newAmount).toFixed(2)),
          subsidySnapshot: nextSnap,
          updatedAt: new Date().toISOString(),
        };
      })
    );
    showToast('已更新行程补贴总费用并留痕记录');
  };

  const handleMergeTrips = (tripIds: string[]) => {
    const idSet = new Set(tripIds);
    const members = invoices.filter((i) => i.tripId && idSet.has(i.tripId));
    const { trip: merged, updatedInvoices } = buildTripFromInvoices({
      invoices: members,
      subsidyConfig,
    });
    const updatedMap = new Map(updatedInvoices.map((i) => [i.id, i]));
    const nextInvoices = invoices.map((i) => updatedMap.get(i.id) || i);
    const remainingTrips = trips.filter((t) => !idSet.has(t.id));
    const nextTrips = [...remainingTrips, merged];
    const enriched = upsertInvoicesIntoInvoiceLedger(nextInvoices, nextTrips);
    setInvoices(enriched);
    setTrips(nextTrips);
    showToast(`已合并 ${tripIds.length} 条行程为「${merged.name}」`);
  };

  const handleSplitTripLeg = (tripId: string, splitAtLegIdx: number) => {
    const targetTrip = trips.find((t) => t.id === tripId);
    if (!targetTrip || splitAtLegIdx <= 0) return;

    const firstLegIds = new Set(targetTrip.trainLegs.slice(0, splitAtLegIdx).map((l) => l.invoiceId));
    const secondLegIds = new Set(targetTrip.trainLegs.slice(splitAtLegIdx).map((l) => l.invoiceId));

    const firstInvoices = invoices.filter((i) => firstLegIds.has(i.id));
    const secondInvoices = invoices.filter((i) => secondLegIds.has(i.id));

    const g1 = buildTripFromInvoices({ invoices: firstInvoices, subsidyConfig });
    const g2 = buildTripFromInvoices({ invoices: secondInvoices, subsidyConfig });

    const nextInvoices = invoices.map((inv) => {
      if (inv.tripId !== tripId) return inv;
      const u1 = g1.updatedInvoices.find((x) => x.id === inv.id);
      if (u1) return u1;
      const u2 = g2.updatedInvoices.find((x) => x.id === inv.id);
      if (u2) return u2;
      return { ...inv, tripId: undefined };
    });

    const nextTrips = [...trips.filter((t) => t.id !== tripId), g1.trip, g2.trip];
    const enriched = upsertInvoicesIntoInvoiceLedger(nextInvoices, nextTrips);
    setInvoices(enriched);
    setTrips(nextTrips);
    showToast('已拆分为两条独立行程');
  };

  const tripToLedgerRecord = (
    t: TripRecord,
    claimMeta?: { id: string; claimNo: string; status: LedgerRecord['status'] }
  ): LedgerRecord => {
    const trainChainText = t.trainLegs
      .map((l) => `${l.trainNo || ''} ${l.departCity || l.departStation}→${l.arriveCity || l.arriveStation}`.trim())
      .join(' / ');
    return {
      id: `ledger_${t.id}`,
      tripId: t.id,
      claimId: claimMeta?.id,
      claimNo: claimMeta?.claimNo,
      title: t.name,
      departDate: t.departDate,
      returnDate: t.returnDate,
      origin: t.origin,
      waypoints: t.waypoints,
      destination: t.destination,
      isRoundTrip: t.isRoundTrip,
      trainChainText,
      travelDays: t.travelDays,
      dayCalcMode: t.subsidySnapshot.dayCalcMode,
      trainFee: t.trainFee,
      localTransportFee: t.localTransportFee,
      hotelFee: t.hotelFee,
      otherFee: t.otherFee,
      invoicePaidTotal: t.invoicePaidTotal,
      subsidyTotal: t.subsidyTotal,
      grandTotal: t.grandTotal,
      invoiceCount: t.invoiceCount,
      status: claimMeta?.status || (t.needsReview ? '待核对' : '待报销'),
      subsidySnapshot: t.subsidySnapshot,
      notes: t.notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  };

  // Requirements #6, #7, #8 & Bottom Workflow: One-Click Create Reimbursement Claim
  const handleCreateClaimFromTrips = (selectedTripIds: string[], title: string) => {
    const idSet = new Set(selectedTripIds);
    const chosenTrips: TripRecord[] = JSON.parse(
      JSON.stringify(trips.filter((t) => idSet.has(t.id)))
    );
    if (chosenTrips.length === 0) return;

    const chosenInvIds = new Set<string>();
    chosenTrips.forEach((t) => t.invoiceIds.forEach((id) => chosenInvIds.add(id)));
    const chosenInvoices: InvoiceRecord[] = JSON.parse(
      JSON.stringify(invoices.filter((i) => chosenInvIds.has(i.id)))
    );

    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const seq = String(claims.length + 1).padStart(3, '0');
    const claimNo = `BX-${dateStamp}-${seq}`;
    const claimId = `claim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    // 1) Ensure unique ticketIds & auto-save all claim invoices into 票据台账
    const enrichedChosenInvoices = upsertInvoicesIntoInvoiceLedger(
      chosenInvoices,
      chosenTrips,
      { id: claimId, claimNo }
    );
    const ticketIdMap = new Map(enrichedChosenInvoices.map((i) => [i.id, i.ticketId]));
    setInvoices((prev) =>
      prev.map((inv) => {
        const tid = ticketIdMap.get(inv.id);
        return tid && !inv.ticketId ? { ...inv, ticketId: tid } : inv;
      })
    );

    const sum = (fn: (t: TripRecord) => number) =>
      Number(chosenTrips.reduce((s, t) => s + fn(t), 0).toFixed(2));

    const newClaim: ReimbursementClaim = {
      id: claimId,
      claimNo,
      title,
      status: '已提交',
      tripIds: chosenTrips.map((t) => t.id),
      trips: chosenTrips,
      invoices: enrichedChosenInvoices,
      invoiceCount: enrichedChosenInvoices.length,
      travelDays: chosenTrips.reduce((s, t) => s + t.travelDays, 0),
      trainFee: sum((t) => t.trainFee),
      localTransportFee: sum((t) => t.localTransportFee),
      hotelFee: sum((t) => t.hotelFee),
      otherFee: sum((t) => t.otherFee),
      invoicePaidTotal: sum((t) => t.invoicePaidTotal),
      subsidyTotal: sum((t) => t.subsidyTotal),
      grandTotal: sum((t) => t.grandTotal),
      notes: '',
      createdAt: now,
      updatedAt: now,
    };

    // 2) Prepend latest claim
    setClaims((prev) => [newClaim, ...prev]);

    // 3) Auto-sync all trips to 差旅台账 (Requirement #7)
    setLedger((prev) => {
      const map = new Map(prev.map((r) => [r.tripId || r.id, r]));
      for (const t of chosenTrips) {
        const rec = tripToLedgerRecord(t, { id: claimId, claimNo, status: '已提交' });
        const existing = map.get(t.id);
        map.set(t.id, existing ? { ...rec, id: existing.id, createdAt: existing.createdAt } : rec);
      }
      return Array.from(map.values());
    });

    // 4) Auto switch TripsView to Read-Only Claim view & ExportView to latest claim (Requirement #8 & Bottom Spec)
    setActiveTripsClaimId(claimId);
    setActiveExportClaimId(claimId);

    showToast(`已生成报销单 ${claimNo}，行程已同步至差旅台账，票据已归档至票据台账`);
  };

  // Update existing ReimbursementClaim when edited in TripsView and sync back to 差旅台账
  const handleUpdateClaimTrips = (
    claimId: string,
    updatedTrips: TripRecord[],
    updatedInvoices: InvoiceRecord[]
  ) => {
    const targetClaim = claims.find((c) => c.id === claimId);
    if (!targetClaim) return;

    const sum = (fn: (t: TripRecord) => number) =>
      Number(updatedTrips.reduce((s, t) => s + fn(t), 0).toFixed(2));
    const now = new Date().toISOString();

    const updatedClaim: ReimbursementClaim = {
      ...targetClaim,
      trips: updatedTrips,
      invoices: updatedInvoices,
      tripIds: updatedTrips.map((t) => t.id),
      invoiceCount: updatedInvoices.length,
      travelDays: updatedTrips.reduce((s, t) => s + t.travelDays, 0),
      trainFee: sum((t) => t.trainFee),
      localTransportFee: sum((t) => t.localTransportFee),
      hotelFee: sum((t) => t.hotelFee),
      otherFee: sum((t) => t.otherFee),
      invoicePaidTotal: sum((t) => t.invoicePaidTotal),
      subsidyTotal: sum((t) => t.subsidyTotal),
      grandTotal: sum((t) => t.grandTotal),
      updatedAt: now,
    };

    const enrichedClaimInvoices = upsertInvoicesIntoInvoiceLedger(
      updatedInvoices,
      updatedTrips,
      { id: updatedClaim.id, claimNo: updatedClaim.claimNo }
    );
    updatedClaim.invoices = enrichedClaimInvoices;

    setClaims((prev) => prev.map((c) => (c.id === claimId ? updatedClaim : c)));

    // Also sync updated trip totals/subsidies to workspace if same trips exist & to 差旅台账
    const updatedTripMap = new Map(updatedTrips.map((t) => [t.id, t]));
    setTrips((prev) => prev.map((t) => updatedTripMap.get(t.id) || t));

    setLedger((prev) => {
      const map = new Map(prev.map((r) => [r.tripId || r.id, r]));
      for (const t of updatedTrips) {
        const rec = tripToLedgerRecord(t, {
          id: updatedClaim.id,
          claimNo: updatedClaim.claimNo,
          status: '已提交',
        });
        const existing = map.get(t.id);
        map.set(
          t.id,
          existing
            ? { ...rec, id: existing.id, notes: existing.notes || rec.notes, createdAt: existing.createdAt }
            : rec
        );
      }
      return Array.from(map.values());
    });

    showToast(`报销单 ${updatedClaim.claimNo} 更新已保存，并已同步更新差旅台账与票据台账`);
  };

  const handleUpdateClaimStatus = (claimId: string, status: ReimbursementClaim['status']) => {
    setClaims((prev) =>
      prev.map((c) => (c.id === claimId ? { ...c, status, updatedAt: new Date().toISOString() } : c))
    );
    showToast(`报销单状态已更新为「${status}」`);
  };

  const handleDeleteClaim = (claimId: string) => {
    const target = claims.find((c) => c.id === claimId);
    setConfirmState({
      open: true,
      title: `确认删除报销单 ${target?.claimNo || ''}？`,
      description: '删除后该报销单记录将被移除，但已同步至“差旅台账”与“票据台账”的记录不会被删除。',
      confirmLabel: '确认删除',
      onConfirm: () => {
        const remaining = claims.filter((c) => c.id !== claimId);
        setClaims(remaining);
        setInvoiceLedger((prev) =>
          prev.map((r) => (r.claimId === claimId ? { ...r, claimId: undefined, claimNo: undefined } : r))
        );
        if (activeTripsClaimId === claimId) setActiveTripsClaimId(null);
        if (activeExportClaimId === claimId) setActiveExportClaimId(remaining[0]?.id || null);
        setConfirmState((s) => ({ ...s, open: false }));
        showToast('已删除报销单');
      },
    });
  };

  const handleSyncAllTripsToLedger = () => {
    setLedger((prev) => {
      const map = new Map(prev.map((r) => [r.tripId || r.id, r]));
      for (const t of trips) {
        const rec = tripToLedgerRecord(t);
        const existing = map.get(t.id);
        map.set(t.id, existing ? { ...rec, id: existing.id, status: existing.status, createdAt: existing.createdAt } : rec);
      }
      return Array.from(map.values());
    });
    showToast(`已将 ${trips.length} 条行程同步至差旅台账`);
  };

  const handleSaveLedgerRecord = (rec: LedgerRecord) => {
    setLedger((prev) => {
      const exists = prev.some((r) => r.id === rec.id);
      return exists ? prev.map((r) => (r.id === rec.id ? rec : r)) : [rec, ...prev];
    });
    showToast('差旅台账记录已保存');
  };

  const handleSaveDailyWorkLog = (log: DailyWorkLog) => {
    setDailyWorkLogs((prev) => {
      const exists = prev.some((l) => l.date === log.date);
      return exists ? prev.map((l) => (l.date === log.date ? log : l)) : [log, ...prev];
    });
    showToast(`已保存 ${log.date} 当日工作明细`);
  };

  // Edit ticket in 票据台账 & cascade sync to belonging trips, claims, workspace, and 差旅台账
  const handleSaveInvoiceLedgerRecord = (updated: InvoiceLedgerRecord) => {
    const now = new Date().toISOString();
    let finalTripName = updated.tripName;
    let finalDirection = updated.direction;
    const syncedTripSnapshots = new Map<string, { trip: TripRecord; claimId?: string; claimNo?: string }>();

    // 1) Sync Workspace invoices & trips if present
    if (invoices.some((i) => i.id === updated.id)) {
      const nextWsInvoices = invoices.map((inv) =>
        inv.id === updated.id
          ? {
              ...inv,
              ticketId: updated.ticketId,
              typeKey: updated.typeKey,
              expenseCategory: updated.expenseCategory,
              expenseCategoryLabel: updated.expenseCategoryLabel,
              fields: { ...updated.fields },
              normalizedCity: updated.normalizedCity,
              validationIssues: updated.validationIssues,
              needsReview: updated.needsReview,
              confidence: updated.confidence,
              updatedAt: now,
            }
          : inv
      );
      const wsRes = recalcTripsWithInvoices(nextWsInvoices, trips, subsidyConfig);
      setInvoices(wsRes.invoices);
      setTrips(wsRes.trips);

      const wsInv = wsRes.invoices.find((i) => i.id === updated.id);
      if (wsInv?.tripId) {
        const wsTrip = wsRes.trips.find((t) => t.id === wsInv.tripId);
        if (wsTrip) {
          finalTripName = wsTrip.name;
          finalDirection = wsInv.direction;
          syncedTripSnapshots.set(wsTrip.id, { trip: wsTrip });
        }
      }
    }

    // 2) Sync all ReimbursementClaims containing this ticket & rebuild affected trips
    const nextClaims = claims.map((claim) => {
      const hasTicket = claim.invoices.some((ci) => ci.id === updated.id);
      if (!hasTicket) return claim;

      const updatedInvMap = new Map<string, InvoiceRecord>();
      claim.invoices.forEach((ci) => {
        if (ci.id === updated.id) {
          updatedInvMap.set(ci.id, {
            ...ci,
            ticketId: updated.ticketId,
            typeKey: updated.typeKey,
            expenseCategory: updated.expenseCategory,
            expenseCategoryLabel: updated.expenseCategoryLabel,
            fields: { ...updated.fields },
            normalizedCity: updated.normalizedCity,
            validationIssues: updated.validationIssues,
            needsReview: updated.needsReview,
            confidence: updated.confidence,
            updatedAt: now,
          });
        } else {
          updatedInvMap.set(ci.id, ci);
        }
      });

      const rebuiltTrips: TripRecord[] = [];
      for (const t of claim.trips) {
        const memberIds = new Set(t.invoiceIds);
        const members = Array.from(updatedInvMap.values()).filter(
          (ci) => memberIds.has(ci.id) || ci.tripId === t.id
        );
        if (members.length === 0) {
          rebuiltTrips.push(t);
          continue;
        }
        const { trip: rebuilt, updatedInvoices: tripInvs } = buildTripFromInvoices({
          id: t.id,
          customName: t.name,
          customNotes: t.notes,
          overrideSubsidyDays: t.customSubsidyDays,
          invoices: members,
          subsidyConfig,
          existingTrip: t,
        });
        rebuiltTrips.push(rebuilt);
        tripInvs.forEach((ti) => updatedInvMap.set(ti.id, ti));
        if (rebuilt.invoiceIds.includes(updated.id)) {
          finalTripName = rebuilt.name;
          const matchTi = tripInvs.find((ti) => ti.id === updated.id);
          if (matchTi) finalDirection = matchTi.direction;
        }
        syncedTripSnapshots.set(rebuilt.id, {
          trip: rebuilt,
          claimId: claim.id,
          claimNo: claim.claimNo,
        });
      }

      const sum = (fn: (t: TripRecord) => number) =>
        Number(rebuiltTrips.reduce((s, t) => s + fn(t), 0).toFixed(2));
      const finalClaimInvoices = Array.from(updatedInvMap.values());

      return {
        ...claim,
        trips: rebuiltTrips,
        invoices: finalClaimInvoices,
        tripIds: rebuiltTrips.map((t) => t.id),
        invoiceCount: finalClaimInvoices.length,
        travelDays: rebuiltTrips.reduce((s, t) => s + t.travelDays, 0),
        trainFee: sum((t) => t.trainFee),
        localTransportFee: sum((t) => t.localTransportFee),
        hotelFee: sum((t) => t.hotelFee),
        otherFee: sum((t) => t.otherFee),
        invoicePaidTotal: sum((t) => t.invoicePaidTotal),
        subsidyTotal: sum((t) => t.subsidyTotal),
        grandTotal: sum((t) => t.grandTotal),
        updatedAt: now,
      };
    });
    setClaims(nextClaims);

    // 3) Sync rebuilt trip figures into 差旅台账 if those trips exist in ledger
    if (syncedTripSnapshots.size > 0) {
      setLedger((prev) =>
        prev.map((lr) => {
          const snap = lr.tripId ? syncedTripSnapshots.get(lr.tripId) : undefined;
          if (!snap) return lr;
          const fresh = tripToLedgerRecord(
            snap.trip,
            snap.claimId && snap.claimNo
              ? { id: snap.claimId, claimNo: snap.claimNo, status: lr.status }
              : undefined
          );
          return {
            ...fresh,
            id: lr.id,
            status: lr.status,
            notes: lr.notes || fresh.notes,
            createdAt: lr.createdAt,
          };
        })
      );
    }

    // 4) Persist updated record in 票据台账
    const finalizedLedgerRec: InvoiceLedgerRecord = {
      ...updated,
      tripName: finalTripName,
      direction: finalDirection,
      updatedAt: now,
    };
    setInvoiceLedger((prev) =>
      prev.map((r) => (r.id === updated.id ? finalizedLedgerRec : r))
    );

    showToast(`已更新票据 ${updated.ticketId}，并同步所属行程与报销单`);
  };

  const handleDeleteInvoiceLedgerRecord = (id: string) => {
    const target = invoiceLedger.find((r) => r.id === id);
    setConfirmState({
      open: true,
      title: `确认从票据台账移除 ${target?.ticketId || ''}？`,
      description: '仅从票据台账列表移除该归档卡片，不会删除已生成的历史报销单与差旅台账记录。',
      confirmLabel: '确认移除',
      onConfirm: () => {
        setInvoiceLedger((prev) => prev.filter((r) => r.id !== id));
        setConfirmState((s) => ({ ...s, open: false }));
        showToast('已从票据台账移除记录');
      },
    });
  };

  const handleSyncWorkspaceToInvoiceLedger = () => {
    if (invoices.length === 0) return;
    const enriched = upsertInvoicesIntoInvoiceLedger(invoices, trips);
    setInvoices(enriched);
    showToast(`已将当前工作台 ${invoices.length} 张已识别票据同步至票据台账`);
  };

  const handleExportBackup = () => {
    const payload = buildBackupPayload(
      { schemaVersion: 3, schemas, subsidyConfig, invoices, trips, claims, ledger, invoiceLedger, dailyWorkLogs },
      settings
    );
    const json = JSON.stringify(payload, null, 2);
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), `差旅报销本地备份_${dateStr}.json`);
    showToast('已导出全量本地备份文件');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = validateBackupPayload(JSON.parse(text));
      const customSchemas = (parsed.schemas || []).filter((s) => !s.isBuiltin);
      setSchemas([...BUILTIN_TICKET_SCHEMAS, ...customSchemas]);
      if (parsed.subsidyConfig) setSubsidyConfig({ ...DEFAULT_SUBSIDY_CONFIG, ...parsed.subsidyConfig });
      setInvoices(parsed.invoices || []);
      setTrips(parsed.trips || []);
      setClaims(parsed.claims || []);
      setLedger(parsed.ledger || []);
      setInvoiceLedger(parsed.invoiceLedger || []);
      setDailyWorkLogs(parsed.dailyWorkLogs || []);
      if (parsed.claims && parsed.claims.length > 0) {
        setActiveExportClaimId(parsed.claims[0].id);
      }
      if (parsed.settings) setSettings({ ...settings, ...parsed.settings });
      showToast(
        `已恢复 ${parsed.invoices.length} 张票据、${parsed.claims?.length || 0} 张报销单与 ${parsed.invoiceLedger?.length || 0} 条票据台账`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '备份文件解析失败');
    }
  };

  const handleRequestClearAll = () => {
    setConfirmState({
      open: true,
      title: '危险操作：清空全部本地数据？',
      description: '将彻底清除浏览器 IndexedDB 与 LocalStorage 中的全部票据影像、行程编组、报销单、补贴配置与台账记录。建议先导出备份！',
      confirmLabel: '确认全部清空',
      onConfirm: async () => {
        await clearAllLocalStorageAndDB();
        setSchemas(BUILTIN_TICKET_SCHEMAS);
        setSubsidyConfig(DEFAULT_SUBSIDY_CONFIG);
        setInvoices([]);
        setTrips([]);
        setClaims([]);
        setLedger([]);
        setInvoiceLedger([]);
        setDailyWorkLogs([]);
        setActiveTripsClaimId(null);
        setActiveExportClaimId(null);
        setConfirmState((s) => ({ ...s, open: false }));
        showToast('已清空全部本地存储数据');
      },
    });
  };

  const uiStyle = settings.uiStyle || 'looseleaf';
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const latestClaim = claims[0] || null;
  const quickSummaryText = generateReimbursementSummaryText(
    latestClaim ? latestClaim.invoices : invoices,
    latestClaim ? latestClaim.trips : trips,
    schemas
  );

  const handleToggleTheme = () =>
    setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));

  const handleChangeUiStyle = (nextStyle: AppSettings['uiStyle']) => {
    setSettings((s) => ({ ...s, uiStyle: nextStyle }));
    showToast(nextStyle === 'looseleaf' ? '已切换至 Looseleaf 手账纸墨界面' : '已切换至经典商务界面');
  };

  const renderActiveContent = () => {
    if (!hydrated) {
      return (
        <div className="py-20 text-center text-sm text-slate-500">
          正在从本地 IndexedDB 加载差旅数据...
        </div>
      );
    }

    if (uiStyle === 'looseleaf') {
      return (
        <>
          {activeTab === 'workspace' && (
            <LooseleafWorkspaceView
              invoices={invoices}
              trips={trips}
              schemas={schemas}
              linkedClaimForWorkspace={linkedClaimForWorkspace}
              ocrQueueProgress={ocrProgress}
              isProcessingOcr={isProcessingOcr}
              includeSubsidyInSummary={settings.includeSubsidyInSummary}
              chartIncludeSubsidy={settings.chartIncludeSubsidy}
              onToggleIncludeSubsidySummary={(val) =>
                setSettings((s) => ({ ...s, includeSubsidyInSummary: val }))
              }
              onToggleChartIncludeSubsidy={(val) =>
                setSettings((s) => ({ ...s, chartIncludeSubsidy: val }))
              }
              onUploadFiles={handleUploadFiles}
              onLoadSamples={handleLoadSamples}
              onAddManualInvoice={handleAddManualInvoice}
              onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
              onUpdateInvoiceInline={handleUpdateInvoiceInline}
              onDeleteInvoices={handleDeleteInvoices}
              onAssignInvoicesToTrip={handleAssignInvoicesToTrip}
              onClearWorkspaceOnly={handleClearWorkspaceOnly}
              onGoToTrips={() => {
                setActiveTripsClaimId(linkedClaimForWorkspace ? linkedClaimForWorkspace.id : null);
                setActiveTab('trips');
              }}
              onGoToClaimExport={(claimId) => {
                setActiveExportClaimId(claimId);
                setActiveTab('export');
              }}
              onNotify={showToast}
              chartRefs={{ pieRef, trendRef, routeRef }}
            />
          )}

          {activeTab === 'trips' && (
            <LooseleafTripsView
              workspaceTrips={trips}
              workspaceInvoices={invoices}
              claims={claims}
              activeClaimId={activeTripsClaimId}
              subsidyConfig={subsidyConfig}
              onSelectContext={(claimId) => setActiveTripsClaimId(claimId)}
              onRegroupTrips={handleRegroupTrips}
              onChangeDayCalcMode={handleChangeDayCalcMode}
              onRenameTrip={handleRenameTrip}
              onChangeTripSubsidyDays={handleChangeTripSubsidyDays}
              onAdjustTripSubsidy={handleAdjustTripSubsidy}
              onMergeTrips={handleMergeTrips}
              onSplitTripLeg={handleSplitTripLeg}
              onAssignInvoiceToTrip={(invId, tId) => handleAssignInvoicesToTrip([invId], tId)}
              onCreateClaimFromTrips={handleCreateClaimFromTrips}
              onUpdateClaimTrips={handleUpdateClaimTrips}
              onGoToExportClaim={(claimId) => {
                setActiveExportClaimId(claimId);
                setActiveTab('export');
              }}
              onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
            />
          )}

          {activeTab === 'claims' && (
            <LooseleafClaimsLedgerView
              claims={claims}
              schemas={schemas}
              onViewClaimTrips={(claimId) => {
                setActiveTripsClaimId(claimId);
                setActiveTab('trips');
              }}
              onExportClaim={(claimId) => {
                setActiveExportClaimId(claimId);
                setActiveTab('export');
              }}
              onUpdateClaimStatus={handleUpdateClaimStatus}
              onDeleteClaim={handleDeleteClaim}
              onNotify={showToast}
            />
          )}

          {activeTab === 'ledger' && (
            <LooseleafLedgerView
              ledger={ledger}
              trips={trips}
              invoices={invoices}
              claims={claims}
              invoiceLedger={invoiceLedger}
              dailyWorkLogs={dailyWorkLogs}
              subsidyConfig={subsidyConfig}
              onSaveRecord={handleSaveLedgerRecord}
              onSaveDailyWorkLog={handleSaveDailyWorkLog}
              onSyncAllTripsToLedger={handleSyncAllTripsToLedger}
            />
          )}

          {activeTab === 'invoiceLedger' && (
            <LooseleafInvoiceLedgerView
              invoiceLedger={invoiceLedger}
              schemas={schemas}
              claims={claims}
              workspaceInvoiceCount={invoices.length}
              onSaveRecord={handleSaveInvoiceLedgerRecord}
              onDeleteRecord={handleDeleteInvoiceLedgerRecord}
              onSyncFromWorkspace={handleSyncWorkspaceToInvoiceLedger}
            />
          )}

          {activeTab === 'export' && (
            <LooseleafExportView
              workspaceInvoices={invoices}
              workspaceTrips={trips}
              claims={claims}
              selectedClaimId={activeExportClaimId}
              onSelectClaimId={(id) => setActiveExportClaimId(id)}
              schemas={schemas}
              onNotify={showToast}
              chartRefs={{ pieRef, trendRef, routeRef }}
            />
          )}

          {activeTab === 'settings' && (
            <LooseleafSettingsView
              schemas={schemas}
              subsidyConfig={subsidyConfig}
              uiStyle={uiStyle}
              theme={settings.theme}
              onChangeUiStyle={handleChangeUiStyle}
              onToggleTheme={handleToggleTheme}
              onUpdateSchemas={setSchemas}
              onUpdateSubsidyConfig={setSubsidyConfig}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onRequestClearAllData={handleRequestClearAll}
            />
          )}
        </>
      );
    }

    return (
      <>
        {activeTab === 'workspace' && (
          <WorkspaceView
            invoices={invoices}
            trips={trips}
            schemas={schemas}
            linkedClaimForWorkspace={linkedClaimForWorkspace}
            ocrQueueProgress={ocrProgress}
            isProcessingOcr={isProcessingOcr}
            includeSubsidyInSummary={settings.includeSubsidyInSummary}
            chartIncludeSubsidy={settings.chartIncludeSubsidy}
            onToggleIncludeSubsidySummary={(val) =>
              setSettings((s) => ({ ...s, includeSubsidyInSummary: val }))
            }
            onToggleChartIncludeSubsidy={(val) =>
              setSettings((s) => ({ ...s, chartIncludeSubsidy: val }))
            }
            onUploadFiles={handleUploadFiles}
            onLoadSamples={handleLoadSamples}
            onAddManualInvoice={handleAddManualInvoice}
            onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
            onUpdateInvoiceInline={handleUpdateInvoiceInline}
            onDeleteInvoices={handleDeleteInvoices}
            onAssignInvoicesToTrip={handleAssignInvoicesToTrip}
            onClearWorkspaceOnly={handleClearWorkspaceOnly}
            onGoToTrips={() => {
              setActiveTripsClaimId(linkedClaimForWorkspace ? linkedClaimForWorkspace.id : null);
              setActiveTab('trips');
            }}
            onGoToClaimExport={(claimId) => {
              setActiveExportClaimId(claimId);
              setActiveTab('export');
            }}
            onNotify={showToast}
            chartRefs={{ pieRef, trendRef, routeRef }}
          />
        )}

        {activeTab === 'trips' && (
          <TripsView
            workspaceTrips={trips}
            workspaceInvoices={invoices}
            claims={claims}
            activeClaimId={activeTripsClaimId}
            subsidyConfig={subsidyConfig}
            onSelectContext={(claimId) => setActiveTripsClaimId(claimId)}
            onRegroupTrips={handleRegroupTrips}
            onChangeDayCalcMode={handleChangeDayCalcMode}
            onRenameTrip={handleRenameTrip}
            onChangeTripSubsidyDays={handleChangeTripSubsidyDays}
            onAdjustTripSubsidy={handleAdjustTripSubsidy}
            onMergeTrips={handleMergeTrips}
            onSplitTripLeg={handleSplitTripLeg}
            onAssignInvoiceToTrip={(invId, tId) => handleAssignInvoicesToTrip([invId], tId)}
            onCreateClaimFromTrips={handleCreateClaimFromTrips}
            onUpdateClaimTrips={handleUpdateClaimTrips}
            onGoToExportClaim={(claimId) => {
              setActiveExportClaimId(claimId);
              setActiveTab('export');
            }}
            onPreviewInvoice={(inv) => setPreviewInvoice(inv)}
          />
        )}

        {activeTab === 'claims' && (
          <ClaimsLedgerView
            claims={claims}
            schemas={schemas}
            onViewClaimTrips={(claimId) => {
              setActiveTripsClaimId(claimId);
              setActiveTab('trips');
            }}
            onExportClaim={(claimId) => {
              setActiveExportClaimId(claimId);
              setActiveTab('export');
            }}
            onUpdateClaimStatus={handleUpdateClaimStatus}
            onDeleteClaim={handleDeleteClaim}
            onNotify={showToast}
          />
        )}

        {activeTab === 'ledger' && (
          <LedgerView
            ledger={ledger}
            trips={trips}
            invoices={invoices}
            claims={claims}
            invoiceLedger={invoiceLedger}
            dailyWorkLogs={dailyWorkLogs}
            subsidyConfig={subsidyConfig}
            onSaveRecord={handleSaveLedgerRecord}
            onSaveDailyWorkLog={handleSaveDailyWorkLog}
            onSyncAllTripsToLedger={handleSyncAllTripsToLedger}
          />
        )}

        {activeTab === 'invoiceLedger' && (
          <InvoiceLedgerView
            invoiceLedger={invoiceLedger}
            schemas={schemas}
            claims={claims}
            workspaceInvoiceCount={invoices.length}
            onSaveRecord={handleSaveInvoiceLedgerRecord}
            onDeleteRecord={handleDeleteInvoiceLedgerRecord}
            onSyncFromWorkspace={handleSyncWorkspaceToInvoiceLedger}
          />
        )}

        {activeTab === 'export' && (
          <ExportView
            workspaceInvoices={invoices}
            workspaceTrips={trips}
            claims={claims}
            selectedClaimId={activeExportClaimId}
            onSelectClaimId={(id) => setActiveExportClaimId(id)}
            schemas={schemas}
            onNotify={showToast}
            chartRefs={{ pieRef, trendRef, routeRef }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            schemas={schemas}
            subsidyConfig={subsidyConfig}
            uiStyle={uiStyle}
            theme={settings.theme}
            onChangeUiStyle={handleChangeUiStyle}
            onToggleTheme={handleToggleTheme}
            onUpdateSchemas={setSchemas}
            onUpdateSubsidyConfig={setSubsidyConfig}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onRequestClearAllData={handleRequestClearAll}
          />
        )}
      </>
    );
  };

  return (
    <>
      {uiStyle === 'looseleaf' ? (
        <LooseleafShell
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          claimsCount={claims.length}
          invoiceLedgerCount={invoiceLedger.length}
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
          uiStyle={uiStyle}
          onChangeUiStyle={handleChangeUiStyle}
          mobileMenuOpen={mobileMenuOpen}
          onSetMobileMenuOpen={setMobileMenuOpen}
          onOpenQuickSummary={() => setQuickSummaryOpen(true)}
        >
          {renderActiveContent()}
        </LooseleafShell>
      ) : (
        <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
          {/* Desktop Sidebar */}
          <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex h-16 items-center border-b border-slate-200 px-6 dark:border-slate-800">
                <span className="whitespace-nowrap text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  差旅票据报销助手
                </span>
              </div>

              <nav className="space-y-1 p-4" aria-label="主导航">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex w-full items-center justify-between whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'claims' && claims.length > 0 && (
                        <span className="font-mono-num text-xs text-slate-400 dark:text-slate-500">
                          {claims.length}
                        </span>
                      )}
                      {item.id === 'invoiceLedger' && invoiceLedger.length > 0 && (
                        <span className="font-mono-num text-xs text-slate-400 dark:text-slate-500">
                          {invoiceLedger.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2.5 border-t border-slate-200 p-4 dark:border-slate-800">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                <div className="font-semibold text-slate-800 dark:text-slate-200">纯本地离线处理</div>
                <div>票据与影像仅存于本机浏览器 IndexedDB，不上传任何服务器。</div>
              </div>

              <button
                type="button"
                onClick={() => handleChangeUiStyle('looseleaf')}
                className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
              >
                <span>切换 Looseleaf 纸墨界面</span>
                <Palette className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <span>{settings.theme === 'dark' ? '深色模式' : '浅色模式'}</span>
                {settings.theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
            </div>
          </aside>

          {/* Mobile Drawer Navigation */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
              <div className="relative flex w-64 flex-col justify-between bg-white p-4 dark:bg-slate-900">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                    <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                      差旅票据报销助手
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded p-1 text-slate-500"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <nav className="mt-4 space-y-1">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                            activeTab === item.id
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleChangeUiStyle('looseleaf');
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                  >
                    <span>切换 Looseleaf 纸墨界面</span>
                    <Palette className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleTheme}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700"
                  >
                    <span>{settings.theme === 'dark' ? '切换浅色模式' : '切换深色模式'}</span>
                    {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Main Content Area */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-slate-200 bg-white/95 px-6 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="打开菜单"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <h1 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                  {activeNavMeta.label}
                </h1>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setQuickSummaryOpen(true)}
                  className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                >
                  <FileText className="h-3.5 w-3.5" />
                  一键生成报销明细
                </button>
              </div>
            </header>

            <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">
              {renderActiveContent()}
            </main>
          </div>
        </div>
      )}

      <InvoicePreviewModal
        invoice={previewInvoice}
        schemas={schemas}
        trips={trips}
        onClose={() => setPreviewInvoice(null)}
        onSave={handleSavePreviewInvoice}
      />

      {quickSummaryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog">
          {uiStyle === 'looseleaf' ? (
            <Paper stock="paper" rules="ruled" tape="both" tilt={false} className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-dashed border-pencil-mark px-6 py-4">
                <h3 className="font-script text-lg font-bold text-ink">
                  一键生成报销明细 {latestClaim ? `（${latestClaim.claimNo}）` : ''}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickSummaryOpen(false)}
                  className="rounded p-1 text-ink-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                <pre className="whitespace-pre-wrap rounded border border-pencil-mark/60 bg-slip p-4 font-mono text-xs leading-relaxed text-ink">
                  {quickSummaryText}
                </pre>
              </div>
              <div className="flex items-center justify-end gap-3 border-t border-dashed border-pencil-mark px-6 py-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuickSummaryOpen(false);
                    setActiveTab('export');
                  }}
                >
                  前往多格式导出中心
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(quickSummaryText);
                      showToast('已复制报销明细到剪贴板');
                    } catch {
                      showToast('复制失败，请手动选中复制');
                    }
                  }}
                >
                  复制全部明细
                </Button>
              </div>
            </Paper>
          ) : (
            <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  一键生成报销明细 {latestClaim ? `（${latestClaim.claimNo}）` : ''}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickSummaryOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  {quickSummaryText}
                </pre>
              </div>
              <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setQuickSummaryOpen(false);
                    setActiveTab('export');
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  前往多格式导出中心
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(quickSummaryText);
                      showToast('已复制报销明细到剪贴板');
                    } catch {
                      showToast('复制失败，请手动选中复制');
                    }
                  }}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  复制全部明细
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />

      {toastMessage && (
        <div
          className={
            uiStyle === 'looseleaf'
              ? 'fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded border border-pencil-mark bg-sticky-yellow px-4 py-2.5 text-xs font-bold text-ink shadow-sticky'
              : 'fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:border-slate-700 dark:bg-slate-800'
          }
        >
          <CheckCircle2 className={`h-4 w-4 shrink-0 ${uiStyle === 'looseleaf' ? 'text-green' : 'text-emerald-400'}`} />
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}

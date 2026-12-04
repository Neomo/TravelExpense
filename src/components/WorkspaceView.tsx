import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Edit3,
  Eraser,
  Eye,
  FilePlus2,
  FolderInput,
  GripVertical,
  Link2,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  InvoiceRecord,
  ReimbursementClaim,
  TicketTypeSchema,
  TripRecord,
} from '../types/domain';
import { OcrProgressEvent } from '../services/ocrEngine';
import { getSchemaMeta } from '../services/typeRegistry';
import { getInvoiceAmount, getInvoiceDate, getInvoiceTitleSummary } from '../services/exportService';
import { ChartsSection } from './ChartsSection';

interface WorkspaceViewProps {
  invoices: InvoiceRecord[];
  trips: TripRecord[];
  schemas: TicketTypeSchema[];
  linkedClaimForWorkspace: ReimbursementClaim | null;
  ocrQueueProgress: OcrProgressEvent | null;
  isProcessingOcr: boolean;
  includeSubsidyInSummary: boolean;
  chartIncludeSubsidy: boolean;
  onToggleIncludeSubsidySummary: (val: boolean) => void;
  onToggleChartIncludeSubsidy: (val: boolean) => void;
  onUploadFiles: (files: File[]) => void;
  onLoadSamples: () => void;
  onAddManualInvoice: () => void;
  onPreviewInvoice: (inv: InvoiceRecord) => void;
  onUpdateInvoiceInline: (id: string, patch: { amount?: number; date?: string }) => void;
  onDeleteInvoices: (ids: string[]) => void;
  onAssignInvoicesToTrip: (ids: string[], tripId: string) => void;
  onClearWorkspaceOnly: () => void;
  onGoToTrips: () => void;
  onGoToClaimExport: (claimId: string) => void;
  onNotify: (msg: string) => void;
  chartRefs: {
    pieRef: React.RefObject<SVGSVGElement | null>;
    trendRef: React.RefObject<SVGSVGElement | null>;
    routeRef: React.RefObject<SVGSVGElement | null>;
  };
}

type CategoryTab = 'all' | 'train_fee' | 'local_transport_fee' | 'hotel_fee' | 'other_fee' | 'needs_review';
type SortField = 'date' | 'amount' | 'confidence';

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  invoices,
  trips,
  schemas,
  linkedClaimForWorkspace,
  ocrQueueProgress,
  isProcessingOcr,
  includeSubsidyInSummary,
  chartIncludeSubsidy,
  onToggleIncludeSubsidySummary,
  onToggleChartIncludeSubsidy,
  onUploadFiles,
  onLoadSamples,
  onAddManualInvoice,
  onPreviewInvoice,
  onUpdateInvoiceInline,
  onDeleteInvoices,
  onAssignInvoicesToTrip,
  onClearWorkspaceOnly,
  onGoToTrips,
  onGoToClaimExport,
  onNotify,
  chartRefs,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);

  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tripFilter, setTripFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchTargetTrip, setBatchTargetTrip] = useState('');
  const [editingCell, setEditingCell] = useState<{ id: string; field: 'amount' | 'date'; value: string } | null>(null);

  // Drag-and-drop invoice binding state
  const [draggingInvoiceIds, setDraggingInvoiceIds] = useState<string[]>([]);
  const [dragOverTripId, setDragOverTripId] = useState<string | null>(null);

  const tripMap = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = invoices.filter((inv) => {
      if (categoryTab === 'needs_review') {
        if (!inv.needsReview && inv.typeKey !== 'unclassified') return false;
      } else if (categoryTab !== 'all') {
        if (inv.expenseCategory !== categoryTab) return false;
      }

      if (tripFilter === 'unlinked' && inv.tripId) return false;
      if (tripFilter !== 'all' && tripFilter !== 'unlinked' && inv.tripId !== tripFilter) return false;

      const d = getInvoiceDate(inv);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;

      if (q) {
        const hay = [
          inv.fileName,
          inv.expenseCategoryLabel,
          getInvoiceTitleSummary(inv),
          inv.normalizedCity || '',
          String(inv.fields.invoiceNumber || ''),
          String(inv.fields.sellerName || ''),
          String(inv.fields.trainNo || ''),
          String(inv.fields.remarks || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') {
        cmp = getInvoiceDate(a).localeCompare(getInvoiceDate(b));
      } else if (sortField === 'amount') {
        cmp = getInvoiceAmount(a) - getInvoiceAmount(b);
      } else {
        cmp = a.confidence - b.confidence;
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [invoices, categoryTab, tripFilter, dateFrom, dateTo, searchQuery, sortField, sortAsc]);

  const stats = useMemo(() => {
    let trainTotal = 0;
    let transportTotal = 0;
    let hotelTotal = 0;
    let otherTotal = 0;
    let hotelNights = 0;
    let trainCount = 0;

    for (const inv of filteredInvoices) {
      const amt = getInvoiceAmount(inv);
      if (inv.expenseCategory === 'train_fee') {
        trainTotal += amt;
        trainCount += 1;
      } else if (inv.expenseCategory === 'local_transport_fee') {
        transportTotal += amt;
      } else if (inv.expenseCategory === 'hotel_fee') {
        hotelTotal += amt;
        hotelNights += Number(inv.fields.nights || 1);
      } else {
        otherTotal += amt;
      }
    }
    const paidTotal = trainTotal + transportTotal + hotelTotal + otherTotal;
    const subsidyTotal = trips.reduce((s, t) => s + t.subsidyTotal, 0);
    const grandTotal = includeSubsidyInSummary ? paidTotal + subsidyTotal : paidTotal;

    return {
      count: filteredInvoices.length,
      trainTotal,
      transportTotal,
      hotelTotal,
      otherTotal,
      hotelNights,
      trainCount,
      paidTotal,
      subsidyTotal,
      grandTotal,
    };
  }, [filteredInvoices, trips, includeSubsidyInSummary]);

  const todoCounts = useMemo(() => {
    const lowConfidence = invoices.filter((i) => i.needsReview || i.typeKey === 'unclassified').length;
    const unlinked = invoices.filter((i) => !i.tripId).length;
    const reviewTrips = trips.filter((t) => t.needsReview).length;
    const duplicates = invoices.filter((i) => i.isDuplicate).length;
    return { lowConfidence, unlinked, reviewTrips, duplicates };
  }, [invoices, trips]);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
    );
    if (valid.length === 0) {
      onNotify('请选择 PNG、JPG、WEBP 图片或 PDF 电子发票文件');
      return;
    }
    onUploadFiles(valid);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredInvoices.length && filteredInvoices.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredInvoices.map((i) => i.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const commitInlineEdit = () => {
    if (!editingCell) return;
    if (editingCell.field === 'amount') {
      const num = parseFloat(editingCell.value);
      if (!Number.isNaN(num) && num >= 0) {
        onUpdateInvoiceInline(editingCell.id, { amount: Number(num.toFixed(2)) });
      }
    } else if (editingCell.field === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(editingCell.value)) {
      onUpdateInvoiceInline(editingCell.id, { date: editingCell.value });
    }
    setEditingCell(null);
  };

  const handleRowDragStart = (e: React.DragEvent<HTMLTableRowElement>, invId: string) => {
    const idsToDrag = selectedIds.includes(invId) && selectedIds.length > 1 ? selectedIds : [invId];
    setDraggingInvoiceIds(idsToDrag);
    e.dataTransfer.setData('text/plain', JSON.stringify(idsToDrag));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleRowDragEnd = () => {
    setDraggingInvoiceIds([]);
    setDragOverTripId(null);
  };

  const handleDropOnTrip = (e: React.DragEvent<HTMLDivElement>, tripId: string) => {
    e.preventDefault();
    setDragOverTripId(null);
    let ids = draggingInvoiceIds;
    if (ids.length === 0) {
      try {
        const raw = e.dataTransfer.getData('text/plain');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) ids = parsed;
      } catch {
        // Ignore
      }
    }
    if (ids.length > 0) {
      onAssignInvoicesToTrip(ids, tripId);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    }
    setDraggingInvoiceIds([]);
  };

  return (
    <div className="space-y-6">
      {/* Claimed Banner (Requirement #9) */}
      {linkedClaimForWorkspace && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/90 px-5 py-4 text-sm text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-100">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <div className="font-semibold">
                当前工作台票据已经添加到报销单（单号：{linkedClaimForWorkspace.claimNo} · {linkedClaimForWorkspace.title}）
              </div>
              <p className="mt-0.5 text-xs text-emerald-800/90 dark:text-emerald-200/80">
                行程已自动同步至差旅台账，报销单数据已独立归档。如需录入下一批新票据，可点击右侧“清空当前票据”（仅清空工作台展示，不会删除已生成的报销单和台账数据）。
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onGoToClaimExport(linkedClaimForWorkspace.id)}
              className="whitespace-nowrap rounded-lg border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200"
            >
              查看并导出报销单
            </button>
            <button
              type="button"
              onClick={onClearWorkspaceOnly}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <Eraser className="h-3.5 w-3.5" />
              清空当前票据
            </button>
          </div>
        </div>
      )}

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer.types.includes('Files')) {
            setIsDraggingUpload(true);
          }
        }}
        onDragLeave={() => setIsDraggingUpload(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingUpload(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border-2 border-dashed p-6 transition-colors ${
          isDraggingUpload
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                批量导入电子发票与铁路客票（纯浏览器本地离线识别）
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                拖拽或选择 PNG、JPG、PDF 票据文件 · 自动执行灰度纠偏预处理与中文字段解析 · 票据图片永不上传服务器
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessingOcr}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              <UploadCloud className="h-4 w-4" />
              选择票据文件
            </button>
            <button
              type="button"
              onClick={onAddManualInvoice}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FilePlus2 className="h-4 w-4" />
              手动补录
            </button>
            <button
              type="button"
              onClick={onLoadSamples}
              disabled={isProcessingOcr}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              生成示例票据（本地）
            </button>
          </div>
        </div>

        {ocrQueueProgress && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
              <span className="truncate">
                正在处理：{ocrQueueProgress.fileName} — {ocrQueueProgress.message}
              </span>
              <span className="font-mono-num shrink-0 pl-3">{ocrQueueProgress.progress}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${Math.max(4, ocrQueueProgress.progress)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Todo & Exception Reminder Strip */}
      {(todoCounts.lowConfidence > 0 || todoCounts.unlinked > 0 || todoCounts.reviewTrips > 0 || todoCounts.duplicates > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>待处理提醒：</span>
            </div>
            {todoCounts.lowConfidence > 0 && (
              <button
                type="button"
                onClick={() => setCategoryTab('needs_review')}
                className="text-xs underline underline-offset-4 hover:text-amber-700 dark:hover:text-amber-100"
              >
                待核对/低置信度票据 {todoCounts.lowConfidence} 张
              </button>
            )}
            {todoCounts.duplicates > 0 && (
              <span className="text-xs font-medium text-red-700 dark:text-red-300">
                疑似重复票据 {todoCounts.duplicates} 张
              </span>
            )}
            {todoCounts.unlinked > 0 && (
              <button
                type="button"
                onClick={() => setTripFilter('unlinked')}
                className="text-xs underline underline-offset-4 hover:text-amber-700 dark:hover:text-amber-100"
              >
                未关联行程散票 {todoCounts.unlinked} 张（可拖拽至右侧行程绑定）
              </button>
            )}
            {todoCounts.reviewTrips > 0 && (
              <button
                type="button"
                onClick={onGoToTrips}
                className="text-xs underline underline-offset-4 hover:text-amber-700 dark:hover:text-amber-100"
              >
                待确认行程编组 {todoCounts.reviewTrips} 条
              </button>
            )}
          </div>
          {trips.length > 0 && (
            <button
              type="button"
              onClick={onGoToTrips}
              className="whitespace-nowrap rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
            >
              前往行程核对补贴
            </button>
          )}
        </div>
      )}

      {/* Real-time KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">差旅总金额</span>
            <button
              type="button"
              onClick={() => onToggleIncludeSubsidySummary(!includeSubsidyInSummary)}
              className="whitespace-nowrap text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {includeSubsidyInSummary ? '含补贴' : '仅实付'}
            </button>
          </div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            ¥{stats.grandTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            实付 ¥{stats.paidTotal.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">票据总数</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {stats.count} <span className="text-sm font-normal text-slate-500">张</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            出行车次 {stats.trainCount} 趟
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">火车费用</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            ¥{stats.trainTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">铁路电子客票</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">短途交通</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            ¥{stats.transportTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">客运 / 网约车</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">住宿费用</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            ¥{stats.hotelTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            累计住宿 {stats.hotelNights} 晚
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">预估补贴</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
            ¥{stats.subsidyTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            已识别 {trips.length} 条行程
          </div>
        </div>
      </div>

      {/* Main Split: Invoice Table (Left) + Pinned Trips Binding Panel (Right, Requirement #3) */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Left: Category Table Panel */}
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-9 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    { id: 'all', label: `全部 (${invoices.length})` },
                    { id: 'train_fee', label: '火车费用' },
                    { id: 'local_transport_fee', label: '短途交通费用' },
                    { id: 'hotel_fee', label: '住宿费用' },
                    { id: 'other_fee', label: '其他类别' },
                    { id: 'needs_review', label: `待核对 (${todoCounts.lowConfidence})` },
                  ] as { id: CategoryTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryTab(tab.id)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      categoryTab === tab.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索车次、商户、城市、票号..."
                    className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <select
                  value={tripFilter}
                  onChange={(e) => setTripFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="all">全部行程</option>
                  <option value="unlinked">仅未关联散票</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="font-mono-num rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  title="起始日期"
                />
                <span className="text-xs text-slate-400">至</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="font-mono-num rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  title="结束日期"
                />
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs dark:border-blue-900/60 dark:bg-blue-950/40">
                <span className="font-medium text-blue-900 dark:text-blue-200">
                  已选中 {selectedIds.length} 张票据（可直接拖拽任意选中行至右侧行程卡片绑定）
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={batchTargetTrip}
                    onChange={(e) => setBatchTargetTrip(e.target.value)}
                    className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">选择目标行程...</option>
                    {trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!batchTargetTrip}
                    onClick={() => {
                      if (batchTargetTrip) {
                        onAssignInvoicesToTrip(selectedIds, batchTargetTrip);
                        setSelectedIds([]);
                        setBatchTargetTrip('');
                      }
                    }}
                    className="flex items-center gap-1 whitespace-nowrap rounded-md bg-blue-600 px-3 py-1 font-medium text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    <FolderInput className="h-3.5 w-3.5" />
                    批量归入行程
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteInvoices(selectedIds);
                      setSelectedIds([]);
                    }}
                    className="flex items-center gap-1 whitespace-nowrap rounded-md bg-red-600 px-3 py-1 font-medium text-white hover:bg-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    批量删除
                  </button>
                </div>
              </div>
            )}
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {invoices.length === 0
                  ? '尚未导入任何差旅票据'
                  : '当前筛选条件下没有匹配的票据'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {invoices.length === 0
                  ? '可点击上方“选择票据文件”上传真实电子发票，或点击“生成示例票据（本地）”快速体验全流程。'
                  : '尝试清空搜索关键词或切换分类标签。'}
              </p>
              {invoices.length === 0 && (
                <button
                  type="button"
                  onClick={onLoadSamples}
                  className="mt-4 flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  一键生成 5 张示例差旅票据
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="w-12 px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filteredInvoices.length && filteredInvoices.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        aria-label="全选"
                      />
                    </th>
                    <th className="whitespace-nowrap px-3 py-3">费用类别</th>
                    <th className="whitespace-nowrap px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        日期
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-3 py-3">行程摘要 / 商户</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('amount')}
                        className="ml-auto flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        金额
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-3 py-3">所属行程</th>
                    <th className="whitespace-nowrap px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('confidence')}
                        className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        状态
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredInvoices.map((inv) => {
                    const schema = getSchemaMeta(schemas, inv.typeKey);
                    const dateStr = getInvoiceDate(inv);
                    const amount = getInvoiceAmount(inv);
                    const trip = inv.tripId ? tripMap.get(inv.tripId) : undefined;
                    const isEditingDate = editingCell?.id === inv.id && editingCell.field === 'date';
                    const isEditingAmount = editingCell?.id === inv.id && editingCell.field === 'amount';
                    const isDraggingThis = draggingInvoiceIds.includes(inv.id);

                    return (
                      <tr
                        key={inv.id}
                        draggable
                        onDragStart={(e) => handleRowDragStart(e, inv.id)}
                        onDragEnd={handleRowDragEnd}
                        className={`cursor-grab transition-colors active:cursor-grabbing ${
                          isDraggingThis
                            ? 'bg-blue-50/70 opacity-60 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(inv.id)}
                              onChange={() => toggleSelectOne(inv.id)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600"
                            />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                            {schema.expenseCategoryLabel}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {schema.displayName}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          {isEditingDate ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={editingCell.value}
                                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                                className="font-mono-num rounded border border-blue-500 px-1.5 py-0.5 text-xs dark:bg-slate-800"
                                autoFocus
                              />
                              <button type="button" onClick={commitInlineEdit} className="text-blue-600">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingCell({ id: inv.id, field: 'date', value: dateStr })}
                              className="font-mono-num group flex items-center gap-1 text-xs text-slate-700 hover:text-blue-600 dark:text-slate-300"
                              title="点击行内编辑日期"
                            >
                              <span>{dateStr}</span>
                              <Edit3 className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                            </button>
                          )}
                        </td>
                        <td className="max-w-[230px] px-3 py-3">
                          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {getInvoiceTitleSummary(inv)}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {inv.normalizedCity || '-'}
                            {inv.direction ? ` · ${inv.direction}` : ''}
                            {inv.fields.invoiceNumber ? ` · 票号 ${inv.fields.invoiceNumber}` : ''}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          {isEditingAmount ? (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                step="0.01"
                                value={editingCell.value}
                                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                                className="font-mono-num w-20 rounded border border-blue-500 px-1.5 py-0.5 text-right text-xs dark:bg-slate-800"
                                autoFocus
                              />
                              <button type="button" onClick={commitInlineEdit} className="text-blue-600">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingCell({ id: inv.id, field: 'amount', value: String(amount) })}
                              className="font-mono-num group ml-auto flex items-center gap-1 text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100"
                              title="点击行内编辑金额"
                            >
                              <span>¥{amount.toFixed(2)}</span>
                              <Edit3 className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                            </button>
                          )}
                        </td>
                        <td className="max-w-[160px] px-3 py-3 text-xs">
                          {trip ? (
                            <span className="block truncate font-medium text-blue-700 dark:text-blue-400">
                              {trip.name}
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">未关联</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs">
                          <div
                            className={`font-medium ${
                              inv.isDuplicate
                                ? 'text-red-600 dark:text-red-400'
                                : inv.needsReview
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {inv.isDuplicate ? '重复' : inv.needsReview ? '待核对' : '已确认'} ·{' '}
                            <span className="font-mono-num">{inv.confidence}%</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onPreviewInvoice(inv)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                              title="查看原图与编辑全部字段"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteInvoices([inv.id])}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              title="删除此票据"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Pinned Trips Quick-Bind Panel (Requirement #3) */}
        <aside className="rounded-xl border border-slate-200 bg-white p-4 xl:sticky xl:top-20 xl:col-span-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                已识别行程（快捷绑定）
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                将左侧票据拖拽到行程卡片，或勾选多张后点击绑定
              </p>
            </div>
            {trips.length > 0 && (
              <button
                type="button"
                onClick={onGoToTrips}
                className="whitespace-nowrap text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                去核对补贴
              </button>
            )}
          </div>

          {trips.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              导入铁路电子客票后，将自动生成可拖拽绑定的行程列表
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {trips.map((trip) => {
                const isOver = dragOverTripId === trip.id;
                return (
                  <div
                    key={trip.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverTripId !== trip.id) setDragOverTripId(trip.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTripId === trip.id) setDragOverTripId(null);
                    }}
                    onDrop={(e) => handleDropOnTrip(e, trip.id)}
                    className={`rounded-lg border p-3 transition-all ${
                      isOver
                        ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/50'
                        : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {trip.name}
                        </div>
                        <div className="font-mono-num mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {trip.departDate} ~ {trip.returnDate}
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0 text-xs font-bold text-slate-900 dark:text-slate-100">
                        ¥{trip.invoicePaidTotal.toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {trip.isRoundTrip ? '往返闭环' : '单程'} · 已绑定 {trip.invoiceCount} 张
                      </span>
                      {selectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onAssignInvoicesToTrip(selectedIds, trip.id);
                            setSelectedIds([]);
                          }}
                          className="flex items-center gap-1 whitespace-nowrap rounded bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700"
                        >
                          <Link2 className="h-3 w-3" />
                          绑定已选({selectedIds.length})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Drop zone to unlink */}
              {draggingInvoiceIds.length > 0 && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverTripId('__unlink__');
                  }}
                  onDragLeave={() => setDragOverTripId(null)}
                  onDrop={(e) => handleDropOnTrip(e, '')}
                  className={`rounded-lg border border-dashed p-3 text-center text-xs ${
                    dragOverTripId === '__unlink__'
                      ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                      : 'border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  拖放到此处解除行程绑定
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Live Charts Section (Requirement #1: default chartIncludeSubsidy = false) */}
      <ChartsSection
        invoices={filteredInvoices}
        trips={trips}
        schemas={schemas}
        includeSubsidy={chartIncludeSubsidy}
        onToggleIncludeSubsidy={onToggleChartIncludeSubsidy}
        onNotify={onNotify}
        chartRefs={chartRefs}
      />
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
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
} from '../../types/domain';
import { OcrProgressEvent } from '../../services/ocrEngine';
import { getSchemaMeta } from '../../services/typeRegistry';
import { getInvoiceAmount, getInvoiceDate, getInvoiceTitleSummary } from '../../services/exportService';
import { ChartsSection } from '../ChartsSection';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Stamp } from '@/src/components/ui/stamp';
import { Highlight } from '@/src/components/ui/highlight';
import { StickyNote, StickyNoteContent, StickyNoteFooter } from '@/src/components/ui/sticky-note';
import { Alert, AlertDescription, AlertTitle } from '@/src/components/ui/alert';
import { Input } from '@/src/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';

interface LooseleafWorkspaceViewProps {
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

export const LooseleafWorkspaceView: React.FC<LooseleafWorkspaceViewProps> = ({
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
      {/* Claimed Banner */}
      {linkedClaimForWorkspace && (
        <Paper
          stock="check"
          tape="corner"
          tilt={false}
          className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
        >
          <div className="flex items-center gap-4">
            <Stamp text="已入报销单" ink="green" size={86} tilt={-6} seed="claimed-stamp" />
            <div>
              <div className="font-script text-base font-bold text-ink">
                当前票据已添加到报销单：{linkedClaimForWorkspace.claimNo} · {linkedClaimForWorkspace.title}
              </div>
              <p className="mt-0.5 text-xs text-ink-soft">
                行程已自动同步至差旅台账，报销单据已独立归档。点击“清空当前票据”仅清空工作台，不会删除已归档数据。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              seed="ws-view-claim"
              onClick={() => onGoToClaimExport(linkedClaimForWorkspace.id)}
              className="text-xs"
            >
              查看并导出报销单
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              seed="ws-clear-only"
              onClick={onClearWorkspaceOnly}
              className="text-xs"
            >
              <Eraser className="h-3.5 w-3.5" />
              清空当前票据
            </Button>
          </div>
        </Paper>
      )}

      {/* Upload Graph Sheet */}
      <Paper
        stock="graph"
        tape="both"
        tilt={false}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer.types.includes('Files')) setIsDraggingUpload(true);
        }}
        onDragLeave={() => setIsDraggingUpload(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingUpload(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        className={`border-2 border-dashed p-6 transition-colors ${
          isDraggingUpload ? 'border-ink-you bg-hi/20' : 'border-pencil-mark/60'
        }`}
      >
        <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-dashed border-ink-you/50 bg-slip text-ink-you">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-script text-lg font-bold text-ink">
                批量导入电子发票与铁路客票（纯浏览器本地离线识别）
              </h2>
              <p className="mt-1 text-xs text-ink-soft">
                拖拽或选择 PNG、JPG、PDF 票据文件 · 自动执行灰度去红章预处理与中文字段解析 · 票据图片永不上传服务器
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
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isProcessingOcr}
              seed="upload-btn"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs"
            >
              <UploadCloud className="h-4 w-4" />
              选择票据文件
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              seed="manual-btn"
              onClick={onAddManualInvoice}
              className="text-xs"
            >
              <FilePlus2 className="h-4 w-4" />
              手动补录
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isProcessingOcr}
              seed="sample-btn"
              onClick={onLoadSamples}
              className="text-xs"
            >
              <Sparkles className="h-4 w-4 text-ink-you" />
              生成示例票据（本地）
            </Button>
          </div>
        </div>

        {ocrQueueProgress && (
          <div className="mt-4 border-t border-dashed border-pencil-mark/50 pt-3">
            <div className="flex items-center justify-between text-xs font-medium text-ink">
              <span className="truncate">
                正在识别：{ocrQueueProgress.fileName} — {ocrQueueProgress.message}
              </span>
              <span className="ll-num font-mono font-bold text-ink-you">{ocrQueueProgress.progress}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded border border-pencil-mark/50 bg-paper">
              <div
                className="h-full bg-marker transition-all duration-200"
                style={{ width: `${Math.max(4, ocrQueueProgress.progress)}%` }}
              />
            </div>
          </div>
        )}
      </Paper>

      {/* Todo & Exceptions Sticky Alert */}
      {(todoCounts.lowConfidence > 0 || todoCounts.unlinked > 0 || todoCounts.reviewTrips > 0 || todoCounts.duplicates > 0) && (
        <Alert variant="note" seed="todo-note" className="px-5 py-3.5">
          <AlertTriangle className="h-4 w-4 text-orange-text" />
          <AlertTitle className="text-xs font-bold">待核对与行程绑定备忘</AlertTitle>
          <AlertDescription className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {todoCounts.lowConfidence > 0 && (
                <button
                  type="button"
                  onClick={() => setCategoryTab('needs_review')}
                  className="font-medium text-ink-you underline underline-offset-4"
                >
                  待核对票据 {todoCounts.lowConfidence} 张
                </button>
              )}
              {todoCounts.duplicates > 0 && (
                <span className="font-bold text-red">
                  疑似重复票据 {todoCounts.duplicates} 张
                </span>
              )}
              {todoCounts.unlinked > 0 && (
                <button
                  type="button"
                  onClick={() => setTripFilter('unlinked')}
                  className="font-medium text-ink-you underline underline-offset-4"
                >
                  未关联行程散票 {todoCounts.unlinked} 张（可拖拽至右侧行程卡绑定）
                </button>
              )}
              {todoCounts.reviewTrips > 0 && (
                <button
                  type="button"
                  onClick={onGoToTrips}
                  className="font-medium text-ink-you underline underline-offset-4"
                >
                  待确认行程 {todoCounts.reviewTrips} 条
                </button>
              )}
            </div>
            {trips.length > 0 && (
              <Button type="button" variant="outline" size="xs" seed="todo-go-trips" onClick={onGoToTrips}>
                前往行程核对补贴
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Summary Cards (Index Cards + Sticky Note) */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <Paper stock="card" tilt={false} className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-soft">差旅总金额</span>
            <button
              type="button"
              onClick={() => onToggleIncludeSubsidySummary(!includeSubsidyInSummary)}
              className="whitespace-nowrap text-[11px] font-bold text-ink-you underline underline-offset-2"
            >
              {includeSubsidyInSummary ? '含补贴' : '仅实付'}
            </button>
          </div>
          <div className="ll-num font-mono mt-2 text-2xl font-bold text-ink">
            <Highlight tone="yellow" cover="under" seed="kpi-grand">
              ¥{stats.grandTotal.toFixed(2)}
            </Highlight>
          </div>
          <div className="ll-num mt-1 text-xs text-ink-muted">实付 ¥{stats.paidTotal.toFixed(2)}</div>
        </Paper>

        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">票据总数</div>
          <div className="ll-num font-mono mt-2 text-2xl font-bold text-ink">
            {stats.count} <span className="text-xs font-normal text-ink-muted">张</span>
          </div>
          <div className="mt-1 text-xs text-ink-muted">出行车次 {stats.trainCount} 趟</div>
        </Paper>

        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">火车费用</div>
          <div className="ll-num font-mono mt-2 text-2xl font-bold text-ink">
            ¥{stats.trainTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">铁路电子客票</div>
        </Paper>

        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">短途交通</div>
          <div className="ll-num font-mono mt-2 text-2xl font-bold text-ink">
            ¥{stats.transportTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">客运 / 网约车</div>
        </Paper>

        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">住宿费用</div>
          <div className="ll-num font-mono mt-2 text-2xl font-bold text-ink">
            ¥{stats.hotelTotal.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">累计住宿 {stats.hotelNights} 晚</div>
        </Paper>

        <StickyNote color="yellow" tilt={false} seed="kpi-subsidy-sticky" className="min-h-0 w-full p-4 pt-5">
          <StickyNoteContent>
            <div className="font-hand text-xs font-medium text-ink-soft">预估补贴</div>
            <div className="ll-num font-mono mt-1.5 text-2xl font-bold text-ink-you">
              ¥{stats.subsidyTotal.toFixed(2)}
            </div>
          </StickyNoteContent>
          <StickyNoteFooter className="pt-1 text-xs">
            已识别 {trips.length} 条行程
          </StickyNoteFooter>
        </StickyNote>
      </div>

      {/* Main Split: Invoice Ruled Sheet (Left) + Pinned Trips Pad (Right) */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <Paper stock="paper" rules="ruled" tilt={false} className="p-5 xl:col-span-9">
          {/* Filters */}
          <div className="flex flex-col gap-3 border-b border-dashed border-pencil-mark/60 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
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
                  <Button
                    key={tab.id}
                    type="button"
                    size="xs"
                    variant={categoryTab === tab.id ? 'default' : 'outline'}
                    seed={`cat-${tab.id}`}
                    onClick={() => setCategoryTab(tab.id)}
                    className="whitespace-nowrap text-xs"
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-pencil-text" />
                  <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索车次、商户、票号..."
                    seed="ws-search"
                    className="h-8 pl-7 text-xs"
                  />
                </div>

                <select
                  value={tripFilter}
                  onChange={(e) => setTripFilter(e.target.value)}
                  className="h-8 rounded border border-pencil-mark bg-slip px-2 text-xs text-ink focus:outline-none"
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
                  className="ll-num font-mono h-8 rounded border border-pencil-mark bg-slip px-2 text-xs text-ink"
                  title="起始日期"
                />
                <span className="text-xs text-pencil-text">至</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="ll-num font-mono h-8 rounded border border-pencil-mark bg-slip px-2 text-xs text-ink"
                  title="结束日期"
                />
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-dashed border-ink-you bg-hi/25 px-4 py-2.5 text-xs">
                <span className="font-bold text-ink">
                  已勾选 {selectedIds.length} 张票据（可直接拖拽任意选中行至右侧行程卡绑定）
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={batchTargetTrip}
                    onChange={(e) => setBatchTargetTrip(e.target.value)}
                    className="h-7 rounded border border-pencil-mark bg-slip px-2 text-xs text-ink"
                  >
                    <option value="">选择目标行程...</option>
                    {trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="xs"
                    variant="default"
                    disabled={!batchTargetTrip}
                    seed="ws-batch-bind"
                    onClick={() => {
                      if (batchTargetTrip) {
                        onAssignInvoicesToTrip(selectedIds, batchTargetTrip);
                        setSelectedIds([]);
                        setBatchTargetTrip('');
                      }
                    }}
                  >
                    <FolderInput className="h-3.5 w-3.5" />
                    批量归入行程
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    seed="ws-batch-del"
                    onClick={() => {
                      onDeleteInvoices(selectedIds);
                      setSelectedIds([]);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    批量删除
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Invoice Table */}
          {filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <p className="font-script text-base font-bold text-ink">
                {invoices.length === 0 ? '尚未导入任何差旅票据' : '当前筛选条件下没有匹配的票据'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {invoices.length === 0
                  ? '可点击上方“选择票据文件”上传真实电子发票，或点击“生成示例票据（本地）”快速体验全流程。'
                  : '尝试清空搜索关键词或切换分类标签。'}
              </p>
              {invoices.length === 0 && (
                <Button type="button" size="sm" seed="empty-sample-btn" onClick={onLoadSamples} className="mt-4 text-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  一键生成 5 张示例差旅票据
                </Button>
              )}
            </div>
          ) : (
            <div className="mt-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filteredInvoices.length && filteredInvoices.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 accent-marker"
                        aria-label="全选"
                      />
                    </TableHead>
                    <TableHead>费用类别</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="flex items-center gap-1 hover:text-ink"
                      >
                        日期
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead>行程摘要 / 商户</TableHead>
                    <TableHead className="text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('amount')}
                        className="ml-auto flex items-center gap-1 hover:text-ink"
                      >
                        金额
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead>所属行程</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort('confidence')}
                        className="flex items-center gap-1 hover:text-ink"
                      >
                        状态
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((inv) => {
                    const schema = getSchemaMeta(schemas, inv.typeKey);
                    const dateStr = getInvoiceDate(inv);
                    const amount = getInvoiceAmount(inv);
                    const trip = inv.tripId ? tripMap.get(inv.tripId) : undefined;
                    const isEditingDate = editingCell?.id === inv.id && editingCell.field === 'date';
                    const isEditingAmount = editingCell?.id === inv.id && editingCell.field === 'amount';
                    const isDraggingThis = draggingInvoiceIds.includes(inv.id);

                    return (
                      <TableRow
                        key={inv.id}
                        draggable
                        onDragStart={(e) => handleRowDragStart(e, inv.id)}
                        onDragEnd={handleRowDragEnd}
                        className={`cursor-grab active:cursor-grabbing ${isDraggingThis ? 'opacity-50' : ''}`}
                      >
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-pencil-mark" />
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(inv.id)}
                              onChange={() => toggleSelectOne(inv.id)}
                              className="h-4 w-4 accent-marker"
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-bold text-ink">{schema.expenseCategoryLabel}</div>
                          <div className="text-[11px] text-ink-muted">{schema.displayName}</div>
                        </TableCell>
                        <TableCell>
                          {isEditingDate ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={editingCell.value}
                                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                                className="ll-num font-mono rounded border border-ink-you bg-slip px-1.5 py-0.5 text-xs"
                                autoFocus
                              />
                              <button type="button" onClick={commitInlineEdit} className="text-ink-you">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingCell({ id: inv.id, field: 'date', value: dateStr })}
                              className="ll-num font-mono group flex items-center gap-1 text-xs text-ink-soft hover:text-ink-you"
                              title="点击行内编辑日期"
                            >
                              <span>{dateStr}</span>
                              <Edit3 className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[230px]">
                          <div className="truncate text-xs font-semibold text-ink">
                            {getInvoiceTitleSummary(inv)}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                            {inv.normalizedCity || '-'}
                            {inv.direction ? ` · ${inv.direction}` : ''}
                            {inv.fields.invoiceNumber ? ` · 票号 ${inv.fields.invoiceNumber}` : ''}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          {isEditingAmount ? (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                step="0.01"
                                value={editingCell.value}
                                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                onKeyDown={(e) => e.key === 'Enter' && commitInlineEdit()}
                                className="ll-num font-mono w-20 rounded border border-ink-you bg-slip px-1.5 py-0.5 text-right text-xs"
                                autoFocus
                              />
                              <button type="button" onClick={commitInlineEdit} className="text-ink-you">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingCell({ id: inv.id, field: 'amount', value: String(amount) })}
                              className="ll-num font-mono group ml-auto flex items-center gap-1 text-sm font-bold text-ink hover:text-ink-you"
                              title="点击行内编辑金额"
                            >
                              <span>¥{amount.toFixed(2)}</span>
                              <Edit3 className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[160px] text-xs">
                          {trip ? (
                            <span className="block truncate font-bold text-ink-you">{trip.name}</span>
                          ) : (
                            <span className="font-medium text-orange-text">未关联</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span
                            className={`font-bold ${
                              inv.isDuplicate
                                ? 'text-red'
                                : inv.needsReview
                                ? 'text-orange-text'
                                : 'text-green'
                            }`}
                          >
                            {inv.isDuplicate ? '重复' : inv.needsReview ? '待核对' : '已确认'} ·{' '}
                            <span className="ll-num font-mono">{inv.confidence}%</span>
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onPreviewInvoice(inv)}
                              className="rounded p-1.5 text-ink-soft hover:bg-hi/30 hover:text-ink-you"
                              title="查看原图与编辑全部字段"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteInvoices([inv.id])}
                              className="rounded p-1.5 text-ink-soft hover:bg-red/10 hover:text-red"
                              title="删除此票据"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Paper>

        {/* Right: Pinned Trips Quick-Bind Legal Pad */}
        <Paper
          stock="pad"
          rules="pad"
          fastener="pin"
          fastenerTone="tomato"
          tilt={false}
          className="p-4 pt-6 xl:sticky xl:top-20 xl:col-span-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-pencil-mark/60 pb-3">
            <div>
              <h3 className="font-script text-sm font-bold text-ink">已识别行程（快捷绑定）</h3>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                拖拽左侧票据到此，或勾选多张后批量绑定
              </p>
            </div>
            {trips.length > 0 && (
              <button
                type="button"
                onClick={onGoToTrips}
                className="whitespace-nowrap text-xs font-bold text-ink-you underline underline-offset-2"
              >
                去核对补贴
              </button>
            )}
          </div>

          {trips.length === 0 ? (
            <div className="py-10 text-center text-xs text-ink-muted">
              导入铁路电子客票后，将自动生成可拖拽绑定的行程卡片
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {trips.map((trip) => {
                const isOver = dragOverTripId === trip.id;
                return (
                  <Paper
                    key={trip.id}
                    stock={isOver ? 'sticky-yellow' : 'card'}
                    tilt={false}
                    shadow="slip"
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverTripId !== trip.id) setDragOverTripId(trip.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTripId === trip.id) setDragOverTripId(null);
                    }}
                    onDrop={(e) => handleDropOnTrip(e, trip.id)}
                    className={`p-3 transition-transform ${
                      isOver ? 'scale-[1.02] ring-2 ring-ink-you' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-ink">{trip.name}</div>
                        <div className="ll-num font-mono mt-0.5 text-[11px] text-ink-muted">
                          {trip.departDate} ~ {trip.returnDate}
                        </div>
                      </div>
                      <span className="ll-num font-mono shrink-0 text-xs font-bold text-ink">
                        ¥{trip.invoicePaidTotal.toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink-soft">
                      <span>
                        {trip.isRoundTrip ? '往返闭环' : '单程'} · 已绑 {trip.invoiceCount} 张
                      </span>
                      {selectedIds.length > 0 && (
                        <Button
                          type="button"
                          size="xs"
                          variant="default"
                          seed={`pin-bind-${trip.id}`}
                          onClick={() => {
                            onAssignInvoicesToTrip(selectedIds, trip.id);
                            setSelectedIds([]);
                          }}
                          className="h-6 px-2 text-[11px]"
                        >
                          <Link2 className="h-3 w-3" />
                          绑定({selectedIds.length})
                        </Button>
                      )}
                    </div>
                  </Paper>
                );
              })}

              {draggingInvoiceIds.length > 0 && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverTripId('__unlink__');
                  }}
                  onDragLeave={() => setDragOverTripId(null)}
                  onDrop={(e) => handleDropOnTrip(e, '')}
                  className={`rounded border-2 border-dashed p-3 text-center text-xs font-medium ${
                    dragOverTripId === '__unlink__'
                      ? 'border-red bg-sticky-pink/50 text-ink'
                      : 'border-pencil-mark text-ink-muted'
                  }`}
                >
                  拖放到此处解除行程绑定
                </div>
              )}
            </div>
          )}
        </Paper>
      </div>

      {/* Live Charts on Graph Paper */}
      <Paper stock="graph" tape="corner" tilt={false} className="p-5">
        <ChartsSection
          invoices={filteredInvoices}
          trips={trips}
          schemas={schemas}
          includeSubsidy={chartIncludeSubsidy}
          onToggleIncludeSubsidy={onToggleChartIncludeSubsidy}
          onNotify={onNotify}
          variant="looseleaf"
          chartRefs={chartRefs}
        />
      </Paper>
    </div>
  );
};

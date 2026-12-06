import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Edit2,
  List,
  MapPin,
  Plus,
  Search,
  Square,
  Train,
  X,
} from 'lucide-react';
import {
  DailyWorkItem,
  DailyWorkLog,
  InvoiceLedgerRecord,
  InvoiceRecord,
  LedgerRecord,
  ReimbursementClaim,
  SubsidyRuleConfig,
  TripRecord,
} from '../../types/domain';
import { computeSubsidySnapshot } from '../../services/subsidyEngine';
import {
  buildAllInvoicesIndex,
  buildClosedLoopColorMap,
  buildLedgerTripLegsMap,
  computeDimensionStats,
  getCalendarEntriesForDate,
  getDestinationDisplay,
  getEffectiveDestination,
  getVisitedDestinations,
  groupLedgerByMonth,
  StatsDimension,
  TRIP_COLOR_PALETTE,
} from '../../services/ledgerHelpers';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Highlight } from '@/src/components/ui/highlight';
import { StickyNote, StickyNoteContent } from '@/src/components/ui/sticky-note';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';

interface LooseleafLedgerViewProps {
  ledger: LedgerRecord[];
  trips: TripRecord[];
  invoices: InvoiceRecord[];
  claims: ReimbursementClaim[];
  invoiceLedger: InvoiceLedgerRecord[];
  dailyWorkLogs: DailyWorkLog[];
  subsidyConfig: SubsidyRuleConfig;
  onSaveRecord: (record: LedgerRecord) => void;
  onSaveDailyWorkLog: (log: DailyWorkLog) => void;
  onSyncAllTripsToLedger: () => void;
}

type ViewMode = 'list' | 'timeline' | 'calendar';

export const LooseleafLedgerView: React.FC<LooseleafLedgerViewProps> = ({
  ledger,
  trips,
  invoices,
  claims,
  invoiceLedger,
  dailyWorkLogs,
  subsidyConfig,
  onSaveRecord,
  onSaveDailyWorkLog,
  onSyncAllTripsToLedger,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [statsDimension, setStatsDimension] = useState<StatsDimension>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLedgerId, setSelectedLedgerId] = useState<string | null>(null);

  const [notesModalRecord, setNotesModalRecord] = useState<LedgerRecord | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [newModalRecord, setNewModalRecord] = useState<Partial<LedgerRecord> | null>(null);

  const [calMonth, setCalMonth] = useState(() => {
    const firstDate = ledger[0]?.departDate || trips[0]?.departDate || new Date().toISOString().slice(0, 10);
    return firstDate.slice(0, 7);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(() => {
    return ledger[0]?.departDate || trips[0]?.departDate || new Date().toISOString().slice(0, 10);
  });

  const [dayNoteDraft, setDayNoteDraft] = useState('');
  const [newWorkItemText, setNewWorkItemText] = useState('');

  const dimensionStats = useMemo(
    () => computeDimensionStats(ledger, statsDimension),
    [ledger, statsDimension]
  );

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...ledger]
      .filter((r) => {
        if (!q) return true;
        const dest = getDestinationDisplay(r);
        const hay = `${r.title} ${r.origin} ${dest} ${r.waypoints.join(' ')} ${r.trainChainText} ${r.notes}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => b.departDate.localeCompare(a.departDate));
  }, [ledger, searchQuery]);

  const selectedRecord = useMemo(
    () => ledger.find((r) => r.id === selectedLedgerId) || null,
    [ledger, selectedLedgerId]
  );

  const sameDestinationSummary = useMemo(() => {
    if (!selectedRecord) return null;
    const targetDest = getEffectiveDestination(selectedRecord);
    const matching = [...ledger]
      .filter((r) => {
        if (!targetDest || targetDest === '未填写') return r.id === selectedRecord.id;
        const visited = getVisitedDestinations(r);
        return visited.includes(targetDest) || getEffectiveDestination(r) === targetDest;
      })
      .sort((a, b) => b.departDate.localeCompare(a.departDate));

    const totalDays = matching.reduce((s, r) => s + r.travelDays, 0);
    return {
      destination: targetDest,
      totalCount: matching.length,
      totalDays,
      recentFive: matching.slice(0, 5),
    };
  }, [ledger, selectedRecord]);

  const timelineMonthGroups = useMemo(
    () => groupLedgerByMonth(filteredLedger),
    [filteredLedger]
  );

  const legsByLedgerId = useMemo(
    () => buildLedgerTripLegsMap(ledger, trips, claims, invoices, invoiceLedger),
    [ledger, trips, claims, invoices, invoiceLedger]
  );

  const closedLoopColorMap = useMemo(
    () => buildClosedLoopColorMap(ledger),
    [ledger]
  );

  const allInvoicesByDate = useMemo(
    () => buildAllInvoicesIndex(invoices, claims, invoiceLedger),
    [invoices, claims, invoiceLedger]
  );

  const dailyWorkLogMap = useMemo(
    () => new Map(dailyWorkLogs.map((l) => [l.date, l])),
    [dailyWorkLogs]
  );

  const selectedDayLog = selectedDay ? dailyWorkLogMap.get(selectedDay) : undefined;

  useEffect(() => {
    setDayNoteDraft(selectedDayLog?.notes || '');
    setNewWorkItemText('');
  }, [selectedDay, selectedDayLog?.notes]);

  const calendarDays = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: { dateStr: string | null; dayNum: number | null }[] = [];

    for (let i = 0; i < startOffset; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  const monthLegendTrips = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const monthStart = `${y}-${String(m).padStart(2, '0')}-01`;
    const monthEnd = `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    return ledger
      .filter((r) => r.departDate <= monthEnd && (r.returnDate || r.departDate) >= monthStart)
      .sort((a, b) => a.departDate.localeCompare(b.departDate))
      .map((r) => ({
        record: r,
        colorIndex: closedLoopColorMap.get(r.tripId || r.id) ?? closedLoopColorMap.get(r.id) ?? 0,
      }));
  }, [calMonth, ledger, closedLoopColorMap]);

  const shiftMonth = (delta: number) => {
    const [y, m] = calMonth.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setCalMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const selectedDayEntries = useMemo(() => {
    if (!selectedDay) return [];
    return getCalendarEntriesForDate(selectedDay, ledger, legsByLedgerId, closedLoopColorMap);
  }, [selectedDay, ledger, legsByLedgerId, closedLoopColorMap]);

  const selectedDayInvoices = useMemo(() => {
    if (!selectedDay) return [];
    return allInvoicesByDate.get(selectedDay) || [];
  }, [selectedDay, allInvoicesByDate]);

  const openNotesModal = (r: LedgerRecord) => {
    setNotesModalRecord(r);
    setNotesDraft(r.notes || '');
  };

  const handleSaveNotesOnly = () => {
    if (!notesModalRecord) return;
    onSaveRecord({
      ...notesModalRecord,
      notes: notesDraft.trim(),
      updatedAt: new Date().toISOString(),
    });
    setNotesModalRecord(null);
  };

  const openNewModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setNewModalRecord({
      title: '',
      departDate: today,
      returnDate: today,
      origin: '',
      waypoints: [],
      destination: '',
      isRoundTrip: true,
      trainChainText: '',
      notes: '',
    });
  };

  const handleSaveNewModal = () => {
    if (!newModalRecord) return;
    const departDate = newModalRecord.departDate || new Date().toISOString().slice(0, 10);
    const returnDate = newModalRecord.returnDate || departDate;
    const origin = (newModalRecord.origin || '').trim();
    const destination = (newModalRecord.destination || '').trim();
    const isRoundTrip = Boolean(newModalRecord.isRoundTrip);
    const snap = computeSubsidySnapshot({
      config: subsidyConfig,
      departDate,
      returnDate,
    });
    const now = new Date().toISOString();
    const record: LedgerRecord = {
      id: `ledger_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title:
        newModalRecord.title?.trim() ||
        (origin && destination
          ? isRoundTrip
            ? `${origin} ⇄ ${destination}`
            : `${origin} → ${destination}`
          : `${departDate} 差旅行程`),
      departDate,
      returnDate,
      origin,
      waypoints: destination ? [destination] : [],
      destination: isRoundTrip ? origin || destination : destination,
      isRoundTrip,
      trainChainText: newModalRecord.trainChainText || '',
      travelDays: snap.eligibleDays,
      dayCalcMode: subsidyConfig.dayCalcMode,
      trainFee: 0,
      localTransportFee: 0,
      hotelFee: 0,
      otherFee: 0,
      invoicePaidTotal: 0,
      subsidyTotal: snap.finalTotal,
      grandTotal: snap.finalTotal,
      invoiceCount: 0,
      status: '待报销',
      subsidySnapshot: snap,
      notes: newModalRecord.notes || '',
      createdAt: now,
      updatedAt: now,
    };
    onSaveRecord(record);
    setNewModalRecord(null);
  };

  const handleSaveDayNotes = (nextNotes: string) => {
    if (!selectedDay) return;
    onSaveDailyWorkLog({
      date: selectedDay,
      notes: nextNotes,
      workItems: selectedDayLog?.workItems || [],
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddWorkItem = () => {
    if (!selectedDay) return;
    const trimmed = newWorkItemText.trim();
    if (!trimmed) return;
    const item: DailyWorkItem = {
      id: `work_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      done: true,
      createdAt: new Date().toISOString(),
    };
    onSaveDailyWorkLog({
      date: selectedDay,
      notes: dayNoteDraft,
      workItems: [...(selectedDayLog?.workItems || []), item],
      updatedAt: new Date().toISOString(),
    });
    setNewWorkItemText('');
  };

  const handleToggleWorkItem = (itemId: string) => {
    if (!selectedDay || !selectedDayLog) return;
    onSaveDailyWorkLog({
      ...selectedDayLog,
      notes: dayNoteDraft,
      workItems: selectedDayLog.workItems.map((it) =>
        it.id === itemId ? { ...it, done: !it.done } : it
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRemoveWorkItem = (itemId: string) => {
    if (!selectedDay || !selectedDayLog) return;
    onSaveDailyWorkLog({
      ...selectedDayLog,
      notes: dayNoteDraft,
      workItems: selectedDayLog.workItems.filter((it) => it.id !== itemId),
      updatedAt: new Date().toISOString(),
    });
  };

  const dimOptions: { id: StatsDimension; label: string }[] = [
    { id: 'all', label: '累计统计' },
    { id: 'month', label: '当月统计' },
    { id: 'week', label: '当周统计' },
  ];

  return (
    <div className="space-y-6">
      {/* Work-Itinerary-First KPI Sheet */}
      <Paper stock="slip" tilt={false} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-pencil-mark/60 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {dimOptions.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="xs"
                variant={statsDimension === opt.id ? 'default' : 'outline'}
                seed={`ll-dim-${opt.id}`}
                onClick={() => setStatsDimension(opt.id)}
              >
                {opt.label}
              </Button>
            ))}
            <span className="ll-num font-mono text-xs text-ink-muted">
              周期：{dimensionStats.rangeLabel}
            </span>
          </div>

          <div className="ll-num font-mono text-xs text-ink-muted">
            费用参考：总计 ¥{dimensionStats.grandTotal.toFixed(2)}（票据 ¥
            {dimensionStats.invoicePaidTotal.toFixed(2)} · 补贴 ¥
            {dimensionStats.subsidyTotal.toFixed(2)}）
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
          <Paper stock="card" tilt={false} className="p-4 md:col-span-3">
            <div className="text-xs font-bold text-ink-soft">
              {statsDimension === 'all' ? '累计出差次数' : statsDimension === 'month' ? '当月出差次数' : '当周出差次数'}
            </div>
            <div className="ll-num font-mono mt-1.5 text-3xl font-bold text-ink">
              {dimensionStats.tripCount} <span className="text-xs font-normal text-ink-muted">次</span>
            </div>
          </Paper>

          <StickyNote color="blue" tilt={false} seed="ll-ledger-days" className="min-h-0 w-full p-4 pt-5 md:col-span-3">
            <StickyNoteContent>
              <div className="font-hand text-xs font-bold text-ink-soft">
                {statsDimension === 'all' ? '累计出差天数' : statsDimension === 'month' ? '当月出差天数' : '当周出差天数'}
              </div>
              <div className="ll-num font-mono mt-1 text-3xl font-bold text-ink-you">
                {dimensionStats.totalDays} <span className="text-xs font-normal text-ink-muted">天</span>
              </div>
            </StickyNoteContent>
          </StickyNote>

          <Paper stock="card" tilt={false} className="p-4 md:col-span-6">
            <div className="flex items-center justify-between text-xs font-bold text-ink-soft">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-ink-you" />
                出差目的地
              </span>
              <span className="ll-num font-mono text-ink-muted">
                共 {dimensionStats.destinations.length} 个城市
              </span>
            </div>
            {dimensionStats.destinations.length === 0 ? (
              <div className="mt-2.5 text-xs text-ink-muted">当前统计周期暂无出差目的地</div>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {dimensionStats.destinations.map((d) => (
                  <button
                    key={d.city}
                    type="button"
                    onClick={() => {
                      setSearchQuery((prev) => (prev === d.city ? '' : d.city));
                      if (viewMode === 'calendar') setViewMode('list');
                    }}
                    className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                      searchQuery === d.city
                        ? 'border-ink-you bg-sticky-yellow/75 font-bold text-ink'
                        : 'border-pencil-mark/60 bg-slip text-ink hover:border-ink-you'
                    }`}
                  >
                    <span className="font-bold">{d.city}</span>
                    <span className="ll-num font-mono text-[11px] text-ink-muted">
                      {d.count}次 · {d.days}天
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Paper>
        </div>
      </Paper>

      {/* Main Ledger Sheet */}
      <Paper stock="paper" rules="ledger" tilt={false} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-pencil-mark/60 pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant={viewMode === 'list' ? 'default' : 'outline'}
              seed="ledger-v-list"
              onClick={() => setViewMode('list')}
            >
              <List className="h-3.5 w-3.5" />
              列表视图
            </Button>
            <Button
              type="button"
              size="xs"
              variant={viewMode === 'timeline' ? 'default' : 'outline'}
              seed="ledger-v-tl"
              onClick={() => setViewMode('timeline')}
            >
              <Train className="h-3.5 w-3.5" />
              时间轴视图
            </Button>
            <Button
              type="button"
              size="xs"
              variant={viewMode === 'calendar' ? 'default' : 'outline'}
              seed="ledger-v-cal"
              onClick={() => setViewMode('calendar')}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              日历视图
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {viewMode !== 'calendar' && (
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-pencil-text" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索行程、目的地、备注..."
                  seed="ledger-search"
                  className="h-8 pl-7 pr-7 text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                    title="清除搜索"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {trips.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                seed="ledger-sync"
                onClick={onSyncAllTripsToLedger}
                className="h-8 px-3 text-xs"
              >
                同步已编组行程 ({trips.length})
              </Button>
            )}

            <Button
              type="button"
              variant="default"
              size="xs"
              seed="ledger-add"
              onClick={openNewModal}
              className="h-8 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              新增行程记录
            </Button>
          </div>
        </div>

        {/* LIST VIEW */}
        {viewMode === 'list' && (
          <div className="mt-4">
            {filteredLedger.length === 0 ? (
              <div className="py-12 text-center text-xs text-ink-muted">
                暂无差旅台账记录，可点击“同步已编组行程”或“新增行程记录”
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className={sameDestinationSummary ? 'overflow-x-auto lg:col-span-7 xl:col-span-8' : 'overflow-x-auto lg:col-span-12'}>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>工作行程与车次链</TableHead>
                        <TableHead>目的地</TableHead>
                        <TableHead>起止日期</TableHead>
                        <TableHead className="text-right">天数</TableHead>
                        <TableHead>备注</TableHead>
                        <TableHead className="text-right">费用参考</TableHead>
                        <TableHead className="text-right">操作</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLedger.map((r) => {
                        const isSelected = selectedLedgerId === r.id;
                        return (
                          <TableRow
                            key={r.id}
                            onClick={() => setSelectedLedgerId(isSelected ? null : r.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-sticky-yellow/45' : 'hover:bg-paper-shade/40'
                            }`}
                          >
                            <TableCell>
                              <div className="text-xs font-bold text-ink">{r.title}</div>
                              <div className="mt-0.5 text-[11px] text-ink-muted">
                                {r.isRoundTrip ? '往返闭环' : '单程'}
                                {r.trainChainText ? ` · ${r.trainChainText}` : ''}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs font-bold text-ink-you">
                              {getDestinationDisplay(r)}
                            </TableCell>
                            <TableCell className="ll-num font-mono whitespace-nowrap text-xs text-ink-soft">
                              {r.departDate} ~ {r.returnDate}
                            </TableCell>
                            <TableCell className="ll-num font-mono whitespace-nowrap text-right text-xs font-bold text-ink">
                              {r.travelDays} 天
                            </TableCell>
                            <TableCell className="max-w-[180px] truncate text-xs text-ink-soft">
                              {r.notes || <span className="text-ink-muted">-</span>}
                            </TableCell>
                            <TableCell className="ll-num font-mono whitespace-nowrap text-right text-[11px] text-ink-muted">
                              ¥{r.grandTotal.toFixed(2)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openNotesModal(r);
                                }}
                                title="仅编辑备注"
                              >
                                <Edit2 className="h-3 w-3" />
                                编辑备注
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Right-side Same-Destination History Panel */}
                {sameDestinationSummary && selectedRecord && (
                  <Paper stock="pad" rules="pad" tilt={false} className="p-4 pl-6 lg:col-span-5 xl:col-span-4">
                    <div className="flex items-start justify-between gap-2 border-b border-dashed border-pencil-mark/60 pb-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-ink-you">
                          <MapPin className="h-3.5 w-3.5" />
                          同目的地历史行程追溯
                        </div>
                        <h4 className="mt-1 font-script text-base font-bold text-ink">
                          目的地：
                          <Highlight tone="yellow" cover="under" seed="ll-dest-hi">
                            {sameDestinationSummary.destination}
                          </Highlight>
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedLedgerId(null)}
                        className="rounded p-1 text-ink-muted hover:text-ink"
                        title="收起面板"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <div className="rounded border border-pencil-mark/50 bg-slip p-2.5">
                        <div className="text-[11px] text-ink-soft">该目的地累积行程</div>
                        <div className="ll-num font-mono mt-0.5 text-xl font-bold text-ink-you">
                          {sameDestinationSummary.totalCount}{' '}
                          <span className="text-xs font-normal text-ink-muted">次</span>
                        </div>
                      </div>
                      <div className="rounded border border-pencil-mark/50 bg-slip p-2.5">
                        <div className="text-[11px] text-ink-soft">累计出差天数</div>
                        <div className="ll-num font-mono mt-0.5 text-xl font-bold text-ink">
                          {sameDestinationSummary.totalDays}{' '}
                          <span className="text-xs font-normal text-ink-muted">天</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink">
                        <span>最近五次同目的地行程</span>
                        {sameDestinationSummary.totalCount > 5 && (
                          <span className="text-[11px] font-normal text-ink-muted">
                            最近 5 / {sameDestinationSummary.totalCount} 次
                          </span>
                        )}
                      </div>
                      <div className="space-y-2.5">
                        {sameDestinationSummary.recentFive.map((item, idx) => {
                          const isCurrent = item.id === selectedRecord.id;
                          return (
                            <div
                              key={item.id}
                              onClick={() => setSelectedLedgerId(item.id)}
                              className={`cursor-pointer rounded border p-2.5 text-xs transition-colors ${
                                isCurrent
                                  ? 'border-ink-you bg-sticky-yellow/55'
                                  : 'border-pencil-mark/50 bg-slip hover:border-ink-you/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-ink">
                                  {idx + 1}. {item.title}
                                </span>
                                {isCurrent && (
                                  <span className="shrink-0 text-[11px] font-bold text-ink-you">
                                    当前选中
                                  </span>
                                )}
                              </div>
                              <div className="ll-num font-mono mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-soft">
                                <span>{item.departDate} ~ {item.returnDate}</span>
                                <span aria-hidden="true">·</span>
                                <span>{item.travelDays} 天</span>
                                <span aria-hidden="true">·</span>
                                <span>参考 ¥{item.grandTotal.toFixed(2)}</span>
                              </div>
                              {item.trainChainText && (
                                <div className="mt-1 text-[11px] text-ink-soft">
                                  车次：{item.trainChainText}
                                </div>
                              )}
                              {item.notes && (
                                <div className="mt-1 rounded border border-dashed border-pencil-mark/40 bg-paper-shade/40 px-2 py-1 text-[11px] text-ink">
                                  备注：{item.notes}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </Paper>
                )}
              </div>
            )}
          </div>
        )}

        {/* TIMELINE VIEW WITH MONTHLY GROUPING */}
        {viewMode === 'timeline' && (
          <div className="mt-6 space-y-6">
            {timelineMonthGroups.length === 0 ? (
              <div className="py-12 text-center text-xs text-ink-muted">暂无时间轴行程记录</div>
            ) : (
              timelineMonthGroups.map((group) => (
                <section key={group.monthKey} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-dashed border-pencil-mark bg-slip px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-script text-base font-bold text-ink">
                        {group.monthLabel}
                      </span>
                      <span className="text-ink-muted">/</span>
                      <span className="font-medium text-ink-soft">
                        {group.items.map((it) => `行程${it.indexInMonth}`).join('、')}
                      </span>
                    </div>
                    <div className="ll-num font-mono text-xs text-ink-muted">
                      共 {group.items.length} 次行程 · 合计 {group.totalDays} 天
                    </div>
                  </div>

                  <div className="space-y-3 pl-4 border-l-2 border-dashed border-pencil-mark/70">
                    {group.items.map(({ record: r, indexInMonth }) => (
                      <Paper
                        key={r.id}
                        stock="card"
                        tape="corner"
                        tilt={false}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                            <span className="font-bold text-ink-you">行程{indexInMonth}</span>
                            <span aria-hidden="true">·</span>
                            <span className="ll-num font-mono font-bold text-ink">
                              {r.departDate} ~ {r.returnDate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>目的地：{getDestinationDisplay(r)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{r.travelDays} 天</span>
                            <span aria-hidden="true">·</span>
                            <span>{r.isRoundTrip ? '往返闭环' : '单程'}</span>
                          </div>
                          <h4 className="mt-1 font-script text-base font-bold text-ink">{r.title}</h4>
                          {r.trainChainText && (
                            <p className="mt-1 text-xs text-ink-soft">车次链：{r.trainChainText}</p>
                          )}
                          {r.notes && (
                            <p className="mt-1 text-xs text-ink">工作备注：{r.notes}</p>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => openNotesModal(r)}
                          >
                            <Edit2 className="h-3 w-3" />
                            编辑备注
                          </Button>
                          <div className="ll-num font-mono text-[11px] text-ink-muted">
                            费用参考 ¥{r.grandTotal.toFixed(2)}（票据 ¥{r.invoicePaidTotal.toFixed(2)} + 补贴 ¥{r.subsidyTotal.toFixed(2)}）
                          </div>
                        </div>
                      </Paper>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {/* CALENDAR VIEW */}
        {viewMode === 'calendar' && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="ll-num font-mono text-sm font-bold text-ink">
                  {calMonth} 差旅工作日程日历
                </h4>
                <div className="flex items-center gap-1">
                  <Button type="button" variant="outline" size="icon-xs" onClick={() => shiftMonth(-1)}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="outline" size="icon-xs" onClick={() => shiftMonth(1)}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {monthLegendTrips.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-dashed border-pencil-mark/60 bg-slip px-3 py-2 text-xs">
                  <span className="text-[11px] font-bold text-ink-soft">本月闭环行程底色：</span>
                  {monthLegendTrips.map(({ record, colorIndex }) => {
                    const palette = TRIP_COLOR_PALETTE[colorIndex];
                    return (
                      <span
                        key={record.id}
                        className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-bold ${palette.looseleafTag}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${palette.looseleafDot}`} />
                        <span>{record.title}</span>
                        <span className="ll-num font-mono opacity-75">
                          ({record.departDate.slice(5)}~{record.returnDate.slice(5)})
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-ink-muted">
                {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
                  <div key={w} className="py-1.5">
                    周{w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) => {
                  if (!cell.dateStr) {
                    return <div key={`empty-${idx}`} className="h-24 rounded bg-paper-shade/40" />;
                  }
                  const dStr = cell.dateStr;
                  const dayEntries = getCalendarEntriesForDate(
                    dStr,
                    ledger,
                    legsByLedgerId,
                    closedLoopColorMap
                  );
                  const dayLog = dailyWorkLogMap.get(dStr);
                  const workCount = dayLog?.workItems.length || 0;
                  const hasNote = Boolean(dayLog?.notes?.trim());
                  const isSelected = selectedDay === dStr;

                  const primaryColor =
                    dayEntries.length > 0 ? TRIP_COLOR_PALETTE[dayEntries[0].colorIndex] : null;

                  return (
                    <button
                      key={dStr}
                      type="button"
                      onClick={() => setSelectedDay(dStr)}
                      className={`flex h-24 flex-col items-start justify-between rounded border p-1.5 text-left transition-all ${
                        primaryColor
                          ? primaryColor.looseleafCell
                          : 'border-pencil-mark/40 bg-slip/80 hover:bg-paper-shade/60'
                      } ${isSelected ? 'ring-2 ring-ink ring-offset-1' : ''}`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="ll-num font-mono text-xs font-bold text-ink">
                          {cell.dayNum}
                        </span>
                        {(workCount > 0 || hasNote) && (
                          <span className="ll-num font-mono text-[10px] font-bold text-green">
                            {workCount > 0 ? `✓${workCount}` : '记'}
                          </span>
                        )}
                      </div>
                      <div className="w-full space-y-0.5 overflow-hidden">
                        {dayEntries.slice(0, 2).map((entry) => {
                          const p = TRIP_COLOR_PALETTE[entry.colorIndex];
                          return (
                            <div
                              key={entry.record.id}
                              title={`${entry.record.title}：${entry.cellLabels.join(' / ')}`}
                              className={`truncate rounded px-1 py-0.5 text-[10px] font-bold ${p.looseleafTag}`}
                            >
                              {entry.cellLabels.join(' / ')}
                            </div>
                          );
                        })}
                        {dayEntries.length > 2 && (
                          <div className="truncate text-[10px] text-ink-muted">
                            +{dayEntries.length - 2} 段行程
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Day Inspector */}
            <Paper stock="pad" rules="pad" tilt={false} className="p-4 pl-6 lg:col-span-4">
              <h4 className="font-script text-sm font-bold text-ink">
                {selectedDay ? `${selectedDay} 当日明细` : '点击左侧日历日期查看详情'}
              </h4>
              {selectedDay && (
                <div className="mt-4 space-y-4 text-xs">
                  <div>
                    <div className="mb-1.5 font-bold text-ink-soft">
                      当日实际行程 ({selectedDayEntries.length})
                    </div>
                    {selectedDayEntries.length === 0 ? (
                      <p className="text-ink-muted">当日无差旅行程记录</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedDayEntries.map((entry) => {
                          const p = TRIP_COLOR_PALETTE[entry.colorIndex];
                          return (
                            <div key={entry.record.id} className="rounded border border-pencil-mark/50 bg-slip p-2.5">
                              <div className="flex items-center gap-1.5 font-bold text-ink">
                                <span className={`h-2 w-2 shrink-0 rounded-full ${p.looseleafDot}`} />
                                <span>{entry.record.title}</span>
                              </div>
                              {entry.legsToday.length > 0 ? (
                                <div className="mt-1.5 space-y-1">
                                  {entry.legsToday.map((leg) => (
                                    <div
                                      key={leg.invoiceId}
                                      className="flex items-center justify-between rounded border border-dashed border-pencil-mark/40 bg-paper px-2 py-1 text-[11px]"
                                    >
                                      <span className="font-bold text-ink">
                                        {leg.departStation || leg.departCity} → {leg.arriveStation || leg.arriveCity}
                                      </span>
                                      <span className="ll-num font-mono text-ink-soft">
                                        {leg.trainNo} {leg.departTime}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="mt-1 text-[11px] text-ink-soft">
                                  当日行程：{entry.cellLabels.join(' / ')}
                                </div>
                              )}
                              <div className="ll-num font-mono mt-1.5 text-[11px] text-ink-muted">
                                费用参考 ¥{entry.record.grandTotal.toFixed(2)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick Add Daily Completed Work Items */}
                  <div className="border-t border-dashed border-pencil-mark/60 pt-3">
                    <div className="mb-1.5 font-bold text-ink-soft">
                      当日完成的工作事项 ({selectedDayLog?.workItems.length || 0})
                    </div>
                    <div className="flex gap-1.5">
                      <Input
                        type="text"
                        value={newWorkItemText}
                        onChange={(e) => setNewWorkItemText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddWorkItem();
                          }
                        }}
                        placeholder="输入工作事项，按 Enter 添加"
                        className="h-8 flex-1 text-xs"
                      />
                      <Button type="button" size="xs" variant="default" onClick={handleAddWorkItem} className="h-8">
                        添加
                      </Button>
                    </div>

                    {(selectedDayLog?.workItems.length || 0) > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {selectedDayLog!.workItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-2 rounded border border-pencil-mark/50 bg-slip px-2.5 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleWorkItem(item.id)}
                              className="flex flex-1 items-start gap-2 text-left"
                            >
                              {item.done ? (
                                <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green" />
                              ) : (
                                <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                              )}
                              <span className={item.done ? 'text-ink' : 'text-ink-muted line-through'}>
                                {item.text}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveWorkItem(item.id)}
                              className="shrink-0 rounded p-0.5 text-ink-muted hover:text-red"
                              title="移除事项"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Daily Notes */}
                  <div className="border-t border-dashed border-pencil-mark/60 pt-3">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-bold text-ink-soft">当日备注信息</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => handleSaveDayNotes(dayNoteDraft)}
                      >
                        <Check className="h-3 w-3" />
                        保存备注
                      </Button>
                    </div>
                    <textarea
                      rows={3}
                      value={dayNoteDraft}
                      onChange={(e) => setDayNoteDraft(e.target.value)}
                      onBlur={() => {
                        if (dayNoteDraft !== (selectedDayLog?.notes || '')) {
                          handleSaveDayNotes(dayNoteDraft);
                        }
                      }}
                      placeholder="记录当日拜访情况、会议纪要或行程备忘..."
                      className="w-full rounded border border-pencil-mark bg-slip p-2.5 text-xs leading-relaxed text-ink"
                    />
                  </div>

                  {/* Auxiliary Day Invoices */}
                  <div className="border-t border-dashed border-pencil-mark/60 pt-3">
                    <div className="mb-1.5 font-bold text-ink-soft">
                      当日票据参考 ({selectedDayInvoices.length})
                    </div>
                    {selectedDayInvoices.length === 0 ? (
                      <p className="text-ink-muted">当日无关联票据</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedDayInvoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between rounded border border-pencil-mark/50 bg-slip px-3 py-1.5 text-[11px]"
                          >
                            <span className="truncate pr-2 text-ink-soft">
                              [{inv.categoryLabel}] {inv.title}
                            </span>
                            <span className="ll-num font-mono text-ink-muted">
                              ¥{inv.amount.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Paper>
          </div>
        )}
      </Paper>

      {/* Notes-Only Edit Modal */}
      {notesModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog">
          <Paper stock="card" tape="both" tilt={false} className="w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-script text-lg font-bold text-ink">编辑行程备注</h3>
              <button
                type="button"
                onClick={() => setNotesModalRecord(null)}
                className="rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded border border-pencil-mark/50 bg-slip p-3 text-xs">
              <div className="font-bold text-ink">{notesModalRecord.title}</div>
              <div className="ll-num font-mono mt-1 text-ink-soft">
                {notesModalRecord.departDate} ~ {notesModalRecord.returnDate} · 目的地：
                {getDestinationDisplay(notesModalRecord)}
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-bold text-ink">工作备注</label>
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="填写本次出差的工作内容、对接客户或备注说明..."
                className="w-full rounded border border-pencil-mark bg-slip p-3 text-sm text-ink"
              />
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setNotesModalRecord(null)}>
                取消
              </Button>
              <Button type="button" variant="default" size="sm" onClick={handleSaveNotesOnly}>
                保存备注
              </Button>
            </div>
          </Paper>
        </div>
      )}

      {/* Manual Add Trip Modal */}
      {newModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog">
          <Paper stock="card" tape="both" tilt={false} className="w-full max-w-lg p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-script text-lg font-bold text-ink">新增差旅行程记录</h3>
              <button
                type="button"
                onClick={() => setNewModalRecord(null)}
                className="rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-ink">行程名称</label>
                <Input
                  type="text"
                  value={newModalRecord.title || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, title: e.target.value })}
                  placeholder="例如：武汉 ⇄ 深圳 客户调研"
                  className="text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-ink">出发日期</label>
                <Input
                  type="date"
                  value={newModalRecord.departDate || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, departDate: e.target.value })}
                  className="ll-num font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-ink">返程日期</label>
                <Input
                  type="date"
                  value={newModalRecord.returnDate || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, returnDate: e.target.value })}
                  className="ll-num font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-ink">出发地</label>
                <Input
                  type="text"
                  value={newModalRecord.origin || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, origin: e.target.value })}
                  placeholder="如：武汉"
                  className="text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-ink">目的地</label>
                <Input
                  type="text"
                  value={newModalRecord.destination || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, destination: e.target.value })}
                  placeholder="如：长沙"
                  className="text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-ink">
                  车次行程链（可选，格式如 G1001 武汉→长沙 / G1002 长沙→武汉）
                </label>
                <Input
                  type="text"
                  value={newModalRecord.trainChainText || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, trainChainText: e.target.value })}
                  className="text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-ink">工作备注</label>
                <Input
                  type="text"
                  value={newModalRecord.notes || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, notes: e.target.value })}
                  className="text-sm"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setNewModalRecord(null)}>
                取消
              </Button>
              <Button type="button" variant="default" size="sm" onClick={handleSaveNewModal}>
                保存行程
              </Button>
            </div>
          </Paper>
        </div>
      )}
    </div>
  );
};

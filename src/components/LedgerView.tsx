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
} from '../types/domain';
import { computeSubsidySnapshot } from '../services/subsidyEngine';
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
} from '../services/ledgerHelpers';

interface LedgerViewProps {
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

export const LedgerView: React.FC<LedgerViewProps> = ({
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

  // Notes-only edit modal (strictly edits only `notes` field)
  const [notesModalRecord, setNotesModalRecord] = useState<LedgerRecord | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  // Add-new manual trip modal
  const [newModalRecord, setNewModalRecord] = useState<Partial<LedgerRecord> | null>(null);

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const firstDate = ledger[0]?.departDate || trips[0]?.departDate || new Date().toISOString().slice(0, 10);
    return firstDate.slice(0, 7);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(() => {
    return ledger[0]?.departDate || trips[0]?.departDate || new Date().toISOString().slice(0, 10);
  });

  // Day Inspector drafts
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
    <div className="space-y-5">
      {/* Work-Itinerary-First Stats & Quick Dimension Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {dimOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatsDimension(opt.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    statsDimension === opt.id
                      ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-700 dark:text-blue-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
              统计周期：{dimensionStats.rangeLabel}
            </span>
          </div>

          <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
            费用参考：合计 ¥{dimensionStats.grandTotal.toFixed(2)}（票据 ¥
            {dimensionStats.invoicePaidTotal.toFixed(2)} · 补贴 ¥
            {dimensionStats.subsidyTotal.toFixed(2)}）
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 md:col-span-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {statsDimension === 'all' ? '累计出差次数' : statsDimension === 'month' ? '当月出差次数' : '当周出差次数'}
            </div>
            <div className="font-mono-num mt-1.5 text-3xl font-bold text-slate-900 dark:text-slate-100">
              {dimensionStats.tripCount} <span className="text-xs font-normal text-slate-500">次</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 md:col-span-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {statsDimension === 'all' ? '累计出差天数' : statsDimension === 'month' ? '当月出差天数' : '当周出差天数'}
            </div>
            <div className="font-mono-num mt-1.5 text-3xl font-bold text-blue-600 dark:text-blue-400">
              {dimensionStats.totalDays} <span className="text-xs font-normal text-slate-500">天</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 md:col-span-6 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                出差目的地分布
              </span>
              <span className="font-mono-num">
                共 {dimensionStats.destinations.length} 个目的地
              </span>
            </div>
            {dimensionStats.destinations.length === 0 ? (
              <div className="mt-2.5 text-xs text-slate-400">当前周期暂无出差目的地记录</div>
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
                    className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                      searchQuery === d.city
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <span className="font-semibold">{d.city}</span>
                    <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                      {d.count}次 · {d.days}天
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              列表视图
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <Train className="h-3.5 w-3.5" />
              时间轴视图
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              日历视图
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {viewMode !== 'calendar' && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索行程、目的地、备注..."
                  className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title="清除搜索"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {trips.length > 0 && (
              <button
                type="button"
                onClick={onSyncAllTripsToLedger}
                className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                同步已编组行程 ({trips.length})
              </button>
            )}

            <button
              type="button"
              onClick={openNewModal}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              新增行程记录
            </button>
          </div>
        </div>

        {/* VIEW 1: LIST (No status column, no delete/copy, notes-only edit + right-side same-destination history panel) */}
        {viewMode === 'list' && (
          <div className="mt-4">
            {filteredLedger.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                暂无差旅台账记录，可点击“同步已编组行程”或“新增行程记录”
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className={sameDestinationSummary ? 'overflow-x-auto lg:col-span-7 xl:col-span-8' : 'overflow-x-auto lg:col-span-12'}>
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                        <th className="whitespace-nowrap px-3 py-2.5">工作行程与车次链</th>
                        <th className="whitespace-nowrap px-3 py-2.5">目的地</th>
                        <th className="whitespace-nowrap px-3 py-2.5">起止日期</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">天数</th>
                        <th className="whitespace-nowrap px-3 py-2.5">备注</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">费用参考</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredLedger.map((r) => {
                        const isSelected = selectedLedgerId === r.id;
                        return (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedLedgerId(isSelected ? null : r.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-50/80 dark:bg-blue-950/35'
                                : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                <span>{r.title}</span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {r.isRoundTrip ? '往返闭环' : '单程'}
                                {r.trainChainText ? ` · ${r.trainChainText}` : ''}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                              {getDestinationDisplay(r)}
                            </td>
                            <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs text-slate-700 dark:text-slate-300">
                              {r.departDate} ~ {r.returnDate}
                            </td>
                            <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {r.travelDays} 天
                            </td>
                            <td className="max-w-[180px] truncate px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                              {r.notes || <span className="text-slate-400">-</span>}
                            </td>
                            <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-[11px] text-slate-500 dark:text-slate-400">
                              ¥{r.grandTotal.toFixed(2)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openNotesModal(r);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500"
                                title="仅编辑备注"
                              >
                                <Edit2 className="h-3 w-3" />
                                编辑备注
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Right-side panel: Same-Destination Recent 5 Trips & Cumulative Count */}
                {sameDestinationSummary && selectedRecord && (
                  <div className="rounded-xl border border-blue-200 bg-slate-50/80 p-4 lg:col-span-5 xl:col-span-4 dark:border-blue-900/60 dark:bg-slate-950/60">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                          <MapPin className="h-3.5 w-3.5" />
                          同目的地历史行程追溯
                        </div>
                        <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                          目的地：{sameDestinationSummary.destination}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedLedgerId(null)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                        title="收起面板"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">该目的地累积行程</div>
                        <div className="font-mono-num mt-0.5 text-xl font-bold text-blue-600 dark:text-blue-400">
                          {sameDestinationSummary.totalCount} <span className="text-xs font-normal text-slate-500">次</span>
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">累计驻留/出差天数</div>
                        <div className="font-mono-num mt-0.5 text-xl font-bold text-slate-900 dark:text-slate-100">
                          {sameDestinationSummary.totalDays} <span className="text-xs font-normal text-slate-500">天</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <span>最近五次行程信息</span>
                        {sameDestinationSummary.totalCount > 5 && (
                          <span className="text-[11px] font-normal text-slate-400">
                            显示最近 5 / {sameDestinationSummary.totalCount} 次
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
                              className={`cursor-pointer rounded-lg border p-3 text-xs transition-colors ${
                                isCurrent
                                  ? 'border-blue-500 bg-white shadow-xs dark:border-blue-600 dark:bg-slate-900'
                                  : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {idx + 1}. {item.title}
                                </span>
                                {isCurrent && (
                                  <span className="shrink-0 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                    当前选中
                                  </span>
                                )}
                              </div>
                              <div className="font-mono-num mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                <span>{item.departDate} ~ {item.returnDate}</span>
                                <span aria-hidden="true">·</span>
                                <span>{item.travelDays} 天</span>
                                <span aria-hidden="true">·</span>
                                <span>参考 ¥{item.grandTotal.toFixed(2)}</span>
                              </div>
                              {item.trainChainText && (
                                <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                  车次：{item.trainChainText}
                                </div>
                              )}
                              {item.notes && (
                                <div className="mt-1 rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                                  备注：{item.notes}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: TIMELINE WITH MONTHLY GROUPING */}
        {viewMode === 'timeline' && (
          <div className="mt-6 space-y-6">
            {timelineMonthGroups.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">暂无时间轴行程记录</div>
            ) : (
              timelineMonthGroups.map((group) => (
                <section key={group.monthKey} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {group.monthLabel}
                      </span>
                      <span className="text-slate-400">/</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {group.items.map((it) => `行程${it.indexInMonth}`).join('、')}
                      </span>
                    </div>
                    <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      共 {group.items.length} 次行程 · 合计 {group.totalDays} 天
                    </div>
                  </div>

                  <div className="relative space-y-3 pl-5 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                    {group.items.map(({ record: r, indexInMonth }) => (
                      <div
                        key={r.id}
                        className="relative flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute -left-[18px] top-5 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600 dark:border-slate-900 dark:bg-blue-400"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-blue-700 dark:text-blue-300">
                              行程{indexInMonth}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                              {r.departDate} ~ {r.returnDate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>目的地：{getDestinationDisplay(r)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{r.travelDays} 天</span>
                            <span aria-hidden="true">·</span>
                            <span>{r.isRoundTrip ? '往返闭环' : '单程'}</span>
                          </div>
                          <h4 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                            {r.title}
                          </h4>
                          {r.trainChainText && (
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                              车次链：{r.trainChainText}
                            </p>
                          )}
                          {r.notes && (
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                              工作备注：{r.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
                          <button
                            type="button"
                            onClick={() => openNotesModal(r)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Edit2 className="h-3 w-3" />
                            编辑备注
                          </button>
                          <div className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500">
                            费用参考 ¥{r.grandTotal.toFixed(2)}（票据 ¥{r.invoicePaidTotal.toFixed(2)} + 补贴 ¥{r.subsidyTotal.toFixed(2)}）
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {/* VIEW 3: CALENDAR (Actual railway legs per day, distinct closed-loop trip colors, daily notes & quick work items) */}
        {viewMode === 'calendar' && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-mono-num text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {calMonth} 差旅工作日程日历
                </h4>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Closed-loop trip color legend for active month */}
              {monthLegendTrips.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    本月闭环/关联行程底色：
                  </span>
                  {monthLegendTrips.map(({ record, colorIndex }) => {
                    const palette = TRIP_COLOR_PALETTE[colorIndex];
                    return (
                      <span
                        key={record.id}
                        className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium ${palette.classicPill}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${palette.classicDot}`} />
                        <span>{record.title}</span>
                        <span className="font-mono-num opacity-75">
                          ({record.departDate.slice(5)}~{record.returnDate.slice(5)})
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
                  <div key={w} className="py-1.5">
                    周{w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) => {
                  if (!cell.dateStr) {
                    return <div key={`empty-${idx}`} className="h-24 rounded-lg bg-slate-50/40 dark:bg-slate-950/30" />;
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
                      className={`flex h-24 flex-col items-start justify-between rounded-lg border p-1.5 text-left transition-all ${
                        primaryColor
                          ? primaryColor.classicCell
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                      } ${isSelected ? 'ring-2 ring-blue-600 ring-offset-1 dark:ring-blue-400 dark:ring-offset-slate-900' : ''}`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {cell.dayNum}
                        </span>
                        {(workCount > 0 || hasNote) && (
                          <span className="font-mono-num text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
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
                              className={`truncate rounded px-1 py-0.5 text-[10px] font-semibold ${p.classicPill}`}
                            >
                              {entry.cellLabels.join(' / ')}
                            </div>
                          );
                        })}
                        {dayEntries.length > 2 && (
                          <div className="truncate text-[10px] text-slate-500">
                            +{dayEntries.length - 2} 段行程
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Day Inspector Side Panel */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-950/60">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {selectedDay ? `${selectedDay} 当日明细` : '点击左侧日历日期查看详情'}
              </h4>
              {selectedDay && (
                <div className="mt-4 space-y-4 text-xs">
                  {/* Actual daily trips & legs */}
                  <div>
                    <div className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">
                      当日实际行程 ({selectedDayEntries.length})
                    </div>
                    {selectedDayEntries.length === 0 ? (
                      <p className="text-slate-400">当日无差旅行程记录</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedDayEntries.map((entry) => {
                          const p = TRIP_COLOR_PALETTE[entry.colorIndex];
                          return (
                            <div
                              key={entry.record.id}
                              className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
                            >
                              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                                <span className={`h-2 w-2 shrink-0 rounded-full ${p.classicDot}`} />
                                <span>{entry.record.title}</span>
                              </div>
                              {entry.legsToday.length > 0 ? (
                                <div className="mt-1.5 space-y-1">
                                  {entry.legsToday.map((leg) => (
                                    <div
                                      key={leg.invoiceId}
                                      className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    >
                                      <span className="font-medium">
                                        {leg.departStation || leg.departCity} → {leg.arriveStation || leg.arriveCity}
                                      </span>
                                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                                        {leg.trainNo} {leg.departTime}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                  当日行程：{entry.cellLabels.join(' / ')}
                                </div>
                              )}
                              <div className="font-mono-num mt-1.5 text-[11px] text-slate-400">
                                费用参考 ¥{entry.record.grandTotal.toFixed(2)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick Add Daily Completed Work Items */}
                  <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">
                      当日完成的工作事项 ({selectedDayLog?.workItems.length || 0})
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newWorkItemText}
                        onChange={(e) => setNewWorkItemText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddWorkItem();
                          }
                        }}
                        placeholder="输入工作事项，按 Enter 快捷添加"
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={handleAddWorkItem}
                        className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        添加
                      </button>
                    </div>

                    {(selectedDayLog?.workItems.length || 0) > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {selectedDayLog!.workItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleWorkItem(item.id)}
                              className="flex flex-1 items-start gap-2 text-left"
                            >
                              {item.done ? (
                                <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <span
                                className={
                                  item.done
                                    ? 'text-slate-800 dark:text-slate-100'
                                    : 'text-slate-500 line-through dark:text-slate-400'
                                }
                              >
                                {item.text}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveWorkItem(item.id)}
                              className="shrink-0 rounded p-0.5 text-slate-400 hover:text-red-500"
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
                  <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-medium text-slate-600 dark:text-slate-300">当日备注信息</span>
                      <button
                        type="button"
                        onClick={() => handleSaveDayNotes(dayNoteDraft)}
                        className="inline-flex items-center gap-1 rounded bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-blue-600 hover:text-white dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Check className="h-3 w-3" />
                        保存备注
                      </button>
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
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  {/* Auxiliary Day Invoices */}
                  <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="mb-1.5 font-medium text-slate-500 dark:text-slate-400">
                      当日票据参考 ({selectedDayInvoices.length})
                    </div>
                    {selectedDayInvoices.length === 0 ? (
                      <p className="text-slate-400">当日无关联票据</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedDayInvoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900"
                          >
                            <span className="truncate pr-2 text-slate-600 dark:text-slate-300">
                              [{inv.categoryLabel}] {inv.title}
                            </span>
                            <span className="font-mono-num text-slate-500">
                              ¥{inv.amount.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Notes-Only Edit Modal (Strictly edits ONLY notes) */}
      {notesModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                编辑行程备注
              </h3>
              <button
                type="button"
                onClick={() => setNotesModalRecord(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {notesModalRecord.title}
              </div>
              <div className="font-mono-num mt-1 text-slate-500 dark:text-slate-400">
                {notesModalRecord.departDate} ~ {notesModalRecord.returnDate} · 目的地：
                {getDestinationDisplay(notesModalRecord)}
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                工作备注
              </label>
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="填写本次出差的工作内容、对接客户或备注说明..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setNotesModalRecord(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveNotesOnly}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                保存备注
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Trip Modal */}
      {newModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                新增差旅行程记录
              </h3>
              <button
                type="button"
                onClick={() => setNewModalRecord(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  行程名称
                </label>
                <input
                  type="text"
                  value={newModalRecord.title || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, title: e.target.value })}
                  placeholder="例如：武汉 ⇄ 深圳 客户调研"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  出发日期
                </label>
                <input
                  type="date"
                  value={newModalRecord.departDate || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, departDate: e.target.value })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  返程日期
                </label>
                <input
                  type="date"
                  value={newModalRecord.returnDate || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, returnDate: e.target.value })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  出发地
                </label>
                <input
                  type="text"
                  value={newModalRecord.origin || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, origin: e.target.value })}
                  placeholder="如：武汉"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  目的地
                </label>
                <input
                  type="text"
                  value={newModalRecord.destination || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, destination: e.target.value })}
                  placeholder="如：长沙"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  车次行程链（可选，格式如 G1001 武汉→长沙 / G1002 长沙→武汉）
                </label>
                <input
                  type="text"
                  value={newModalRecord.trainChainText || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, trainChainText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  工作备注
                </label>
                <input
                  type="text"
                  value={newModalRecord.notes || ''}
                  onChange={(e) => setNewModalRecord({ ...newModalRecord, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setNewModalRecord(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveNewModal}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                保存行程
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

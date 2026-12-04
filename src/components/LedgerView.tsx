import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit2,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { InvoiceRecord, LedgerRecord, SubsidyRuleConfig, TripRecord } from '../types/domain';
import { computeSubsidySnapshot } from '../services/subsidyEngine';
import { getInvoiceAmount, getInvoiceDate, getInvoiceTitleSummary } from '../services/exportService';

interface LedgerViewProps {
  ledger: LedgerRecord[];
  trips: TripRecord[];
  invoices: InvoiceRecord[];
  subsidyConfig: SubsidyRuleConfig;
  onSaveRecord: (record: LedgerRecord) => void;
  onDeleteRecords: (ids: string[]) => void;
  onDuplicateRecord: (record: LedgerRecord) => void;
  onSyncAllTripsToLedger: () => void;
}

type ViewMode = 'list' | 'timeline' | 'calendar';

export const LedgerView: React.FC<LedgerViewProps> = ({
  ledger,
  trips,
  invoices,
  subsidyConfig,
  onSaveRecord,
  onDeleteRecords,
  onDuplicateRecord,
  onSyncAllTripsToLedger,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const firstDate = ledger[0]?.departDate || trips[0]?.departDate || new Date().toISOString().slice(0, 10);
    return firstDate.slice(0, 7); // YYYY-MM
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Add/Edit modal
  const [modalRecord, setModalRecord] = useState<Partial<LedgerRecord> | null>(null);

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...ledger]
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (q) {
          const hay = `${r.title} ${r.origin} ${r.destination} ${r.waypoints.join(' ')} ${r.trainChainText} ${r.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.departDate.localeCompare(a.departDate));
  }, [ledger, searchQuery, statusFilter]);

  const globalTotals = useMemo(() => {
    let totalDays = 0;
    let totalPaid = 0;
    let totalSubsidy = 0;
    let trainFee = 0;
    let transportFee = 0;
    let hotelFee = 0;

    for (const r of ledger) {
      totalDays += r.travelDays;
      totalPaid += r.invoicePaidTotal;
      totalSubsidy += r.subsidyTotal;
      trainFee += r.trainFee;
      transportFee += r.localTransportFee;
      hotelFee += r.hotelFee;
    }

    return {
      count: ledger.length,
      totalDays,
      totalPaid,
      totalSubsidy,
      grandTotal: totalPaid + totalSubsidy,
      trainFee,
      transportFee,
      hotelFee,
    };
  }, [ledger]);

  const openNewModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setModalRecord({
      title: '',
      departDate: today,
      returnDate: today,
      origin: '',
      waypoints: [],
      destination: '',
      isRoundTrip: true,
      trainChainText: '',
      trainFee: 0,
      localTransportFee: 0,
      hotelFee: 0,
      otherFee: 0,
      status: '待报销',
      notes: '',
    });
  };

  const handleSaveModal = () => {
    if (!modalRecord) return;
    const departDate = modalRecord.departDate || new Date().toISOString().slice(0, 10);
    const returnDate = modalRecord.returnDate || departDate;
    const snap = computeSubsidySnapshot({
      config: subsidyConfig,
      departDate,
      returnDate,
    });
    const trainFee = Number(modalRecord.trainFee || 0);
    const localTransportFee = Number(modalRecord.localTransportFee || 0);
    const hotelFee = Number(modalRecord.hotelFee || 0);
    const otherFee = Number(modalRecord.otherFee || 0);
    const invoicePaidTotal = Number((trainFee + localTransportFee + hotelFee + otherFee).toFixed(2));
    const subsidyTotal = modalRecord.subsidyTotal !== undefined ? Number(modalRecord.subsidyTotal) : snap.finalTotal;

    const now = new Date().toISOString();
    const record: LedgerRecord = {
      id: modalRecord.id || `ledger_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tripId: modalRecord.tripId,
      title: modalRecord.title?.trim() || `${modalRecord.origin || '出发地'} → ${modalRecord.destination || '目的地'}`,
      departDate,
      returnDate,
      origin: modalRecord.origin || '',
      waypoints: modalRecord.waypoints || [],
      destination: modalRecord.destination || '',
      isRoundTrip: Boolean(modalRecord.isRoundTrip),
      trainChainText: modalRecord.trainChainText || '',
      travelDays: snap.eligibleDays,
      dayCalcMode: subsidyConfig.dayCalcMode,
      trainFee,
      localTransportFee,
      hotelFee,
      otherFee,
      invoicePaidTotal,
      subsidyTotal,
      grandTotal: Number((invoicePaidTotal + subsidyTotal).toFixed(2)),
      invoiceCount: modalRecord.invoiceCount || 0,
      status: modalRecord.status || '待报销',
      subsidySnapshot: modalRecord.subsidySnapshot || snap,
      notes: modalRecord.notes || '',
      createdAt: modalRecord.createdAt || now,
      updatedAt: now,
    };

    onSaveRecord(record);
    setModalRecord(null);
  };

  // Calendar Grid Builder
  const calendarDays = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: { dateStr: string | null; dayNum: number | null }[] = [];

    for (let i = 0; i < startOffset; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = calMonth.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setCalMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const daySpendMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices) {
      const d = getInvoiceDate(inv);
      map.set(d, (map.get(d) || 0) + getInvoiceAmount(inv));
    }
    return map;
  }, [invoices]);

  const selectedDayDetails = useMemo(() => {
    if (!selectedDay) return { dayLedger: [], dayInvoices: [] };
    const dayLedger = ledger.filter((r) => r.departDate <= selectedDay && r.returnDate >= selectedDay);
    const dayInvoices = invoices.filter((i) => getInvoiceDate(i) === selectedDay);
    return { dayLedger, dayInvoices };
  }, [selectedDay, ledger, invoices]);

  return (
    <div className="space-y-6">
      {/* Global Cumulative Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计出差次数</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {globalTotals.count} <span className="text-xs font-normal text-slate-500">次</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计差旅天数</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {globalTotals.totalDays} <span className="text-xs font-normal text-slate-500">天</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计票据实付</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            ¥{globalTotals.totalPaid.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计差旅补贴</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-blue-600 dark:text-blue-400">
            ¥{globalTotals.totalSubsidy.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计报销总计</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            ¥{globalTotals.grandTotal.toFixed(2)}
          </div>
          <div className="font-mono-num mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
            铁¥{globalTotals.trainFee.toFixed(0)} · 交¥{globalTotals.transportFee.toFixed(0)} · 住¥{globalTotals.hotelFee.toFixed(0)}
          </div>
        </div>
      </div>

      {/* Controls & View Switcher */}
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
              <CalendarIcon className="h-3.5 w-3.5" />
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
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索台账行程、城市..."
                    className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">全部状态</option>
                  <option value="待核对">待核对</option>
                  <option value="待报销">待报销</option>
                  <option value="已提交">已提交</option>
                  <option value="已报销">已报销</option>
                </select>
              </>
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
              新增台账记录
            </button>
          </div>
        </div>

        {/* Batch Delete Bar */}
        {selectedIds.length > 0 && viewMode === 'list' && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs dark:border-red-900/50 dark:bg-red-950/30">
            <span className="text-red-800 dark:text-red-200">已选中 {selectedIds.length} 条台账记录</span>
            <button
              type="button"
              onClick={() => {
                onDeleteRecords(selectedIds);
                setSelectedIds([]);
              }}
              className="rounded-md bg-red-600 px-3 py-1 font-medium text-white hover:bg-red-700"
            >
              批量删除
            </button>
          </div>
        )}

        {/* VIEW 1: LIST */}
        {viewMode === 'list' && (
          <div className="mt-4 overflow-x-auto">
            {filteredLedger.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                暂无差旅台账记录，可点击“同步已编组行程”或“新增台账记录”
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filteredLedger.length && filteredLedger.length > 0}
                        onChange={() =>
                          setSelectedIds(
                            selectedIds.length === filteredLedger.length ? [] : filteredLedger.map((r) => r.id)
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5">行程名称</th>
                    <th className="whitespace-nowrap px-3 py-2.5">起止日期</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">天数</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">票据实付</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">补贴合计</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">报销总计</th>
                    <th className="whitespace-nowrap px-3 py-2.5">状态</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLedger.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {r.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.isRoundTrip ? '往返闭环' : '单程'}
                          {r.trainChainText ? ` · ${r.trainChainText}` : ''}
                        </div>
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {r.departDate} ~ {r.returnDate}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs">
                        {r.travelDays} 天
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs">
                        ¥{r.invoicePaidTotal.toFixed(2)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs text-blue-600 dark:text-blue-400">
                        ¥{r.subsidyTotal.toFixed(2)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs font-bold text-slate-900 dark:text-slate-100">
                        ¥{r.grandTotal.toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs">
                        <select
                          value={r.status}
                          onChange={(e) =>
                            onSaveRecord({ ...r, status: e.target.value as LedgerRecord['status'], updatedAt: new Date().toISOString() })
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="待核对">待核对</option>
                          <option value="待报销">待报销</option>
                          <option value="已提交">已提交</option>
                          <option value="已报销">已报销</option>
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setModalRecord(r)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
                            title="编辑"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateRecord(r)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800"
                            title="复制记录"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecords([r.id])}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                            title="删除"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* VIEW 2: TIMELINE */}
        {viewMode === 'timeline' && (
          <div className="mt-6 space-y-5">
            {filteredLedger.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">暂无时间轴行程记录</div>
            ) : (
              filteredLedger.map((r) => (
                <div
                  key={r.id}
                  className="relative flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                        {r.departDate} ~ {r.returnDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{r.travelDays} 天</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.isRoundTrip ? '往返闭环' : '单程'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.status}</span>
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
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">备注：{r.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-1 sm:items-end shrink-0">
                    <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-slate-100">
                      ¥{r.grandTotal.toFixed(2)}
                    </div>
                    <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      票据 ¥{r.invoicePaidTotal.toFixed(2)} + 补贴 ¥{r.subsidyTotal.toFixed(2)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* VIEW 3: CALENDAR */}
        {viewMode === 'calendar' && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="font-mono-num text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {calMonth} 差旅日历看板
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
                    return <div key={`empty-${idx}`} className="h-20 rounded-lg bg-slate-50/40 dark:bg-slate-950/30" />;
                  }
                  const dStr = cell.dateStr;
                  const matchingTrips = ledger.filter((r) => r.departDate <= dStr && r.returnDate >= dStr);
                  const spend = daySpendMap.get(dStr) || 0;
                  const isSelected = selectedDay === dStr;

                  return (
                    <button
                      key={dStr}
                      type="button"
                      onClick={() => setSelectedDay(dStr)}
                      className={`flex h-20 flex-col items-start justify-between rounded-lg border p-1.5 text-left transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/40'
                          : matchingTrips.length > 0
                          ? 'border-blue-200 bg-blue-50/30 hover:border-blue-400 dark:border-blue-900/50 dark:bg-blue-950/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {cell.dayNum}
                      </span>
                      <div className="w-full space-y-0.5">
                        {matchingTrips.slice(0, 1).map((t) => (
                          <div
                            key={t.id}
                            className="truncate rounded bg-blue-600/10 px-1 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                          >
                            {t.title}
                          </div>
                        ))}
                        {spend > 0 && (
                          <div className="font-mono-num truncate text-[10px] font-medium text-slate-600 dark:text-slate-400">
                            ¥{spend.toFixed(0)}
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
                  <div>
                    <div className="mb-1.5 font-medium text-slate-500 dark:text-slate-400">
                      当日关联出差行程 ({selectedDayDetails.dayLedger.length})
                    </div>
                    {selectedDayDetails.dayLedger.length === 0 ? (
                      <p className="text-slate-400">当日无差旅台账记录</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedDayDetails.dayLedger.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{r.title}</div>
                            <div className="font-mono-num mt-1 text-slate-500">
                              总费用 ¥{r.grandTotal.toFixed(2)}（补贴 ¥{r.subsidyTotal.toFixed(2)}）
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 font-medium text-slate-500 dark:text-slate-400">
                      当日发生票据 ({selectedDayDetails.dayInvoices.length})
                    </div>
                    {selectedDayDetails.dayInvoices.length === 0 ? (
                      <p className="text-slate-400">当日无票据记录</p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedDayDetails.dayInvoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <span className="truncate pr-2">
                              [{inv.expenseCategoryLabel}] {getInvoiceTitleSummary(inv)}
                            </span>
                            <span className="font-mono-num font-semibold">
                              ¥{getInvoiceAmount(inv).toFixed(2)}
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

      {/* Add/Edit Ledger Modal */}
      {modalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {modalRecord.id ? '编辑差旅台账记录' : '手动新增差旅台账'}
              </h3>
              <button
                type="button"
                onClick={() => setModalRecord(null)}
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
                  value={modalRecord.title || ''}
                  onChange={(e) => setModalRecord({ ...modalRecord, title: e.target.value })}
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
                  value={modalRecord.departDate || ''}
                  onChange={(e) => setModalRecord({ ...modalRecord, departDate: e.target.value })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  返程日期
                </label>
                <input
                  type="date"
                  value={modalRecord.returnDate || ''}
                  onChange={(e) => setModalRecord({ ...modalRecord, returnDate: e.target.value })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  出发地
                </label>
                <input
                  type="text"
                  value={modalRecord.origin || ''}
                  onChange={(e) => setModalRecord({ ...modalRecord, origin: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  目的地
                </label>
                <input
                  type="text"
                  value={modalRecord.destination || ''}
                  onChange={(e) => setModalRecord({ ...modalRecord, destination: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  火车费用（元）
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={modalRecord.trainFee ?? 0}
                  onChange={(e) => setModalRecord({ ...modalRecord, trainFee: Number(e.target.value) })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  短途交通（元）
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={modalRecord.localTransportFee ?? 0}
                  onChange={(e) => setModalRecord({ ...modalRecord, localTransportFee: Number(e.target.value) })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  住宿费用（元）
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={modalRecord.hotelFee ?? 0}
                  onChange={(e) => setModalRecord({ ...modalRecord, hotelFee: Number(e.target.value) })}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  状态
                </label>
                <select
                  value={modalRecord.status || '待报销'}
                  onChange={(e) => setModalRecord({ ...modalRecord, status: e.target.value as LedgerRecord['status'] })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="待核对">待核对</option>
                  <option value="待报销">待报销</option>
                  <option value="已提交">已提交</option>
                  <option value="已报销">已报销</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  备注
                </label>
                <input
                  type="text"
                  value={modalRecord.notes || ''}
                  onChange={(e) => setModalRecord({ ...modalRecord, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalRecord(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                保存记录
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

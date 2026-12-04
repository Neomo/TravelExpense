import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit2,
  FileCheck2,
  GitMerge,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  SlidersHorizontal,
  Unlink,
  Unlock,
  X,
} from 'lucide-react';
import {
  DayCalcMode,
  InvoiceRecord,
  ReimbursementClaim,
  SubsidyRuleConfig,
  TripRecord,
} from '../types/domain';
import { CITY_TIER_LABELS, DAY_CALC_MODE_LABELS } from '../services/subsidyEngine';
import { getInvoiceAmount, getInvoiceDate, getInvoiceTitleSummary } from '../services/exportService';

interface TripsViewProps {
  workspaceTrips: TripRecord[];
  workspaceInvoices: InvoiceRecord[];
  claims: ReimbursementClaim[];
  activeClaimId: string | null;
  subsidyConfig: SubsidyRuleConfig;
  onSelectContext: (claimId: string | null) => void;
  onRegroupTrips: () => void;
  onChangeDayCalcMode: (mode: DayCalcMode) => void;
  onRenameTrip: (tripId: string, name: string, notes: string) => void;
  onChangeTripSubsidyDays: (tripId: string, days: number) => void;
  onAdjustTripSubsidy: (tripId: string, newAmount: number, reason: string) => void;
  onMergeTrips: (tripIds: string[]) => void;
  onSplitTripLeg: (tripId: string, splitAtLegIdx: number) => void;
  onAssignInvoiceToTrip: (invoiceId: string, tripId: string) => void;
  onCreateClaimFromTrips: (tripIds: string[], title: string) => void;
  onUpdateClaimTrips: (claimId: string, trips: TripRecord[], invoices: InvoiceRecord[]) => void;
  onGoToExportClaim: (claimId: string) => void;
  onPreviewInvoice: (inv: InvoiceRecord) => void;
}

export const TripsView: React.FC<TripsViewProps> = ({
  workspaceTrips,
  workspaceInvoices,
  claims,
  activeClaimId,
  subsidyConfig,
  onSelectContext,
  onRegroupTrips,
  onChangeDayCalcMode,
  onRenameTrip,
  onChangeTripSubsidyDays,
  onAdjustTripSubsidy,
  onMergeTrips,
  onSplitTripLeg,
  onAssignInvoiceToTrip,
  onCreateClaimFromTrips,
  onUpdateClaimTrips,
  onGoToExportClaim,
  onPreviewInvoice,
}) => {
  const activeClaim = useMemo(
    () => (activeClaimId ? claims.find((c) => c.id === activeClaimId) || null : null),
    [activeClaimId, claims]
  );

  // When viewing a historical/generated claim, edit mode starts locked (read-only)
  const [isEditingClaim, setIsEditingClaim] = useState(false);
  const [draftClaimTrips, setDraftClaimTrips] = useState<TripRecord[]>([]);
  const [draftClaimInvoices, setDraftClaimInvoices] = useState<InvoiceRecord[]>([]);

  const isClaimReadOnly = Boolean(activeClaim && !isEditingClaim);

  const displayTrips = activeClaim
    ? isEditingClaim
      ? draftClaimTrips
      : activeClaim.trips
    : workspaceTrips;

  const displayInvoices = activeClaim
    ? isEditingClaim
      ? draftClaimInvoices
      : activeClaim.invoices
    : workspaceInvoices;

  const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
  const [editingTrip, setEditingTrip] = useState<{ id: string; name: string; notes: string } | null>(null);
  const [adjustModalTrip, setAdjustModalTrip] = useState<TripRecord | null>(null);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  // Create Claim Modal
  const [createClaimModalOpen, setCreateClaimModalOpen] = useState(false);
  const [claimTitleInput, setClaimTitleInput] = useState('');

  const invoiceMap = useMemo(() => new Map(displayInvoices.map((i) => [i.id, i])), [displayInvoices]);
  const unlinkedInvoices = useMemo(
    () => (activeClaim ? [] : displayInvoices.filter((i) => !i.tripId)),
    [activeClaim, displayInvoices]
  );

  const toggleSelectTrip = (id: string) => {
    setSelectedTripIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllTrips = () => {
    if (selectedTripIds.length === displayTrips.length && displayTrips.length > 0) {
      setSelectedTripIds([]);
    } else {
      setSelectedTripIds(displayTrips.map((t) => t.id));
    }
  };

  const startEditClaim = () => {
    if (!activeClaim) return;
    setDraftClaimTrips(JSON.parse(JSON.stringify(activeClaim.trips)));
    setDraftClaimInvoices(JSON.parse(JSON.stringify(activeClaim.invoices)));
    setIsEditingClaim(true);
  };

  const saveEditClaim = () => {
    if (!activeClaim) return;
    onUpdateClaimTrips(activeClaim.id, draftClaimTrips, draftClaimInvoices);
    setIsEditingClaim(false);
  };

  const cancelEditClaim = () => {
    setIsEditingClaim(false);
    setDraftClaimTrips([]);
    setDraftClaimInvoices([]);
  };

  // Local vs workspace mutation wrappers so claim edit-mode updates draftClaimTrips cleanly
  const handleRename = (tripId: string, name: string, notes: string) => {
    if (activeClaim && isEditingClaim) {
      setDraftClaimTrips((prev) =>
        prev.map((t) =>
          t.id === tripId ? { ...t, name: name.trim() || t.name, notes, updatedAt: new Date().toISOString() } : t
        )
      );
    } else {
      onRenameTrip(tripId, name, notes);
    }
  };

  const handleChangeDays = (tripId: string, nextDays: number) => {
    const safeDays = Math.max(0, nextDays);
    if (activeClaim && isEditingClaim) {
      setDraftClaimTrips((prev) =>
        prev.map((t) => {
          if (t.id !== tripId) return t;
          const updatedBreakdown = t.subsidySnapshot.breakdown.map((b) => ({
            ...b,
            days: safeDays,
            subtotal: Number((b.dailyRate * safeDays).toFixed(2)),
          }));
          const dailySum = updatedBreakdown.reduce((s, b) => s + b.dailyRate, 0);
          let calcTotal = Number((dailySum * safeDays).toFixed(2));
          if (t.subsidySnapshot.dailyCap > 0 && dailySum > t.subsidySnapshot.dailyCap) {
            calcTotal = Number((t.subsidySnapshot.dailyCap * safeDays).toFixed(2));
          }
          if (t.subsidySnapshot.tripCap > 0 && calcTotal > t.subsidySnapshot.tripCap) {
            calcTotal = Number(t.subsidySnapshot.tripCap.toFixed(2));
          }
          return {
            ...t,
            travelDays: safeDays,
            customSubsidyDays: safeDays,
            subsidyTotal: calcTotal,
            grandTotal: Number((t.invoicePaidTotal + calcTotal).toFixed(2)),
            subsidySnapshot: {
              ...t.subsidySnapshot,
              eligibleDays: safeDays,
              breakdown: updatedBreakdown,
              calculatedTotal: calcTotal,
              finalTotal: calcTotal,
            },
          };
        })
      );
    } else {
      onChangeTripSubsidyDays(tripId, safeDays);
    }
  };

  const openSubsidyAdjust = (trip: TripRecord) => {
    setAdjustModalTrip(trip);
    setAdjAmount(String(trip.subsidyTotal));
    setAdjReason('');
  };

  const submitSubsidyAdjust = () => {
    if (!adjustModalTrip) return;
    const val = parseFloat(adjAmount);
    if (Number.isNaN(val) || val < 0) return;
    const fixedVal = Number(val.toFixed(2));
    const reason = adjReason.trim() || '人工核定调整';

    if (activeClaim && isEditingClaim) {
      setDraftClaimTrips((prev) =>
        prev.map((t) => {
          if (t.id !== adjustModalTrip.id) return t;
          const adjRecord = {
            id: `adj_${Date.now()}`,
            originalAmount: t.subsidySnapshot.finalTotal,
            adjustedAmount: fixedVal,
            reason,
            adjustedAt: new Date().toISOString(),
          };
          return {
            ...t,
            subsidyTotal: fixedVal,
            grandTotal: Number((t.invoicePaidTotal + fixedVal).toFixed(2)),
            subsidySnapshot: {
              ...t.subsidySnapshot,
              finalTotal: fixedVal,
              adjustments: [...t.subsidySnapshot.adjustments, adjRecord],
            },
          };
        })
      );
    } else {
      onAdjustTripSubsidy(adjustModalTrip.id, fixedVal, reason);
    }
    setAdjustModalTrip(null);
  };

  const openCreateClaimModal = () => {
    const targetIds = selectedTripIds.length > 0 ? selectedTripIds : displayTrips.map((t) => t.id);
    if (targetIds.length === 0) return;
    const firstTrip = displayTrips.find((t) => t.id === targetIds[0]);
    const defaultTitle =
      targetIds.length === 1 && firstTrip
        ? `${firstTrip.name} 报销单`
        : `${new Date().toISOString().slice(0, 10)} 差旅报销单 (${targetIds.length}项行程)`;
    setClaimTitleInput(defaultTitle);
    setCreateClaimModalOpen(true);
  };

  const confirmCreateClaim = () => {
    const targetIds = selectedTripIds.length > 0 ? selectedTripIds : displayTrips.map((t) => t.id);
    if (targetIds.length === 0) return;
    onCreateClaimFromTrips(targetIds, claimTitleInput.trim() || '差旅报销单');
    setCreateClaimModalOpen(false);
    setSelectedTripIds([]);
    setIsEditingClaim(false);
  };

  return (
    <div className="space-y-6">
      {/* Context Switcher & Primary Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            行程编组与补贴核算
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            核对往返闭环行程与补贴天数/总费用，确认无误后可全选一键生成报销单并自动同步至差旅台账
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Context Selector: Current Workspace vs Historical Claims */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">当前视图：</span>
            <select
              value={activeClaimId || '__workspace__'}
              onChange={(e) => {
                const val = e.target.value;
                setIsEditingClaim(false);
                setSelectedTripIds([]);
                onSelectContext(val === '__workspace__' ? null : val);
              }}
              className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none dark:text-slate-100"
            >
              <option value="__workspace__" className="dark:bg-slate-900">
                当前工作区行程 ({workspaceTrips.length} 条)
              </option>
              {claims.map((c, idx) => (
                <option key={c.id} value={c.id} className="dark:bg-slate-900">
                  报销单 {c.claimNo} · {c.title} {idx === 0 ? '(最新)' : ''}
                </option>
              ))}
            </select>
          </div>

          {!activeClaim && (
            <>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">口径：</span>
                <select
                  value={subsidyConfig.dayCalcMode}
                  onChange={(e) => onChangeDayCalcMode(e.target.value as DayCalcMode)}
                  className="bg-transparent text-xs font-medium text-slate-900 focus:outline-none dark:text-slate-100"
                >
                  {Object.entries(DAY_CALC_MODE_LABELS).map(([k, label]) => (
                    <option key={k} value={k} className="dark:bg-slate-900">
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={onRegroupTrips}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新智能编组
              </button>
            </>
          )}
        </div>
      </div>

      {/* Associated Reimbursement Claim Banner (Read-Only / Update Mode) */}
      {activeClaim && (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4 ${
            isClaimReadOnly
              ? 'border-blue-200 bg-blue-50/70 text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-100'
              : 'border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3">
            {isClaimReadOnly ? (
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
            ) : (
              <Unlock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <span>
                  {isClaimReadOnly ? '只读状态 · 已关联报销单' : '编辑更新模式 · 正在修改报销单'}：{activeClaim.claimNo}
                </span>
                <span className="text-xs font-normal opacity-80">({activeClaim.title})</span>
              </div>
              <div className="font-mono-num mt-1 text-xs opacity-85">
                状态：{activeClaim.status} · 包含行程 {displayTrips.length} 条 · 票据 {activeClaim.invoiceCount} 张 · 实付 ¥
                {displayTrips.reduce((s, t) => s + t.invoicePaidTotal, 0).toFixed(2)} + 补贴 ¥
                {displayTrips.reduce((s, t) => s + t.subsidyTotal, 0).toFixed(2)} = 总计 ¥
                {displayTrips.reduce((s, t) => s + t.grandTotal, 0).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isClaimReadOnly ? (
              <>
                <button
                  type="button"
                  onClick={startEditClaim}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-300 bg-white px-3.5 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  更新更改
                </button>
                <button
                  type="button"
                  onClick={() => onGoToExportClaim(activeClaim.id)}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  导出此报销单
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={cancelEditClaim}
                  className="whitespace-nowrap rounded-lg border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
                >
                  取消更改
                </button>
                <button
                  type="button"
                  onClick={saveEditClaim}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Save className="h-3.5 w-3.5" />
                  保存更新到报销单与台账
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Workspace Action Strip: Select All & One-Click Create Reimbursement Claim (Requirement #6) */}
      {!activeClaim && displayTrips.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAllTrips}
              className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {selectedTripIds.length === displayTrips.length ? '取消全选' : `全选所有行程 (${displayTrips.length})`}
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {selectedTripIds.length > 0
                ? `已选择 ${selectedTripIds.length} 条行程`
                : '未勾选时点击右侧按钮将默认选中全部行程'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedTripIds.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  onMergeTrips(selectedTripIds);
                  setSelectedTripIds([]);
                }}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
              >
                <GitMerge className="h-3.5 w-3.5" />
                合并选中行程
              </button>
            )}

            <button
              type="button"
              onClick={openCreateClaimModal}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <FileCheck2 className="h-4 w-4" />
              {selectedTripIds.length > 0
                ? `一键添加到报销单 (${selectedTripIds.length}项)`
                : `一键全选并生成报销单 (${displayTrips.length}项)`}
            </button>
          </div>
        </div>
      )}

      {/* Trip Cards List */}
      {displayTrips.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            当前视图暂无出差行程
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            在“票据工作台”导入铁路电子客票后，系统将自动串联去程、途经地与返程并核算补贴；您也可在上方切换查看已生成的历史报销单。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayTrips.map((trip) => {
            const tripInvoices = trip.invoiceIds
              .map((id) => invoiceMap.get(id))
              .filter((x): x is InvoiceRecord => Boolean(x));
            const isEditingName = editingTrip?.id === trip.id;

            return (
              <div
                key={trip.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Top Row */}
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center dark:border-slate-800">
                  <div className="flex items-start gap-3">
                    {!isClaimReadOnly && !activeClaim && (
                      <input
                        type="checkbox"
                        checked={selectedTripIds.includes(trip.id)}
                        onChange={() => toggleSelectTrip(trip.id)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                        title="勾选加入报销单或合并行程"
                      />
                    )}
                    <div>
                      {isEditingName && !isClaimReadOnly ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editingTrip.name}
                            onChange={(e) => setEditingTrip({ ...editingTrip, name: e.target.value })}
                            className="rounded-lg border border-blue-500 px-3 py-1 text-sm font-semibold dark:bg-slate-800"
                          />
                          <input
                            type="text"
                            value={editingTrip.notes}
                            onChange={(e) => setEditingTrip({ ...editingTrip, notes: e.target.value })}
                            placeholder="备注说明..."
                            className="rounded-lg border border-slate-300 px-3 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              handleRename(trip.id, editingTrip.name, editingTrip.notes);
                              setEditingTrip(null);
                            }}
                            className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white"
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTrip(null)}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {trip.name}
                          </h3>
                          {!isClaimReadOnly && (
                            <button
                              type="button"
                              onClick={() => setEditingTrip({ id: trip.id, name: trip.name, notes: trip.notes })}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                              title="重命名或添加备注"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-num">
                          {trip.departDate} ~ {trip.returnDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={trip.isRoundTrip ? 'font-medium text-blue-600 dark:text-blue-400' : ''}>
                          {trip.isRoundTrip ? '往返闭环行程' : '单程行程'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>补贴天数 {trip.travelDays} 天</span>
                        <span aria-hidden="true">·</span>
                        <span>{CITY_TIER_LABELS[trip.cityTier]}</span>
                        <span aria-hidden="true">·</span>
                        <span>票据 {trip.invoiceCount} 张</span>
                      </div>
                    </div>
                  </div>

                  {/* Subsidy Days & Total Adjustment Controls (Requirement #4) */}
                  {!isClaimReadOnly && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">补贴天数:</span>
                        <button
                          type="button"
                          onClick={() => handleChangeDays(trip.id, trip.travelDays - 1)}
                          className="rounded p-0.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                          title="减少 1 天"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={trip.travelDays}
                          onChange={(e) => handleChangeDays(trip.id, Number(e.target.value))}
                          className="font-mono-num w-10 bg-transparent text-center font-semibold text-slate-900 focus:outline-none dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => handleChangeDays(trip.id, trip.travelDays + 1)}
                          className="rounded p-0.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                          title="增加 1 天"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => openSubsidyAdjust(trip)}
                        className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        调整补贴总费用
                      </button>
                    </div>
                  )}
                </div>

                {/* Review Alert if any */}
                {trip.needsReview && trip.reviewReasons.length > 0 && !isClaimReadOnly && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>待确认提示：{trip.reviewReasons.join('；')}</span>
                  </div>
                )}

                {/* Train Chain & Expense Summary */}
                <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left: Train Legs & Attached Invoices */}
                  <div className="space-y-3 lg:col-span-7">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      车次链路与关联票据
                    </div>
                    {trip.trainLegs.length > 0 && (
                      <div className="space-y-2">
                        {trip.trainLegs.map((leg, idx) => (
                          <div
                            key={leg.invoiceId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                                {leg.trainNo || '车次'}
                              </span>
                              <span className="text-slate-500">({leg.direction})</span>
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {leg.departStation || leg.departCity}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {leg.arriveStation || leg.arriveCity}
                              </span>
                              <span className="font-mono-num text-slate-500 dark:text-slate-400">
                                {leg.departDate} {leg.departTime}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                ¥{leg.amount.toFixed(2)}
                              </span>
                              {!isClaimReadOnly && !activeClaim && trip.trainLegs.length > 1 && idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onSplitTripLeg(trip.id, idx)}
                                  className="flex items-center gap-1 text-slate-500 hover:text-amber-600 dark:text-slate-400"
                                  title="从此处拆分为独立行程"
                                >
                                  <Scissors className="h-3.5 w-3.5" />
                                  拆分
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {tripInvoices
                        .filter((inv) => inv.typeKey !== 'train')
                        .map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => onPreviewInvoice(inv)}
                              className="min-w-0 flex-1 truncate text-left text-slate-700 hover:text-blue-600 dark:text-slate-300"
                            >
                              <span className="font-medium">{inv.expenseCategoryLabel}</span>
                              <span className="mx-1.5 text-slate-400">·</span>
                              <span className="font-mono-num text-slate-500">{getInvoiceDate(inv)}</span>
                              <span className="mx-1.5 text-slate-400">·</span>
                              <span>{getInvoiceTitleSummary(inv)}</span>
                            </button>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                ¥{getInvoiceAmount(inv).toFixed(2)}
                              </span>
                              {!isClaimReadOnly && !activeClaim && (
                                <button
                                  type="button"
                                  onClick={() => onAssignInvoiceToTrip(inv.id, '')}
                                  className="text-slate-400 hover:text-red-600"
                                  title="移出此行程"
                                >
                                  <Unlink className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      {tripInvoices.filter((i) => i.typeKey !== 'train').length === 0 && (
                        <div className="px-3.5 py-2.5 text-xs text-slate-400">
                          暂无挂接的住宿或短途交通票据
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Expense & Subsidy Snapshot */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>费用与补贴核算明细</span>
                      <span className="flex items-center gap-1 font-normal text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isClaimReadOnly ? '报销单已锁定' : '实时快照'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>火车费用</span>
                        <span className="font-mono-num">¥{trip.trainFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>短途交通费用</span>
                        <span className="font-mono-num">¥{trip.localTransportFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>住宿费用</span>
                        <span className="font-mono-num">¥{trip.hotelFee.toFixed(2)}</span>
                      </div>
                      {trip.otherFee > 0 && (
                        <div className="flex justify-between text-slate-600 dark:text-slate-400">
                          <span>其他费用</span>
                          <span className="font-mono-num">¥{trip.otherFee.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-slate-200 pt-1.5 font-medium text-slate-900 dark:border-slate-800 dark:text-slate-100">
                        <span>票据实付小计</span>
                        <span className="font-mono-num">¥{trip.invoicePaidTotal.toFixed(2)}</span>
                      </div>

                      <div className="pt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        差旅补贴（{trip.travelDays} 天 · {trip.subsidySnapshot.dayCalcMode === 'calendar_inclusive' ? '含首尾自然日' : '24h满勤'}）
                      </div>
                      {trip.subsidySnapshot.breakdown.map((b) => (
                        <div key={b.itemId} className="flex justify-between text-slate-600 dark:text-slate-400">
                          <span>
                            {b.name}（¥{b.dailyRate}/天 × {b.days}天）
                          </span>
                          <span className="font-mono-num">¥{b.subtotal.toFixed(2)}</span>
                        </div>
                      ))}
                      {trip.subsidySnapshot.adjustments.length > 0 && (
                        <div className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                          已人工核定总费用：¥
                          {trip.subsidySnapshot.adjustments[trip.subsidySnapshot.adjustments.length - 1].adjustedAmount.toFixed(2)}
                          （{trip.subsidySnapshot.adjustments[trip.subsidySnapshot.adjustments.length - 1].reason}）
                        </div>
                      )}
                      <div className="flex justify-between font-medium text-blue-600 dark:text-blue-400">
                        <span>补贴合计</span>
                        <span className="font-mono-num">¥{trip.subsidyTotal.toFixed(2)}</span>
                      </div>

                      <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                        <span>行程报销总费用</span>
                        <span className="font-mono-num">¥{trip.grandTotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Unlinked Invoices Pool (Requirement #2: removed 计入补贴天数 checkbox) */}
      {unlinkedInvoices.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            未关联行程散票（{unlinkedInvoices.length} 张）
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            可手动指定归属到上方行程（也可在“票据工作台”直接拖拽至右侧行程卡片绑定）
          </p>

          <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {unlinkedInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    [{inv.expenseCategoryLabel}] {getInvoiceTitleSummary(inv)}
                  </span>
                  <span className="font-mono-num ml-2 text-slate-500">
                    {getInvoiceDate(inv)} · ¥{getInvoiceAmount(inv).toFixed(2)}
                  </span>
                </div>

                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) onAssignInvoiceToTrip(inv.id, e.target.value);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">指派到行程...</option>
                  {displayTrips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subsidy Adjustment Modal */}
      {adjustModalTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                调整行程补贴总费用
              </h3>
              <button
                type="button"
                onClick={() => setAdjustModalTrip(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              行程：{adjustModalTrip.name}（按 {adjustModalTrip.travelDays} 天计算原值：¥
              {adjustModalTrip.subsidySnapshot.calculatedTotal.toFixed(2)}）
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  调整后补贴总费用（元）
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  调整备注（留痕记录）
                </label>
                <input
                  type="text"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="例如：含客户接待免餐扣减 1 天餐补"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setAdjustModalTrip(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={submitSubsidyAdjust}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                确认调整并留痕
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Reimbursement Claim Modal */}
      {createClaimModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                生成差旅报销单
              </h3>
              <button
                type="button"
                onClick={() => setCreateClaimModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              系统将锁定所选行程与补贴明细生成正式报销单据，并自动将行程同步至“差旅台账”。
            </p>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                报销单名称
              </label>
              <input
                type="text"
                value={claimTitleInput}
                onChange={(e) => setClaimTitleInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateClaimModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmCreateClaim}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                确认生成报销单
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

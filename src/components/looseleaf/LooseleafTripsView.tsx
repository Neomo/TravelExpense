import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit2,
  FileCheck2,
  GitMerge,
  Minus,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  SlidersHorizontal,
  Unlink,
  X,
} from 'lucide-react';
import {
  DayCalcMode,
  InvoiceRecord,
  ReimbursementClaim,
  SubsidyRuleConfig,
  TripRecord,
} from '../../types/domain';
import { CITY_TIER_LABELS, DAY_CALC_MODE_LABELS } from '../../services/subsidyEngine';
import { getInvoiceAmount, getInvoiceDate, getInvoiceTitleSummary } from '../../services/exportService';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Stamp } from '@/src/components/ui/stamp';
import { Highlight } from '@/src/components/ui/highlight';
import { Alert, AlertDescription } from '@/src/components/ui/alert';
import { Input } from '@/src/components/ui/input';
import {
  Ticket,
  TicketBody,
  TicketDescription,
  TicketNumber,
  TicketStub,
} from '@/src/components/ui/ticket';

interface LooseleafTripsViewProps {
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

export const LooseleafTripsView: React.FC<LooseleafTripsViewProps> = ({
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
      {/* Toolbar Index Card */}
      <Paper stock="card" tape="corner" tilt={false} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-script text-lg font-bold text-ink">
              行程编组与补贴核算清单
            </h2>
            <p className="mt-1 text-xs text-ink-soft">
              核对闭环行程、自由增减补贴天数或调整补贴总额，确认后一键生成报销单并自动登记至差旅台账
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded border border-pencil-mark/60 bg-slip px-3 py-1.5">
              <span className="text-xs text-ink-muted">当前视图：</span>
              <select
                value={activeClaimId || '__workspace__'}
                onChange={(e) => {
                  const val = e.target.value;
                  setIsEditingClaim(false);
                  setSelectedTripIds([]);
                  onSelectContext(val === '__workspace__' ? null : val);
                }}
                className="bg-transparent text-xs font-bold text-ink focus:outline-none"
              >
                <option value="__workspace__">当前工作区行程 ({workspaceTrips.length} 条)</option>
                {claims.map((c, idx) => (
                  <option key={c.id} value={c.id}>
                    报销单 {c.claimNo} · {c.title} {idx === 0 ? '(最新)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {!activeClaim && (
              <>
                <div className="flex items-center gap-2 rounded border border-pencil-mark/60 bg-slip px-3 py-1.5">
                  <span className="text-xs text-ink-muted">口径：</span>
                  <select
                    value={subsidyConfig.dayCalcMode}
                    onChange={(e) => onChangeDayCalcMode(e.target.value as DayCalcMode)}
                    className="bg-transparent text-xs font-medium text-ink focus:outline-none"
                  >
                    {Object.entries(DAY_CALC_MODE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-regroup-btn"
                  onClick={onRegroupTrips}
                  className="text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新智能编组
                </Button>
              </>
            )}
          </div>
        </div>
      </Paper>

      {/* Associated Claim Read-Only / Update Mode Banner */}
      {activeClaim && (
        <Paper
          stock={isClaimReadOnly ? 'check' : 'sticky-yellow'}
          tape="top"
          tilt={false}
          className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
        >
          <div className="flex items-center gap-4">
            <Stamp
              text={isClaimReadOnly ? '只读锁定' : '编辑更新中'}
              ink={isClaimReadOnly ? 'ink-you' : 'red'}
              size={84}
              tilt={-5}
              seed={`trip-claim-${activeClaim.id}-${isClaimReadOnly}`}
            />
            <div>
              <div className="font-script text-base font-bold text-ink">
                {isClaimReadOnly ? '只读状态 · 已关联报销单' : '编辑更新模式 · 正在修改报销单'}：
                {activeClaim.claimNo} ({activeClaim.title})
              </div>
              <div className="ll-num font-mono mt-1 text-xs text-ink-soft">
                状态：{activeClaim.status} · 行程 {displayTrips.length} 条 · 票据 {activeClaim.invoiceCount} 张 · 实付 ¥
                {displayTrips.reduce((s, t) => s + t.invoicePaidTotal, 0).toFixed(2)} + 补贴 ¥
                {displayTrips.reduce((s, t) => s + t.subsidyTotal, 0).toFixed(2)} = 总计 ¥
                {displayTrips.reduce((s, t) => s + t.grandTotal, 0).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isClaimReadOnly ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-claim-edit"
                  onClick={startEditClaim}
                  className="text-xs"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  更新更改
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  seed="ll-claim-export"
                  onClick={() => onGoToExportClaim(activeClaim.id)}
                  className="text-xs"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  导出此报销单
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-claim-cancel"
                  onClick={cancelEditClaim}
                  className="text-xs"
                >
                  取消更改
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  seed="ll-claim-save"
                  onClick={saveEditClaim}
                  className="text-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  保存更新到报销单与台账
                </Button>
              </>
            )}
          </div>
        </Paper>
      )}

      {/* Workspace Action Strip */}
      {!activeClaim && displayTrips.length > 0 && (
        <Paper stock="slip" tilt={false} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="xs"
              seed="ll-select-all-trips"
              onClick={toggleSelectAllTrips}
            >
              {selectedTripIds.length === displayTrips.length ? '取消全选' : `全选所有行程 (${displayTrips.length})`}
            </Button>
            <span className="text-xs text-ink-muted">
              {selectedTripIds.length > 0
                ? `已选择 ${selectedTripIds.length} 条行程`
                : '未勾选时点击右侧按钮将默认选中全部行程'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedTripIds.length >= 2 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                seed="ll-merge-trips"
                onClick={() => {
                  onMergeTrips(selectedTripIds);
                  setSelectedTripIds([]);
                }}
                className="text-xs"
              >
                <GitMerge className="h-3.5 w-3.5" />
                合并选中行程
              </Button>
            )}

            <Button
              type="button"
              variant="default"
              size="sm"
              seed="ll-create-claim"
              onClick={openCreateClaimModal}
              className="text-xs"
            >
              <FileCheck2 className="h-4 w-4" />
              {selectedTripIds.length > 0
                ? `一键添加到报销单 (${selectedTripIds.length}项)`
                : `一键全选并生成报销单 (${displayTrips.length}项)`}
            </Button>
          </div>
        </Paper>
      )}

      {/* Trip Cards */}
      {displayTrips.length === 0 ? (
        <Paper stock="paper" rules="ruled" tilt={false} className="px-6 py-16 text-center">
          <p className="font-script text-base font-bold text-ink">当前视图暂无出差行程</p>
          <p className="mt-1 text-xs text-ink-muted">
            在“票据工作台”导入铁路电子客票后，系统将自动串联去程、途经地与返程并核算补贴；您也可在上方切换查看已生成的历史报销单。
          </p>
        </Paper>
      ) : (
        <div className="space-y-5">
          {displayTrips.map((trip) => {
            const tripInvoices = trip.invoiceIds
              .map((id) => invoiceMap.get(id))
              .filter((x): x is InvoiceRecord => Boolean(x));
            const isEditingName = editingTrip?.id === trip.id;

            return (
              <Paper
                key={trip.id}
                stock="card"
                fastener="clip"
                fastenerTone="steel"
                tilt={false}
                seed={`trip-card-${trip.id}`}
                className="p-5 pt-6"
              >
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-dashed border-pencil-mark/60 pb-4 lg:flex-row lg:items-center">
                  <div className="flex items-start gap-3">
                    {!isClaimReadOnly && !activeClaim && (
                      <input
                        type="checkbox"
                        checked={selectedTripIds.includes(trip.id)}
                        onChange={() => toggleSelectTrip(trip.id)}
                        className="mt-1 h-4 w-4 accent-marker"
                        title="勾选加入报销单或合并行程"
                      />
                    )}
                    <div>
                      {isEditingName && !isClaimReadOnly ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            type="text"
                            value={editingTrip.name}
                            onChange={(e) => setEditingTrip({ ...editingTrip, name: e.target.value })}
                            className="h-8 w-52 text-xs font-bold"
                          />
                          <Input
                            type="text"
                            value={editingTrip.notes}
                            onChange={(e) => setEditingTrip({ ...editingTrip, notes: e.target.value })}
                            placeholder="备注说明..."
                            className="h-8 w-52 text-xs"
                          />
                          <Button
                            type="button"
                            size="xs"
                            variant="default"
                            onClick={() => {
                              handleRename(trip.id, editingTrip.name, editingTrip.notes);
                              setEditingTrip(null);
                            }}
                          >
                            保存
                          </Button>
                          <Button type="button" size="xs" variant="outline" onClick={() => setEditingTrip(null)}>
                            取消
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-script text-lg font-bold text-ink">{trip.name}</h3>
                          {!isClaimReadOnly && (
                            <button
                              type="button"
                              onClick={() => setEditingTrip({ id: trip.id, name: trip.name, notes: trip.notes })}
                              className="rounded p-1 text-ink-muted hover:bg-hi/30 hover:text-ink"
                              title="重命名或添加备注"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                        <span className="ll-num font-mono font-semibold">
                          {trip.departDate} ~ {trip.returnDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={trip.isRoundTrip ? 'font-bold text-ink-you' : ''}>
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

                  {/* Stepper & Adjustment */}
                  {!isClaimReadOnly && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 rounded border border-pencil-mark/60 bg-slip px-2.5 py-1 text-xs">
                        <span className="text-ink-muted">补贴天数:</span>
                        <button
                          type="button"
                          onClick={() => handleChangeDays(trip.id, trip.travelDays - 1)}
                          className="rounded p-0.5 text-ink hover:bg-hi/40"
                          title="减少 1 天"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={trip.travelDays}
                          onChange={(e) => handleChangeDays(trip.id, Number(e.target.value))}
                          className="ll-num font-mono w-10 bg-transparent text-center font-bold text-ink-you focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleChangeDays(trip.id, trip.travelDays + 1)}
                          className="rounded p-0.5 text-ink hover:bg-hi/40"
                          title="增加 1 天"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        seed={`adj-btn-${trip.id}`}
                        onClick={() => openSubsidyAdjust(trip)}
                        className="h-8 px-3 text-xs"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        调整补贴总费用
                      </Button>
                    </div>
                  )}
                </div>

                {trip.needsReview && trip.reviewReasons.length > 0 && !isClaimReadOnly && (
                  <Alert variant="note" className="mt-3 px-4 py-2.5">
                    <AlertCircle className="h-4 w-4 text-orange-text" />
                    <AlertDescription className="text-xs">
                      待确认提示：{trip.reviewReasons.join('；')}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left: Kraft Train Tickets & Attached Invoices */}
                  <div className="space-y-3 lg:col-span-7">
                    <div className="text-xs font-bold text-ink-muted">车次客票与关联票据</div>

                    {trip.trainLegs.length > 0 && (
                      <div className="space-y-2.5">
                        {trip.trainLegs.map((leg, idx) => (
                          <Ticket
                            key={leg.invoiceId}
                            stock="kraft"
                            stub="end"
                            stubWidth={96}
                            tilt={false}
                            seed={`leg-${leg.invoiceId}`}
                            className="min-h-16 max-w-none"
                          >
                            <TicketBody className="px-4 py-2.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="ll-num font-mono font-bold text-ink-you">
                                  {leg.trainNo || '车次'}
                                </span>
                                <span className="text-ink-muted">({leg.direction})</span>
                                <span className="font-bold text-ink">
                                  {leg.departStation || leg.departCity}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-pencil-text" />
                                <span className="font-bold text-ink">
                                  {leg.arriveStation || leg.arriveCity}
                                </span>
                              </div>
                              <TicketDescription className="ll-num font-mono text-[11px] text-ink-soft">
                                {leg.departDate} {leg.departTime} {leg.seatClass ? `· ${leg.seatClass}` : ''}
                              </TicketDescription>
                            </TicketBody>
                            <TicketStub className="gap-0.5 py-2">
                              <TicketNumber className="text-sm font-bold">
                                ¥{leg.amount.toFixed(2)}
                              </TicketNumber>
                              {!isClaimReadOnly && !activeClaim && trip.trainLegs.length > 1 && idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onSplitTripLeg(trip.id, idx)}
                                  className="flex items-center gap-0.5 text-[11px] font-bold text-ink-soft hover:text-red"
                                  title="从此处拆分为独立行程"
                                >
                                  <Scissors className="h-3 w-3" />
                                  拆分
                                </button>
                              )}
                            </TicketStub>
                          </Ticket>
                        ))}
                      </div>
                    )}

                    <div className="divide-y divide-dashed divide-pencil-mark/50 rounded border border-pencil-mark/50 bg-slip/80">
                      {tripInvoices
                        .filter((inv) => inv.typeKey !== 'train')
                        .map((inv) => (
                          <div key={inv.id} className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs">
                            <button
                              type="button"
                              onClick={() => onPreviewInvoice(inv)}
                              className="min-w-0 flex-1 truncate text-left text-ink hover:text-ink-you"
                            >
                              <span className="font-bold">{inv.expenseCategoryLabel}</span>
                              <span className="mx-1.5 text-pencil-text">·</span>
                              <span className="ll-num font-mono text-ink-muted">{getInvoiceDate(inv)}</span>
                              <span className="mx-1.5 text-pencil-text">·</span>
                              <span>{getInvoiceTitleSummary(inv)}</span>
                            </button>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="ll-num font-mono font-bold text-ink">
                                ¥{getInvoiceAmount(inv).toFixed(2)}
                              </span>
                              {!isClaimReadOnly && !activeClaim && (
                                <button
                                  type="button"
                                  onClick={() => onAssignInvoiceToTrip(inv.id, '')}
                                  className="text-ink-muted hover:text-red"
                                  title="移出此行程"
                                >
                                  <Unlink className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      {tripInvoices.filter((i) => i.typeKey !== 'train').length === 0 && (
                        <div className="px-3.5 py-2.5 text-xs text-ink-muted">
                          暂无挂接的住宿或短途交通票据
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Ledger Sheet Expense & Subsidy Breakdown */}
                  <Paper
                    stock="paper"
                    rules="ledger"
                    tilt={false}
                    shadow="slip"
                    className="p-4 lg:col-span-5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-ink">
                      <span>费用与补贴核算明细</span>
                      <span className="flex items-center gap-1 font-medium text-green">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isClaimReadOnly ? '报销单已锁定' : '实时快照'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between text-ink-soft">
                        <span>火车费用</span>
                        <span className="ll-num font-mono">¥{trip.trainFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-ink-soft">
                        <span>短途交通费用</span>
                        <span className="ll-num font-mono">¥{trip.localTransportFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-ink-soft">
                        <span>住宿费用</span>
                        <span className="ll-num font-mono">¥{trip.hotelFee.toFixed(2)}</span>
                      </div>
                      {trip.otherFee > 0 && (
                        <div className="flex justify-between text-ink-soft">
                          <span>其他费用</span>
                          <span className="ll-num font-mono">¥{trip.otherFee.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-dashed border-pencil-mark pt-1.5 font-bold text-ink">
                        <span>票据实付小计</span>
                        <span className="ll-num font-mono">¥{trip.invoicePaidTotal.toFixed(2)}</span>
                      </div>

                      <div className="pt-2 text-[11px] font-bold text-ink-muted">
                        差旅补贴（{trip.travelDays} 天 ·{' '}
                        {trip.subsidySnapshot.dayCalcMode === 'calendar_inclusive' ? '含首尾自然日' : '24h满勤'}）
                      </div>
                      {trip.subsidySnapshot.breakdown.map((b) => (
                        <div key={b.itemId} className="flex justify-between text-ink-soft">
                          <span>
                            {b.name}（¥{b.dailyRate}/天 × {b.days}天）
                          </span>
                          <span className="ll-num font-mono">¥{b.subtotal.toFixed(2)}</span>
                        </div>
                      ))}
                      {trip.subsidySnapshot.adjustments.length > 0 && (
                        <div className="rounded bg-sticky-yellow/60 px-2 py-1 text-[11px] font-medium text-ink">
                          已人工核定总费用：¥
                          {trip.subsidySnapshot.adjustments[trip.subsidySnapshot.adjustments.length - 1].adjustedAmount.toFixed(2)}
                          （{trip.subsidySnapshot.adjustments[trip.subsidySnapshot.adjustments.length - 1].reason}）
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-ink-you">
                        <span>补贴合计</span>
                        <span className="ll-num font-mono">¥{trip.subsidyTotal.toFixed(2)}</span>
                      </div>

                      <div className="flex justify-between border-t border-dashed border-pencil-mark pt-2 text-sm font-bold text-ink">
                        <span>行程报销总费用</span>
                        <Highlight tone="yellow" cover="under" seed={`trip-grand-${trip.id}`}>
                          <span className="ll-num font-mono">¥{trip.grandTotal.toFixed(2)}</span>
                        </Highlight>
                      </div>
                    </div>
                  </Paper>
                </div>
              </Paper>
            );
          })}
        </div>
      )}

      {/* Unlinked Invoices Pool */}
      {unlinkedInvoices.length > 0 && (
        <Paper stock="sticky-orange" tilt={false} className="p-5">
          <h3 className="font-script text-base font-bold text-ink">
            未关联行程散票（{unlinkedInvoices.length} 张）
          </h3>
          <p className="mt-1 text-xs text-ink-soft">
            可手动指派归属到上方行程（也可在“票据工作台”直接拖拽至右侧行程便签绑定）
          </p>

          <div className="mt-4 divide-y divide-dashed divide-pencil-mark/60 rounded border border-pencil-mark/50 bg-slip/85">
            {unlinkedInvoices.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <span className="font-bold text-ink">
                    [{inv.expenseCategoryLabel}] {getInvoiceTitleSummary(inv)}
                  </span>
                  <span className="ll-num font-mono ml-2 text-ink-muted">
                    {getInvoiceDate(inv)} · ¥{getInvoiceAmount(inv).toFixed(2)}
                  </span>
                </div>

                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) onAssignInvoiceToTrip(inv.id, e.target.value);
                  }}
                  className="rounded border border-pencil-mark bg-paper px-2.5 py-1 text-xs text-ink"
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
        </Paper>
      )}

      {/* Subsidy Adjustment Modal */}
      {adjustModalTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog">
          <Paper stock="card" tape="both" tilt={false} className="w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-script text-lg font-bold text-ink">调整行程补贴总费用</h3>
              <button
                type="button"
                onClick={() => setAdjustModalTrip(null)}
                className="rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              行程：{adjustModalTrip.name}（按 {adjustModalTrip.travelDays} 天计算原值：¥
              {adjustModalTrip.subsidySnapshot.calculatedTotal.toFixed(2)}）
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-ink">调整后补贴总费用（元）</label>
                <Input
                  type="number"
                  step="0.01"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  className="ll-num font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-ink">调整备注（留痕记录）</label>
                <Input
                  type="text"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="例如：含客户接待免餐扣减 1 天餐补"
                  className="text-sm"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setAdjustModalTrip(null)}>
                取消
              </Button>
              <Button type="button" variant="default" size="sm" onClick={submitSubsidyAdjust}>
                确认调整并留痕
              </Button>
            </div>
          </Paper>
        </div>
      )}

      {/* Create Claim Modal */}
      {createClaimModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog">
          <Paper stock="card" tape="both" tilt={false} className="w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-script text-lg font-bold text-ink">生成差旅报销单</h3>
              <button
                type="button"
                onClick={() => setCreateClaimModalOpen(false)}
                className="rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              系统将锁定所选行程与补贴明细生成正式报销单据，并自动将行程同步至“差旅台账”。
            </p>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-bold text-ink">报销单名称</label>
              <Input
                type="text"
                value={claimTitleInput}
                onChange={(e) => setClaimTitleInput(e.target.value)}
                className="text-sm"
              />
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateClaimModalOpen(false)}>
                取消
              </Button>
              <Button type="button" variant="default" size="sm" onClick={confirmCreateClaim}>
                确认生成报销单
              </Button>
            </div>
          </Paper>
        </div>
      )}
    </div>
  );
};

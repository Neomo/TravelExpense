import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileCheck2,
  Search,
  Trash2,
} from 'lucide-react';
import { ReimbursementClaim, TicketTypeSchema } from '../../types/domain';
import { ClaimsChartsSection } from '../ClaimsChartsSection';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Stamp } from '@/src/components/ui/stamp';
import { StickyNote, StickyNoteContent, StickyNoteFooter } from '@/src/components/ui/sticky-note';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';

interface LooseleafClaimsLedgerViewProps {
  claims: ReimbursementClaim[];
  schemas?: TicketTypeSchema[];
  onViewClaimTrips: (claimId: string) => void;
  onExportClaim: (claimId: string) => void;
  onUpdateClaimStatus: (claimId: string, status: ReimbursementClaim['status']) => void;
  onDeleteClaim: (claimId: string) => void;
  onNotify?: (msg: string) => void;
}

export const LooseleafClaimsLedgerView: React.FC<LooseleafClaimsLedgerViewProps> = ({
  claims,
  schemas,
  onViewClaimTrips,
  onExportClaim,
  onUpdateClaimStatus,
  onDeleteClaim,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q) {
        const tripNames = c.trips.map((t) => t.name).join(' ');
        const hay = `${c.claimNo} ${c.title} ${tripNames} ${c.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [claims, searchQuery, statusFilter]);

  const selectedClaim = useMemo(
    () => filteredClaims.find((c) => c.id === selectedClaimId) || null,
    [filteredClaims, selectedClaimId]
  );

  const totals = useMemo(() => {
    let paid = 0;
    let subsidy = 0;
    let grand = 0;
    let invCount = 0;
    for (const c of claims) {
      paid += c.invoicePaidTotal;
      subsidy += c.subsidyTotal;
      grand += c.grandTotal;
      invCount += c.invoiceCount;
    }
    return { count: claims.length, paid, subsidy, grand, invCount };
  }, [claims]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">报销单据总数</div>
          <div className="ll-num font-mono mt-1.5 text-2xl font-bold text-ink">
            {totals.count} <span className="text-xs font-normal text-ink-muted">张</span>
          </div>
        </Paper>

        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">累计报销票据</div>
          <div className="ll-num font-mono mt-1.5 text-2xl font-bold text-ink">
            {totals.invCount} <span className="text-xs font-normal text-ink-muted">张</span>
          </div>
        </Paper>

        <Paper stock="card" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">累计票据实付 / 补贴</div>
          <div className="ll-num font-mono mt-1.5 text-lg font-bold text-ink">
            ¥{totals.paid.toFixed(2)}{' '}
            <span className="text-xs font-bold text-ink-you">+ ¥{totals.subsidy.toFixed(2)}</span>
          </div>
        </Paper>

        <StickyNote color="green" tilt={false} seed="claims-kpi-total" className="min-h-0 w-full p-4 pt-5">
          <StickyNoteContent>
            <div className="font-hand text-xs font-medium text-ink-soft">累计报销总金额</div>
            <div className="ll-num font-mono mt-1 text-2xl font-bold text-ink-you">
              ¥{totals.grand.toFixed(2)}
            </div>
          </StickyNoteContent>
          <StickyNoteFooter className="pt-1 text-[11px]">独立归档账簿</StickyNoteFooter>
        </StickyNote>
      </div>

      {/* Main Ledger Book */}
      <Paper
        stock="paper"
        rules="ledger"
        fastener="binder-clip"
        tilt={false}
        seed="claims-ledger-book"
        className="p-5 pt-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-pencil-mark/60 pb-4">
          <div>
            <h2 className="font-script text-lg font-bold text-ink">报销台账（历史报销单据）</h2>
            <p className="mt-1 text-xs text-ink-soft">
              所有已生成的正式差旅报销单据独立归档保存 · 点击任意行可在下方仅展示该报销单的可视化图表
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-pencil-text" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索单号、名称、行程..."
                seed="claims-search"
                className="h-8 pl-7 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded border border-pencil-mark bg-slip px-2.5 text-xs text-ink"
            >
              <option value="all">全部状态</option>
              <option value="待报销">待报销</option>
              <option value="已提交">已提交</option>
              <option value="已打款">已打款</option>
              <option value="已归档">已归档</option>
            </select>
          </div>
        </div>

        {filteredClaims.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <FileCheck2 className="h-10 w-10 text-pencil-mark" />
            <p className="mt-3 font-script text-base font-bold text-ink">
              {claims.length === 0 ? '尚未生成任何报销单据' : '当前筛选条件下无匹配报销单'}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              请在“行程编组与补贴”页面核对行程与补贴后，点击“一键添加到报销单”。
            </p>
          </div>
        ) : (
          <div className="mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>报销单号</TableHead>
                  <TableHead>报销单名称与包含行程</TableHead>
                  <TableHead>生成时间</TableHead>
                  <TableHead className="text-right">票据 / 天数</TableHead>
                  <TableHead className="text-right">票据实付</TableHead>
                  <TableHead className="text-right">补贴合计</TableHead>
                  <TableHead className="text-right">报销总金额</TableHead>
                  <TableHead>状态印章</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClaims.map((c) => {
                  const isSelected = selectedClaim?.id === c.id;
                  return (
                    <TableRow
                      key={c.id}
                      onClick={() => setSelectedClaimId((prev) => (prev === c.id ? null : c.id))}
                      aria-selected={isSelected}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-hi/35 hover:bg-hi/45' : 'hover:bg-hi/15'
                      }`}
                    >
                      <TableCell className="ll-num font-mono text-xs font-bold text-ink-you">
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="looseleaf-selected-claim"
                            checked={isSelected}
                            onChange={() => {}}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedClaimId((prev) => (prev === c.id ? null : c.id));
                            }}
                            aria-label={`选择报销单 ${c.claimNo}`}
                            className="h-3.5 w-3.5 cursor-pointer accent-ink-you"
                          />
                          <span>{c.claimNo}</span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        <div className="truncate text-xs font-bold text-ink">{c.title}</div>
                        <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                          {c.trips.map((t) => t.name).join('；')}
                        </div>
                      </TableCell>
                      <TableCell className="ll-num font-mono text-xs text-ink-soft">
                        {c.createdAt.slice(0, 10)}
                      </TableCell>
                      <TableCell className="ll-num font-mono text-right text-xs text-ink-soft">
                        {c.invoiceCount}张 / {c.travelDays}天
                      </TableCell>
                      <TableCell className="ll-num font-mono text-right text-xs">
                        ¥{c.invoicePaidTotal.toFixed(2)}
                      </TableCell>
                      <TableCell className="ll-num font-mono text-right text-xs font-bold text-ink-you">
                        ¥{c.subsidyTotal.toFixed(2)}
                      </TableCell>
                      <TableCell className="ll-num font-mono text-right text-xs font-bold text-ink">
                        ¥{c.grandTotal.toFixed(2)}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <Stamp
                            text={c.status}
                            ink={c.status === '已打款' ? 'green' : c.status === '已归档' ? 'ink-you' : 'red'}
                            size={52}
                            tilt={-6}
                            seed={`stamp-claim-${c.id}-${c.status}`}
                          />
                          <select
                            value={c.status}
                            onChange={(e) =>
                              onUpdateClaimStatus(c.id, e.target.value as ReimbursementClaim['status'])
                            }
                            className="rounded border border-pencil-mark bg-slip px-2 py-1 text-xs text-ink"
                          >
                            <option value="待报销">待报销</option>
                            <option value="已提交">已提交</option>
                            <option value="已打款">已打款</option>
                            <option value="已归档">已归档</option>
                          </select>
                        </div>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            seed={`claim-view-${c.id}`}
                            onClick={() => onViewClaimTrips(c.id)}
                            title="在行程编组与补贴页面查看/更新此报销单"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            行程详情
                          </Button>
                          <Button
                            type="button"
                            variant="default"
                            size="xs"
                            seed={`claim-exp-${c.id}`}
                            onClick={() => onExportClaim(c.id)}
                            title="导出此报销单"
                          >
                            <Download className="h-3.5 w-3.5" />
                            导出
                          </Button>
                          <button
                            type="button"
                            onClick={() => onDeleteClaim(c.id)}
                            className="rounded p-1 text-ink-muted hover:bg-red/10 hover:text-red"
                            title="删除报销单"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* Visualization Charts Below Claims Table */}
      <ClaimsChartsSection
        claims={filteredClaims}
        selectedClaim={selectedClaim}
        onSelectClaim={setSelectedClaimId}
        schemas={schemas}
        variant="looseleaf"
        onNotify={onNotify}
      />
    </div>
  );
};

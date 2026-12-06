import React, { useMemo, useState } from 'react';
import {
  Edit2,
  LayoutGrid,
  List,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  InvoiceLedgerRecord,
  ReimbursementClaim,
  TicketTypeSchema,
} from '../../types/domain';
import { getSchemaMeta } from '../../services/typeRegistry';
import { ReconstructedTicketVisual } from '../ReconstructedTicketVisual';
import { InvoiceLedgerEditModal } from '../InvoiceLedgerEditModal';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { StickyNote, StickyNoteContent, StickyNoteFooter } from '@/src/components/ui/sticky-note';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';

interface LooseleafInvoiceLedgerViewProps {
  invoiceLedger: InvoiceLedgerRecord[];
  schemas: TicketTypeSchema[];
  claims: ReimbursementClaim[];
  workspaceInvoiceCount: number;
  onSaveRecord: (updated: InvoiceLedgerRecord) => void;
  onDeleteRecord: (id: string) => void;
  onSyncFromWorkspace: () => void;
}

function getRecordDate(rec: InvoiceLedgerRecord): string {
  return String(
    rec.fields.departDate ||
      rec.fields.checkInDate ||
      rec.fields.issueDate ||
      rec.createdAt.slice(0, 10)
  );
}

function getRecordAmount(rec: InvoiceLedgerRecord): number {
  return Number(rec.fields.amount || 0);
}

function getRecordSummary(rec: InvoiceLedgerRecord): string {
  if (rec.typeKey === 'train') {
    const dep = rec.fields.departStation || '?';
    const arr = rec.fields.arriveStation || '?';
    const no = rec.fields.trainNo || '';
    return `${dep} → ${arr} ${no}`.trim();
  }
  if (rec.typeKey === 'hotel') {
    return `${rec.fields.sellerName || '住宿服务'} (${rec.fields.nights || 1}晚)`;
  }
  return String(rec.fields.sellerName || rec.fields.remarks || rec.fileName);
}

export const LooseleafInvoiceLedgerView: React.FC<LooseleafInvoiceLedgerViewProps> = ({
  invoiceLedger,
  schemas,
  claims,
  workspaceInvoiceCount,
  onSaveRecord,
  onDeleteRecord,
  onSyncFromWorkspace,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [claimFilter, setClaimFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [editingRecord, setEditingRecord] = useState<InvoiceLedgerRecord | null>(null);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...invoiceLedger]
      .filter((r) => {
        if (typeFilter !== 'all' && r.typeKey !== typeFilter) return false;
        if (claimFilter === 'unclaimed' && r.claimId) return false;
        if (claimFilter !== 'all' && claimFilter !== 'unclaimed' && r.claimId !== claimFilter) {
          return false;
        }
        const d = getRecordDate(r);
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        if (q) {
          const hay = [
            r.ticketId,
            r.fileName,
            r.claimNo || '',
            r.tripName || '',
            r.normalizedCity || '',
            r.expenseCategoryLabel,
            ...Object.values(r.fields).map((v) => String(v ?? '')),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => getRecordDate(b).localeCompare(getRecordDate(a)) || b.updatedAt.localeCompare(a.updatedAt));
  }, [invoiceLedger, searchQuery, typeFilter, claimFilter, dateFrom, dateTo]);

  const stats = useMemo(() => {
    let totalAmount = 0;
    let trainCount = 0;
    let trainAmount = 0;
    let otherTravelCount = 0;
    let otherTravelAmount = 0;
    for (const r of filteredRecords) {
      const amt = getRecordAmount(r);
      totalAmount += amt;
      if (r.typeKey === 'train') {
        trainCount += 1;
        trainAmount += amt;
      } else {
        otherTravelCount += 1;
        otherTravelAmount += amt;
      }
    }
    return {
      count: filteredRecords.length,
      totalAmount,
      trainCount,
      trainAmount,
      otherTravelCount,
      otherTravelAmount,
    };
  }, [filteredRecords]);

  const hasActiveFilter = Boolean(searchQuery || typeFilter !== 'all' || claimFilter !== 'all' || dateFrom || dateTo);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">归档票据总数</div>
          <div className="ll-num font-mono mt-1.5 text-2xl font-bold text-ink">
            {stats.count} <span className="text-xs font-normal text-ink-muted">张</span>
          </div>
        </Paper>

        <Paper stock="slip" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">铁路电子客票</div>
          <div className="ll-num font-mono mt-1.5 text-lg font-bold text-ink">
            {stats.trainCount} 张{' '}
            <span className="text-xs font-bold text-ink-you">¥{stats.trainAmount.toFixed(2)}</span>
          </div>
        </Paper>

        <Paper stock="card" tilt={false} className="p-4">
          <div className="text-xs font-medium text-ink-soft">交通 / 住宿 / 其他</div>
          <div className="ll-num font-mono mt-1.5 text-lg font-bold text-ink">
            {stats.otherTravelCount} 张{' '}
            <span className="text-xs font-bold text-ink-soft">¥{stats.otherTravelAmount.toFixed(2)}</span>
          </div>
        </Paper>

        <StickyNote color="yellow" tilt={false} seed="inv-ledger-total" className="min-h-0 w-full p-4 pt-5">
          <StickyNoteContent>
            <div className="font-hand text-xs font-medium text-ink-soft">票据台账总金额</div>
            <div className="ll-num font-mono mt-1 text-2xl font-bold text-ink-you">
              ¥{stats.totalAmount.toFixed(2)}
            </div>
          </StickyNoteContent>
          <StickyNoteFooter className="pt-1 text-[11px]">无原件结构化还原</StickyNoteFooter>
        </StickyNote>
      </div>

      {/* Main Looseleaf Ledger Paper */}
      <Paper
        stock="paper"
        rules="ledger"
        fastener="binder-clip"
        tilt={false}
        seed="invoice-ledger-book"
        className="p-5 pt-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-pencil-mark/60 pb-4">
          <div>
            <h2 className="font-script text-lg font-bold text-ink">票据台账（票面拟真归档簿）</h2>
            <p className="mt-1 text-xs text-ink-soft">
              系统为每张已识别票据分配唯一票据ID，丢弃原始影像文件，纯由识别字段还原真实票面；编辑后将自动同步所属行程与报销单
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {workspaceInvoiceCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                seed="sync-ws-inv-ledger"
                onClick={onSyncFromWorkspace}
                className="text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                同步工作台 ({workspaceInvoiceCount})
              </Button>
            )}

            <div className="flex rounded border border-pencil-mark/60 bg-slip p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'cards' ? 'bg-hi/65 font-bold text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                票样还原
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'table' ? 'bg-hi/65 font-bold text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                明细列表
              </button>
            </div>
          </div>
        </div>

        {/* Fast Search & Filter Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[230px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-pencil-text" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜票据ID、单号、站名、车次、商户..."
              seed="inv-ledger-search"
              className="h-8 pl-7 text-xs"
            />
          </div>

          <select
            value={claimFilter}
            onChange={(e) => setClaimFilter(e.target.value)}
            className="h-8 rounded border border-pencil-mark bg-slip px-2.5 text-xs text-ink"
          >
            <option value="all">全部报销单范围</option>
            <option value="unclaimed">尚未入报销单</option>
            {claims.map((c) => (
              <option key={c.id} value={c.id}>
                {c.claimNo} · {c.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="开始日期"
              className="ll-num font-mono h-8 rounded border border-pencil-mark bg-slip px-2 text-xs text-ink"
            />
            <span className="text-ink-muted">~</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="结束日期"
              className="ll-num font-mono h-8 rounded border border-pencil-mark bg-slip px-2 text-xs text-ink"
            />
          </div>

          {hasActiveFilter && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              seed="reset-inv-filter"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('all');
                setClaimFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
            >
              清空筛选
            </Button>
          )}
        </div>

        {/* Type Filter Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`whitespace-nowrap rounded border px-3 py-1 text-xs font-medium transition-colors ${
              typeFilter === 'all'
                ? 'border-ink-you bg-ink-you text-white'
                : 'border-pencil-mark/60 bg-slip text-ink-soft hover:text-ink'
            }`}
          >
            全部类型 ({invoiceLedger.length})
          </button>
          {schemas
            .filter((s) => s.enabled)
            .map((s) => {
              const cnt = invoiceLedger.filter((r) => r.typeKey === s.typeKey).length;
              return (
                <button
                  key={s.typeKey}
                  type="button"
                  onClick={() => setTypeFilter(s.typeKey)}
                  className={`whitespace-nowrap rounded border px-3 py-1 text-xs font-medium transition-colors ${
                    typeFilter === s.typeKey
                      ? 'border-ink-you bg-ink-you text-white'
                      : 'border-pencil-mark/60 bg-slip text-ink-soft hover:text-ink'
                  }`}
                >
                  {s.displayName} ({cnt})
                </button>
              );
            })}
          {invoiceLedger.some((r) => r.typeKey === 'unclassified') && (
            <button
              type="button"
              onClick={() => setTypeFilter('unclassified')}
              className={`whitespace-nowrap rounded border px-3 py-1 text-xs font-medium transition-colors ${
                typeFilter === 'unclassified'
                  ? 'border-ink-you bg-ink-you text-white'
                  : 'border-pencil-mark/60 bg-slip text-ink-soft hover:text-ink'
              }`}
            >
              其他/待分类
            </button>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Receipt className="h-10 w-10 text-pencil-mark" />
            <p className="mt-3 font-script text-base font-bold text-ink">
              {invoiceLedger.length === 0 ? '票据台账尚无归档记录' : '当前筛选条件下无匹配票据'}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              上传识别票据或生成报销单后，所有票据将自动分配唯一ID并在此还原经典票样。
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {filteredRecords.map((rec) => {
              const meta = getSchemaMeta(schemas, rec.typeKey);
              return (
                <Paper
                  key={rec.id}
                  stock="slip"
                  tilt={false}
                  seed={`inv-card-${rec.id}`}
                  className="flex flex-col justify-between p-3.5"
                >
                  {/* Clean Unboxed Metadata */}
                  <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate text-ink-soft">
                      <span className="ll-num font-mono font-bold text-ink-you">{rec.ticketId}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{meta.expenseCategoryLabel}</span>
                    </div>
                    <span className="ll-num shrink-0 font-mono text-[11px] text-ink-muted">
                      {rec.claimNo || '未入报销单'}
                    </span>
                  </div>

                  {/* Frontend Reconstructed Visual */}
                  <div
                    onClick={() => setEditingRecord(rec)}
                    className="cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
                    title="点击查看详情或编辑字段"
                  >
                    <ReconstructedTicketVisual ticket={rec} schemas={schemas} compact />
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="truncate text-[11px] text-ink-muted">
                      行程：{rec.tripName || '未关联行程'}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        seed={`inv-edit-${rec.id}`}
                        onClick={() => setEditingRecord(rec)}
                      >
                        <Edit2 className="h-3 w-3" />
                        编辑
                      </Button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="rounded p-1 text-ink-muted hover:bg-red/10 hover:text-red"
                        title="从票据台账移除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </Paper>
              );
            })}
          </div>
        ) : (
          <div className="mt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>唯一票据ID</TableHead>
                  <TableHead>类型与费用类别</TableHead>
                  <TableHead>日期</TableHead>
                  <TableHead>核心摘要</TableHead>
                  <TableHead className="text-right">金额</TableHead>
                  <TableHead>所属行程</TableHead>
                  <TableHead>所属报销单</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.map((rec) => {
                  const meta = getSchemaMeta(schemas, rec.typeKey);
                  return (
                    <TableRow
                      key={rec.id}
                      onClick={() => setEditingRecord(rec)}
                      className="cursor-pointer hover:bg-hi/20"
                    >
                      <TableCell className="ll-num font-mono text-xs font-bold text-ink-you">
                        {rec.ticketId}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-bold text-ink">{meta.displayName}</div>
                        <div className="text-[11px] text-ink-muted">{meta.expenseCategoryLabel}</div>
                      </TableCell>
                      <TableCell className="ll-num font-mono text-xs text-ink-soft">
                        {getRecordDate(rec)}
                      </TableCell>
                      <TableCell className="max-w-[240px] truncate text-xs text-ink">
                        {getRecordSummary(rec)}
                      </TableCell>
                      <TableCell className="ll-num font-mono text-right text-xs font-bold text-ink">
                        ¥{getRecordAmount(rec).toFixed(2)}
                      </TableCell>
                      <TableCell className="max-w-[180px] truncate text-xs text-ink-soft">
                        {rec.tripName || '未关联'}
                      </TableCell>
                      <TableCell className="ll-num font-mono text-xs text-ink-soft">
                        {rec.claimNo || '未入单'}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            seed={`inv-tbl-edit-${rec.id}`}
                            onClick={() => setEditingRecord(rec)}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            还原/编辑
                          </Button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            className="rounded p-1 text-ink-muted hover:bg-red/10 hover:text-red"
                            title="移除"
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

      {/* Live Ticket Reconstruction & Edit Modal */}
      <InvoiceLedgerEditModal
        record={editingRecord}
        schemas={schemas}
        variant="looseleaf"
        onClose={() => setEditingRecord(null)}
        onSave={onSaveRecord}
      />
    </div>
  );
};

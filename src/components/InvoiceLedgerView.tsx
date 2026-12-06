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
} from '../types/domain';
import { getSchemaMeta } from '../services/typeRegistry';
import { ReconstructedTicketVisual } from './ReconstructedTicketVisual';
import { InvoiceLedgerEditModal } from './InvoiceLedgerEditModal';

interface InvoiceLedgerViewProps {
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

export const InvoiceLedgerView: React.FC<InvoiceLedgerViewProps> = ({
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
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">归档票据总数</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {stats.count} <span className="text-xs font-normal text-slate-500">张</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">铁路电子客票</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            {stats.trainCount} 张{' '}
            <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
              ¥{stats.trainAmount.toFixed(2)}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">交通 / 住宿 / 其他</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            {stats.otherTravelCount} 张{' '}
            <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
              ¥{stats.otherTravelAmount.toFixed(2)}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">票据台账总金额</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-blue-600 dark:text-blue-400">
            ¥{stats.totalAmount.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Main Card Container */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              票据台账（无原件结构化拟真还原）
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              仅保存识别后的结构化字段与唯一票据ID，不保留原始影像或PDF文件；修改票据将自动同步更新所属行程与报销单
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {workspaceInvoiceCount > 0 && (
              <button
                type="button"
                onClick={onSyncFromWorkspace}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                同步工作台票据 ({workspaceInvoiceCount})
              </button>
            )}

            <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                票样还原
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                明细表格
              </button>
            </div>
          </div>
        </div>

        {/* Multi-dimensional Search & Filter Controls */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[230px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜票据ID、报销单号、站名、车次、商户..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <select
            value={claimFilter}
            onChange={(e) => setClaimFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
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
              className="font-mono-num rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <span className="text-slate-400">~</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="结束日期"
              className="font-mono-num rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('all');
                setClaimFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              清空筛选
            </button>
          )}
        </div>

        {/* Type Filter Segmented Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              typeFilter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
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
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    typeFilter === s.typeKey
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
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
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                typeFilter === 'unclassified'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              其他/待分类
            </button>
          )}
        </div>

        {/* Content */}
        {filteredRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Receipt className="h-10 w-10 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
              {invoiceLedger.length === 0 ? '票据台账暂无记录' : '当前查找条件下无匹配票据'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              在“票据工作台”识别票据或点击“一键生成报销单”后，系统会自动生成唯一票据ID并归档至此，以拟真UI还原票面。
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {filteredRecords.map((rec) => {
              const meta = getSchemaMeta(schemas, rec.typeKey);
              return (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700"
                >
                  {/* Unboxed Metadata Header */}
                  <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate text-slate-600 dark:text-slate-400">
                      <span className="font-mono-num font-bold text-blue-700 dark:text-blue-400">
                        {rec.ticketId}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{meta.expenseCategoryLabel}</span>
                    </div>
                    <div className="shrink-0 font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                      {rec.claimNo || '未入报销单'}
                    </div>
                  </div>

                  {/* Frontend Reconstructed Visual Ticket */}
                  <div
                    onClick={() => setEditingRecord(rec)}
                    className="cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
                    title="点击查看详情或修改票据字段"
                  >
                    <ReconstructedTicketVisual ticket={rec} schemas={schemas} compact />
                  </div>

                  {/* Bottom Traceability & Actions */}
                  <div className="mt-3 flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      行程：{rec.tripName || '未关联行程'}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingRecord(rec)}
                        className="flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Edit2 className="h-3 w-3" />
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        title="从票据台账移除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="whitespace-nowrap px-3 py-3">唯一票据ID</th>
                  <th className="whitespace-nowrap px-3 py-3">类型与费用类别</th>
                  <th className="whitespace-nowrap px-3 py-3">日期</th>
                  <th className="whitespace-nowrap px-3 py-3">核心摘要</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">金额</th>
                  <th className="whitespace-nowrap px-3 py-3">所属行程</th>
                  <th className="whitespace-nowrap px-3 py-3">所属报销单</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((rec) => {
                  const meta = getSchemaMeta(schemas, rec.typeKey);
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setEditingRecord(rec)}
                      className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {rec.ticketId}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {meta.displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {meta.expenseCategoryLabel}
                        </div>
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {getRecordDate(rec)}
                      </td>
                      <td className="max-w-[240px] truncate px-3 py-3 text-xs text-slate-800 dark:text-slate-200">
                        {getRecordSummary(rec)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs font-bold text-slate-900 dark:text-slate-100">
                        ¥{getRecordAmount(rec).toFixed(2)}
                      </td>
                      <td className="max-w-[180px] truncate px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {rec.tripName || '未关联'}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {rec.claimNo || '未入单'}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingRecord(rec)}
                            className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            还原/编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                            title="移除"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* Live Ticket Reconstruction & Edit Modal */}
      <InvoiceLedgerEditModal
        record={editingRecord}
        schemas={schemas}
        variant="classic"
        onClose={() => setEditingRecord(null)}
        onSave={onSaveRecord}
      />
    </div>
  );
};

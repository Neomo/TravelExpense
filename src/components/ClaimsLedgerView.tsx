import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileCheck2,
  Search,
  Trash2,
} from 'lucide-react';
import { ReimbursementClaim, TicketTypeSchema } from '../types/domain';
import { ClaimsChartsSection } from './ClaimsChartsSection';

interface ClaimsLedgerViewProps {
  claims: ReimbursementClaim[];
  schemas?: TicketTypeSchema[];
  onViewClaimTrips: (claimId: string) => void;
  onExportClaim: (claimId: string) => void;
  onUpdateClaimStatus: (claimId: string, status: ReimbursementClaim['status']) => void;
  onDeleteClaim: (claimId: string) => void;
  onNotify?: (msg: string) => void;
}

export const ClaimsLedgerView: React.FC<ClaimsLedgerViewProps> = ({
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
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">报销单据总数</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {totals.count} <span className="text-xs font-normal text-slate-500">张</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计报销票据</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {totals.invCount} <span className="text-xs font-normal text-slate-500">张</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计票据实付 / 补贴</div>
          <div className="font-mono-num mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            ¥{totals.paid.toFixed(2)} <span className="text-xs font-normal text-blue-600">+ ¥{totals.subsidy.toFixed(2)}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">累计报销总金额</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-blue-600 dark:text-blue-400">
            ¥{totals.grand.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Claims Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              报销台账（历史报销单据）
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              所有已生成的正式差旅报销单据独立归档保存 · 点击任意行可在下方仅展示该报销单的可视化图表
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索单号、名称、行程..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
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
            <FileCheck2 className="h-10 w-10 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
              {claims.length === 0 ? '尚未生成任何报销单据' : '当前筛选条件下无匹配报销单'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              请在“行程编组与补贴”页面核对行程与补贴后，点击“一键添加到报销单”。
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="whitespace-nowrap px-3 py-3">报销单号</th>
                  <th className="whitespace-nowrap px-3 py-3">报销单名称与包含行程</th>
                  <th className="whitespace-nowrap px-3 py-3">生成时间</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">票据 / 天数</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">票据实付</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">补贴合计</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">报销总金额</th>
                  <th className="whitespace-nowrap px-3 py-3">状态</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredClaims.map((c) => {
                  const isSelected = selectedClaim?.id === c.id;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedClaimId((prev) => (prev === c.id ? null : c.id))}
                      aria-selected={isSelected}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/80 hover:bg-blue-50 dark:bg-blue-950/35 dark:hover:bg-blue-950/50'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs font-semibold text-blue-700 dark:text-blue-400">
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="classic-selected-claim"
                            checked={isSelected}
                            onChange={() => {}}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedClaimId((prev) => (prev === c.id ? null : c.id));
                            }}
                            aria-label={`选择报销单 ${c.claimNo}`}
                            className="h-3.5 w-3.5 cursor-pointer text-blue-600 focus:ring-blue-500"
                          />
                          <span>{c.claimNo}</span>
                        </div>
                      </td>
                      <td className="max-w-[260px] px-3 py-3">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {c.title}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {c.trips.map((t) => t.name).join('；')}
                        </div>
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {c.createdAt.slice(0, 10)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs text-slate-700 dark:text-slate-300">
                        {c.invoiceCount}张 / {c.travelDays}天
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs">
                        ¥{c.invoicePaidTotal.toFixed(2)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs text-blue-600 dark:text-blue-400">
                        ¥{c.subsidyTotal.toFixed(2)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3 text-right text-xs font-bold text-slate-900 dark:text-slate-100">
                        ¥{c.grandTotal.toFixed(2)}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-3 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={c.status}
                          onChange={(e) =>
                            onUpdateClaimStatus(c.id, e.target.value as ReimbursementClaim['status'])
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="待报销">待报销</option>
                          <option value="已提交">已提交</option>
                          <option value="已打款">已打款</option>
                          <option value="已归档">已归档</option>
                        </select>
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewClaimTrips(c.id)}
                            className="flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            title="在行程编组与补贴页面查看/更新此报销单"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            行程详情
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportClaim(c.id)}
                            className="flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700"
                            title="导出此报销单"
                          >
                            <Download className="h-3.5 w-3.5" />
                            导出
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClaim(c.id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                            title="删除报销单"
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

      {/* Visualization Charts Below Claims Table */}
      <ClaimsChartsSection
        claims={filteredClaims}
        selectedClaim={selectedClaim}
        onSelectClaim={setSelectedClaimId}
        schemas={schemas}
        variant="classic"
        onNotify={onNotify}
      />
    </div>
  );
};

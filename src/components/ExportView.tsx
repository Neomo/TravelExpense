import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Layers,
} from 'lucide-react';
import {
  InvoiceRecord,
  ReimbursementClaim,
  TicketTypeSchema,
  TripRecord,
} from '../types/domain';
import {
  exportInvoicesToExcel,
  generateInvoicesHtml,
  generateInvoicesMarkdown,
  generateReimbursementSummaryText,
  generateTableSvg,
  getInvoiceAmount,
  getInvoiceDate,
  triggerDownload,
} from '../services/exportService';
import { EXPENSE_CATEGORY_OPTIONS, getSchemaMeta } from '../services/typeRegistry';

interface ExportViewProps {
  workspaceInvoices: InvoiceRecord[];
  workspaceTrips: TripRecord[];
  claims: ReimbursementClaim[];
  selectedClaimId: string | null;
  onSelectClaimId: (claimId: string | null) => void;
  schemas: TicketTypeSchema[];
  onNotify: (msg: string) => void;
  chartRefs: {
    pieRef: React.RefObject<SVGSVGElement | null>;
    trendRef: React.RefObject<SVGSVGElement | null>;
    routeRef: React.RefObject<SVGSVGElement | null>;
  };
}

type ExportScope = 'all' | 'category' | 'trip';

function buildFallbackChartSvgs(invoices: InvoiceRecord[], trips: TripRecord[], schemas: TicketTypeSchema[]) {
  const map = new Map<string, number>();
  for (const inv of invoices) {
    const s = getSchemaMeta(schemas, inv.typeKey);
    map.set(s.expenseCategoryLabel, (map.get(s.expenseCategoryLabel) || 0) + getInvoiceAmount(inv));
  }
  const subTotal = trips.reduce((s, t) => s + t.subsidyTotal, 0);
  if (subTotal > 0) map.set('差旅补贴', subTotal);

  const colors = ['#2563EB', '#0D9488', '#D97706', '#6366F1', '#64748B'];
  const entries = Array.from(map.entries());
  const total = entries.reduce((s, [, v]) => s + v, 0);

  let barSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="190" viewBox="0 0 640 190">`;
  entries.forEach(([label, val], idx) => {
    const y = 16 + idx * 34;
    const w = total > 0 ? Math.max(4, Math.round((val / total) * 320)) : 4;
    barSvg += `<text x="8" y="${y + 16}" font-size="12" fill="#334155">${label}</text>`;
    barSvg += `<rect x="140" y="${y + 3}" width="${w}" height="18" rx="3" fill="${colors[idx % colors.length]}"/>`;
    barSvg += `<text x="${148 + w}" y="${y + 16}" font-size="12" font-family="monospace" fill="#0f172a">¥${val.toFixed(2)} (${total > 0 ? ((val / total) * 100).toFixed(1) : 0}%)</text>`;
  });
  barSvg += `</svg>`;

  const dayMap = new Map<string, number>();
  invoices.forEach((inv) => {
    const d = getInvoiceDate(inv);
    dayMap.set(d, (dayMap.get(d) || 0) + getInvoiceAmount(inv));
  });
  const days = Array.from(dayMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-10);
  const maxDay = Math.max(100, ...days.map((d) => d[1]));

  let trendSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="190" viewBox="0 0 640 190">`;
  days.forEach(([d, v], idx) => {
    const slotW = 580 / Math.max(1, days.length);
    const x = 30 + idx * slotW + slotW * 0.2;
    const barW = Math.min(34, slotW * 0.6);
    const h = Math.round((v / maxDay) * 120);
    trendSvg += `<rect x="${x}" y="${150 - h}" width="${barW}" height="${Math.max(2, h)}" rx="2" fill="#2563EB"/>`;
    trendSvg += `<text x="${x + barW / 2}" y="${144 - h}" font-size="10" font-family="monospace" text-anchor="middle" fill="#334155">¥${v.toFixed(0)}</text>`;
    trendSvg += `<text x="${x + barW / 2}" y="170" font-size="10" font-family="monospace" text-anchor="middle" fill="#64748B">${d.slice(5)}</text>`;
  });
  trendSvg += `</svg>`;

  return [
    { title: '各类费用金额与补贴占比', svgMarkup: barSvg },
    { title: '每日支出趋势', svgMarkup: trendSvg },
  ];
}

export const ExportView: React.FC<ExportViewProps> = ({
  workspaceInvoices,
  workspaceTrips,
  claims,
  selectedClaimId,
  onSelectClaimId,
  schemas,
  onNotify,
  chartRefs,
}) => {
  // Automatically show latest claim if claims exist and none explicitly selected
  const activeClaim = useMemo(() => {
    if (selectedClaimId === '__workspace__') return null;
    if (selectedClaimId) {
      return claims.find((c) => c.id === selectedClaimId) || claims[0] || null;
    }
    return claims[0] || null;
  }, [selectedClaimId, claims]);

  const baseInvoices = activeClaim ? activeClaim.invoices : workspaceInvoices;
  const baseTrips = activeClaim ? activeClaim.trips : workspaceTrips;

  const [scope, setScope] = useState<ExportScope>('all');
  const [selectedCategory, setSelectedCategory] = useState('train_fee');
  const [selectedTripId, setSelectedTripId] = useState(baseTrips[0]?.id || '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSelectedTripId(baseTrips[0]?.id || '');
  }, [activeClaim?.id, baseTrips]);

  const scopedData = useMemo(() => {
    const baseTitle = activeClaim ? `${activeClaim.claimNo}_${activeClaim.title}` : '当前工作区差旅报销汇总';
    if (scope === 'category') {
      const filteredInv = baseInvoices.filter((i) => i.expenseCategory === selectedCategory);
      const label = EXPENSE_CATEGORY_OPTIONS.find((c) => c.key === selectedCategory)?.label || selectedCategory;
      return { invoices: filteredInv, trips: [] as TripRecord[], title: `${baseTitle} - ${label}` };
    }
    if (scope === 'trip') {
      const targetTrip = baseTrips.find((t) => t.id === selectedTripId) || baseTrips[0];
      const filteredInv = targetTrip
        ? baseInvoices.filter((i) => targetTrip.invoiceIds.includes(i.id))
        : [];
      return {
        invoices: filteredInv,
        trips: targetTrip ? [targetTrip] : [],
        title: targetTrip ? `${baseTitle} - ${targetTrip.name}` : baseTitle,
      };
    }
    return { invoices: baseInvoices, trips: baseTrips, title: baseTitle };
  }, [scope, selectedCategory, selectedTripId, baseInvoices, baseTrips, activeClaim]);

  const summaryText = useMemo(
    () => generateReimbursementSummaryText(scopedData.invoices, scopedData.trips, schemas),
    [scopedData, schemas]
  );

  const collectChartMarkups = () => {
    if (!activeClaim) {
      const serializer = new XMLSerializer();
      const res: { title: string; svgMarkup: string }[] = [];
      const pairs: [React.RefObject<SVGSVGElement | null>, string][] = [
        [chartRefs.pieRef, '各类费用占比'],
        [chartRefs.trendRef, '每日支出趋势'],
        [chartRefs.routeRef, '行程路线图'],
      ];
      for (const [ref, title] of pairs) {
        if (ref.current) {
          res.push({ title, svgMarkup: serializer.serializeToString(ref.current) });
        }
      }
      if (res.length > 0) return res;
    }
    return buildFallbackChartSvgs(scopedData.invoices, scopedData.trips, schemas);
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      onNotify('已复制结构化报销明细到剪贴板');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('复制失败，请手动选中下方文本复制');
    }
  };

  const handleTableExport = (fmt: 'xlsx' | 'md' | 'html' | 'svg') => {
    if (scopedData.invoices.length === 0 && scopedData.trips.length === 0) {
      onNotify('当前导出范围暂无数据');
      return;
    }
    const baseName = scopedData.title.replace(/[\\/:*?"<>|]/g, '_');
    if (fmt === 'xlsx') {
      exportInvoicesToExcel(scopedData.invoices, scopedData.trips, schemas, `${baseName}.xlsx`);
      onNotify(`已导出 ${baseName}.xlsx`);
    } else if (fmt === 'md') {
      const md = generateInvoicesMarkdown(scopedData.invoices, scopedData.trips, schemas, scopedData.title);
      triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
      onNotify(`已导出 ${baseName}.md`);
    } else if (fmt === 'html') {
      const html = generateInvoicesHtml(scopedData.invoices, scopedData.trips, schemas, [], scopedData.title);
      triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
      onNotify(`已导出 ${baseName}.html`);
    } else {
      const svg = generateTableSvg(scopedData.invoices, scopedData.trips, schemas, [], scopedData.title);
      triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}.svg`);
      onNotify(`已导出 ${baseName}.svg`);
    }
  };

  const handleCombinedExport = (fmt: 'html' | 'md' | 'svg') => {
    if (scopedData.invoices.length === 0 && scopedData.trips.length === 0) {
      onNotify('当前导出范围暂无数据');
      return;
    }
    const charts = collectChartMarkups();
    const baseName = `${scopedData.title.replace(/[\\/:*?"<>|]/g, '_')}_组合包`;

    if (fmt === 'html') {
      const html = generateInvoicesHtml(scopedData.invoices, scopedData.trips, schemas, charts, scopedData.title);
      triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
      onNotify(`已导出整合报销包 ${baseName}.html`);
    } else if (fmt === 'md') {
      const md =
        generateInvoicesMarkdown(scopedData.invoices, scopedData.trips, schemas, scopedData.title) +
        '\n\n## 报销汇总文本\n\n```\n' +
        summaryText +
        '\n```\n';
      triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
      onNotify(`已导出整合报销包 ${baseName}.md`);
    } else {
      const svg = generateTableSvg(scopedData.invoices, scopedData.trips, schemas, charts, scopedData.title);
      triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}.svg`);
      onNotify(`已导出整合报销包 ${baseName}.svg`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Claim Source Switcher (Requirement #8: Auto-show latest claim, switch historical claims) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              导出与报销单中心
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeClaim
                ? `当前正在查看报销单：${activeClaim.claimNo} · ${activeClaim.title}（票据 ${activeClaim.invoiceCount} 张，实付 ¥${activeClaim.invoicePaidTotal.toFixed(2)} + 补贴 ¥${activeClaim.subsidyTotal.toFixed(2)} = 合计 ¥${activeClaim.grandTotal.toFixed(2)}）`
                : '当前正在查看尚未提交报销单的工作区草稿数据'}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">切换报销单：</span>
            <select
              value={activeClaim ? activeClaim.id : '__workspace__'}
              onChange={(e) => onSelectClaimId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none dark:text-slate-100"
            >
              {claims.map((c, idx) => (
                <option key={c.id} value={c.id} className="dark:bg-slate-900">
                  {c.claimNo} · {c.title} {idx === 0 ? '(最新)' : ''}
                </option>
              ))}
              <option value="__workspace__" className="dark:bg-slate-900">
                当前工作区草稿 ({workspaceInvoices.length} 张票据)
              </option>
            </select>
          </div>
        </div>

        {/* Scope Selector */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              整张报销单 ({baseInvoices.length}张)
            </button>
            <button
              type="button"
              onClick={() => setScope('category')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'category'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              单类费用
            </button>
            <button
              type="button"
              onClick={() => setScope('trip')}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'trip'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              单条行程
            </button>
          </div>

          {scope === 'category' && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {EXPENSE_CATEGORY_OPTIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          )}

          {scope === 'trip' && (
            <select
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {baseTrips.length === 0 ? (
                <option value="">暂无行程</option>
              ) : (
                baseTrips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.departDate})
                  </option>
                ))
              )}
            </select>
          )}
        </div>
      </div>

      {/* Export Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              表格数据导出
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            导出当前选定报销单范围的票据明细与补贴统计表
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleTableExport('xlsx')}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => handleTableExport('md')}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileText className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => handleTableExport('html')}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileCode2 className="h-4 w-4 text-blue-600" />
              HTML 网页 (.html)
            </button>
            <button
              type="button"
              onClick={() => handleTableExport('svg')}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4 text-amber-600" />
              矢量表格 (.svg)
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              组合资料一键整合导出（表格 + 图表 + 补贴明细）
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            将票据明细表、统计图表与补贴明细整合为一份归档文档，可直接粘贴或提交报销
          </p>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => handleCombinedExport('html')}
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <FileCode2 className="h-4 w-4" />
              整合 HTML
            </button>
            <button
              type="button"
              onClick={() => handleCombinedExport('svg')}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              整合 SVG
            </button>
            <button
              type="button"
              onClick={() => handleCombinedExport('md')}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileText className="h-4 w-4" />
              整合 Markdown
            </button>
          </div>
        </div>
      </div>

      {/* One-Click Reimbursement Summary Text */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              报销单结构化明细
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              汇总差旅信息、分项费用、票据实付与补贴合计，可直接复制粘贴至 OA / 报销审批单
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? '已复制明细' : '一键复制报销明细'}
          </button>
        </div>

        <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
          {summaryText}
        </pre>
      </div>
    </div>
  );
};

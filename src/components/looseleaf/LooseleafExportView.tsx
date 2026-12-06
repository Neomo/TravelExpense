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
} from '../../types/domain';
import {
  exportInvoicesToExcel,
  generateInvoicesHtml,
  generateInvoicesMarkdown,
  generateReimbursementSummaryText,
  generateTableSvg,
  getInvoiceAmount,
  getInvoiceDate,
  triggerDownload,
} from '../../services/exportService';
import { EXPENSE_CATEGORY_OPTIONS, getSchemaMeta } from '../../services/typeRegistry';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Stamp } from '@/src/components/ui/stamp';
import {
  Receipt,
  ReceiptBarcode,
  ReceiptDivider,
  ReceiptFooter,
  ReceiptHeader,
  ReceiptLine,
  ReceiptLines,
  ReceiptTotal,
} from '@/src/components/ui/receipt';

interface LooseleafExportViewProps {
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

  const colors = ['#2c4f9e', '#df6b3c', '#3b7a4b', '#a87f0c', '#c2412d'];
  const entries = Array.from(map.entries());
  const total = entries.reduce((s, [, v]) => s + v, 0);

  let barSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="190" viewBox="0 0 640 190">`;
  entries.forEach(([label, val], idx) => {
    const y = 16 + idx * 34;
    const w = total > 0 ? Math.max(4, Math.round((val / total) * 320)) : 4;
    barSvg += `<text x="8" y="${y + 16}" font-size="12" fill="#2a2420">${label}</text>`;
    barSvg += `<rect x="140" y="${y + 3}" width="${w}" height="18" rx="3" fill="${colors[idx % colors.length]}"/>`;
    barSvg += `<text x="${148 + w}" y="${y + 16}" font-size="12" font-family="monospace" fill="#2a2420">¥${val.toFixed(2)} (${total > 0 ? ((val / total) * 100).toFixed(1) : 0}%)</text>`;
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
    trendSvg += `<rect x="${x}" y="${150 - h}" width="${barW}" height="${Math.max(2, h)}" rx="2" fill="#2c4f9e"/>`;
    trendSvg += `<text x="${x + barW / 2}" y="${144 - h}" font-size="10" font-family="monospace" text-anchor="middle" fill="#2a2420">¥${v.toFixed(0)}</text>`;
    trendSvg += `<text x="${x + barW / 2}" y="170" font-size="10" font-family="monospace" text-anchor="middle" fill="#5a524a">${d.slice(5)}</text>`;
  });
  trendSvg += `</svg>`;

  return [
    { title: '各类费用金额与补贴占比', svgMarkup: barSvg },
    { title: '每日支出趋势', svgMarkup: trendSvg },
  ];
}

export const LooseleafExportView: React.FC<LooseleafExportViewProps> = ({
  workspaceInvoices,
  workspaceTrips,
  claims,
  selectedClaimId,
  onSelectClaimId,
  schemas,
  onNotify,
  chartRefs,
}) => {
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

  const receiptStats = useMemo(() => {
    let trainFee = 0;
    let transportFee = 0;
    let hotelFee = 0;
    let otherFee = 0;
    for (const inv of scopedData.invoices) {
      const amt = getInvoiceAmount(inv);
      if (inv.expenseCategory === 'train_fee') trainFee += amt;
      else if (inv.expenseCategory === 'local_transport_fee') transportFee += amt;
      else if (inv.expenseCategory === 'hotel_fee') hotelFee += amt;
      else otherFee += amt;
    }
    const subsidyTotal = scopedData.trips.reduce((s, t) => s + t.subsidyTotal, 0);
    const paidTotal = trainFee + transportFee + hotelFee + otherFee;
    return {
      trainFee,
      transportFee,
      hotelFee,
      otherFee,
      subsidyTotal,
      paidTotal,
      grandTotal: paidTotal + subsidyTotal,
    };
  }, [scopedData]);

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
      {/* Claim & Scope Selector Card */}
      <Paper stock="card" tape="corner" tilt={false} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-script text-lg font-bold text-ink">导出与报销凭单中心</h2>
            <p className="mt-1 text-xs text-ink-soft">
              {activeClaim
                ? `当前正在查看报销单：${activeClaim.claimNo} · ${activeClaim.title}（票据 ${activeClaim.invoiceCount} 张，实付 ¥${activeClaim.invoicePaidTotal.toFixed(2)} + 补贴 ¥${activeClaim.subsidyTotal.toFixed(2)} = 合计 ¥${activeClaim.grandTotal.toFixed(2)}）`
                : '当前正在查看尚未提交报销单的工作区草稿数据'}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded border border-pencil-mark/60 bg-slip px-3 py-1.5">
            <span className="text-xs text-ink-muted">切换报销单：</span>
            <select
              value={activeClaim ? activeClaim.id : '__workspace__'}
              onChange={(e) => onSelectClaimId(e.target.value)}
              className="bg-transparent text-xs font-bold text-ink focus:outline-none"
            >
              {claims.map((c, idx) => (
                <option key={c.id} value={c.id}>
                  {c.claimNo} · {c.title} {idx === 0 ? '(最新)' : ''}
                </option>
              ))}
              <option value="__workspace__">
                当前工作区草稿 ({workspaceInvoices.length} 张票据)
              </option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-dashed border-pencil-mark/60 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant={scope === 'all' ? 'default' : 'outline'}
              seed="exp-scope-all"
              onClick={() => setScope('all')}
            >
              整张报销单 ({baseInvoices.length}张)
            </Button>
            <Button
              type="button"
              size="xs"
              variant={scope === 'category' ? 'default' : 'outline'}
              seed="exp-scope-cat"
              onClick={() => setScope('category')}
            >
              单类费用
            </Button>
            <Button
              type="button"
              size="xs"
              variant={scope === 'trip' ? 'default' : 'outline'}
              seed="exp-scope-trip"
              onClick={() => setScope('trip')}
            >
              单条行程
            </Button>
          </div>

          {scope === 'category' && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-7 rounded border border-pencil-mark bg-slip px-2.5 text-xs text-ink"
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
              className="h-7 rounded border border-pencil-mark bg-slip px-2.5 text-xs text-ink"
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
      </Paper>

      {/* Main Layout: Export Cards + Summary Sheet (Left 8) + Live Looseleaf Receipt (Right 4) */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Paper stock="slip" tilt={false} className="p-5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-ink-you" />
                <h3 className="font-script text-base font-bold text-ink">表格数据导出</h3>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                导出当前选定报销单范围的票据明细与补贴统计表
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-exp-xlsx"
                  onClick={() => handleTableExport('xlsx')}
                  className="text-xs"
                >
                  <FileSpreadsheet className="h-4 w-4 text-green" />
                  Excel (.xlsx)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-exp-md"
                  onClick={() => handleTableExport('md')}
                  className="text-xs"
                >
                  <FileText className="h-4 w-4" />
                  Markdown
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-exp-html"
                  onClick={() => handleTableExport('html')}
                  className="text-xs"
                >
                  <FileCode2 className="h-4 w-4 text-ink-you" />
                  HTML 网页
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-exp-svg"
                  onClick={() => handleTableExport('svg')}
                  className="text-xs"
                >
                  <Download className="h-4 w-4 text-orange-text" />
                  矢量表格 SVG
                </Button>
              </div>
            </Paper>

            <Paper stock="graph" tilt={false} className="p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-ink-you" />
                <h3 className="font-script text-base font-bold text-ink">
                  组合资料一键整合导出
                </h3>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                将票据明细表、统计图表与补贴明细打包整合，适合直接审批归档
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  seed="ll-comb-html"
                  onClick={() => handleCombinedExport('html')}
                  className="text-xs"
                >
                  <FileCode2 className="h-4 w-4" />
                  整合 HTML
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-comb-svg"
                  onClick={() => handleCombinedExport('svg')}
                  className="text-xs"
                >
                  <Download className="h-4 w-4" />
                  整合 SVG
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  seed="ll-comb-md"
                  onClick={() => handleCombinedExport('md')}
                  className="text-xs"
                >
                  <FileText className="h-4 w-4" />
                  整合 MD
                </Button>
              </div>
            </Paper>
          </div>

          <Paper stock="paper" rules="ruled" tilt={false} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-script text-base font-bold text-ink">报销单结构化明细</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  汇总差旅信息、分项费用、票据实付与补贴合计，可直接复制粘贴至 OA 审批单
                </p>
              </div>
              <Button
                type="button"
                variant="default"
                size="sm"
                seed="ll-copy-summary"
                onClick={handleCopySummary}
                className="text-xs"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? '已复制明细' : '一键复制报销明细'}
              </Button>
            </div>

            <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap rounded border border-pencil-mark/50 bg-slip/85 p-4 font-mono text-xs leading-relaxed text-ink">
              {summaryText}
            </pre>
          </Paper>
        </div>

        {/* Right: Authentic Looseleaf Thermal Receipt Preview */}
        <div className="xl:sticky xl:top-20 xl:col-span-4">
          <Receipt
            ends="zig"
            tilt={false}
            seed={`ll-receipt-${activeClaim?.id || 'draft'}-${scope}`}
            className="w-full max-w-[330px] shadow-paper"
          >
            <ReceiptHeader>
              <div>差旅报销核算凭单</div>
              <div className="ll-num text-xs text-ink-muted">
                {activeClaim ? activeClaim.claimNo : 'WORKSPACE DRAFT'}
              </div>
              <div className="mt-2">
                <Stamp
                  text={activeClaim ? activeClaim.status : '草稿待核'}
                  ink={activeClaim?.status === '已打款' ? 'green' : activeClaim ? 'ink-you' : 'red'}
                  size={74}
                  tilt={-7}
                  seed={`rcpt-stamp-${activeClaim?.status || 'draft'}`}
                />
              </div>
            </ReceiptHeader>

            <ReceiptLines>
              <ReceiptLine qty={scopedData.invoices.length} price={`¥${receiptStats.trainFee.toFixed(2)}`}>
                火车客票费用
              </ReceiptLine>
              <ReceiptLine price={`¥${receiptStats.transportFee.toFixed(2)}`}>
                短途交通费用
              </ReceiptLine>
              <ReceiptLine price={`¥${receiptStats.hotelFee.toFixed(2)}`}>
                出差住宿费用
              </ReceiptLine>
              {receiptStats.otherFee > 0 && (
                <ReceiptLine price={`¥${receiptStats.otherFee.toFixed(2)}`}>其他费用</ReceiptLine>
              )}
              <ReceiptLine price={`¥${receiptStats.paidTotal.toFixed(2)}`}>
                <strong>票据实付小计</strong>
              </ReceiptLine>
              <ReceiptLine qty={scopedData.trips.length} price={`¥${receiptStats.subsidyTotal.toFixed(2)}`}>
                差旅补贴合计
              </ReceiptLine>
            </ReceiptLines>

            <ReceiptTotal
              label="报销合计"
              circled="red"
              seed={`rcpt-total-${receiptStats.grandTotal}`}
            >
              ¥{receiptStats.grandTotal.toFixed(2)}
            </ReceiptTotal>

            <ReceiptDivider />

            <ReceiptBarcode
              value={activeClaim ? activeClaim.claimNo : 'LOCAL-TRIP-CALC'}
              height={42}
            />

            <ReceiptFooter>
              本地离线核算 · 无数据上传
              <br />
              {scopedData.title}
            </ReceiptFooter>
          </Receipt>
        </div>
      </div>
    </div>
  );
};

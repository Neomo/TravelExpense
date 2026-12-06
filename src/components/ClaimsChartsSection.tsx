import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Download, Image as ImageIcon } from 'lucide-react';
import { ReimbursementClaim, TicketTypeSchema } from '../types/domain';
import {
  exportSvgElementToPng,
  exportSvgElementToSvg,
  getInvoiceAmount,
  getInvoiceDate,
} from '../services/exportService';
import { BUILTIN_TICKET_SCHEMAS, getSchemaMeta } from '../services/typeRegistry';

interface ClaimsChartsSectionProps {
  claims: ReimbursementClaim[];
  selectedClaim: ReimbursementClaim | null;
  onSelectClaim: (claimId: string | null) => void;
  schemas?: TicketTypeSchema[];
  variant?: 'classic' | 'looseleaf';
  onNotify?: (msg: string) => void;
}

const CLASSIC_PALETTE = ['#2563EB', '#0D9488', '#D97706', '#6366F1', '#E11D48', '#64748B'];
const LOOSELEAF_PALETTE = ['#2c4f9e', '#df6b3c', '#3b7a4b', '#a87f0c', '#c2412d', '#6b6660'];

export const ClaimsChartsSection: React.FC<ClaimsChartsSectionProps> = ({
  claims,
  selectedClaim,
  onSelectClaim,
  schemas = BUILTIN_TICKET_SCHEMAS,
  variant = 'classic',
  onNotify,
}) => {
  const isLL = variant === 'looseleaf';
  const palette = isLL ? LOOSELEAF_PALETTE : CLASSIC_PALETTE;

  const [includeSubsidy, setIncludeSubsidy] = useState(true);
  const [monthMode, setMonthMode] = useState<'expense' | 'created'>('expense');
  const [monthChartType, setMonthChartType] = useState<'bar' | 'line'>('bar');

  const totalChartRef = useRef<SVGSVGElement | null>(null);
  const categoryChartRef = useRef<SVGSVGElement | null>(null);
  const monthChartRef = useRef<SVGSVGElement | null>(null);

  const scopeClaims = useMemo(
    () => (selectedClaim ? [selectedClaim] : claims),
    [selectedClaim, claims]
  );

  // Aggregate summary metrics for current scope
  const summaryStats = useMemo(() => {
    let paid = 0;
    let subsidy = 0;
    let grand = 0;
    let invoices = 0;
    let days = 0;
    for (const c of scopeClaims) {
      paid += c.invoicePaidTotal;
      subsidy += c.subsidyTotal;
      grand += c.grandTotal;
      invoices += c.invoiceCount;
      days += c.travelDays;
    }
    const avg = scopeClaims.length > 0 ? grand / scopeClaims.length : 0;
    return {
      count: scopeClaims.length,
      paid: Number(paid.toFixed(2)),
      subsidy: Number(subsidy.toFixed(2)),
      grand: Number(grand.toFixed(2)),
      avg: Number(avg.toFixed(2)),
      invoices,
      days,
    };
  }, [scopeClaims]);

  // 1. Overview / Bar comparison series:
  //    - Default (All Claims): each claim's paid + subsidy stacked
  //    - Selected Claim: each trip in selectedClaim (paid + subsidy), or fallback to categories
  const comparisonBars = useMemo(() => {
    if (selectedClaim) {
      if (selectedClaim.trips.length > 0) {
        return selectedClaim.trips.map((t) => {
          const paid = Number(t.invoicePaidTotal.toFixed(2));
          const sub = includeSubsidy ? Number(t.subsidyTotal.toFixed(2)) : 0;
          return {
            id: t.id,
            shortLabel: t.name.length > 10 ? `${t.name.slice(0, 10)}…` : t.name,
            subLabel: `${t.departDate.slice(5)}~${t.returnDate.slice(5)}`,
            paid,
            subsidy: sub,
            total: Number((paid + sub).toFixed(2)),
            selectableClaimId: null as string | null,
          };
        });
      }
      const paid = Number(selectedClaim.invoicePaidTotal.toFixed(2));
      const sub = includeSubsidy ? Number(selectedClaim.subsidyTotal.toFixed(2)) : 0;
      return [
        {
          id: selectedClaim.id,
          shortLabel: selectedClaim.claimNo,
          subLabel: selectedClaim.createdAt.slice(0, 10),
          paid,
          subsidy: sub,
          total: Number((paid + sub).toFixed(2)),
          selectableClaimId: null as string | null,
        },
      ];
    }

    // All claims sorted chronologically (oldest -> newest left to right for reading trend)
    return [...claims]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => {
        const paid = Number(c.invoicePaidTotal.toFixed(2));
        const sub = includeSubsidy ? Number(c.subsidyTotal.toFixed(2)) : 0;
        return {
          id: c.id,
          shortLabel: c.claimNo.replace(/^BX-/, ''),
          subLabel: c.title.length > 8 ? `${c.title.slice(0, 8)}…` : c.title,
          paid,
          subsidy: sub,
          total: Number((paid + sub).toFixed(2)),
          selectableClaimId: c.id as string | null,
        };
      });
  }, [selectedClaim, claims, includeSubsidy]);

  const maxComparisonVal = useMemo(
    () => Math.max(100, ...comparisonBars.map((b) => b.total)),
    [comparisonBars]
  );

  // 2. Category breakdown (Donut chart)
  const categorySlices = useMemo(() => {
    const map = new Map<string, { label: string; value: number }>();
    const add = (label: string, val: number) => {
      if (val <= 0) return;
      const cur = map.get(label) || { label, value: 0 };
      cur.value = Number((cur.value + val).toFixed(2));
      map.set(label, cur);
    };

    for (const c of scopeClaims) {
      if (c.invoices && c.invoices.length > 0) {
        for (const inv of c.invoices) {
          const meta = getSchemaMeta(schemas, inv.typeKey);
          add(meta.expenseCategoryLabel || inv.expenseCategoryLabel || '其他费用', getInvoiceAmount(inv));
        }
      } else {
        add('火车费用', c.trainFee);
        add('短途交通费用', c.localTransportFee);
        add('住宿费用', c.hotelFee);
        add('其他费用', c.otherFee);
      }
      if (includeSubsidy && c.subsidyTotal > 0) {
        add('差旅补贴', c.subsidyTotal);
      }
    }

    const items = Array.from(map.values())
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);

    const total = items.reduce((s, x) => s + x.value, 0);
    let startAngle = -Math.PI / 2;

    return items.map((item, idx) => {
      const ratio = total > 0 ? item.value / total : 0;
      const angle = ratio * Math.PI * 2;
      const endAngle = startAngle + angle;
      const slice = {
        ...item,
        ratio,
        color: palette[idx % palette.length],
        startAngle,
        endAngle,
      };
      startAngle = endAngle;
      return slice;
    });
  }, [scopeClaims, schemas, includeSubsidy, palette]);

  const categoryTotal = useMemo(
    () => categorySlices.reduce((s, x) => s + x.value, 0),
    [categorySlices]
  );

  // 3. Monthly breakdown (YYYY-MM)
  const monthlySeries = useMemo(() => {
    const monthMap = new Map<string, { paid: number; subsidy: number; count: number }>();
    const addMonth = (monthKey: string, paidDelta: number, subDelta: number, countDelta = 0) => {
      const m = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : '未知月份';
      const cur = monthMap.get(m) || { paid: 0, subsidy: 0, count: 0 };
      cur.paid = Number((cur.paid + paidDelta).toFixed(2));
      cur.subsidy = Number((cur.subsidy + subDelta).toFixed(2));
      cur.count += countDelta;
      monthMap.set(m, cur);
    };

    for (const c of scopeClaims) {
      const fallbackMonth = c.createdAt.slice(0, 7);
      if (monthMode === 'created') {
        addMonth(fallbackMonth, c.invoicePaidTotal, includeSubsidy ? c.subsidyTotal : 0, 1);
      } else {
        // Expense month mode: allocate invoices by invoice date, subsidy by trip departDate
        if (c.invoices && c.invoices.length > 0) {
          for (const inv of c.invoices) {
            const d = getInvoiceDate(inv);
            const mk = d ? d.slice(0, 7) : fallbackMonth;
            addMonth(mk, getInvoiceAmount(inv), 0, 0);
          }
        } else {
          addMonth(fallbackMonth, c.invoicePaidTotal, 0, 0);
        }

        if (includeSubsidy && c.subsidyTotal > 0) {
          if (c.trips && c.trips.length > 0) {
            for (const t of c.trips) {
              const mk = t.departDate ? t.departDate.slice(0, 7) : fallbackMonth;
              addMonth(mk, 0, t.subsidyTotal, 0);
            }
          } else {
            addMonth(fallbackMonth, 0, c.subsidyTotal, 0);
          }
        }
      }
    }

    return Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, data]) => ({
        month,
        paid: data.paid,
        subsidy: data.subsidy,
        total: Number((data.paid + data.subsidy).toFixed(2)),
        count: data.count,
      }));
  }, [scopeClaims, monthMode, includeSubsidy]);

  const maxMonthlyVal = useMemo(
    () => Math.max(100, ...monthlySeries.map((m) => m.total)),
    [monthlySeries]
  );

  const handleDownloadSvg = (ref: React.RefObject<SVGSVGElement | null>, name: string) => {
    if (!ref.current) return;
    exportSvgElementToSvg(ref.current, `${name}.svg`);
    onNotify?.(`已导出矢量图 ${name}.svg`);
  };

  const handleDownloadPng = async (ref: React.RefObject<SVGSVGElement | null>, name: string) => {
    if (!ref.current) return;
    try {
      await exportSvgElementToPng(ref.current, `${name}.png`);
      onNotify?.(`已导出高清图 ${name}.png`);
    } catch {
      onNotify?.('PNG 导出失败');
    }
  };

  // Styling tokens aligned cleanly to both Looseleaf and Classic design systems
  const sectionShellClass = isLL
    ? 'space-y-4 rounded border border-pencil-mark/60 bg-graph p-5'
    : 'space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
  const cardClass = isLL
    ? 'flex flex-col rounded border border-pencil-mark/50 bg-slip/90 p-4'
    : 'flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/50';
  const headingClass = isLL
    ? 'font-script text-lg font-bold text-ink'
    : 'text-base font-semibold text-slate-900 dark:text-slate-100';
  const subTitleClass = isLL
    ? 'font-script text-sm font-bold text-ink'
    : 'text-sm font-semibold text-slate-900 dark:text-slate-100';
  const mutedClass = isLL ? 'text-xs text-ink-muted' : 'text-xs text-slate-500 dark:text-slate-400';
  const miniBtnClass = isLL
    ? 'flex items-center gap-1 whitespace-nowrap shrink-0 rounded border border-pencil-mark/60 bg-paper px-2 py-1 text-xs font-medium text-ink hover:bg-hi/30'
    : 'flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';
  const toggleGroupClass = isLL
    ? 'flex rounded border border-pencil-mark/50 bg-paper p-0.5'
    : 'flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800';
  const toggleActiveClass = isLL
    ? 'bg-hi/65 font-bold text-ink'
    : 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100';
  const toggleIdleClass = isLL
    ? 'text-ink-muted hover:text-ink'
    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400';

  const svgPrimaryFill = isLL ? 'fill-ink' : 'fill-slate-900 dark:fill-slate-100';
  const svgSecondaryFill = isLL ? 'fill-ink-soft' : 'fill-slate-700 dark:fill-slate-200';
  const svgMutedFill = isLL ? 'fill-ink-muted' : 'fill-slate-500 dark:fill-slate-400';
  const paidHex = isLL ? '#2c4f9e' : '#2563EB';
  const subsidyHex = isLL ? '#3b7a4b' : '#0D9488';

  if (claims.length === 0) {
    return (
      <div className={sectionShellClass}>
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <BarChart3 className={isLL ? 'h-9 w-9 text-pencil-mark' : 'h-9 w-9 text-slate-300 dark:text-slate-700'} />
          <p className={`mt-2.5 text-sm font-medium ${isLL ? 'font-script text-ink' : 'text-slate-700 dark:text-slate-300'}`}>
            暂无报销单据可视化数据
          </p>
          <p className={`mt-1 ${mutedClass}`}>
            生成至少一张报销单后，下方将自动展示合计金额、费用类别分布与按月份趋势图表。
          </p>
        </div>
      </div>
    );
  }

  const comparisonSvgW = Math.max(640, comparisonBars.length * 88 + 90);
  const monthlySvgW = Math.max(540, monthlySeries.length * 86 + 90);

  return (
    <div className={sectionShellClass}>
      {/* Section Header & Scope Control */}
      <div
        className={
          isLL
            ? 'flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-pencil-mark/50 pb-3.5'
            : 'flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800'
        }
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={headingClass}>
              {selectedClaim
                ? `单据可视化：${selectedClaim.claimNo}（${selectedClaim.title}）`
                : '所有报销单合计与多维分析图表'}
            </h3>
          </div>
          <div className={`mt-1 flex flex-wrap items-center gap-2 ${mutedClass}`}>
            <span>
              {selectedClaim
                ? `已锁定仅显示该报销单数据 · ${selectedClaim.trips.length} 条行程 · ${selectedClaim.invoiceCount} 张票据`
                : `共汇总 ${summaryStats.count} 张报销单 · ${summaryStats.invoices} 张票据 · 点击上方列表或柱状图单条即可切换至单张报销单`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold">
              当前合计 ¥{(includeSubsidy ? summaryStats.grand : summaryStats.paid).toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedClaim && (
            <button
              type="button"
              onClick={() => onSelectClaim(null)}
              className={
                isLL
                  ? 'flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded border border-ink-you/60 bg-ink-you/10 px-3 py-1.5 text-xs font-bold text-ink-you hover:bg-ink-you/20'
                  : 'flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
              }
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回全部汇总
            </button>
          )}

          <select
            value={selectedClaim?.id || ''}
            onChange={(e) => onSelectClaim(e.target.value || null)}
            aria-label="切换图表统计范围"
            className={
              isLL
                ? 'h-8 max-w-[230px] rounded border border-pencil-mark bg-slip px-2.5 text-xs text-ink'
                : 'h-8 max-w-[230px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }
          >
            <option value="">全部报销单合计（{claims.length} 张）</option>
            {claims.map((c) => (
              <option key={c.id} value={c.id}>
                {c.claimNo} · {c.title}
              </option>
            ))}
          </select>

          <label
            className={
              isLL
                ? 'flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded border border-pencil-mark/60 bg-slip px-2.5 py-1.5 text-xs font-medium text-ink'
                : 'flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }
          >
            <input
              type="checkbox"
              checked={includeSubsidy}
              onChange={(e) => setIncludeSubsidy(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>含差旅补贴</span>
          </label>
        </div>
      </div>

      {/* Chart 1: Total Amount Overview & Claim/Trip Stacked Comparison */}
      <div className={cardClass}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className={subTitleClass}>
              {selectedClaim ? '该报销单金额构成与行程对比' : '所有报销单合计金额与各单构成对比'}
            </h4>
            <div className={`mt-1 flex flex-wrap items-center gap-3 ${mutedClass}`}>
              <span>
                合计总额{' '}
                <strong className={`font-mono tabular-nums ${isLL ? 'text-ink' : 'text-slate-900 dark:text-slate-100'}`}>
                  ¥{(includeSubsidy ? summaryStats.grand : summaryStats.paid).toFixed(2)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                票据实付{' '}
                <strong className="font-mono tabular-nums" style={{ color: paidHex }}>
                  ¥{summaryStats.paid.toFixed(2)}
                </strong>
              </span>
              {includeSubsidy && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    差旅补贴{' '}
                    <strong className="font-mono tabular-nums" style={{ color: subsidyHex }}>
                      ¥{summaryStats.subsidy.toFixed(2)}
                    </strong>
                  </span>
                </>
              )}
              {!selectedClaim && summaryStats.count > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    单均{' '}
                    <strong className="font-mono tabular-nums">
                      ¥{((includeSubsidy ? summaryStats.grand : summaryStats.paid) / summaryStats.count).toFixed(2)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-3 pr-2 text-xs sm:flex">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: paidHex }} />
                <span className={mutedClass}>票据实付</span>
              </span>
              {includeSubsidy && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: subsidyHex }} />
                  <span className={mutedClass}>差旅补贴</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                handleDownloadPng(
                  totalChartRef,
                  selectedClaim ? `${selectedClaim.claimNo}-金额构成` : '所有报销单合计金额对比'
                )
              }
              className={miniBtnClass}
              title="导出高清 PNG"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={() =>
                handleDownloadSvg(
                  totalChartRef,
                  selectedClaim ? `${selectedClaim.claimNo}-金额构成` : '所有报销单合计金额对比'
                )
              }
              className={miniBtnClass}
              title="导出无损 SVG"
            >
              <Download className="h-3.5 w-3.5" />
              SVG
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            ref={totalChartRef}
            viewBox={`0 0 ${comparisonSvgW} 230`}
            style={{ minWidth: `${Math.min(comparisonSvgW, 960)}px` }}
            className="h-56 w-full"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = 178 - t * 138;
              const val = Math.round(maxComparisonVal * t);
              return (
                <g key={t}>
                  <line
                    x1="58"
                    y1={y}
                    x2={comparisonSvgW - 20}
                    y2={y}
                    stroke="currentColor"
                    className={isLL ? 'text-pencil-mark/40' : 'text-slate-200 dark:text-slate-800'}
                    strokeDasharray={t > 0 ? '3 3' : undefined}
                  />
                  <text
                    x="52"
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="monospace"
                    className={svgMutedFill}
                  >
                    ¥{val}
                  </text>
                </g>
              );
            })}

            {comparisonBars.map((bar, idx) => {
              const areaW = comparisonSvgW - 86;
              const slotW = areaW / Math.max(1, comparisonBars.length);
              const barW = Math.min(44, Math.max(18, slotW * 0.52));
              const x = 66 + idx * slotW + (slotW - barW) / 2;
              const paidH = (bar.paid / maxComparisonVal) * 138;
              const subH = (bar.subsidy / maxComparisonVal) * 138;
              const paidY = 178 - paidH;
              const subY = paidY - subH;
              const totalY = 178 - paidH - subH;

              return (
                <g
                  key={bar.id}
                  onClick={() => {
                    if (bar.selectableClaimId) onSelectClaim(bar.selectableClaimId);
                  }}
                  className={bar.selectableClaimId ? 'cursor-pointer' : undefined}
                >
                  <title>
                    {bar.shortLabel} ({bar.subLabel}): 票据实付 ¥{bar.paid.toFixed(2)} + 补贴 ¥{bar.subsidy.toFixed(2)} = ¥{bar.total.toFixed(2)}
                  </title>
                  {bar.paid > 0 && (
                    <rect
                      x={x}
                      y={paidY}
                      width={barW}
                      height={Math.max(2, paidH)}
                      rx={bar.subsidy > 0 ? '0' : '3'}
                      fill={paidHex}
                    />
                  )}
                  {bar.subsidy > 0 && (
                    <rect
                      x={x}
                      y={subY}
                      width={barW}
                      height={Math.max(2, subH)}
                      rx="3"
                      fill={subsidyHex}
                    />
                  )}
                  <text
                    x={x + barW / 2}
                    y={Math.max(16, totalY - 6)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="monospace"
                    className={svgPrimaryFill}
                  >
                    ¥{bar.total.toFixed(0)}
                  </text>
                  <text
                    x={x + barW / 2}
                    y="196"
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="monospace"
                    className={svgSecondaryFill}
                  >
                    {bar.shortLabel}
                  </text>
                  <text
                    x={x + barW / 2}
                    y="211"
                    textAnchor="middle"
                    fontSize="9"
                    className={svgMutedFill}
                  >
                    {bar.subLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Bottom 2-Column Charts: Category Breakdown & Monthly Classification */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Chart 2: By Expense Category */}
        <div className={`${cardClass} xl:col-span-5`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className={subTitleClass}>
              {selectedClaim ? '该报销单费用类别分布' : '按费用类别分类'}
            </h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleDownloadPng(
                    categoryChartRef,
                    selectedClaim ? `${selectedClaim.claimNo}-费用类别` : '报销台账-费用类别分布'
                  )
                }
                className={miniBtnClass}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownloadSvg(
                    categoryChartRef,
                    selectedClaim ? `${selectedClaim.claimNo}-费用类别` : '报销台账-费用类别分布'
                  )
                }
                className={miniBtnClass}
              >
                <Download className="h-3.5 w-3.5" />
                SVG
              </button>
            </div>
          </div>

          {categorySlices.length === 0 ? (
            <div className={`flex h-56 items-center justify-center ${mutedClass}`}>
              暂无费用类别明细
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center">
              <svg
                ref={categoryChartRef}
                viewBox={`0 0 380 ${Math.max(220, categorySlices.length * 32 + 44)}`}
                className="h-56 w-full max-w-[380px]"
              >
                <g transform="translate(105, 110)">
                  {categorySlices.length === 1 ? (
                    <circle r="76" fill={categorySlices[0].color} />
                  ) : (
                    categorySlices.map((s) => {
                      const r = 76;
                      const x1 = Math.cos(s.startAngle) * r;
                      const y1 = Math.sin(s.startAngle) * r;
                      const x2 = Math.cos(s.endAngle) * r;
                      const y2 = Math.sin(s.endAngle) * r;
                      const largeArc = s.endAngle - s.startAngle > Math.PI ? 1 : 0;
                      const d = `M 0 0 L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                      return (
                        <path
                          key={s.label}
                          d={d}
                          fill={s.color}
                          stroke={isLL ? 'var(--ll-slip)' : '#ffffff'}
                          strokeWidth="1.5"
                        />
                      );
                    })
                  )}
                  <circle r="44" className={isLL ? 'fill-slip' : 'fill-white dark:fill-slate-900'} />
                  <text x="0" y="-4" textAnchor="middle" fontSize="10" className={svgMutedFill}>
                    合计
                  </text>
                  <text
                    x="0"
                    y="14"
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="monospace"
                    className={svgPrimaryFill}
                  >
                    ¥{categoryTotal.toFixed(0)}
                  </text>
                </g>

                <g transform="translate(202, 28)">
                  {categorySlices.map((s, idx) => (
                    <g key={s.label} transform={`translate(0, ${idx * 30})`}>
                      <rect width="10" height="10" rx="2" fill={s.color} y="2" />
                      <text x="16" y="11" fontSize="11" className={svgSecondaryFill}>
                        {s.label}
                      </text>
                      <text x="16" y="24" fontSize="10" fontFamily="monospace" className={svgMutedFill}>
                        ¥{s.value.toFixed(2)} ({(s.ratio * 100).toFixed(1)}%)
                      </text>
                    </g>
                  ))}
                </g>
              </svg>
            </div>
          )}
        </div>

        {/* Chart 3: By Month */}
        <div className={`${cardClass} xl:col-span-7`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className={subTitleClass}>
              {selectedClaim ? '该报销单按月份分布' : '按月份分类统计'}
            </h4>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className={toggleGroupClass}>
                <button
                  type="button"
                  onClick={() => setMonthMode('expense')}
                  className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                    monthMode === 'expense' ? toggleActiveClass : toggleIdleClass
                  }`}
                >
                  费用月份
                </button>
                <button
                  type="button"
                  onClick={() => setMonthMode('created')}
                  className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                    monthMode === 'created' ? toggleActiveClass : toggleIdleClass
                  }`}
                >
                  制单月份
                </button>
              </div>

              <div className={toggleGroupClass}>
                <button
                  type="button"
                  onClick={() => setMonthChartType('bar')}
                  className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                    monthChartType === 'bar' ? toggleActiveClass : toggleIdleClass
                  }`}
                >
                  柱状图
                </button>
                <button
                  type="button"
                  onClick={() => setMonthChartType('line')}
                  className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                    monthChartType === 'line' ? toggleActiveClass : toggleIdleClass
                  }`}
                >
                  折线图
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleDownloadPng(
                    monthChartRef,
                    selectedClaim ? `${selectedClaim.claimNo}-月份分布` : '报销台账-按月份统计'
                  )
                }
                className={miniBtnClass}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownloadSvg(
                    monthChartRef,
                    selectedClaim ? `${selectedClaim.claimNo}-月份分布` : '报销台账-按月份统计'
                  )
                }
                className={miniBtnClass}
              >
                <Download className="h-3.5 w-3.5" />
                SVG
              </button>
            </div>
          </div>

          {monthlySeries.length === 0 ? (
            <div className={`flex h-56 items-center justify-center ${mutedClass}`}>
              暂无月份统计数据
            </div>
          ) : (
            <div className="overflow-x-auto">
              <svg
                ref={monthChartRef}
                viewBox={`0 0 ${monthlySvgW} 224`}
                style={{ minWidth: `${Math.min(monthlySvgW, 680)}px` }}
                className="h-56 w-full"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = 180 - t * 142;
                  const val = Math.round(maxMonthlyVal * t);
                  return (
                    <g key={t}>
                      <line
                        x1="56"
                        y1={y}
                        x2={monthlySvgW - 18}
                        y2={y}
                        stroke="currentColor"
                        className={isLL ? 'text-pencil-mark/40' : 'text-slate-200 dark:text-slate-800'}
                        strokeDasharray={t > 0 ? '3 3' : undefined}
                      />
                      <text
                        x="50"
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fontFamily="monospace"
                        className={svgMutedFill}
                      >
                        ¥{val}
                      </text>
                    </g>
                  );
                })}

                {monthChartType === 'bar' ? (
                  monthlySeries.map((m, idx) => {
                    const areaW = monthlySvgW - 82;
                    const slotW = areaW / Math.max(1, monthlySeries.length);
                    const barW = Math.min(44, Math.max(20, slotW * 0.5));
                    const x = 64 + idx * slotW + (slotW - barW) / 2;
                    const paidH = (m.paid / maxMonthlyVal) * 142;
                    const subH = (m.subsidy / maxMonthlyVal) * 142;
                    const paidY = 180 - paidH;
                    const subY = paidY - subH;
                    const totalY = 180 - paidH - subH;
                    return (
                      <g key={m.month}>
                        <title>
                          {m.month}: 票据实付 ¥{m.paid.toFixed(2)} + 补贴 ¥{m.subsidy.toFixed(2)} = ¥{m.total.toFixed(2)}
                        </title>
                        {m.paid > 0 && (
                          <rect
                            x={x}
                            y={paidY}
                            width={barW}
                            height={Math.max(2, paidH)}
                            rx={m.subsidy > 0 ? '0' : '3'}
                            fill={paidHex}
                          />
                        )}
                        {m.subsidy > 0 && (
                          <rect
                            x={x}
                            y={subY}
                            width={barW}
                            height={Math.max(2, subH)}
                            rx="3"
                            fill={subsidyHex}
                          />
                        )}
                        <text
                          x={x + barW / 2}
                          y={Math.max(16, totalY - 6)}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="monospace"
                          className={svgPrimaryFill}
                        >
                          ¥{m.total.toFixed(0)}
                        </text>
                        <text
                          x={x + barW / 2}
                          y="198"
                          textAnchor="middle"
                          fontSize="10"
                          fontFamily="monospace"
                          className={svgMutedFill}
                        >
                          {m.month}
                        </text>
                      </g>
                    );
                  })
                ) : (
                  <g>
                    <polyline
                      fill="none"
                      stroke={paidHex}
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      points={monthlySeries
                        .map((m, idx) => {
                          const areaW = monthlySvgW - 82;
                          const slotW = areaW / Math.max(1, monthlySeries.length);
                          const x = 64 + idx * slotW + slotW / 2;
                          const y = 180 - (m.total / maxMonthlyVal) * 142;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                    {monthlySeries.map((m, idx) => {
                      const areaW = monthlySvgW - 82;
                      const slotW = areaW / Math.max(1, monthlySeries.length);
                      const x = 64 + idx * slotW + slotW / 2;
                      const y = 180 - (m.total / maxMonthlyVal) * 142;
                      return (
                        <g key={m.month}>
                          <circle cx={x} cy={y} r="4.5" fill={paidHex} stroke="#ffffff" strokeWidth="1.5" />
                          <text
                            x={x}
                            y={Math.max(16, y - 9)}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="700"
                            fontFamily="monospace"
                            className={svgSecondaryFill}
                          >
                            ¥{m.total.toFixed(0)}
                          </text>
                          <text
                            x={x}
                            y="198"
                            textAnchor="middle"
                            fontSize="10"
                            fontFamily="monospace"
                            className={svgMutedFill}
                          >
                            {m.month}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

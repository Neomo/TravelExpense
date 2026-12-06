import React, { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { InvoiceRecord, TicketTypeSchema, TripRecord } from '../types/domain';
import {
  exportSvgElementToPng,
  exportSvgElementToSvg,
  getInvoiceAmount,
  getInvoiceDate,
} from '../services/exportService';
import { getSchemaMeta } from '../services/typeRegistry';

interface ChartsSectionProps {
  invoices: InvoiceRecord[];
  trips: TripRecord[];
  schemas: TicketTypeSchema[];
  includeSubsidy: boolean;
  onToggleIncludeSubsidy: (val: boolean) => void;
  onNotify?: (msg: string) => void;
  variant?: 'classic' | 'looseleaf';
  chartRefs?: {
    pieRef: React.RefObject<SVGSVGElement | null>;
    trendRef: React.RefObject<SVGSVGElement | null>;
    routeRef: React.RefObject<SVGSVGElement | null>;
  };
}

const CHART_COLORS = ['#2563EB', '#0D9488', '#D97706', '#6366F1', '#E11D48', '#64748B'];
const LOOSELEAF_CHART_COLORS = ['#2c4f9e', '#df6b3c', '#3b7a4b', '#a87f0c', '#c2412d', '#6b6660'];

export const ChartsSection: React.FC<ChartsSectionProps> = ({
  invoices,
  trips,
  schemas,
  includeSubsidy,
  onToggleIncludeSubsidy,
  onNotify,
  variant = 'classic',
  chartRefs,
}) => {
  const isLL = variant === 'looseleaf';
  const palette = isLL ? LOOSELEAF_CHART_COLORS : CHART_COLORS;
  const localPieRef = useRef<SVGSVGElement | null>(null);
  const localTrendRef = useRef<SVGSVGElement | null>(null);
  const localRouteRef = useRef<SVGSVGElement | null>(null);

  const pieRef = chartRefs?.pieRef || localPieRef;
  const trendRef = chartRefs?.trendRef || localTrendRef;
  const routeRef = chartRefs?.routeRef || localRouteRef;

  const [trendMode, setTrendMode] = useState<'bar' | 'line'>('bar');
  const [selectedTripIdx, setSelectedTripIdx] = useState(0);

  // 1. Pie chart data
  const pieSlices = useMemo(() => {
    const map = new Map<string, { label: string; value: number }>();
    for (const inv of invoices) {
      const s = getSchemaMeta(schemas, inv.typeKey);
      const prev = map.get(s.expenseCategoryLabel) || { label: s.expenseCategoryLabel, value: 0 };
      prev.value += getInvoiceAmount(inv);
      map.set(s.expenseCategoryLabel, prev);
    }
    if (includeSubsidy) {
      const subTotal = trips.reduce((acc, t) => acc + t.subsidyTotal, 0);
      if (subTotal > 0) {
        map.set('差旅补贴', { label: '差旅补贴', value: subTotal });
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
  }, [invoices, trips, schemas, includeSubsidy, palette]);

  const pieTotal = useMemo(() => pieSlices.reduce((s, x) => s + x.value, 0), [pieSlices]);

  // 2. Daily trend data
  const dailySeries = useMemo(() => {
    const dayMap = new Map<string, number>();
    for (const inv of invoices) {
      const d = getInvoiceDate(inv);
      if (!d) continue;
      dayMap.set(d, Number(((dayMap.get(d) || 0) + getInvoiceAmount(inv)).toFixed(2)));
    }
    return Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, amount]) => ({ date, amount }));
  }, [invoices]);

  const maxDaily = useMemo(
    () => Math.max(100, ...dailySeries.map((d) => d.amount)),
    [dailySeries]
  );

  // 3. Route map data
  const activeTrip = trips[selectedTripIdx] || trips[0];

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

  const cardClass = isLL
    ? 'flex flex-col rounded border border-pencil-mark/50 bg-slip/85 p-5'
    : 'flex flex-col rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
  const headingClass = isLL
    ? 'font-script text-base font-bold text-ink'
    : 'text-base font-semibold text-slate-900 dark:text-slate-100';
  const subTitleClass = isLL
    ? 'font-script text-sm font-bold text-ink'
    : 'text-sm font-semibold text-slate-900 dark:text-slate-100';
  const mutedClass = isLL ? 'text-xs text-ink-muted' : 'text-xs text-slate-500 dark:text-slate-400';
  const miniBtnClass = isLL
    ? 'flex items-center gap-1 whitespace-nowrap rounded border border-pencil-mark/60 bg-paper px-2 py-1 text-xs font-medium text-ink hover:bg-hi/30'
    : 'flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';
  const svgPrimaryFill = isLL ? 'fill-ink' : 'fill-slate-900 dark:fill-slate-100';
  const svgSecondaryFill = isLL ? 'fill-ink-soft' : 'fill-slate-700 dark:fill-slate-200';
  const svgMutedFill = isLL ? 'fill-ink-muted' : 'fill-slate-500 dark:fill-slate-400';
  const primaryAccentHex = isLL ? '#2c4f9e' : '#2563EB';
  const returnAccentHex = isLL ? '#3b7a4b' : '#0D9488';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className={headingClass}>
            费用可视化与行程路线
          </h3>
          <p className={mutedClass}>
            图表随表格筛选与编辑实时联动 · 支持高清 PNG 与无损 SVG 导出
          </p>
        </div>

        <label
          className={
            isLL
              ? 'flex cursor-pointer items-center gap-2 rounded border border-pencil-mark/60 bg-slip px-3 py-1.5 text-xs font-medium text-ink'
              : 'flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
          }
        >
          <input
            type="checkbox"
            checked={includeSubsidy}
            onChange={(e) => onToggleIncludeSubsidy(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>占比图含差旅补贴独立项</span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Pie Chart */}
        <div className={`${cardClass} xl:col-span-5`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className={subTitleClass}>
              各类费用占比
            </h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleDownloadPng(pieRef, '费用占比饼图')}
                className={miniBtnClass}
                title="导出高清 PNG"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSvg(pieRef, '费用占比饼图')}
                className={miniBtnClass}
                title="导出无损 SVG"
              >
                <Download className="h-3.5 w-3.5" />
                SVG
              </button>
            </div>
          </div>

          {pieSlices.length === 0 ? (
            <div className={`flex h-56 items-center justify-center ${mutedClass}`}>
              暂无费用数据
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 sm:flex-row">
              <svg
                ref={pieRef}
                viewBox="0 0 360 220"
                className="h-52 w-full max-w-[340px]"
              >
                <g transform="translate(105, 110)">
                  {pieSlices.length === 1 ? (
                    <circle r="76" fill={pieSlices[0].color} />
                  ) : (
                    pieSlices.map((s) => {
                      const r = 76;
                      const x1 = Math.cos(s.startAngle) * r;
                      const y1 = Math.sin(s.startAngle) * r;
                      const x2 = Math.cos(s.endAngle) * r;
                      const y2 = Math.sin(s.endAngle) * r;
                      const largeArc = s.endAngle - s.startAngle > Math.PI ? 1 : 0;
                      const d = `M 0 0 L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                      return <path key={s.label} d={d} fill={s.color} stroke={isLL ? 'var(--ll-slip)' : '#ffffff'} strokeWidth="1.5" />;
                    })
                  )}
                  <circle r="44" className={isLL ? 'fill-slip' : 'fill-white dark:fill-slate-900'} />
                  <text
                    x="0"
                    y="-4"
                    textAnchor="middle"
                    fontSize="10"
                    className={svgMutedFill}
                  >
                    总计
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
                    ¥{pieTotal.toFixed(0)}
                  </text>
                </g>

                {/* Embedded SVG legend for clean export */}
                <g transform="translate(200, 36)">
                  {pieSlices.map((s, idx) => (
                    <g key={s.label} transform={`translate(0, ${idx * 28})`}>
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

        {/* Daily Spend Trend Chart */}
        <div className={`${cardClass} xl:col-span-7`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className={subTitleClass}>
              每日支出趋势
            </h4>
            <div className="flex items-center gap-2">
              <div
                className={
                  isLL
                    ? 'flex rounded border border-pencil-mark/50 bg-paper p-0.5'
                    : 'flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800'
                }
              >
                <button
                  type="button"
                  onClick={() => setTrendMode('bar')}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    trendMode === 'bar'
                      ? isLL
                        ? 'bg-hi/60 font-bold text-ink'
                        : 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : isLL
                      ? 'text-ink-muted hover:text-ink'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  柱状图
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMode('line')}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    trendMode === 'line'
                      ? isLL
                        ? 'bg-hi/60 font-bold text-ink'
                        : 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : isLL
                      ? 'text-ink-muted hover:text-ink'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  折线图
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadPng(trendRef, '每日支出趋势')}
                className={miniBtnClass}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSvg(trendRef, '每日支出趋势')}
                className={miniBtnClass}
              >
                <Download className="h-3.5 w-3.5" />
                SVG
              </button>
            </div>
          </div>

          {dailySeries.length === 0 ? (
            <div className={`flex h-56 items-center justify-center ${mutedClass}`}>
              暂无每日支出记录
            </div>
          ) : (
            <svg ref={trendRef} viewBox="0 0 600 220" className="h-56 w-full">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 180 - t * 145;
                const val = Math.round(maxDaily * t);
                return (
                  <g key={t}>
                    <line
                      x1="52"
                      y1={y}
                      x2="580"
                      y2={y}
                      stroke="currentColor"
                      className={isLL ? 'text-pencil-mark/40' : 'text-slate-200 dark:text-slate-800'}
                      strokeDasharray={t > 0 ? '3 3' : undefined}
                    />
                    <text
                      x="46"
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

              {trendMode === 'bar' ? (
                dailySeries.map((d, idx) => {
                  const slotW = 516 / dailySeries.length;
                  const barW = Math.min(36, slotW * 0.55);
                  const x = 60 + idx * slotW + (slotW - barW) / 2;
                  const h = (d.amount / maxDaily) * 145;
                  const y = 180 - h;
                  return (
                    <g key={d.date}>
                      <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="3" fill={primaryAccentHex} />
                      <text
                        x={x + barW / 2}
                        y={y - 5}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="monospace"
                        className={svgSecondaryFill}
                      >
                        {d.amount.toFixed(0)}
                      </text>
                      <text
                        x={x + barW / 2}
                        y="198"
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="monospace"
                        className={svgMutedFill}
                      >
                        {d.date.slice(5)}
                      </text>
                    </g>
                  );
                })
              ) : (
                <g>
                  <polyline
                    fill="none"
                    stroke={primaryAccentHex}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    points={dailySeries
                      .map((d, idx) => {
                        const slotW = 516 / dailySeries.length;
                        const x = 60 + idx * slotW + slotW / 2;
                        const y = 180 - (d.amount / maxDaily) * 145;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                  {dailySeries.map((d, idx) => {
                    const slotW = 516 / dailySeries.length;
                    const x = 60 + idx * slotW + slotW / 2;
                    const y = 180 - (d.amount / maxDaily) * 145;
                    return (
                      <g key={d.date}>
                        <circle cx={x} cy={y} r="4.5" fill={primaryAccentHex} stroke="#ffffff" strokeWidth="1.5" />
                        <text
                          x={x}
                          y={y - 9}
                          textAnchor="middle"
                          fontSize="10"
                          fontFamily="monospace"
                          className={svgSecondaryFill}
                        >
                          ¥{d.amount.toFixed(0)}
                        </text>
                        <text
                          x={x}
                          y="198"
                          textAnchor="middle"
                          fontSize="10"
                          fontFamily="monospace"
                          className={svgMutedFill}
                        >
                          {d.date.slice(5)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}
            </svg>
          )}
        </div>
      </div>

      {/* Trip Route Visualization Map */}
      <div className={cardClass}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h4 className={subTitleClass}>
              行程路线图
            </h4>
            {trips.length > 0 && (
              <select
                value={selectedTripIdx}
                onChange={(e) => setSelectedTripIdx(Number(e.target.value))}
                className={
                  isLL
                    ? 'rounded border border-pencil-mark bg-paper px-3 py-1 text-xs font-medium text-ink'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }
              >
                {trips.map((t, i) => (
                  <option key={t.id} value={i}>
                    {t.name}（{t.departDate} ~ {t.returnDate}）
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleDownloadPng(routeRef, '行程路线图')}
              disabled={!activeTrip}
              className={`${miniBtnClass} disabled:opacity-40`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => handleDownloadSvg(routeRef, '行程路线图')}
              disabled={!activeTrip}
              className={`${miniBtnClass} disabled:opacity-40`}
            >
              <Download className="h-3.5 w-3.5" />
              SVG
            </button>
          </div>
        </div>

        {!activeTrip || activeTrip.trainLegs.length === 0 ? (
          <div className={`flex h-36 items-center justify-center ${mutedClass}`}>
            识别铁路电子客票或生成行程编组后，将在此自动绘制城市站点串联路线图
          </div>
        ) : (
          <svg
            ref={routeRef}
            viewBox={`0 0 ${Math.max(760, activeTrip.trainLegs.length * 220 + 160)} 170`}
            className="h-44 w-full overflow-x-auto"
          >
            {(() => {
              const legs = activeTrip.trainLegs;
              const nodes: { city: string; label: string; isReturn?: boolean }[] = [];
              nodes.push({ city: legs[0].departCity || legs[0].departStation, label: '出发地' });
              legs.forEach((leg, idx) => {
                const isLastReturn = activeTrip.isRoundTrip && idx === legs.length - 1;
                nodes.push({
                  city: leg.arriveCity || leg.arriveStation,
                  label: isLastReturn ? '返回出发地' : idx === legs.length - 1 ? '目的地' : '途经城市',
                  isReturn: isLastReturn,
                });
              });

              const totalW = Math.max(760, legs.length * 220 + 160);
              const padX = 90;
              const stepX = (totalW - padX * 2) / Math.max(1, nodes.length - 1);

              return (
                <g>
                  {/* Route Header */}
                  <text x="20" y="24" fontSize="12" fontWeight="600" className={svgSecondaryFill}>
                    {activeTrip.name} · {activeTrip.isRoundTrip ? '往返闭环行程' : '单程行程'} · 共 {activeTrip.travelDays} 天
                  </text>

                  {/* Connecting Legs */}
                  {legs.map((leg, i) => {
                    const x1 = padX + i * stepX;
                    const x2 = padX + (i + 1) * stepX;
                    const mx = (x1 + x2) / 2;
                    return (
                      <g key={leg.invoiceId}>
                        <line
                          x1={x1 + 16}
                          y1="88"
                          x2={x2 - 18}
                          y2="88"
                          stroke={leg.direction === '返程' ? returnAccentHex : primaryAccentHex}
                          strokeWidth="2.5"
                        />
                        <polygon
                          points={`${x2 - 18},83 ${x2 - 10},88 ${x2 - 18},93`}
                          fill={leg.direction === '返程' ? returnAccentHex : primaryAccentHex}
                        />
                        <text
                          x={mx}
                          y="72"
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fontFamily="monospace"
                          className={isLL ? 'fill-ink-you' : 'fill-blue-700 dark:fill-blue-400'}
                        >
                          {leg.trainNo || '车次'} ({leg.direction})
                        </text>
                        <text
                          x={mx}
                          y="108"
                          textAnchor="middle"
                          fontSize="10"
                          fontFamily="monospace"
                          className={svgMutedFill}
                        >
                          {leg.departDate.slice(5)} {leg.departTime} · ¥{leg.amount.toFixed(0)}
                        </text>
                      </g>
                    );
                  })}

                  {/* City Nodes */}
                  {nodes.map((node, idx) => {
                    const cx = padX + idx * stepX;
                    const fill = idx === 0 || node.isReturn ? primaryAccentHex : isLL ? '#2a2420' : '#0F172A';
                    return (
                      <g key={`${node.city}-${idx}`}>
                        <circle cx={cx} cy="88" r="10" fill={fill} stroke="#ffffff" strokeWidth="2.5" />
                        <text
                          x={cx}
                          y="128"
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          className={svgPrimaryFill}
                        >
                          {node.city}
                        </text>
                        <text
                          x={cx}
                          y="146"
                          textAnchor="middle"
                          fontSize="10"
                          className={svgMutedFill}
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })()}
          </svg>
        )}
      </div>
    </div>
  );
};

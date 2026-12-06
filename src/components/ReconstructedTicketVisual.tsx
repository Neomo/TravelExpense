import React from 'react';
import { InvoiceLedgerRecord, InvoiceRecord, TicketTypeSchema } from '../types/domain';
import { getSchemaMeta } from '../services/typeRegistry';
import { numberToChineseRmb } from '../services/invoiceLedgerService';

type TicketLike = InvoiceLedgerRecord | InvoiceRecord;

interface ReconstructedTicketVisualProps {
  ticket: TicketLike;
  schemas: TicketTypeSchema[];
  compact?: boolean;
}

/** Deterministic mini QR matrix SVG from ticketId / invoiceNumber */
function MiniQrSvg({ seedText, color = '#0f2a52', size = 44 }: { seedText: string; color?: string; size?: number }) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: { x: number; y: number }[] = [];
  const grid = 9;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      // Three finder corners
      const inTL = r < 3 && c < 3;
      const inTR = r < 3 && c >= grid - 3;
      const inBL = r >= grid - 3 && c < 3;
      if (inTL || inTR || inBL) {
        const lr = r < 3 ? r : r - (grid - 3);
        const lc = c < 3 ? c : c - (grid - 3);
        if (lr === 0 || lr === 2 || lc === 0 || lc === 2 || (lr === 1 && lc === 1)) {
          cells.push({ x: c, y: r });
        }
      } else {
        const bit = ((hash >>> ((r * grid + c) % 29)) ^ (r * 7 + c * 13)) & 1;
        if (bit === 1) cells.push({ x: c, y: r });
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid} ${grid}`}
      aria-hidden="true"
      className="shrink-0 rounded-[2px] bg-white/85 p-[2px]"
    >
      {cells.map((cell, idx) => (
        <rect key={idx} x={cell.x} y={cell.y} width="0.88" height="0.88" fill={color} />
      ))}
    </svg>
  );
}

/** Classic red oval tax supervision seal */
function TaxSupervisionSeal({ compact = false }: { compact?: boolean }) {
  const w = compact ? 58 : 74;
  const h = compact ? 34 : 44;
  return (
    <svg width={w} height={h} viewBox="0 0 88 52" aria-hidden="true" className="shrink-0 select-none opacity-85">
      <ellipse cx="44" cy="26" rx="40" ry="22" fill="none" stroke="#c0392b" strokeWidth="2" />
      <ellipse cx="44" cy="26" rx="35" ry="17" fill="none" stroke="#c0392b" strokeWidth="0.9" strokeDasharray="2 1.5" />
      <text x="44" y="21" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#c0392b">
        全国统一发票监制章
      </text>
      <text x="44" y="34" textAnchor="middle" fontSize="7.5" fontWeight="600" fill="#c0392b">
        国家税务总局
      </text>
    </svg>
  );
}

/** Circular invoice seal on bottom right */
function SellerInvoiceSeal({ label, compact = false }: { label: string; compact?: boolean }) {
  const size = compact ? 44 : 58;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 select-none opacity-75">
      <circle cx="32" cy="32" r="28" fill="none" stroke="#c0392b" strokeWidth="1.8" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#c0392b" strokeWidth="0.7" />
      <polygon
        points="32,19 34.8,27.5 43.8,27.5 36.5,32.7 39.3,41.2 32,36 24.7,41.2 27.5,32.7 20.2,27.5 29.2,27.5"
        fill="#c0392b"
        opacity="0.85"
      />
      <text x="32" y="53" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#c0392b">
        {label.slice(0, 5) || '发票专用章'}
      </text>
    </svg>
  );
}

function formatTrainDate(dateStr: string): string {
  if (!dateStr) return '----年--月--日';
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dateStr;
  return `${m[1]}年${m[2]}月${m[3]}日`;
}

export const ReconstructedTicketVisual: React.FC<ReconstructedTicketVisualProps> = ({
  ticket,
  schemas,
  compact = false,
}) => {
  const fields = ticket.fields || {};
  const schema = getSchemaMeta(schemas, ticket.typeKey);
  const amount = Number(fields.amount || 0);
  const ticketId = ticket.ticketId || ticket.id;

  // 1. Classic Blue China Railway Ticket (铁路电子客票)
  if (ticket.typeKey === 'train') {
    const departStation = String(fields.departStation || '出发站').replace(/站$/, '');
    const arriveStation = String(fields.arriveStation || '到达站').replace(/站$/, '');
    const trainNo = String(fields.trainNo || '--');
    const departDate = String(fields.departDate || fields.issueDate || '');
    const departTime = String(fields.departTime || '--:--');
    const coachNo = String(fields.coachNo || '');
    const seatNo = String(fields.seatNo || '');
    const seatClass = String(fields.seatClass || '二等座');
    const ticketNo = String(fields.checkCode || fields.invoiceNumber || ticketId);
    const issueDate = String(fields.issueDate || departDate || '');

    return (
      <div
        className={`relative overflow-hidden rounded-lg border border-[#72a9d6] text-[#0d274d] shadow-xs select-none ${
          compact ? 'p-3.5' : 'p-5'
        }`}
        style={{
          background: 'linear-gradient(135deg, #c5e3fa 0%, #e1f2fe 52%, #b6dbf7 100%)',
        }}
      >
        {/* Subtle railway diagonal watermark lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-25deg, rgba(24,95,165,0.16) 0px, rgba(24,95,165,0.16) 1px, transparent 1px, transparent 10px)',
          }}
        />

        {/* Top stripe */}
        <div className="relative flex items-center justify-between gap-2 border-b border-[#6ba6d8]/60 pb-1.5">
          <span className="truncate font-mono text-[11px] font-bold tracking-wide text-[#b6322b] tabular-nums">
            {ticketNo}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="rounded border border-[#1a5296]/40 bg-white/55 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#154580]">
              铁路电子客票
            </span>
          </div>
        </div>

        {/* Stations + Train Number */}
        <div className={`relative grid grid-cols-11 items-center gap-1 ${compact ? 'my-2.5' : 'my-4'}`}>
          <div className="col-span-4 text-left">
            <div className={`truncate font-bold tracking-wide text-[#092040] ${compact ? 'text-lg' : 'text-2xl'}`}>
              {departStation}
              <span className="ml-0.5 text-xs font-medium">站</span>
            </div>
          </div>

          <div className="col-span-3 flex flex-col items-center justify-center">
            <span className={`font-mono font-bold tracking-wider text-[#0e3f7d] tabular-nums ${compact ? 'text-xs' : 'text-sm'}`}>
              {trainNo}
            </span>
            <div className="mt-0.5 flex w-full items-center">
              <div className="h-[1.5px] flex-1 bg-[#1b5a9e]" />
              <div className="h-0 w-0 border-y-[4px] border-l-[6px] border-y-transparent border-l-[#1b5a9e]" />
            </div>
          </div>

          <div className="col-span-4 text-right">
            <div className={`truncate font-bold tracking-wide text-[#092040] ${compact ? 'text-lg' : 'text-2xl'}`}>
              {arriveStation}
              <span className="ml-0.5 text-xs font-medium">站</span>
            </div>
          </div>
        </div>

        {/* Date / Time / Coach / Seat */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#123666]">
          <div className="font-mono tabular-nums">
            <span>{formatTrainDate(departDate)}</span>
            <span className="ml-1.5 font-bold">{departTime}开</span>
          </div>
          <div className="font-mono tabular-nums">
            {coachNo ? `${coachNo}${coachNo.includes('车') ? '' : '车'} ` : ''}
            {seatNo ? `${seatNo}${seatNo.includes('号') ? '' : '号'}` : '待定席位'}
          </div>
        </div>

        {/* Price + Seat class + QR */}
        <div className={`relative flex items-end justify-between gap-3 border-t border-dashed border-[#6ba6d8]/70 ${compact ? 'mt-2.5 pt-2' : 'mt-4 pt-3'}`}>
          <div>
            <div className="flex items-baseline gap-2">
              <span className={`font-mono font-bold text-[#092040] tabular-nums ${compact ? 'text-lg' : 'text-2xl'}`}>
                ￥{amount.toFixed(2)}
                <span className="ml-0.5 text-xs font-normal">元</span>
              </span>
              <span className="text-xs font-semibold text-[#154580]">{seatClass}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-[#28568e] tabular-nums">
              <span>票据ID: {ticketId}</span>
              {issueDate && <span>开票: {issueDate}</span>}
              {fields.invoiceNumber && <span>发票号: {String(fields.invoiceNumber)}</span>}
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <MiniQrSvg seedText={`${ticketId}-${trainNo}-${amount}`} size={compact ? 38 : 48} />
            <span className="text-[9px] tracking-widest text-[#2e5e94]">仅供报销使用</span>
          </div>
        </div>
      </div>
    );
  }

  // 2 & 3. Chinese VAT Electronic Invoice (客运服务费发票 / 住宿服务发票)
  if (ticket.typeKey === 'transport' || ticket.typeKey === 'hotel') {
    const isHotel = ticket.typeKey === 'hotel';
    const sellerName = String(fields.sellerName || (isHotel ? '住宿服务有限公司' : '客运出行科技有限公司'));
    const issueDate = String(fields.issueDate || fields.checkInDate || ticket.createdAt.slice(0, 10));
    const invoiceNumber = String(fields.invoiceNumber || '未识别发票号');
    const invoiceCode = String(fields.invoiceCode || '');
    const amountExclTax = Number(fields.amountExclTax || 0);
    const taxAmount = Number(fields.taxAmount || 0);
    const computedExcl =
      amountExclTax > 0 ? amountExclTax : taxAmount > 0 ? Number((amount - taxAmount).toFixed(2)) : amount;
    const city = String(fields.city || ticket.normalizedCity || '');
    const remarks = String(fields.remarks || '');

    return (
      <div
        className={`relative overflow-hidden rounded-lg border-2 border-[#b94437] bg-[#fffdf8] text-[#2c221e] shadow-xs ${
          compact ? 'p-3' : 'p-4.5'
        }`}
      >
        {/* Top invoice header */}
        <div className="flex items-start justify-between gap-2 pb-2">
          <div className="min-w-0">
            <div className={`font-bold tracking-wide text-[#a33327] ${compact ? 'text-xs' : 'text-sm'}`}>
              电子发票（普通发票）
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-[#7b4d44]">
              {isHotel ? '生产生活服务 · 住宿服务' : '交通运输服务 · 客运服务'}
            </div>
          </div>

          <TaxSupervisionSeal compact={compact} />

          <div className="shrink-0 text-right font-mono text-[10px] leading-tight text-[#5a3b35] tabular-nums">
            <div>发票号: {invoiceNumber}</div>
            {invoiceCode && <div>代码: {invoiceCode}</div>}
            <div>开票: {issueDate}</div>
          </div>
        </div>

        {/* Classic red-ruled invoice grid */}
        <div className="border border-[#c75b4f]/80 text-[11px]">
          <div className="grid grid-cols-12 border-b border-[#c75b4f]/70">
            <div className="col-span-3 border-r border-[#c75b4f]/70 bg-[#b94437]/[0.05] px-2 py-1 font-medium text-[#8d3026]">
              销售方名称
            </div>
            <div className="col-span-9 truncate px-2 py-1 font-semibold text-[#231916]">{sellerName}</div>
          </div>

          <div className="grid grid-cols-12 border-b border-[#c75b4f]/70">
            <div className="col-span-3 border-r border-[#c75b4f]/70 bg-[#b94437]/[0.05] px-2 py-1 font-medium text-[#8d3026]">
              项目明细
            </div>
            <div className="col-span-9 flex flex-wrap items-center justify-between gap-1 px-2 py-1">
              <span className="font-medium text-[#2c221e]">
                {isHotel ? '*生活服务*住宿费' : '*运输服务*客运服务费'}
              </span>
              {isHotel ? (
                <span className="font-mono text-[10px] text-[#6a4c45] tabular-nums">
                  {String(fields.checkInDate || '-')} ~ {String(fields.checkOutDate || '-')} ({Number(fields.nights || 1)}晚)
                </span>
              ) : (
                city && <span className="text-[10px] text-[#6a4c45]">城市: {city}</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-12 border-b border-[#c75b4f]/70 font-mono tabular-nums">
            <div className="col-span-6 border-r border-[#c75b4f]/70 px-2 py-1 text-[10px] text-[#5c403a]">
              不含税: <span className="font-semibold text-[#231916]">¥{computedExcl.toFixed(2)}</span>
            </div>
            <div className="col-span-6 px-2 py-1 text-[10px] text-[#5c403a]">
              税额: <span className="font-semibold text-[#231916]">¥{taxAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="grid grid-cols-12 items-center bg-[#b94437]/[0.04]">
            <div className="col-span-7 border-r border-[#c75b4f]/70 px-2 py-1.5">
              <span className="text-[10px] text-[#8d3026]">价税合计（大写） </span>
              <span className="font-semibold text-[#231916]">{numberToChineseRmb(amount)}</span>
            </div>
            <div className="col-span-5 flex items-baseline justify-between px-2 py-1.5 font-mono tabular-nums">
              <span className="text-[10px] text-[#8d3026]">(小写)</span>
              <span className={`font-bold text-[#a33327] ${compact ? 'text-sm' : 'text-base'}`}>
                ¥{amount.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Footer remarks + seller seal */}
        <div className="mt-2 flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1 text-[10px] leading-snug text-[#6a4c45]">
            <div className="truncate">
              备注：{remarks || (isHotel && city ? `${city}差旅住宿` : city ? `${city}市内交通` : '差旅报销凭证')}
            </div>
            <div className="mt-0.5 font-mono text-[10px] font-semibold text-[#8d3026] tabular-nums">
              系统票据ID: {ticketId}
            </div>
          </div>
          <SellerInvoiceSeal label={sellerName} compact={compact} />
        </div>
      </div>
    );
  }

  // 4. Generic / Custom Schema Official Voucher UI
  const accentColor = schema.color || '#475569';
  const issueDate = String(fields.issueDate || fields.departDate || fields.checkInDate || ticket.createdAt.slice(0, 10));
  const sellerName = String(fields.sellerName || ticket.fileName || schema.displayName);
  const displayFields = schema.fields
    .filter((f) => f.key !== 'amount' && f.key !== 'remarks')
    .slice(0, compact ? 4 : 8);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border-2 bg-[#fcfbf7] text-[#22242a] shadow-xs ${
        compact ? 'p-3.5' : 'p-5'
      }`}
      style={{ borderColor: accentColor }}
    >
      <div className="flex items-start justify-between gap-2 border-b pb-2" style={{ borderColor: `${accentColor}55` }}>
        <div className="min-w-0">
          <div className={`truncate font-bold ${compact ? 'text-xs' : 'text-sm'}`} style={{ color: accentColor }}>
            {schema.displayName}
          </div>
          <div className="mt-0.5 text-[11px] text-[#585d68]">
            {schema.expenseCategoryLabel} · 电子报销凭证
          </div>
        </div>
        <div className="shrink-0 text-right font-mono text-[10px] text-[#585d68] tabular-nums">
          <div>日期: {issueDate}</div>
          <div>ID: {ticketId}</div>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
        <div className="col-span-2 truncate font-semibold text-[#181a20]">
          收款/商户：{sellerName}
        </div>
        {displayFields.map((tpl) => {
          const v = fields[tpl.key];
          if (v === undefined || v === '') return null;
          return (
            <div key={tpl.key} className="truncate text-[#494e58]">
              <span className="text-[#727782]">{tpl.label}：</span>
              <span className="font-mono tabular-nums">{String(v)}</span>
            </div>
          );
        })}
      </div>

      <div
        className="mt-3 flex items-center justify-between rounded px-2.5 py-1.5"
        style={{ backgroundColor: `${accentColor}12` }}
      >
        <span className="text-[11px] font-medium text-[#3b404a]">
          大写：{numberToChineseRmb(amount)}
        </span>
        <span className="font-mono text-base font-bold tabular-nums" style={{ color: accentColor }}>
          ¥{amount.toFixed(2)}
        </span>
      </div>

      {fields.remarks && (
        <div className="mt-1.5 truncate text-[10px] text-[#646974]">备注：{String(fields.remarks)}</div>
      )}
    </div>
  );
};

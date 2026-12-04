import * as XLSX from 'xlsx';
import { InvoiceRecord, TicketTypeSchema, TripRecord } from '../types/domain';
import { getSchemaMeta } from './typeRegistry';

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getInvoiceDate(inv: InvoiceRecord): string {
  return String(inv.fields.departDate || inv.fields.checkInDate || inv.fields.issueDate || inv.createdAt.slice(0, 10));
}

export function getInvoiceAmount(inv: InvoiceRecord): number {
  return Number(inv.fields.amount || 0);
}

export function getInvoiceTitleSummary(inv: InvoiceRecord): string {
  if (inv.typeKey === 'train') {
    const dep = inv.fields.departStation || '?';
    const arr = inv.fields.arriveStation || '?';
    const no = inv.fields.trainNo || '';
    return `${dep} → ${arr} ${no}`.trim();
  }
  if (inv.typeKey === 'hotel') {
    const seller = inv.fields.sellerName || '住宿';
    const nights = inv.fields.nights || 1;
    return `${seller} (${nights}晚)`;
  }
  return String(inv.fields.sellerName || inv.fields.remarks || inv.fileName);
}

export function exportInvoicesToExcel(
  invoices: InvoiceRecord[],
  trips: TripRecord[],
  schemas: TicketTypeSchema[],
  fileName = '差旅报销票据明细.xlsx'
) {
  const tripMap = new Map(trips.map((t) => [t.id, t]));

  const rows = invoices.map((inv, index) => {
    const schema = getSchemaMeta(schemas, inv.typeKey);
    const trip = inv.tripId ? tripMap.get(inv.tripId) : undefined;
    return {
      序号: index + 1,
      费用类别: schema.expenseCategoryLabel,
      票据类型: schema.displayName,
      日期: getInvoiceDate(inv),
      行程摘要: getInvoiceTitleSummary(inv),
      '金额(元)': getInvoiceAmount(inv),
      关联行程: trip ? trip.name : '未关联',
      去返程: inv.direction || '-',
      城市: inv.normalizedCity || String(inv.fields.city || '-'),
      发票代码: String(inv.fields.invoiceCode || ''),
      发票号码: String(inv.fields.invoiceNumber || ''),
      销售方或车次: String(inv.fields.sellerName || inv.fields.trainNo || ''),
      入住或出发时间: String(inv.fields.checkInDate || inv.fields.departTime || ''),
      离店或到达: String(inv.fields.checkOutDate || inv.fields.arriveStation || ''),
      住宿天数: inv.typeKey === 'hotel' ? Number(inv.fields.nights || 1) : '',
      置信度: `${inv.confidence}%`,
      状态: inv.needsReview ? '待核对' : '已确认',
      备注: String(inv.fields.remarks || ''),
    };
  });

  const wb = XLSX.utils.book_new();
  const wsInvoices = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, wsInvoices, '票据明细');

  if (trips.length > 0) {
    const tripRows = trips.map((t, i) => ({
      序号: i + 1,
      行程名称: t.name,
      出发日期: t.departDate,
      返程日期: t.returnDate,
      类型: t.isRoundTrip ? '往返闭环' : '单程',
      出差天数: t.travelDays,
      '火车费用(元)': t.trainFee,
      '短途交通(元)': t.localTransportFee,
      '住宿费用(元)': t.hotelFee,
      '其他费用(元)': t.otherFee,
      '票据实付合计(元)': t.invoicePaidTotal,
      '补贴合计(元)': t.subsidyTotal,
      '行程总费用(元)': t.grandTotal,
      备注: t.notes || '',
    }));
    const wsTrips = XLSX.utils.json_to_sheet(tripRows);
    XLSX.utils.book_append_sheet(wb, wsTrips, '行程与补贴汇总');
  }

  XLSX.writeFile(wb, fileName);
}

export function generateInvoicesMarkdown(
  invoices: InvoiceRecord[],
  trips: TripRecord[],
  schemas: TicketTypeSchema[],
  title = '差旅报销票据明细'
): string {
  const tripMap = new Map(trips.map((t) => [t.id, t]));
  const totalPaid = invoices.reduce((s, i) => s + getInvoiceAmount(i), 0);
  const totalSubsidy = trips.reduce((s, t) => s + t.subsidyTotal, 0);

  const lines: string[] = [
    `# ${title}`,
    '',
    `> 导出时间：${new Date().toLocaleString('zh-CN')} · 票据数：${invoices.length} 张 · 票据实付：¥${totalPaid.toFixed(2)} · 补贴合计：¥${totalSubsidy.toFixed(2)} · 费用总计：¥${(totalPaid + totalSubsidy).toFixed(2)}`,
    '',
    '| 序号 | 费用类别 | 日期 | 摘要 / 商户 | 金额 (元) | 发票号码 | 关联行程 | 状态 |',
    '| --- | --- | --- | --- | ---: | --- | --- | --- |',
  ];

  invoices.forEach((inv, idx) => {
    const schema = getSchemaMeta(schemas, inv.typeKey);
    const trip = inv.tripId ? tripMap.get(inv.tripId) : undefined;
    lines.push(
      `| ${idx + 1} | ${schema.expenseCategoryLabel} | ${getInvoiceDate(inv)} | ${getInvoiceTitleSummary(inv).replace(/\|/g, '/')} | ${getInvoiceAmount(inv).toFixed(2)} | ${inv.fields.invoiceNumber || '-'} | ${trip ? trip.name.replace(/\|/g, '/') : '未关联'} | ${inv.needsReview ? '待核对' : '已确认'} |`
    );
  });

  if (trips.length > 0) {
    lines.push('', '## 行程与补贴明细', '');
    lines.push('| 行程名称 | 起止日期 | 天数 | 票据实付 (元) | 补贴合计 (元) | 行程总费用 (元) | 补贴构成 |');
    lines.push('| --- | --- | ---: | ---: | ---: | ---: | --- |');
    trips.forEach((t) => {
      const subDesc = t.subsidySnapshot.breakdown.map((b) => `${b.name} ¥${b.dailyRate}×${b.days}天`).join('；') || '-';
      lines.push(
        `| ${t.name} | ${t.departDate} ~ ${t.returnDate} | ${t.travelDays} | ${t.invoicePaidTotal.toFixed(2)} | ${t.subsidyTotal.toFixed(2)} | ${t.grandTotal.toFixed(2)} | ${subDesc} |`
      );
    });
  }

  return lines.join('\n');
}

export function generateInvoicesHtml(
  invoices: InvoiceRecord[],
  trips: TripRecord[],
  schemas: TicketTypeSchema[],
  chartSvgs: { title: string; svgMarkup: string }[] = [],
  title = '差旅报销汇总资料'
): string {
  const tripMap = new Map(trips.map((t) => [t.id, t]));
  const totalPaid = invoices.reduce((s, i) => s + getInvoiceAmount(i), 0);
  const totalSubsidy = trips.reduce((s, t) => s + t.subsidyTotal, 0);

  const invoiceRowsHtml = invoices
    .map((inv, idx) => {
      const schema = getSchemaMeta(schemas, inv.typeKey);
      const trip = inv.tripId ? tripMap.get(inv.tripId) : undefined;
      return `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(schema.expenseCategoryLabel)}</td>
        <td>${escapeHtml(getInvoiceDate(inv))}</td>
        <td>${escapeHtml(getInvoiceTitleSummary(inv))}</td>
        <td style="text-align:right;font-family:monospace;">¥${getInvoiceAmount(inv).toFixed(2)}</td>
        <td style="font-family:monospace;">${escapeHtml(inv.fields.invoiceNumber || '-')}</td>
        <td>${escapeHtml(trip ? trip.name : '未关联')}</td>
        <td>${inv.needsReview ? '待核对' : '已确认'}</td>
      </tr>`;
    })
    .join('\n');

  const tripRowsHtml = trips
    .map((t) => {
      const subDesc = t.subsidySnapshot.breakdown.map((b) => `${b.name}: ¥${b.subtotal.toFixed(2)}`).join(' / ');
      return `<tr>
        <td>${escapeHtml(t.name)}</td>
        <td style="font-family:monospace;">${escapeHtml(t.departDate)} ~ ${escapeHtml(t.returnDate)}</td>
        <td style="text-align:right;">${t.travelDays} 天</td>
        <td style="text-align:right;font-family:monospace;">¥${t.invoicePaidTotal.toFixed(2)}</td>
        <td style="text-align:right;font-family:monospace;">¥${t.subsidyTotal.toFixed(2)}</td>
        <td style="text-align:right;font-family:monospace;font-weight:600;">¥${t.grandTotal.toFixed(2)}</td>
        <td>${escapeHtml(subDesc || '-')}</td>
      </tr>`;
    })
    .join('\n');

  const chartsHtml = chartSvgs
    .map(
      (c) => `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin-bottom:16px;background:#fff;">
        <h3 style="margin:0 0 12px 0;font-size:14px;color:#0f172a;">${escapeHtml(c.title)}</h3>
        ${c.svgMarkup}
      </div>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px; }
    .container { max-width: 1120px; margin: 0 auto; background: #fff; padding: 32px; border: 1px solid #e2e8f0; border-radius: 10px; }
    h1 { margin: 0 0 8px 0; font-size: 22px; }
    .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; }
    .kpi-label { font-size: 12px; color: #64748b; }
    .kpi-val { font-size: 20px; font-weight: 700; font-family: monospace; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 28px; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    h2 { font-size: 16px; margin: 24px 0 12px 0; }
  </style>
</head>
<body>
  <div class="container">
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">生成时间：${escapeHtml(new Date().toLocaleString('zh-CN'))} · 纯本地离线生成</div>
    <div class="kpis">
      <div class="kpi"><div class="kpi-label">票据数量</div><div class="kpi-val">${invoices.length} 张</div></div>
      <div class="kpi"><div class="kpi-label">票据实付合计</div><div class="kpi-val">¥${totalPaid.toFixed(2)}</div></div>
      <div class="kpi"><div class="kpi-label">差旅补贴合计</div><div class="kpi-val">¥${totalSubsidy.toFixed(2)}</div></div>
      <div class="kpi"><div class="kpi-label">报销总金额</div><div class="kpi-val" style="color:#2563eb;">¥${(totalPaid + totalSubsidy).toFixed(2)}</div></div>
    </div>
    <h2>一、票据明细表</h2>
    <table>
      <thead><tr><th>序号</th><th>费用类别</th><th>日期</th><th>摘要 / 商户</th><th style="text-align:right;">金额</th><th>发票号码</th><th>关联行程</th><th>状态</th></tr></thead>
      <tbody>${invoiceRowsHtml}</tbody>
    </table>
    ${trips.length > 0 ? `<h2>二、行程与补贴明细</h2><table><thead><tr><th>行程名称</th><th>起止日期</th><th style="text-align:right;">天数</th><th style="text-align:right;">票据实付</th><th style="text-align:right;">补贴合计</th><th style="text-align:right;">总费用</th><th>补贴构成</th></tr></thead><tbody>${tripRowsHtml}</tbody></table>` : ''}
    ${chartsHtml ? `<h2>三、可视化统计图表</h2>${chartsHtml}` : ''}
  </div>
</body>
</html>`;
}

export function generateTableSvg(
  invoices: InvoiceRecord[],
  trips: TripRecord[],
  schemas: TicketTypeSchema[],
  chartSvgs: { title: string; svgMarkup: string }[] = [],
  title = '差旅报销明细表'
): string {
  const rowH = 32;
  const headerH = 88;
  const tableH = (invoices.length + 1) * rowH + 20;
  const chartsH = chartSvgs.length * 300;
  const totalH = headerH + tableH + chartsH + 40;
  const width = 1040;

  const totalPaid = invoices.reduce((s, i) => s + getInvoiceAmount(i), 0);
  const totalSubsidy = trips.reduce((s, t) => s + t.subsidyTotal, 0);

  const rowsSvg = invoices
    .map((inv, idx) => {
      const y = headerH + 34 + idx * rowH;
      const schema = getSchemaMeta(schemas, inv.typeKey);
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      return `<g>
        <rect x="24" y="${y}" width="992" height="${rowH}" fill="${bg}" stroke="#e2e8f0" stroke-width="0.5"/>
        <text x="36" y="${y + 21}" font-size="12" fill="#334155">${idx + 1}</text>
        <text x="80" y="${y + 21}" font-size="12" fill="#0f172a">${escapeHtml(schema.expenseCategoryLabel)}</text>
        <text x="210" y="${y + 21}" font-size="12" fill="#475569" font-family="monospace">${escapeHtml(getInvoiceDate(inv))}</text>
        <text x="330" y="${y + 21}" font-size="12" fill="#0f172a">${escapeHtml(getInvoiceTitleSummary(inv).slice(0, 28))}</text>
        <text x="690" y="${y + 21}" font-size="12" fill="#0f172a" font-family="monospace" text-anchor="end">¥${getInvoiceAmount(inv).toFixed(2)}</text>
        <text x="720" y="${y + 21}" font-size="12" fill="#475569" font-family="monospace">${escapeHtml(String(inv.fields.invoiceNumber || '-').slice(0, 20))}</text>
        <text x="940" y="${y + 21}" font-size="12" fill="${inv.needsReview ? '#d97706' : '#16a34a'}">${inv.needsReview ? '待核对' : '已确认'}</text>
      </g>`;
    })
    .join('\n');

  const embeddedCharts = chartSvgs
    .map((c, idx) => {
      const cy = headerH + tableH + 20 + idx * 300;
      return `<g transform="translate(24, ${cy})">
        <rect x="0" y="0" width="992" height="280" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
        <text x="16" y="26" font-size="14" font-weight="600" fill="#0f172a">${escapeHtml(c.title)}</text>
        <g transform="translate(16, 40)">${c.svgMarkup}</g>
      </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalH}" viewBox="0 0 ${width} ${totalH}">
    <rect width="100%" height="100%" fill="#ffffff"/>
    <text x="24" y="40" font-size="20" font-weight="700" fill="#0f172a" font-family="sans-serif">${escapeHtml(title)}</text>
    <text x="24" y="64" font-size="12" fill="#475569" font-family="sans-serif">票据数: ${invoices.length} 张 · 票据实付: ¥${totalPaid.toFixed(2)} · 补贴合计: ¥${totalSubsidy.toFixed(2)} · 总计: ¥${(totalPaid + totalSubsidy).toFixed(2)}</text>
    <rect x="24" y="${headerH}" width="992" height="34" fill="#f1f5f9" stroke="#cbd5e1"/>
    <text x="36" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155">序号</text>
    <text x="80" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155">费用类别</text>
    <text x="210" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155">日期</text>
    <text x="330" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155">摘要 / 商户</text>
    <text x="690" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155" text-anchor="end">金额</text>
    <text x="720" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155">发票号码</text>
    <text x="940" y="${headerH + 21}" font-size="12" font-weight="600" fill="#334155">状态</text>
    ${rowsSvg}
    ${embeddedCharts}
  </svg>`;
}

export async function exportSvgElementToPng(svgEl: SVGSVGElement, fileName: string) {
  const serializer = new XMLSerializer();
  let svgStr = serializer.serializeToString(svgEl);
  if (!svgStr.includes('xmlns="http://www.w3.org/2000/svg"')) {
    svgStr = svgStr.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  const rect = svgEl.getBoundingClientRect();
  const w = Math.max(640, Math.round(rect.width || 800));
  const h = Math.max(320, Math.round(rect.height || 400));

  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2; // HD 2x export
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (blob) triggerDownload(blob, fileName);
          URL.revokeObjectURL(url);
          resolve();
        }, 'image/png');
      } else {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG 渲染 PNG 失败'));
    };
    img.src = url;
  });
}

export function exportSvgElementToSvg(svgEl: SVGSVGElement, fileName: string) {
  const serializer = new XMLSerializer();
  let svgStr = serializer.serializeToString(svgEl);
  if (!svgStr.includes('xmlns="http://www.w3.org/2000/svg"')) {
    svgStr = svgStr.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  triggerDownload(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), fileName);
}

export function generateReimbursementSummaryText(
  invoices: InvoiceRecord[],
  trips: TripRecord[],
  schemas: TicketTypeSchema[]
): string {
  const totalPaid = invoices.reduce((s, i) => s + getInvoiceAmount(i), 0);
  const totalSubsidy = trips.reduce((s, t) => s + t.subsidyTotal, 0);

  const byCat = new Map<string, number>();
  for (const inv of invoices) {
    const schema = getSchemaMeta(schemas, inv.typeKey);
    byCat.set(schema.expenseCategoryLabel, (byCat.get(schema.expenseCategoryLabel) || 0) + getInvoiceAmount(inv));
  }

  const lines: string[] = [
    '【差旅报销汇总明细】',
    `生成时间：${new Date().toLocaleString('zh-CN')}`,
    `报销总金额：¥${(totalPaid + totalSubsidy).toFixed(2)}（票据实付 ¥${totalPaid.toFixed(2)} + 差旅补贴 ¥${totalSubsidy.toFixed(2)}）`,
    '',
    '一、分项费用汇总：',
    ...Array.from(byCat.entries()).map(([cat, amt]) => `  - ${cat}：¥${amt.toFixed(2)}`),
    `  - 差旅补贴合计：¥${totalSubsidy.toFixed(2)}`,
    '',
  ];

  if (trips.length > 0) {
    lines.push('二、行程及补贴明细：');
    trips.forEach((t, i) => {
      const subItems = t.subsidySnapshot.breakdown.map((b) => `${b.name} ¥${b.subtotal.toFixed(2)}`).join('，');
      lines.push(
        `  ${i + 1}. ${t.name}（${t.departDate} ~ ${t.returnDate}，共 ${t.travelDays} 天，${t.isRoundTrip ? '往返闭环' : '单程'}）`
      );
      lines.push(
        `     票据实付 ¥${t.invoicePaidTotal.toFixed(2)}（火车 ¥${t.trainFee.toFixed(2)} / 交通 ¥${t.localTransportFee.toFixed(2)} / 住宿 ¥${t.hotelFee.toFixed(2)}）+ 补贴 ¥${t.subsidyTotal.toFixed(2)}（${subItems || '无'}）= 合计 ¥${t.grandTotal.toFixed(2)}`
      );
    });
    lines.push('');
  }

  lines.push(`三、票据清单（共 ${invoices.length} 张）：`);
  invoices.forEach((inv, idx) => {
    const schema = getSchemaMeta(schemas, inv.typeKey);
    lines.push(
      `  ${idx + 1}. [${schema.expenseCategoryLabel}] ${getInvoiceDate(inv)} | ${getInvoiceTitleSummary(inv)} | ¥${getInvoiceAmount(inv).toFixed(2)}${inv.fields.invoiceNumber ? ` | 票号:${inv.fields.invoiceNumber}` : ''}`
    );
  });

  return lines.join('\n');
}

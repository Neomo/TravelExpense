// Pure browser-local HTML5 Canvas generator for realistic Chinese e-invoice & 12306 ticket test images
// Zero network requests; lets users test local OCR/parsing/grouping/subsidy workflows immediately.

export interface SampleTicketSpec {
  fileName: string;
  presetText: string;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

function createTrainTicketCanvas(opts: {
  fileName: string;
  trainNo: string;
  departDate: string;
  departTime: string;
  departStation: string;
  arriveStation: string;
  coach: string;
  seat: string;
  seatClass: string;
  price: string;
  invoiceNo: string;
}): SampleTicketSpec {
  const presetText = [
    '铁路电子客票',
    '电子发票（铁路电子客票）',
    `发票号码：${opts.invoiceNo}`,
    `开票日期：${opts.departDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日')}`,
    `${opts.departStation}站 → ${opts.arriveStation}站`,
    `车次：${opts.trainNo} ${opts.departDate} ${opts.departTime}开`,
    `${opts.coach}车${opts.seat} ${opts.seatClass}`,
    `票价：￥${opts.price}`,
    `校验码：88412093746182930112`,
  ].join('\n');

  return {
    fileName: opts.fileName,
    presetText,
    draw: (ctx, w, h) => {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#1E3A8A';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      // Header bar
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(24, 24, w - 48, 76);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px "Noto Sans SC", sans-serif';
      ctx.fillText('电子发票（铁路电子客票）', 50, 72);

      ctx.font = '18px monospace';
      ctx.fillText(`发票号码: ${opts.invoiceNo}`, w - 370, 70);

      // Stations & Train
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 42px "Noto Sans SC", sans-serif';
      ctx.fillText(`${opts.departStation}站`, 60, 175);
      ctx.fillText(`${opts.arriveStation}站`, w - 260, 175);

      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 30px monospace';
      ctx.fillText(`${opts.trainNo}`, w / 2 - 55, 160);
      ctx.font = '24px sans-serif';
      ctx.fillText('────────▶', w / 2 - 80, 192);

      // Details
      ctx.fillStyle = '#334155';
      ctx.font = '22px "Noto Sans SC", sans-serif';
      ctx.fillText(`乘车日期：${opts.departDate}   出发时间：${opts.departTime}开`, 60, 250);
      ctx.fillText(`车厢席位：${opts.coach}车 ${opts.seat}   座位等级：${opts.seatClass}`, 60, 295);
      ctx.fillText(`开票日期：${opts.departDate}`, 60, 340);

      // Price box
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(`票价：￥${opts.price}`, 60, 410);

      ctx.fillStyle = '#64748B';
      ctx.font = '16px monospace';
      ctx.fillText('国家税务总局监制 · 中国铁路电子客票', 60, h - 52);
    },
  };
}

function createInvoiceCanvas(opts: {
  fileName: string;
  title: string;
  categoryLine: string;
  seller: string;
  issueDate: string;
  invoiceCode: string;
  invoiceNo: string;
  exclTax: string;
  tax: string;
  total: string;
  remarks: string;
}): SampleTicketSpec {
  const presetText = [
    '电子发票（普通发票）',
    `发票代码：${opts.invoiceCode}`,
    `发票号码：${opts.invoiceNo}`,
    `开票日期：${opts.issueDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日')}`,
    `项目名称：${opts.categoryLine}`,
    `销售方名称：${opts.seller}`,
    `金额：${opts.exclTax} 税额：${opts.tax}`,
    `价税合计（小写）：￥${opts.total}`,
    `备注：${opts.remarks}`,
  ].join('\n');

  return {
    fileName: opts.fileName,
    presetText,
    draw: (ctx, w, h) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      ctx.fillStyle = '#B91C1C';
      ctx.font = 'bold 28px "Noto Sans SC", sans-serif';
      ctx.fillText(opts.title, 54, 76);

      ctx.fillStyle = '#1E293B';
      ctx.font = '18px monospace';
      ctx.fillText(`发票代码: ${opts.invoiceCode}`, w - 360, 58);
      ctx.fillText(`发票号码: ${opts.invoiceNo}`, w - 360, 84);
      ctx.fillText(`开票日期: ${opts.issueDate}`, w - 360, 110);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(48, 134, w - 96, 220);

      ctx.fillStyle = '#0F172A';
      ctx.font = '20px "Noto Sans SC", sans-serif';
      ctx.fillText(`项目名称：${opts.categoryLine}`, 68, 178);
      ctx.fillText(`销售方名称：${opts.seller}`, 68, 222);
      ctx.fillText(`不含税金额：￥${opts.exclTax}    税额：￥${opts.tax}`, 68, 266);

      ctx.font = 'bold 26px monospace';
      ctx.fillText(`价税合计（小写）：￥${opts.total}`, 68, 325);

      ctx.fillStyle = '#475569';
      ctx.font = '18px "Noto Sans SC", sans-serif';
      ctx.fillText(`备注：${opts.remarks}`, 54, 400);
    },
  };
}

export function generateLocalSampleFiles(): { file: File; hintText: string }[] {
  const specs: SampleTicketSpec[] = [
    createTrainTicketCanvas({
      fileName: '12306_G1011_武汉到长沙.png',
      trainNo: 'G1011',
      departDate: '2026-11-13',
      departTime: '08:35',
      departStation: '武汉',
      arriveStation: '长沙南',
      coach: '05',
      seat: '12A号',
      seatClass: '二等座',
      price: '164.50',
      invoiceNo: '264200000011892301',
    }),
    createInvoiceCanvas({
      fileName: '滴滴客运_长沙市内交通.png',
      title: '电子发票（普通发票）',
      categoryLine: '*运输服务*客运服务费',
      seller: '长沙滴滴出行科技有限公司',
      issueDate: '2026-11-13',
      invoiceCode: '043002300111',
      invoiceNo: '89210452',
      exclTax: '46.60',
      tax: '1.40',
      total: '48.00',
      remarks: '长沙市网约车行程单号 20261113881',
    }),
    createTrainTicketCanvas({
      fileName: '12306_G6025_长沙到深圳.png',
      trainNo: 'G6025',
      departDate: '2026-11-14',
      departTime: '09:20',
      departStation: '长沙南',
      arriveStation: '深圳北',
      coach: '03',
      seat: '08F号',
      seatClass: '二等座',
      price: '388.50',
      invoiceNo: '264300000022918412',
    }),
    createInvoiceCanvas({
      fileName: '全季酒店_深圳住宿费.png',
      title: '电子发票（普通发票）',
      categoryLine: '*生活服务*住宿服务',
      seller: '深圳南山全季酒店有限公司',
      issueDate: '2026-11-15',
      invoiceCode: '044032300111',
      invoiceNo: '77192034',
      exclTax: '471.70',
      tax: '28.30',
      total: '500.00',
      remarks: '深圳 入住日期:2026-11-14 离店日期:2026-11-15 共1晚',
    }),
    createTrainTicketCanvas({
      fileName: '12306_G1018_深圳回武汉.png',
      trainNo: 'G1018',
      departDate: '2026-11-15',
      departTime: '17:10',
      departStation: '深圳北',
      arriveStation: '武汉',
      coach: '07',
      seat: '04C号',
      seatClass: '二等座',
      price: '538.50',
      invoiceNo: '264400000033827105',
    }),
  ];

  return specs.map((spec) => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (ctx) spec.draw(ctx, 960, 500);
    const dataUrl = canvas.toDataURL('image/png');
    const byteStr = atob(dataUrl.split(',')[1]);
    const ab = new ArrayBuffer(byteStr.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteStr.length; i++) ia[i] = byteStr.charCodeAt(i);
    const file = new File([ab], spec.fileName, { type: 'image/png' });
    return { file, hintText: spec.presetText };
  });
}

import * as pdfjsLib from 'pdfjs-dist';

// Configure local Vite-bundled PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface PreprocessedResult {
  originalDataUrl: string;
  preprocessedDataUrl: string;
  width: number;
  height: number;
  detectedSkewDeg: number;
}

export interface PdfExtractResult {
  text: string;
  imageDataUrl: string;
  preprocessedDataUrl: string;
  hasEmbeddedText: boolean;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('无法读取图片文件'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

function estimateSkewAngle(gray: Uint8ClampedArray, width: number, height: number): number {
  const scale = Math.min(1, 360 / Math.max(width, height));
  const sw = Math.max(40, Math.floor(width * scale));
  const sh = Math.max(40, Math.floor(height * scale));
  const small = new Uint8Array(sw * sh);

  for (let y = 0; y < sh; y++) {
    const srcY = Math.min(height - 1, Math.floor(y / scale));
    for (let x = 0; x < sw; x++) {
      const srcX = Math.min(width - 1, Math.floor(x / scale));
      small[y * sw + x] = gray[srcY * width + srcX] < 145 ? 1 : 0;
    }
  }

  let bestAngle = 0;
  let maxVariance = -1;
  const cx = sw / 2;
  const cy = sh / 2;

  for (let deg = -5; deg <= 5; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rowSums = new Float64Array(sh);

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (small[y * sw + x] === 0) continue;
        const ny = Math.round((x - cx) * sin + (y - cy) * cos + cy);
        if (ny >= 0 && ny < sh) {
          rowSums[ny] += 1;
        }
      }
    }

    let mean = 0;
    for (let i = 0; i < sh; i++) mean += rowSums[i];
    mean /= sh;

    let variance = 0;
    for (let i = 0; i < sh; i++) {
      const d = rowSums[i] - mean;
      variance += d * d;
    }

    if (variance > maxVariance) {
      maxVariance = variance;
      bestAngle = deg;
    }
  }

  return Math.abs(bestAngle) < 0.5 ? 0 : bestAngle;
}

function otsuThreshold(gray: Uint8ClampedArray): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}

export function preprocessCanvas(sourceCanvas: HTMLCanvasElement): {
  preprocessedDataUrl: string;
  detectedSkewDeg: number;
} {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { preprocessedDataUrl: sourceCanvas.toDataURL('image/png'), detectedSkewDeg: 0 };
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const gray = new Uint8ClampedArray(w * h);

  // 1. Suppress Chinese red invoice tax seals & red table lines, then convert to luminance
  let minVal = 255;
  let maxVal = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    let lum: number;
    // Detect saturated red/crimson stamps or red invoice grid lines
    if (r > 120 && r - g > 38 && r - b > 38) {
      // Map red stamp/border toward bright background while leaving black text intact
      lum = Math.min(255, Math.round(r * 0.85 + g * 0.1 + b * 0.05 + 45));
    } else {
      lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }

    gray[p] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
  }

  const range = Math.max(1, maxVal - minVal);
  for (let p = 0; p < gray.length; p++) {
    const stretched = Math.min(255, Math.max(0, Math.round(((gray[p] - minVal) / range) * 255)));
    gray[p] = stretched;
  }

  // 2. Estimate skew angle
  const skewDeg = estimateSkewAngle(gray, w, h);

  // 3. Otsu soft binarization / contrast enhancement
  const threshold = otsuThreshold(gray);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) {
    return { preprocessedDataUrl: sourceCanvas.toDataURL('image/png'), detectedSkewDeg: 0 };
  }

  const outData = outCtx.createImageData(w, h);
  for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
    const g = gray[p];
    const val =
      g > threshold + 12
        ? 255
        : g < threshold - 18
        ? 0
        : Math.min(255, Math.max(0, Math.round(((g - (threshold - 18)) / 30) * 255)));
    outData.data[i] = val;
    outData.data[i + 1] = val;
    outData.data[i + 2] = val;
    outData.data[i + 3] = 255;
  }

  if (skewDeg !== 0) {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tCtx = tempCanvas.getContext('2d');
    if (tCtx) {
      tCtx.putImageData(outData, 0, 0);
      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, w, h);
      outCtx.save();
      outCtx.translate(w / 2, h / 2);
      outCtx.rotate((skewDeg * Math.PI) / 180);
      outCtx.drawImage(tempCanvas, -w / 2, -h / 2);
      outCtx.restore();
    } else {
      outCtx.putImageData(outData, 0, 0);
    }
  } else {
    outCtx.putImageData(outData, 0, 0);
  }

  return {
    preprocessedDataUrl: outCanvas.toDataURL('image/png'),
    detectedSkewDeg: skewDeg,
  };
}

export async function preprocessImageFile(file: File): Promise<PreprocessedResult> {
  const img = await loadImageFromFile(file);

  const maxDim = Math.max(img.width, img.height);
  const scale = maxDim < 1000 ? Math.min(2, 1600 / maxDim) : maxDim > 2400 ? 2400 / maxDim : 1;
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 初始化失败');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const originalDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const { preprocessedDataUrl, detectedSkewDeg } = preprocessCanvas(canvas);

  return {
    originalDataUrl,
    preprocessedDataUrl,
    width: w,
    height: h,
    detectedSkewDeg,
  };
}

interface PositionedPdfToken {
  str: string;
  x: number;
  y: number;
  width: number;
}

function reconstructPdfPageLines(
  items: unknown[],
  viewport: pdfjsLib.PageViewport
): string {
  const tokens: PositionedPdfToken[] = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object' || !('str' in rawItem)) continue;
    const item = rawItem as { str: string; transform: number[]; width?: number };
    const text = item.str;
    if (!text || !text.trim()) continue;

    // Transform PDF coordinates into normalized top-left viewport coordinates
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const x = tx[4];
    const y = tx[5];
    const width = (item.width || 0) * viewport.scale;

    tokens.push({ str: text.trim(), x, y, width });
  }

  if (tokens.length === 0) return '';

  // Sort top-to-bottom, then cluster into visual horizontal rows (tolerance <= 6px at scale 1)
  tokens.sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: PositionedPdfToken[][] = [];
  for (const tok of tokens) {
    const lastRow = rows[rows.length - 1];
    if (!lastRow || Math.abs(tok.y - lastRow[0].y) > 6) {
      rows.push([tok]);
    } else {
      lastRow.push(tok);
    }
  }

  const lines: string[] = [];
  const halfX = viewport.width * 0.48;

  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let line = '';
    for (let i = 0; i < row.length; i++) {
      const cur = row[i];
      if (i > 0) {
        const prev = row[i - 1];
        const gap = cur.x - (prev.x + prev.width);
        // Preserve separation across columns or spaces
        if (gap > 3 || /[A-Za-z0-9]$/.test(prev.str) || /^[A-Za-z0-9]/.test(cur.str)) {
          line += ' ';
        }
      }
      line += cur.str;
    }

    // Annotate dual-column 数电票 buyer vs seller row if both halves contain 名称：
    const leftText = row.filter((t) => t.x < halfX).map((t) => t.str).join(' ');
    const rightText = row.filter((t) => t.x >= halfX).map((t) => t.str).join(' ');
    if (leftText.includes('名称') && rightText.includes('名称')) {
      const bMatch = leftText.match(/名称[:\s]*(.+)$/);
      const sMatch = rightText.match(/名称[:\s]*(.+)$/);
      if (bMatch?.[1]) lines.push(`购买方名称：${bMatch[1].trim()}`);
      if (sMatch?.[1]) lines.push(`销售方名称：${sMatch[1].trim()}`);
    }

    lines.push(line);
  }

  return lines.join('\n');
}

export async function extractFromPdfFile(file: File): Promise<PdfExtractResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
  });
  const pdf = await loadingTask.promise;

  let fullText = '';
  const numPages = Math.min(pdf.numPages, 3);
  for (let p = 1; p <= numPages; p++) {
    const page = await pdf.getPage(p);
    const vp1 = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();
    const reconstructed = reconstructPdfPageLines(textContent.items, vp1);
    fullText += reconstructed + '\n';
  }

  // Render page 1 to canvas for visual preview and OCR fallback if scanned PDF
  const firstPage = await pdf.getPage(1);
  const viewport = firstPage.getViewport({ scale: 2.0 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('PDF 渲染上下文创建失败');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await firstPage.render({ canvasContext: ctx, viewport, canvas }).promise;
  const imageDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const { preprocessedDataUrl } = preprocessCanvas(canvas);

  const trimmed = fullText.trim();
  const hasEmbeddedText = trimmed.length >= 25;

  return {
    text: trimmed,
    imageDataUrl,
    preprocessedDataUrl,
    hasEmbeddedText,
  };
}

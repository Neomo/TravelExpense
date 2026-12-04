import { createWorker, Worker } from 'tesseract.js';
import { extractFromPdfFile, preprocessImageFile } from './imagePreprocessor';

export interface OcrProgressEvent {
  fileName: string;
  stage: 'preprocessing' | 'loading_engine' | 'recognizing' | 'parsing' | 'done' | 'error';
  progress: number; // 0 to 100
  message: string;
}

export interface LocalOcrOutput {
  fileName: string;
  fileType: 'image' | 'pdf';
  rawText: string;
  imageDataUrl: string;
  preprocessedDataUrl: string;
  usedEmbeddedPdfText: boolean;
}

let cachedWorker: Worker | null = null;
let workerInitPromise: Promise<Worker> | null = null;

async function getOcrWorker(onProgress?: (pct: number, msg: string) => void): Promise<Worker> {
  if (cachedWorker) return cachedWorker;
  if (workerInitPromise) return workerInitPromise;

  workerInitPromise = (async () => {
    onProgress?.(10, '正在初始化本地简体中文 OCR 引擎...');
    const worker = await createWorker('chi_sim+eng', 1, {
      logger: (m) => {
        if (m.status === 'loading language traineddata') {
          onProgress?.(Math.round(15 + (m.progress || 0) * 35), '正在加载本地中文票据识别模型...');
        } else if (m.status === 'recognizing text') {
          onProgress?.(Math.round(50 + (m.progress || 0) * 45), '正在本地识别票据文字...');
        }
      },
    });
    await worker.setParameters({
      preserve_interword_spaces: '1',
    });
    cachedWorker = worker;
    return worker;
  })();

  try {
    return await workerInitPromise;
  } catch (err) {
    workerInitPromise = null;
    throw err;
  }
}

export async function runLocalRecognition(
  file: File,
  onProgress?: (evt: OcrProgressEvent) => void
): Promise<LocalOcrOutput> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  onProgress?.({
    fileName: file.name,
    stage: 'preprocessing',
    progress: 12,
    message: isPdf ? '正在本地解析 PDF 版式与文本...' : '正在执行灰度增强、纠偏与二值化预处理...',
  });

  if (isPdf) {
    const pdfRes = await extractFromPdfFile(file);
    if (pdfRes.hasEmbeddedText) {
      onProgress?.({
        fileName: file.name,
        stage: 'parsing',
        progress: 88,
        message: '已从电子发票 PDF 本地提取精确文本，正在解析字段...',
      });
      return {
        fileName: file.name,
        fileType: 'pdf',
        rawText: pdfRes.text,
        imageDataUrl: pdfRes.imageDataUrl,
        preprocessedDataUrl: pdfRes.preprocessedDataUrl,
        usedEmbeddedPdfText: true,
      };
    }

    // Scanned PDF fallback to local Tesseract OCR
    onProgress?.({
      fileName: file.name,
      stage: 'loading_engine',
      progress: 30,
      message: '扫描版 PDF，启动本地 OCR 识别...',
    });

    const worker = await getOcrWorker((pct, msg) => {
      onProgress?.({ fileName: file.name, stage: 'recognizing', progress: pct, message: msg });
    });
    const { data } = await worker.recognize(pdfRes.preprocessedDataUrl);
    return {
      fileName: file.name,
      fileType: 'pdf',
      rawText: data.text || '',
      imageDataUrl: pdfRes.imageDataUrl,
      preprocessedDataUrl: pdfRes.preprocessedDataUrl,
      usedEmbeddedPdfText: false,
    };
  }

  // Image file path
  const prep = await preprocessImageFile(file);
  onProgress?.({
    fileName: file.name,
    stage: 'loading_engine',
    progress: 28,
    message: prep.detectedSkewDeg !== 0
      ? `已完成自动纠偏 (${prep.detectedSkewDeg}°)，启动本地 OCR...`
      : '预处理完成，启动本地 OCR...',
  });

  const worker = await getOcrWorker((pct, msg) => {
    onProgress?.({ fileName: file.name, stage: 'recognizing', progress: pct, message: msg });
  });

  const { data } = await worker.recognize(prep.preprocessedDataUrl);

  return {
    fileName: file.name,
    fileType: 'image',
    rawText: data.text || '',
    imageDataUrl: prep.originalDataUrl,
    preprocessedDataUrl: prep.preprocessedDataUrl,
    usedEmbeddedPdfText: false,
  };
}

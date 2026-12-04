import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  RotateCcw,
  RotateCw,
  Save,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { InvoiceRecord, TicketTypeSchema, TripRecord } from '../types/domain';
import { getSchemaMeta } from '../services/typeRegistry';
import { validateInvoiceFields } from '../services/parserPipeline';

interface InvoicePreviewModalProps {
  invoice: InvoiceRecord | null;
  schemas: TicketTypeSchema[];
  trips: TripRecord[];
  onClose: () => void;
  onSave: (updated: InvoiceRecord) => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  invoice,
  schemas,
  trips,
  onClose,
  onSave,
}) => {
  const [typeKey, setTypeKey] = useState('');
  const [fields, setFields] = useState<Record<string, string | number>>({});
  const [tripId, setTripId] = useState<string>('');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [showPreprocessed, setShowPreprocessed] = useState(false);
  const [showRawText, setShowRawText] = useState(false);

  useEffect(() => {
    if (!invoice) return;
    setTypeKey(invoice.typeKey);
    setFields({ ...invoice.fields });
    setTripId(invoice.tripId || '');
    setZoom(1);
    setRotation(0);
    setShowPreprocessed(false);
    setShowRawText(false);
  }, [invoice]);

  if (!invoice) return null;

  const activeSchema = getSchemaMeta(schemas, typeKey);
  const coreFields = activeSchema.fields.filter((f) => f.isCore !== false);
  const auxFields = activeSchema.fields.filter((f) => f.isCore === false);
  const liveIssues = validateInvoiceFields(typeKey, fields, activeSchema);

  const handleFieldChange = (key: string, val: string, fieldType: string) => {
    let parsed: string | number = val;
    if (fieldType === 'amount' || fieldType === 'number') {
      parsed = val === '' ? '' : Number(val);
    }
    const nextFields = { ...fields, [key]: parsed };

    // Auto recalc hotel nights if checkInDate & checkOutDate changed
    if (typeKey === 'hotel' && (key === 'checkInDate' || key === 'checkOutDate')) {
      const d1 = nextFields.checkInDate ? new Date(String(nextFields.checkInDate)) : null;
      const d2 = nextFields.checkOutDate ? new Date(String(nextFields.checkOutDate)) : null;
      if (d1 && d2 && !Number.isNaN(d1.getTime()) && !Number.isNaN(d2.getTime())) {
        const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
        if (diff > 0) nextFields.nights = diff;
      }
    }
    setFields(nextFields);
  };

  const handleSave = () => {
    const schema = getSchemaMeta(schemas, typeKey);
    const issues = validateInvoiceFields(typeKey, fields, schema);
    const updated: InvoiceRecord = {
      ...invoice,
      typeKey,
      expenseCategory: schema.expenseCategory,
      expenseCategoryLabel: schema.expenseCategoryLabel,
      fields,
      tripId: tripId || undefined,
      validationIssues: issues,
      needsReview: typeKey === 'unclassified' || issues.length > 0,
      confidence: issues.length === 0 && typeKey !== 'unclassified' ? Math.max(invoice.confidence, 92) : invoice.confidence,
      normalizedCity: String(fields.city || fields.arriveStation || invoice.normalizedCity || ''),
      updatedAt: new Date().toISOString(),
    };
    onSave(updated);
    onClose();
  };

  const imgSrc = showPreprocessed && invoice.preprocessedDataUrl
    ? invoice.preprocessedDataUrl
    : invoice.imageDataUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
              票据详情与字段校对 · {invoice.fileName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>置信度 {invoice.confidence}%</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{invoice.fileType === 'pdf' ? '电子发票 PDF' : '图像票据'}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>纯浏览器本地解析</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="关闭窗口"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Left: Image Viewer */}
          <div className="flex flex-col border-b border-slate-200 bg-slate-50 lg:col-span-6 lg:border-b-0 lg:border-r dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="缩小"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="font-mono-num w-12 text-center text-xs text-slate-600 dark:text-slate-300">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="放大"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r - 90) % 360)}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="向左旋转 90°"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="向右旋转 90°"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {invoice.preprocessedDataUrl && (
                  <button
                    type="button"
                    onClick={() => setShowPreprocessed((v) => !v)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      showPreprocessed
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {showPreprocessed ? '预处理二值图' : '原始票据图'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    showRawText
                      ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  OCR 文本
                </button>
              </div>
            </div>

            <div className="relative flex-1 overflow-auto p-4">
              {showRawText ? (
                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    清洗后识别文本（本地 OCR / PDF 提取）
                  </div>
                  <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                    {invoice.cleanedText || invoice.rawOcrText || '暂无识别文本'}
                  </pre>
                </div>
              ) : imgSrc ? (
                <div className="flex min-h-[320px] items-center justify-center">
                  <img
                    src={imgSrc}
                    alt={invoice.fileName}
                    referrerPolicy="no-referrer"
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                      transformOrigin: 'center center',
                    }}
                    className="max-h-[55vh] rounded border border-slate-200 object-contain shadow-sm transition-transform duration-150 dark:border-slate-800"
                  />
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                  无原始影像预览
                </div>
              )}
            </div>
          </div>

          {/* Right: Structured Field Editor */}
          <div className="flex flex-col overflow-y-auto p-6 lg:col-span-6">
            {/* Validation status */}
            {liveIssues.length > 0 ? (
              <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>字段校验提示（请人工核对）：</span>
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {liveIssues.map((iss, idx) => (
                    <li key={idx}>{iss.message}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="mb-5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>核心必填字段完整，校验通过</span>
              </div>
            )}

            {/* Ticket Type & Trip Assignment */}
            <div className="grid grid-cols-1 gap-4 border-b border-slate-200 pb-5 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  票据类型（可手动重分类）
                </label>
                <select
                  value={typeKey}
                  onChange={(e) => setTypeKey(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {schemas
                    .filter((s) => s.enabled)
                    .map((s) => (
                      <option key={s.typeKey} value={s.typeKey}>
                        {s.displayName}（{s.expenseCategoryLabel}）
                      </option>
                    ))}
                  <option value="unclassified">待分类 / 其他票据</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  归属行程
                </label>
                <select
                  value={tripId}
                  onChange={(e) => setTripId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">未关联任何行程（散票）</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.departDate})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Core Fields */}
            <div className="mt-5">
              <h4 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                核心业务字段
              </h4>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {coreFields.map((tpl) => {
                  const val = fields[tpl.key] ?? '';
                  const hasIssue = liveIssues.some((i) => i.field === tpl.key);
                  return (
                    <div key={tpl.key}>
                      <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>
                          {tpl.label}
                          {tpl.required && <span className="ml-1 text-red-500">*</span>}
                        </span>
                      </label>
                      {tpl.fieldType === 'enum' && tpl.enumOptions ? (
                        <select
                          value={String(val)}
                          onChange={(e) => handleFieldChange(tpl.key, e.target.value, tpl.fieldType)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="">请选择</option>
                          {tpl.enumOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={
                            tpl.fieldType === 'date'
                              ? 'date'
                              : tpl.fieldType === 'amount' || tpl.fieldType === 'number'
                              ? 'number'
                              : 'text'
                          }
                          step={tpl.fieldType === 'amount' ? '0.01' : '1'}
                          value={String(val)}
                          onChange={(e) => handleFieldChange(tpl.key, e.target.value, tpl.fieldType)}
                          className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100 ${
                            tpl.fieldType === 'amount' || tpl.fieldType === 'date' ? 'font-mono-num' : ''
                          } ${
                            hasIssue
                              ? 'border-amber-400 bg-amber-50/40 focus:border-amber-500 dark:border-amber-600'
                              : 'border-slate-300 bg-white focus:border-blue-500 dark:border-slate-700'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Auxiliary Fields */}
            {auxFields.length > 0 && (
              <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                <h4 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  辅助与发票校验字段
                </h4>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {auxFields.map((tpl) => {
                    const val = fields[tpl.key] ?? '';
                    return (
                      <div key={tpl.key} className={tpl.key === 'remarks' ? 'sm:col-span-2' : ''}>
                        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                          {tpl.label}
                        </label>
                        {tpl.fieldType === 'enum' && tpl.enumOptions ? (
                          <select
                            value={String(val)}
                            onChange={(e) => handleFieldChange(tpl.key, e.target.value, tpl.fieldType)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            <option value="">请选择</option>
                            {tpl.enumOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={
                              tpl.fieldType === 'date'
                                ? 'date'
                                : tpl.fieldType === 'amount' || tpl.fieldType === 'number'
                                ? 'number'
                                : 'text'
                            }
                            step={tpl.fieldType === 'amount' ? '0.01' : '1'}
                            value={String(val)}
                            onChange={(e) => handleFieldChange(tpl.key, e.target.value, tpl.fieldType)}
                            className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
                              tpl.fieldType === 'amount' || tpl.fieldType === 'date' || tpl.key.includes('invoice') ? 'font-mono-num' : ''
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Save className="h-4 w-4" />
            保存修改并重算
          </button>
        </div>
      </div>
    </div>
  );
};

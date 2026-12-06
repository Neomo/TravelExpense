import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save, X } from 'lucide-react';
import { InvoiceLedgerRecord, TicketTypeSchema } from '../types/domain';
import { getSchemaMeta } from '../services/typeRegistry';
import { normalizeCityName, validateInvoiceFields } from '../services/parserPipeline';
import { ReconstructedTicketVisual } from './ReconstructedTicketVisual';

interface InvoiceLedgerEditModalProps {
  record: InvoiceLedgerRecord | null;
  schemas: TicketTypeSchema[];
  variant?: 'classic' | 'looseleaf';
  onClose: () => void;
  onSave: (updated: InvoiceLedgerRecord) => void;
}

export const InvoiceLedgerEditModal: React.FC<InvoiceLedgerEditModalProps> = ({
  record,
  schemas,
  variant = 'classic',
  onClose,
  onSave,
}) => {
  const isLL = variant === 'looseleaf';
  const [typeKey, setTypeKey] = useState('');
  const [fields, setFields] = useState<Record<string, string | number>>({});

  useEffect(() => {
    if (!record) return;
    setTypeKey(record.typeKey);
    setFields({ ...record.fields });
  }, [record]);

  if (!record) return null;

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

  const livePreviewRecord: InvoiceLedgerRecord = {
    ...record,
    typeKey,
    expenseCategory: activeSchema.expenseCategory,
    expenseCategoryLabel: activeSchema.expenseCategoryLabel,
    fields,
    validationIssues: liveIssues,
    needsReview: typeKey === 'unclassified' || liveIssues.length > 0,
    normalizedCity: String(
      fields.city ||
        (typeKey === 'train' ? normalizeCityName(String(fields.arriveStation || '')) : '') ||
        record.normalizedCity ||
        ''
    ),
  };

  const handleSave = () => {
    const updated: InvoiceLedgerRecord = {
      ...livePreviewRecord,
      confidence:
        liveIssues.length === 0 && typeKey !== 'unclassified'
          ? Math.max(record.confidence, 95)
          : record.confidence,
      updatedAt: new Date().toISOString(),
    };
    onSave(updated);
    onClose();
  };

  const inputClass = isLL
    ? 'w-full rounded border border-pencil-mark bg-slip px-3 py-2 text-sm text-ink focus:border-ink-you focus:outline-none'
    : 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={
          isLL
            ? 'flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-pencil-mark bg-paper text-ink shadow-2xl'
            : 'flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
        }
      >
        {/* Header */}
        <div
          className={
            isLL
              ? 'flex items-center justify-between border-b border-dashed border-pencil-mark/60 px-6 py-4'
              : 'flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800'
          }
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className={`truncate text-base font-bold ${isLL ? 'font-script text-ink' : ''}`}>
                票据台账详情与编辑
              </h3>
              <span
                className={
                  isLL
                    ? 'font-mono text-xs font-bold text-ink-you'
                    : 'font-mono-num text-xs font-semibold text-blue-600 dark:text-blue-400'
                }
              >
                {record.ticketId}
              </span>
            </div>
            <p className={`mt-0.5 text-xs ${isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}`}>
              <span>原文件名：{record.fileName}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>已剥离原始文件，由结构化数据实时还原票据外观</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={
              isLL
                ? 'rounded p-1.5 text-ink-muted hover:bg-ink/10 hover:text-ink'
                : 'rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Left: Live Frontend Reconstructed Ticket Preview */}
          <div
            className={
              isLL
                ? 'flex flex-col justify-between overflow-y-auto border-b border-dashed border-pencil-mark/60 bg-graph p-5 lg:col-span-6 lg:border-b-0 lg:border-r'
                : 'flex flex-col justify-between overflow-y-auto border-b border-slate-200 bg-slate-50 p-5 lg:col-span-6 lg:border-b-0 lg:border-r dark:border-slate-800 dark:bg-slate-950'
            }
          >
            <div>
              <div className={`mb-3 flex items-center justify-between text-xs ${isLL ? 'text-ink-soft' : 'text-slate-500 dark:text-slate-400'}`}>
                <span className="font-semibold">前端拟真票面还原（随右侧编辑实时刷新）</span>
                <span className="font-mono">{activeSchema.expenseCategoryLabel}</span>
              </div>

              <ReconstructedTicketVisual ticket={livePreviewRecord} schemas={schemas} />
            </div>

            {/* Linked Trip & Claim Traceability */}
            <div
              className={
                isLL
                  ? 'mt-5 space-y-2 rounded border border-pencil-mark/60 bg-slip p-4 text-xs'
                  : 'mt-5 space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900'
              }
            >
              <div className={`font-semibold ${isLL ? 'text-ink' : 'text-slate-800 dark:text-slate-200'}`}>
                关联同步追踪（保存修改后自动联动重算）
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className={isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}>唯一票据ID：</span>
                  <span className="font-mono font-bold tabular-nums">{record.ticketId}</span>
                </div>
                <div>
                  <span className={isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}>去返程方向：</span>
                  <span>{record.direction || '未标记'}</span>
                </div>
                <div>
                  <span className={isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}>所属行程：</span>
                  <span className="font-medium">{record.tripName || '暂未关联行程'}</span>
                </div>
                <div>
                  <span className={isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}>所属报销单：</span>
                  <span className="font-mono font-semibold">{record.claimNo || '暂未入报销单'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Structured Field Editor */}
          <div className="flex flex-col overflow-y-auto p-6 lg:col-span-6">
            {liveIssues.length > 0 ? (
              <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>字段校验提示：</span>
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
                <span>核心必填字段完整，可保存并同步至所属行程与报销单</span>
              </div>
            )}

            <div className={isLL ? 'border-b border-dashed border-pencil-mark/60 pb-4' : 'border-b border-slate-200 pb-4 dark:border-slate-800'}>
              <label className={`mb-1.5 block text-xs font-medium ${isLL ? 'text-ink-soft' : 'text-slate-600 dark:text-slate-300'}`}>
                票据类型
              </label>
              <select
                value={typeKey}
                onChange={(e) => setTypeKey(e.target.value)}
                className={inputClass}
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

            <div className="mt-5">
              <h4 className={`mb-3 text-xs font-semibold ${isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}`}>
                核心票据字段
              </h4>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {coreFields.map((tpl) => {
                  const val = fields[tpl.key] ?? '';
                  return (
                    <div key={tpl.key}>
                      <label className={`mb-1 block text-xs font-medium ${isLL ? 'text-ink-soft' : 'text-slate-700 dark:text-slate-300'}`}>
                        {tpl.label}
                        {tpl.required && <span className="ml-1 text-red-500">*</span>}
                      </label>
                      {tpl.fieldType === 'enum' && tpl.enumOptions ? (
                        <select
                          value={String(val)}
                          onChange={(e) => handleFieldChange(tpl.key, e.target.value, tpl.fieldType)}
                          className={inputClass}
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
                          className={`${inputClass} ${
                            tpl.fieldType === 'amount' || tpl.fieldType === 'date' ? 'font-mono tabular-nums' : ''
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {auxFields.length > 0 && (
              <div className={isLL ? 'mt-5 border-t border-dashed border-pencil-mark/60 pt-4' : 'mt-5 border-t border-slate-200 pt-4 dark:border-slate-800'}>
                <h4 className={`mb-3 text-xs font-semibold ${isLL ? 'text-ink-muted' : 'text-slate-500 dark:text-slate-400'}`}>
                  辅助与发票校验字段
                </h4>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {auxFields.map((tpl) => {
                    const val = fields[tpl.key] ?? '';
                    return (
                      <div key={tpl.key} className={tpl.key === 'remarks' ? 'sm:col-span-2' : ''}>
                        <label className={`mb-1 block text-xs font-medium ${isLL ? 'text-ink-muted' : 'text-slate-600 dark:text-slate-400'}`}>
                          {tpl.label}
                        </label>
                        {tpl.fieldType === 'enum' && tpl.enumOptions ? (
                          <select
                            value={String(val)}
                            onChange={(e) => handleFieldChange(tpl.key, e.target.value, tpl.fieldType)}
                            className={inputClass}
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
                            className={`${inputClass} ${
                              tpl.fieldType === 'amount' || tpl.fieldType === 'date' || tpl.key.includes('invoice')
                                ? 'font-mono tabular-nums'
                                : ''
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
        <div
          className={
            isLL
              ? 'flex items-center justify-end gap-3 border-t border-dashed border-pencil-mark/60 bg-slip px-6 py-4'
              : 'flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80'
          }
        >
          <button
            type="button"
            onClick={onClose}
            className={
              isLL
                ? 'whitespace-nowrap rounded border border-pencil-mark bg-paper px-4 py-2 text-sm font-medium text-ink hover:bg-hi/20'
                : 'whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={
              isLL
                ? 'flex items-center gap-2 whitespace-nowrap rounded bg-ink-you px-5 py-2 text-sm font-medium text-white hover:opacity-90'
                : 'flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700'
            }
          >
            <Save className="h-4 w-4" />
            保存并同步行程与报销单
          </button>
        </div>
      </div>
    </div>
  );
};

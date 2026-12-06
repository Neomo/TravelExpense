import React, { useRef, useState } from 'react';
import {
  Database,
  Download,
  Lock,
  Moon,
  Palette,
  Plus,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CityTier,
  DayCalcMode,
  StaffLevel,
  SubsidyItemConfig,
  SubsidyRuleConfig,
  TicketFieldTemplate,
  TicketFieldType,
  TicketMatchRule,
  TicketTypeSchema,
  UiStyle,
} from '../types/domain';
import {
  CITY_TIER_LABELS,
  DAY_CALC_MODE_LABELS,
  STAFF_LEVEL_LABELS,
} from '../services/subsidyEngine';
import { EXPENSE_CATEGORY_OPTIONS } from '../services/typeRegistry';

interface SettingsViewProps {
  schemas: TicketTypeSchema[];
  subsidyConfig: SubsidyRuleConfig;
  uiStyle?: UiStyle;
  theme?: 'light' | 'dark';
  onChangeUiStyle?: (style: UiStyle) => void;
  onToggleTheme?: () => void;
  onUpdateSchemas: (schemas: TicketTypeSchema[]) => void;
  onUpdateSubsidyConfig: (config: SubsidyRuleConfig) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onRequestClearAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  schemas,
  subsidyConfig,
  uiStyle = 'classic',
  theme = 'light',
  onChangeUiStyle,
  onToggleTheme,
  onUpdateSchemas,
  onUpdateSubsidyConfig,
  onExportBackup,
  onImportBackup,
  onRequestClearAllData,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [subTab, setSubTab] = useState<'schemas' | 'subsidy' | 'backup'>('schemas');

  // Custom Schema Modal
  const [editingSchema, setEditingSchema] = useState<TicketTypeSchema | null>(null);
  const [newSubName, setNewSubName] = useState('');

  const openNewCustomSchema = () => {
    setEditingSchema({
      typeKey: `custom_${Date.now().toString(36)}`,
      displayName: '',
      icon: 'Receipt',
      color: '#6366F1',
      expenseCategory: 'other_fee',
      expenseCategoryLabel: '其他类别',
      priority: 80,
      enabled: true,
      isBuiltin: false,
      rules: [{ id: `r_${Date.now()}`, mode: 'keyword', pattern: '', weight: 40 }],
      fields: [
        { key: 'issueDate', label: '开票日期', fieldType: 'date', required: true, isCore: true },
        { key: 'sellerName', label: '收款方 / 商户', fieldType: 'text', required: true, isCore: true },
        { key: 'amount', label: '金额', fieldType: 'amount', required: true, isCore: true },
      ],
    });
  };

  const saveCustomSchema = () => {
    if (!editingSchema || !editingSchema.displayName.trim()) return;
    const catOpt = EXPENSE_CATEGORY_OPTIONS.find((c) => c.key === editingSchema.expenseCategory);
    const finalized: TicketTypeSchema = {
      ...editingSchema,
      expenseCategoryLabel: catOpt?.label || editingSchema.expenseCategoryLabel || '其他类别',
      rules: editingSchema.rules.filter((r) => r.pattern.trim()),
      fields: editingSchema.fields.filter((f) => f.key.trim() && f.label.trim()),
    };

    const exists = schemas.some((s) => s.typeKey === finalized.typeKey);
    const next = exists
      ? schemas.map((s) => (s.typeKey === finalized.typeKey ? finalized : s))
      : [...schemas, finalized];
    onUpdateSchemas(next);
    setEditingSchema(null);
  };

  const toggleSchemaEnabled = (typeKey: string) => {
    onUpdateSchemas(
      schemas.map((s) => (s.typeKey === typeKey ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const deleteCustomSchema = (typeKey: string) => {
    onUpdateSchemas(schemas.filter((s) => s.typeKey !== typeKey || s.isBuiltin));
  };

  const updateSubsidyRate = (itemId: string, tier: CityTier, level: StaffLevel, val: number) => {
    onUpdateSubsidyConfig({
      ...subsidyConfig,
      items: subsidyConfig.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              rates: {
                ...item.rates,
                [tier]: { ...item.rates[tier], [level]: Math.max(0, val) },
              },
            }
          : item
      ),
    });
  };

  const addCustomSubsidyItem = () => {
    if (!newSubName.trim()) return;
    const item: SubsidyItemConfig = {
      id: `sub_${Date.now().toString(36)}`,
      name: newSubName.trim(),
      enabled: true,
      rates: {
        tier1: { staff: 50, manager: 60, executive: 80 },
        tier2: { staff: 40, manager: 50, executive: 60 },
        other: { staff: 30, manager: 40, executive: 50 },
      },
    };
    onUpdateSubsidyConfig({
      ...subsidyConfig,
      items: [...subsidyConfig.items, item],
    });
    setNewSubName('');
  };

  return (
    <div className="space-y-6">
      {onChangeUiStyle && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <Palette className="mt-0.5 h-5 w-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                界面主题与视觉风格切换
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                支持在“经典商务风格”与“Looseleaf 手账纸墨界面”两套界面间实时切换，本地数据无缝同步
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChangeUiStyle('looseleaf')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                uiStyle === 'looseleaf'
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              切换至 Looseleaf 纸墨手账界面
            </button>
            <button
              type="button"
              onClick={() => onChangeUiStyle('classic')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                uiStyle === 'classic'
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              经典商务界面（当前）
            </button>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? '浅色模式' : '深色模式'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setSubTab('schemas')}
          className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
            subTab === 'schemas'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          票据类型注册表（可扩展解析）
        </button>
        <button
          type="button"
          onClick={() => setSubTab('subsidy')}
          className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
            subTab === 'subsidy'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          差旅补贴标准与规则引擎
        </button>
        <button
          type="button"
          onClick={() => setSubTab('backup')}
          className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
            subTab === 'backup'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          本地存储备份与恢复
        </button>
      </div>

      {/* TAB 1: Extensible Ticket Type Registry */}
      {subTab === 'schemas' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                票据类型配置 Schema 注册表
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                内置三类票据（铁路客票 / 客运交通 / 住宿服务）已锁定；可随时新增自定义类型与正则抽取模板，解析流水线自动生效
              </p>
            </div>
            <button
              type="button"
              onClick={openNewCustomSchema}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              新增自定义票据类型
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {schemas.map((schema) => (
              <div
                key={schema.typeKey}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {schema.displayName}
                      </span>
                      {schema.isBuiltin && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Lock className="h-3 w-3" />
                          内置锁定
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num">typeKey: {schema.typeKey}</span>
                      <span className="mx-2">·</span>
                      <span>费用归类：{schema.expenseCategoryLabel}</span>
                      <span className="mx-2">·</span>
                      <span>优先级：{schema.priority}</span>
                      <span className="mx-2">·</span>
                      <span>识别规则 {schema.rules.length} 条</span>
                      <span className="mx-2">·</span>
                      <span>字段模板 {schema.fields.length} 项</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!schema.isBuiltin && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleSchemaEnabled(schema.typeKey)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            schema.enabled
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                          }`}
                        >
                          {schema.enabled ? '已启用' : '已停用'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSchema(schema)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          编辑规则与字段
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCustomSchema(schema.typeKey)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          title="删除自定义类型"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    提取字段：{schema.fields.map((f) => `${f.label}${f.required ? '*' : ''}`).join('、')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Subsidy Rules Engine */}
      {subTab === 'subsidy' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              通用计算口径与编组阈值
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              修改补贴标准仅对新生成或重新核算的行程生效，历史台账记录保留当时快照不被覆盖
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  默认城市等级
                </label>
                <select
                  value={subsidyConfig.cityTier}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({ ...subsidyConfig, cityTier: e.target.value as CityTier })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(CITY_TIER_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  人员职级标准
                </label>
                <select
                  value={subsidyConfig.staffLevel}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({ ...subsidyConfig, staffLevel: e.target.value as StaffLevel })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(STAFF_LEVEL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  天数计算口径
                </label>
                <select
                  value={subsidyConfig.dayCalcMode}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({ ...subsidyConfig, dayCalcMode: e.target.value as DayCalcMode })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(DAY_CALC_MODE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  单日补贴上限（元，0 表示不封顶）
                </label>
                <input
                  type="number"
                  value={subsidyConfig.dailyCap}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({ ...subsidyConfig, dailyCap: Math.max(0, Number(e.target.value)) })
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  单次行程补贴封顶（元，0 表示不封顶）
                </label>
                <input
                  type="number"
                  value={subsidyConfig.tripCap}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({ ...subsidyConfig, tripCap: Math.max(0, Number(e.target.value)) })
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  行程自动串联最大间隔天数
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={subsidyConfig.maxTripGapDays}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({
                      ...subsidyConfig,
                      maxTripGapDays: Math.max(1, Number(e.target.value) || 3),
                    })
                  }
                  className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={subsidyConfig.includeWeekends}
                onChange={(e) =>
                  onUpdateSubsidyConfig({ ...subsidyConfig, includeWeekends: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>出差期间的周末 / 节假日计入补贴天数</span>
            </label>
          </div>

          {/* Subsidy Items Matrix */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                分项每日补贴标准矩阵（元 / 天）
              </h3>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder="新补贴项名称（如通讯补贴）"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={addCustomSubsidyItem}
                  className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加补贴项
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-5">
              {subsidyConfig.items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={() =>
                          onUpdateSubsidyConfig({
                            ...subsidyConfig,
                            items: subsidyConfig.items.map((x) =>
                              x.id === item.id ? { ...x, enabled: !x.enabled } : x
                            ),
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span>{item.name}</span>
                    </label>

                    {!['sub_meal', 'sub_city_transport', 'sub_lodging'].includes(item.id) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSubsidyConfig({
                            ...subsidyConfig,
                            items: subsidyConfig.items.filter((x) => x.id !== item.id),
                          })
                        }
                        className="text-xs text-red-600 hover:underline"
                      >
                        删除
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                          <th className="py-2 pr-4">城市等级</th>
                          <th className="py-2 px-3">普通员工</th>
                          <th className="py-2 px-3">主管 / 经理</th>
                          <th className="py-2 px-3">总监 / 高管</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(['tier1', 'tier2', 'other'] as CityTier[]).map((tier) => (
                          <tr key={tier}>
                            <td className="py-2 pr-4 font-medium text-slate-700 dark:text-slate-300">
                              {CITY_TIER_LABELS[tier]}
                            </td>
                            {(['staff', 'manager', 'executive'] as StaffLevel[]).map((lvl) => (
                              <td key={lvl} className="py-2 px-3">
                                <input
                                  type="number"
                                  value={item.rates[tier]?.[lvl] ?? 0}
                                  onChange={(e) =>
                                    updateSubsidyRate(item.id, tier, lvl, Number(e.target.value))
                                  }
                                  className="font-mono-num w-24 rounded border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Local Backup & Restore */}
      {subTab === 'backup' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              浏览器本地存储与备份管理
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            全部票据影像、识别结果、行程编组、报销单与差旅台账均持久化存储在浏览器 IndexedDB 与 LocalStorage 中（数据版本 v3），刷新或重启浏览器不会丢失
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                导出全量本地备份
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                将票据、配置规则、行程与台账导出为 JSON 备份文件用于跨设备迁移
              </p>
              <button
                type="button"
                onClick={onExportBackup}
                className="mt-4 flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                导出备份 (.json)
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                导入备份恢复台账
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                选择此前导出的 JSON 备份文件，立即恢复全部差旅数据与规则设置
              </p>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Upload className="h-4 w-4" />
                选择备份文件恢复
              </button>
            </div>

            <div className="rounded-lg border border-red-200 bg-red-50/40 p-4 dark:border-red-900/50 dark:bg-red-950/20">
              <div className="text-sm font-semibold text-red-700 dark:text-red-400">
                清空全部本地数据
              </div>
              <p className="mt-1 text-xs text-red-600/80 dark:text-red-300/80">
                不可逆危险操作：彻底清空浏览器 IndexedDB 与 LocalStorage 中的全部票据与台账
              </p>
              <button
                type="button"
                onClick={onRequestClearAllData}
                className="mt-4 flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                <Trash2 className="h-4 w-4" />
                清空本地存储
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Schema Editor Modal */}
      {editingSchema && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                配置自定义票据类型
              </h3>
              <button
                type="button"
                onClick={() => setEditingSchema(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                    类型显示名称
                  </label>
                  <input
                    type="text"
                    value={editingSchema.displayName}
                    onChange={(e) => setEditingSchema({ ...editingSchema, displayName: e.target.value })}
                    placeholder="如：电子航空行程单"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                    费用归类
                  </label>
                  <select
                    value={editingSchema.expenseCategory}
                    onChange={(e) =>
                      setEditingSchema({ ...editingSchema, expenseCategory: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {EXPENSE_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                    匹配优先级（数值越大越优先）
                  </label>
                  <input
                    type="number"
                    value={editingSchema.priority}
                    onChange={(e) =>
                      setEditingSchema({ ...editingSchema, priority: Number(e.target.value) || 50 })
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* Matching Rules */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    OCR 识别匹配规则
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSchema({
                        ...editingSchema,
                        rules: [
                          ...editingSchema.rules,
                          { id: `r_${Date.now()}`, mode: 'keyword', pattern: '', weight: 30 },
                        ],
                      })
                    }
                    className="text-blue-600 hover:underline"
                  >
                    + 添加规则
                  </button>
                </div>
                <div className="space-y-2">
                  {editingSchema.rules.map((r: TicketMatchRule, idx: number) => (
                    <div key={r.id} className="flex items-center gap-2">
                      <select
                        value={r.mode}
                        onChange={(e) => {
                          const next = [...editingSchema.rules];
                          next[idx] = { ...r, mode: e.target.value as 'keyword' | 'regex' };
                          setEditingSchema({ ...editingSchema, rules: next });
                        }}
                        className="rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="keyword">关键词命中</option>
                        <option value="regex">正则匹配</option>
                      </select>
                      <input
                        type="text"
                        value={r.pattern}
                        onChange={(e) => {
                          const next = [...editingSchema.rules];
                          next[idx] = { ...r, pattern: e.target.value };
                          setEditingSchema({ ...editingSchema, rules: next });
                        }}
                        placeholder="关键词或正则表达式"
                        className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                      />
                      <input
                        type="number"
                        value={r.weight}
                        onChange={(e) => {
                          const next = [...editingSchema.rules];
                          next[idx] = { ...r, weight: Number(e.target.value) || 10 };
                          setEditingSchema({ ...editingSchema, rules: next });
                        }}
                        className="font-mono-num w-16 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                        title="权重"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingSchema({
                            ...editingSchema,
                            rules: editingSchema.rules.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1 text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fields Template */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    自定义提取字段模板
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSchema({
                        ...editingSchema,
                        fields: [
                          ...editingSchema.fields,
                          {
                            key: `field_${editingSchema.fields.length + 1}`,
                            label: '自定义字段',
                            fieldType: 'text',
                            extractRegex: '',
                            required: false,
                            isCore: true,
                          },
                        ],
                      })
                    }
                    className="text-blue-600 hover:underline"
                  >
                    + 添加字段
                  </button>
                </div>
                <div className="space-y-2">
                  {editingSchema.fields.map((f: TicketFieldTemplate, idx: number) => (
                    <div key={`${f.key}-${idx}`} className="grid grid-cols-12 items-center gap-2">
                      <input
                        type="text"
                        value={f.label}
                        onChange={(e) => {
                          const next = [...editingSchema.fields];
                          next[idx] = { ...f, label: e.target.value };
                          setEditingSchema({ ...editingSchema, fields: next });
                        }}
                        placeholder="字段名称"
                        className="col-span-3 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                      />
                      <select
                        value={f.fieldType}
                        onChange={(e) => {
                          const next = [...editingSchema.fields];
                          next[idx] = { ...f, fieldType: e.target.value as TicketFieldType };
                          setEditingSchema({ ...editingSchema, fields: next });
                        }}
                        className="col-span-2 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="text">文本</option>
                        <option value="amount">金额</option>
                        <option value="date">日期</option>
                        <option value="number">数字</option>
                      </select>
                      <input
                        type="text"
                        value={f.extractRegex || ''}
                        onChange={(e) => {
                          const next = [...editingSchema.fields];
                          next[idx] = { ...f, extractRegex: e.target.value };
                          setEditingSchema({ ...editingSchema, fields: next });
                        }}
                        placeholder="提取正则（可选）"
                        className="col-span-5 rounded border border-slate-300 px-2 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                      />
                      <label className="col-span-1 flex items-center justify-center gap-1" title="必填">
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={(e) => {
                            const next = [...editingSchema.fields];
                            next[idx] = { ...f, required: e.target.checked };
                            setEditingSchema({ ...editingSchema, fields: next });
                          }}
                        />
                        <span>必</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingSchema({
                            ...editingSchema,
                            fields: editingSchema.fields.filter((_, i) => i !== idx),
                          })
                        }
                        className="col-span-1 flex justify-center p-1 text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingSchema(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={saveCustomSchema}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                保存类型配置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

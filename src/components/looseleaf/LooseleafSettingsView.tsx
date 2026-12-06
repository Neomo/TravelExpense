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
} from '../../types/domain';
import {
  CITY_TIER_LABELS,
  DAY_CALC_MODE_LABELS,
  STAFF_LEVEL_LABELS,
} from '../../services/subsidyEngine';
import { EXPENSE_CATEGORY_OPTIONS } from '../../services/typeRegistry';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';

interface LooseleafSettingsViewProps {
  schemas: TicketTypeSchema[];
  subsidyConfig: SubsidyRuleConfig;
  uiStyle: UiStyle;
  theme: 'light' | 'dark';
  onChangeUiStyle: (style: UiStyle) => void;
  onToggleTheme: () => void;
  onUpdateSchemas: (schemas: TicketTypeSchema[]) => void;
  onUpdateSubsidyConfig: (config: SubsidyRuleConfig) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onRequestClearAllData: () => void;
}

export const LooseleafSettingsView: React.FC<LooseleafSettingsViewProps> = ({
  schemas,
  subsidyConfig,
  uiStyle,
  theme,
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
  const [editingSchema, setEditingSchema] = useState<TicketTypeSchema | null>(null);
  const [newSubName, setNewSubName] = useState('');

  const openNewCustomSchema = () => {
    setEditingSchema({
      typeKey: `custom_${Date.now().toString(36)}`,
      displayName: '',
      icon: 'Receipt',
      color: '#2c4f9e',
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
      {/* Theme & UI Style Studio */}
      <Paper stock="card" tape="corner" tilt={false} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Palette className="mt-0.5 h-5 w-5 text-ink-you" />
            <div>
              <h2 className="font-script text-lg font-bold text-ink">界面主题与外观切换</h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                可在“Looseleaf 纸墨手账界面”与“经典商务风格界面”之间无缝切换，数据与业务规则完全共享
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              size="sm"
              variant={uiStyle === 'looseleaf' ? 'default' : 'outline'}
              seed="style-looseleaf"
              onClick={() => onChangeUiStyle('looseleaf')}
              className="text-xs"
            >
              Looseleaf 纸墨手账（当前）
            </Button>
            <Button
              type="button"
              size="sm"
              variant={uiStyle === 'classic' ? 'default' : 'outline'}
              seed="style-classic"
              onClick={() => onChangeUiStyle('classic')}
              className="text-xs"
            >
              切换至经典商务风格
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              seed="style-dark-toggle"
              onClick={onToggleTheme}
              className="text-xs"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === 'dark' ? '切换浅色桌面' : '切换夜间桌面'}
            </Button>
          </div>
        </div>
      </Paper>

      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as 'schemas' | 'subsidy' | 'backup')}>
        <TabsList>
          <TabsTrigger value="schemas" seed="tab-schemas">
            票据类型注册表（可扩展解析）
          </TabsTrigger>
          <TabsTrigger value="subsidy" seed="tab-subsidy">
            差旅补贴标准与规则引擎
          </TabsTrigger>
          <TabsTrigger value="backup" seed="tab-backup">
            本地存储备份与恢复
          </TabsTrigger>
        </TabsList>

        <TabsContent value="schemas">
          <Paper stock="paper" rules="ruled" tilt={false} className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-pencil-mark/60 pb-4">
              <div>
                <h3 className="font-script text-lg font-bold text-ink">
                  票据类型配置 Schema 注册表
                </h3>
                <p className="mt-1 text-xs text-ink-soft">
                  内置三类票据（铁路客票 / 客运交通 / 住宿服务）已锁定；可随时新增自定义类型与正则抽取模板
                </p>
              </div>
              <Button type="button" variant="default" size="sm" seed="ll-add-schema" onClick={openNewCustomSchema}>
                <Plus className="h-4 w-4" />
                新增自定义票据类型
              </Button>
            </div>

            <div className="mt-5 space-y-4">
              {schemas.map((schema) => (
                <Paper key={schema.typeKey} stock="slip" tilt={false} shadow="slip" className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-script text-base font-bold text-ink">
                          {schema.displayName}
                        </span>
                        {schema.isBuiltin && (
                          <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                            <Lock className="h-3 w-3" />
                            内置锁定
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-ink-soft">
                        <span className="ll-num font-mono">typeKey: {schema.typeKey}</span>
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
                          <Button
                            type="button"
                            size="xs"
                            variant={schema.enabled ? 'secondary' : 'outline'}
                            onClick={() => toggleSchemaEnabled(schema.typeKey)}
                          >
                            {schema.enabled ? '已启用' : '已停用'}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setEditingSchema(schema)}
                          >
                            编辑规则与字段
                          </Button>
                          <button
                            type="button"
                            onClick={() => deleteCustomSchema(schema.typeKey)}
                            className="rounded p-1.5 text-ink-muted hover:bg-red/10 hover:text-red"
                            title="删除自定义类型"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-ink-muted">
                    提取字段：{schema.fields.map((f) => `${f.label}${f.required ? '*' : ''}`).join('、')}
                  </div>
                </Paper>
              ))}
            </div>
          </Paper>
        </TabsContent>

        <TabsContent value="subsidy">
          <div className="space-y-6">
            <Paper stock="card" tilt={false} className="p-6">
              <h3 className="font-script text-lg font-bold text-ink">通用计算口径与编组阈值</h3>
              <p className="mt-1 text-xs text-ink-soft">
                修改补贴标准仅对新生成或重新核算的行程生效，历史台账记录保留当时快照不被覆盖
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">默认城市等级</label>
                  <select
                    value={subsidyConfig.cityTier}
                    onChange={(e) =>
                      onUpdateSubsidyConfig({ ...subsidyConfig, cityTier: e.target.value as CityTier })
                    }
                    className="h-9 w-full rounded border border-pencil-mark bg-slip px-3 text-sm text-ink"
                  >
                    {Object.entries(CITY_TIER_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">人员职级标准</label>
                  <select
                    value={subsidyConfig.staffLevel}
                    onChange={(e) =>
                      onUpdateSubsidyConfig({ ...subsidyConfig, staffLevel: e.target.value as StaffLevel })
                    }
                    className="h-9 w-full rounded border border-pencil-mark bg-slip px-3 text-sm text-ink"
                  >
                    {Object.entries(STAFF_LEVEL_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">天数计算口径</label>
                  <select
                    value={subsidyConfig.dayCalcMode}
                    onChange={(e) =>
                      onUpdateSubsidyConfig({ ...subsidyConfig, dayCalcMode: e.target.value as DayCalcMode })
                    }
                    className="h-9 w-full rounded border border-pencil-mark bg-slip px-3 text-sm text-ink"
                  >
                    {Object.entries(DAY_CALC_MODE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    单日补贴上限（元，0 表示不封顶）
                  </label>
                  <Input
                    type="number"
                    value={subsidyConfig.dailyCap}
                    onChange={(e) =>
                      onUpdateSubsidyConfig({ ...subsidyConfig, dailyCap: Math.max(0, Number(e.target.value)) })
                    }
                    className="ll-num font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    单次行程补贴封顶（元，0 表示不封顶）
                  </label>
                  <Input
                    type="number"
                    value={subsidyConfig.tripCap}
                    onChange={(e) =>
                      onUpdateSubsidyConfig({ ...subsidyConfig, tripCap: Math.max(0, Number(e.target.value)) })
                    }
                    className="ll-num font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    行程自动串联最大间隔天数
                  </label>
                  <Input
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
                    className="ll-num font-mono text-sm"
                  />
                </div>
              </div>

              <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-bold text-ink">
                <input
                  type="checkbox"
                  checked={subsidyConfig.includeWeekends}
                  onChange={(e) =>
                    onUpdateSubsidyConfig({ ...subsidyConfig, includeWeekends: e.target.checked })
                  }
                  className="h-4 w-4 accent-marker"
                />
                <span>出差期间的周末 / 节假日计入补贴天数</span>
              </label>
            </Paper>

            <Paper stock="paper" rules="ledger" tilt={false} className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-pencil-mark/60 pb-4">
                <h3 className="font-script text-lg font-bold text-ink">
                  分项每日补贴标准矩阵（元 / 天）
                </h3>
                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    placeholder="新补贴项名称（如通讯补贴）"
                    className="h-8 w-48 text-xs"
                  />
                  <Button type="button" variant="default" size="xs" onClick={addCustomSubsidyItem}>
                    <Plus className="h-3.5 w-3.5" />
                    添加补贴项
                  </Button>
                </div>
              </div>

              <div className="mt-4 space-y-5">
                {subsidyConfig.items.map((item) => (
                  <Paper key={item.id} stock="slip" tilt={false} shadow="slip" className="p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-ink">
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
                          className="h-4 w-4 accent-marker"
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
                          className="text-xs font-bold text-red hover:underline"
                        >
                          删除
                        </button>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-dashed border-pencil-mark/60 text-ink-muted">
                            <th className="py-2 pr-4">城市等级</th>
                            <th className="py-2 px-3">普通员工</th>
                            <th className="py-2 px-3">主管 / 经理</th>
                            <th className="py-2 px-3">总监 / 高管</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-dashed divide-pencil-mark/40">
                          {(['tier1', 'tier2', 'other'] as CityTier[]).map((tier) => (
                            <tr key={tier}>
                              <td className="py-2 pr-4 font-bold text-ink">{CITY_TIER_LABELS[tier]}</td>
                              {(['staff', 'manager', 'executive'] as StaffLevel[]).map((lvl) => (
                                <td key={lvl} className="py-2 px-3">
                                  <input
                                    type="number"
                                    value={item.rates[tier]?.[lvl] ?? 0}
                                    onChange={(e) =>
                                      updateSubsidyRate(item.id, tier, lvl, Number(e.target.value))
                                    }
                                    className="ll-num font-mono w-24 rounded border border-pencil-mark bg-paper px-2 py-1 text-xs text-ink"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Paper>
                ))}
              </div>
            </Paper>
          </div>
        </TabsContent>

        <TabsContent value="backup">
          <Paper stock="paper" rules="ruled" tilt={false} className="p-6">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-ink-you" />
              <h3 className="font-script text-lg font-bold text-ink">浏览器本地存储与备份管理</h3>
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              全部票据影像、识别结果、行程编组、报销单与差旅台账均持久化存储在浏览器 IndexedDB 与 LocalStorage 中（数据版本 v3）
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              <Paper stock="card" tilt={false} className="p-4">
                <div className="font-script text-base font-bold text-ink">导出全量本地备份</div>
                <p className="mt-1 text-xs text-ink-soft">
                  将票据、配置规则、行程与台账导出为 JSON 备份文件用于跨设备迁移
                </p>
                <Button type="button" variant="default" size="sm" onClick={onExportBackup} className="mt-4 text-xs">
                  <Download className="h-4 w-4" />
                  导出备份 (.json)
                </Button>
              </Paper>

              <Paper stock="card" tilt={false} className="p-4">
                <div className="font-script text-base font-bold text-ink">导入备份恢复台账</div>
                <p className="mt-1 text-xs text-ink-soft">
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => backupInputRef.current?.click()}
                  className="mt-4 text-xs"
                >
                  <Upload className="h-4 w-4" />
                  选择备份文件恢复
                </Button>
              </Paper>

              <Paper stock="sticky-pink" tilt={false} className="p-4">
                <div className="font-script text-base font-bold text-red">清空全部本地数据</div>
                <p className="mt-1 text-xs text-ink-soft">
                  不可逆危险操作：彻底清空浏览器 IndexedDB 与 LocalStorage 中的全部票据与台账
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={onRequestClearAllData}
                  className="mt-4 text-xs"
                >
                  <Trash2 className="h-4 w-4" />
                  清空本地存储
                </Button>
              </Paper>
            </div>
          </Paper>
        </TabsContent>
      </Tabs>

      {/* Custom Schema Modal */}
      {editingSchema && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog">
          <Paper stock="card" tape="both" tilt={false} className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-dashed border-pencil-mark px-6 py-4">
              <h3 className="font-script text-lg font-bold text-ink">配置自定义票据类型</h3>
              <button
                type="button"
                onClick={() => setEditingSchema(null)}
                className="rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-bold text-ink">类型显示名称</label>
                  <Input
                    type="text"
                    value={editingSchema.displayName}
                    onChange={(e) => setEditingSchema({ ...editingSchema, displayName: e.target.value })}
                    placeholder="如：电子航空行程单"
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-ink">费用归类</label>
                  <select
                    value={editingSchema.expenseCategory}
                    onChange={(e) =>
                      setEditingSchema({ ...editingSchema, expenseCategory: e.target.value })
                    }
                    className="h-9 w-full rounded border border-pencil-mark bg-slip px-3 text-xs text-ink"
                  >
                    {EXPENSE_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-ink">匹配优先级</label>
                  <Input
                    type="number"
                    value={editingSchema.priority}
                    onChange={(e) =>
                      setEditingSchema({ ...editingSchema, priority: Number(e.target.value) || 50 })
                    }
                    className="ll-num font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold text-ink">OCR 识别匹配规则</span>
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
                    className="font-bold text-ink-you hover:underline"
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
                        className="rounded border border-pencil-mark bg-slip px-2 py-1.5 text-ink"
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
                        className="flex-1 rounded border border-pencil-mark bg-slip px-2.5 py-1.5 font-mono text-ink"
                      />
                      <input
                        type="number"
                        value={r.weight}
                        onChange={(e) => {
                          const next = [...editingSchema.rules];
                          next[idx] = { ...r, weight: Number(e.target.value) || 10 };
                          setEditingSchema({ ...editingSchema, rules: next });
                        }}
                        className="ll-num font-mono w-16 rounded border border-pencil-mark bg-slip px-2 py-1.5 text-ink"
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
                        className="p-1 text-red"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold text-ink">自定义提取字段模板</span>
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
                    className="font-bold text-ink-you hover:underline"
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
                        className="col-span-3 rounded border border-pencil-mark bg-slip px-2 py-1.5 text-ink"
                      />
                      <select
                        value={f.fieldType}
                        onChange={(e) => {
                          const next = [...editingSchema.fields];
                          next[idx] = { ...f, fieldType: e.target.value as TicketFieldType };
                          setEditingSchema({ ...editingSchema, fields: next });
                        }}
                        className="col-span-2 rounded border border-pencil-mark bg-slip px-2 py-1.5 text-ink"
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
                        className="col-span-5 rounded border border-pencil-mark bg-slip px-2 py-1.5 font-mono text-ink"
                      />
                      <label className="col-span-1 flex items-center justify-center gap-1 text-ink" title="必填">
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
                        className="col-span-1 flex justify-center p-1 text-red"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-dashed border-pencil-mark px-6 py-4">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingSchema(null)}>
                取消
              </Button>
              <Button type="button" variant="default" size="sm" onClick={saveCustomSchema}>
                保存类型配置
              </Button>
            </div>
          </Paper>
        </div>
      )}
    </div>
  );
};

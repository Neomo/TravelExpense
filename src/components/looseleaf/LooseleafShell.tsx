import React from 'react';
import {
  BookOpen,
  FileCheck2,
  FileText,
  Menu,
  Moon,
  Palette,
  Receipt,
  Route,
  Settings,
  Sun,
  Ticket,
  X,
} from 'lucide-react';
import { InkProvider } from '@/src/lib/ink/react';
import { Paper } from '@/src/components/ui/paper';
import { Button } from '@/src/components/ui/button';
import { Highlight } from '@/src/components/ui/highlight';
import { Underline } from '@/src/components/ui/underline';
import { ActiveTab, UiStyle } from '../../types/domain';

interface LooseleafShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  claimsCount: number;
  invoiceLedgerCount?: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  uiStyle: UiStyle;
  onChangeUiStyle: (style: UiStyle) => void;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (open: boolean) => void;
  onOpenQuickSummary: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'workspace', label: '票据工作台', icon: Receipt },
  { id: 'trips', label: '行程编组与补贴', icon: Route },
  { id: 'claims', label: '报销台账', icon: FileCheck2 },
  { id: 'ledger', label: '差旅台账', icon: BookOpen },
  { id: 'invoiceLedger', label: '票据台账', icon: Ticket },
  { id: 'export', label: '导出与报销单', icon: FileText },
  { id: 'settings', label: '规则与备份', icon: Settings },
];

export const LooseleafShell: React.FC<LooseleafShellProps> = ({
  activeTab,
  onSelectTab,
  claimsCount,
  invoiceLedgerCount = 0,
  theme,
  onToggleTheme,
  uiStyle,
  onChangeUiStyle,
  mobileMenuOpen,
  onSetMobileMenuOpen,
  onOpenQuickSummary,
  children,
}) => {
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const renderSidebarBody = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between gap-6">
      <div>
        <div className="border-b border-dashed border-pencil-mark/60 pb-4">
          <div className="font-script text-xl font-bold tracking-tight text-ink">
            <Underline tone="marker" seed="brand-title">
              差旅票据报销本
            </Underline>
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">
            Looseleaf 手账纸墨工作台
          </p>
        </div>

        <nav className="mt-4 space-y-1.5" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  if (isMobile) onSetMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between whitespace-nowrap rounded px-3 py-2 text-left text-sm transition-transform duration-150 hover:translate-x-0.5 ${
                  isActive
                    ? 'font-bold text-ink'
                    : 'font-medium text-ink-soft hover:text-ink'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0 text-ink-you" />
                  {isActive ? (
                    <Highlight tone="yellow" cover="full" seed={`nav-${item.id}`}>
                      <span>{item.label}</span>
                    </Highlight>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </span>
                {item.id === 'claims' && claimsCount > 0 && (
                  <span className="ll-num font-mono text-xs font-bold text-ink-you">
                    {claimsCount}
                  </span>
                )}
                {item.id === 'invoiceLedger' && invoiceLedgerCount > 0 && (
                  <span className="ll-num font-mono text-xs font-bold text-ink-you">
                    {invoiceLedgerCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-dashed border-pencil-mark/60 pt-4">
        <div className="px-1 text-[11px] leading-relaxed text-ink-muted">
          纯浏览器离线演算：所有票据影像与台账仅存于本地 IndexedDB，绝不上传。
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          seed="switch-ui-style"
          onClick={() => onChangeUiStyle(uiStyle === 'looseleaf' ? 'classic' : 'looseleaf')}
          className="w-full justify-between text-xs"
        >
          <span className="flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-ink-you" />
            切换经典商务界面
          </span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          seed="switch-dark-mode"
          onClick={onToggleTheme}
          className="w-full justify-between text-xs"
        >
          <span>{theme === 'dark' ? '夜间书桌' : '日光桌面'}</span>
          {theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </Button>
      </div>
    </div>
  );

  return (
    <InkProvider textures={true} defs={true} density="comfortable">
      <div className="ll-desk flex min-h-screen text-ink">
        {/* Desktop Legal-Pad Sidebar */}
        <aside className="hidden w-68 shrink-0 p-4 pr-0 lg:block">
          <Paper
            stock="pad"
            rules="pad"
            tilt={false}
            shadow="pad"
            className="sticky top-4 flex h-[calc(100vh-2rem)] flex-col p-5 pl-7"
          >
            {renderSidebarBody(false)}
          </Paper>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/45"
              onClick={() => onSetMobileMenuOpen(false)}
            />
            <Paper
              stock="pad"
              rules="pad"
              tilt={false}
              className="relative z-10 flex w-72 flex-col p-5 pl-7"
            >
              <button
                type="button"
                onClick={() => onSetMobileMenuOpen(false)}
                className="absolute right-3 top-3 rounded p-1 text-ink-soft hover:text-ink"
                aria-label="关闭导航"
              >
                <X className="h-5 w-5" />
              </button>
              {renderSidebarBody(true)}
            </Paper>
          </div>
        )}

        {/* Main Workspace Desk Area */}
        <div className="flex min-w-0 flex-1 flex-col p-4 lg:p-5">
          {/* Top Paper Strip Header */}
          <Paper
            stock="slip"
            tilt={false}
            shadow="slip"
            className="sticky top-3 z-30 mb-5 flex flex-wrap items-center justify-between gap-4 px-5 py-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => onSetMobileMenuOpen(true)}
                className="rounded p-1.5 text-ink hover:bg-ink/5 lg:hidden"
                aria-label="打开菜单"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="truncate font-script text-lg font-bold text-ink">
                {activeNavMeta.label}
              </h1>
              <span className="hidden text-xs text-pencil-text xl:inline">
                · 上传票据 · 自动识别 · 绑定行程 · 核定补贴 · 生成报销单 · 导出归档
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <Button
                type="button"
                variant="default"
                size="sm"
                seed="header-summary-btn"
                onClick={onOpenQuickSummary}
                className="whitespace-nowrap text-xs"
              >
                <FileText className="h-3.5 w-3.5" />
                一键生成报销明细
              </Button>
            </div>
          </Paper>

          <main className="mx-auto w-full max-w-[1440px] flex-1 pb-8">
            {children}
          </main>
        </div>
      </div>
    </InkProvider>
  );
};

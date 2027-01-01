import type { ReactNode } from 'react';
import {
  Activity,
  Award,
  BookmarkCheck,
  BookOpen,
  BookOpenCheck,
  ClipboardList,
  Cloud,
  CloudOff,
  Crosshair,
  Flame,
  FlaskConical,
  GraduationCap,
  PenTool,
  RefreshCw,
  Timer,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type {
  AppTab,
  AppWorkspace,
  ExamSubTab,
  PracticeSubTab,
  ThemeMode,
} from '../../types/storage';
import type { SyncStatus } from '../../types/sync';
import { ThemeToggle } from './ThemeToggle';

interface LabNavItem {
  id: AppTab;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: LucideIcon;
  badge: string;
}

interface ExamNavItem {
  id: ExamSubTab;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: LucideIcon;
}

interface PracticeNavItem {
  id: PracticeSubTab;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: LucideIcon;
}

const LAB_NAV_ITEMS: readonly LabNavItem[] = [
  {
    id: 'concepts',
    label: '核心概念与定义',
    shortLabel: '概念定义',
    subtitle: '零基础打底 · 速览与闪卡',
    icon: BookOpen,
    badge: '32概念',
  },
  {
    id: 'drill',
    label: '公式条件反射道场',
    shortLabel: '公式道场',
    subtitle: '闪卡速判 · 四选一快答',
    icon: Zap,
    badge: '67公式',
  },
  {
    id: 'trigger',
    label: '解题触发器',
    shortLabel: '解题触发',
    subtitle: '多步母题 · 秒杀技巧',
    icon: Crosshair,
    badge: '8题·15技',
  },
  {
    id: 'sandbox',
    label: '视觉直觉沙盒',
    shortLabel: '视觉沙盒',
    subtitle: '黎曼和 · 泰勒逼近',
    icon: Activity,
    badge: 'Canvas',
  },
];

const PRACTICE_NAV_ITEMS: readonly PracticeNavItem[] = [
  {
    id: 'bank',
    label: '专题刷题练兵',
    shortLabel: '专题刷题',
    subtitle: '全 4 章选填解 · IDE 公式 + 拍照批改',
    icon: BookOpenCheck,
  },
  {
    id: 'mistakes',
    label: '专属错题本',
    shortLabel: '错题本',
    subtitle: '错因标签 · 复盘笔记 · 错题专练',
    icon: BookmarkCheck,
  },
];

const EXAM_NAV_ITEMS: readonly ExamNavItem[] = [
  {
    id: 'bank',
    label: '期末真题大厅',
    shortLabel: '真题大厅',
    subtitle: '计算 · 应用 · 压轴证明专练',
    icon: ClipboardList,
  },
  {
    id: 'mock',
    label: '全真模拟小卷',
    shortLabel: '模拟小卷',
    subtitle: '抽题计时 · 按步判分与成绩单',
    icon: Timer,
  },
];

interface AppShellProps {
  workspace: AppWorkspace;
  onSelectWorkspace: (workspace: AppWorkspace) => void;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  practiceSubTab: PracticeSubTab;
  onSelectPracticeSubTab: (tab: PracticeSubTab) => void;
  examSubTab: ExamSubTab;
  onSelectExamSubTab: (tab: ExamSubTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  conceptMasteredCount?: number;
  totalConcepts?: number;
  masteredCount?: number;
  totalFormulas?: number;
  bestCombo?: number;
  triggerCompletedCount?: number;
  totalTriggerProblems?: number;
  trickMasteredCount?: number;
  totalTricks?: number;
  practiceCorrectCount?: number;
  totalPracticeQuestions?: number;
  practiceActiveMistakeCount?: number;
  examCompletedCount?: number;
  totalExamProblems?: number;
  examBestTotalScore?: number;
  examMaxTotalScore?: number;
  mockAttemptCount?: number;
  syncStatus?: SyncStatus;
  syncHasPending?: boolean;
  onOpenSyncModal?: () => void;
  children: ReactNode;
}

export function AppShell({
  workspace,
  onSelectWorkspace,
  activeTab,
  onSelectTab,
  practiceSubTab,
  onSelectPracticeSubTab,
  examSubTab,
  onSelectExamSubTab,
  theme,
  onToggleTheme,
  conceptMasteredCount = 0,
  totalConcepts = 32,
  masteredCount = 0,
  totalFormulas = 67,
  bestCombo = 0,
  triggerCompletedCount = 0,
  totalTriggerProblems = 8,
  trickMasteredCount = 0,
  totalTricks = 15,
  practiceCorrectCount = 0,
  totalPracticeQuestions = 150,
  practiceActiveMistakeCount = 0,
  examCompletedCount = 0,
  totalExamProblems = 39,
  examBestTotalScore = 0,
  examMaxTotalScore = 430,
  mockAttemptCount = 0,
  syncStatus = 'disabled',
  syncHasPending = false,
  onOpenSyncModal,
  children,
}: AppShellProps) {
  const syncLabel =
    syncStatus === 'synced'
      ? '云同步已开启 · 已同步'
      : syncStatus === 'syncing'
        ? '正在同步云端…'
        : syncStatus === 'offline'
          ? syncHasPending
            ? '离线模式 · 有未上传进度'
            : '离线模式 · 本地已保存'
          : syncStatus === 'error'
            ? '云同步异常 · 点击查看'
            : '开启多端云同步 / 备份';

  const syncDotClass =
    syncStatus === 'synced'
      ? 'bg-emerald-500'
      : syncStatus === 'syncing'
        ? 'bg-indigo-500 animate-pulse'
        : syncStatus === 'offline'
          ? 'bg-amber-500'
          : syncStatus === 'error'
            ? 'bg-rose-500'
            : 'bg-slate-400 dark:bg-slate-500';
  const activeLabMeta =
    LAB_NAV_ITEMS.find((item) => item.id === activeTab) ?? LAB_NAV_ITEMS[0];
  const activePracticeMeta =
    PRACTICE_NAV_ITEMS.find((item) => item.id === practiceSubTab) ??
    PRACTICE_NAV_ITEMS[0];
  const activeExamMeta =
    EXAM_NAV_ITEMS.find((item) => item.id === examSubTab) ?? EXAM_NAV_ITEMS[0];

  const headerTitle =
    workspace === 'lab'
      ? activeLabMeta.label
      : workspace === 'practice'
        ? activePracticeMeta.label
        : activeExamMeta.label;
  const headerSubtitle =
    workspace === 'lab'
      ? activeLabMeta.subtitle
      : workspace === 'practice'
        ? activePracticeMeta.subtitle
        : activeExamMeta.subtitle;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex">
        {/* Brand */}
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-xl font-serif italic text-white shadow-sm shadow-indigo-600/25">
            ∫
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                CalcCraft
              </span>
              <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                高数工作台
              </span>
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              直觉打底 · 真题实战
            </p>
          </div>
        </div>

        {/* Top-Level Peer Workspace Switcher: 直觉实验室 ⇄ 刷题练兵场 ⇄ 期末实战演练 */}
        <div className="border-b border-[var(--border-subtle)] p-3">
          <div
            role="group"
            aria-label="顶级学习空间切换"
            className="cc-workspaces grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]"
          >
            <button
              type="button"
              aria-pressed={workspace === 'lab'}
              onClick={() => onSelectWorkspace('lab')}
              className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-center transition cursor-pointer ${
                workspace === 'lab'
                  ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/25'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <FlaskConical className="h-4 w-4" />
              <span className="text-[11px] font-bold leading-none">直觉实验室</span>
              <span
                className={`text-[9px] leading-none ${
                  workspace === 'lab'
                    ? 'text-indigo-100'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                公式·沙盒
              </span>
            </button>

            <button
              type="button"
              aria-pressed={workspace === 'practice'}
              onClick={() => onSelectWorkspace('practice')}
              className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-center transition cursor-pointer ${
                workspace === 'practice'
                  ? 'bg-emerald-600 text-white shadow-xs shadow-emerald-600/25'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <PenTool className="h-4 w-4" />
              <span className="text-[11px] font-bold leading-none">刷题练兵场</span>
              <span
                className={`text-[9px] leading-none ${
                  workspace === 'practice'
                    ? 'text-emerald-100'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                选填解·错题
              </span>
            </button>

            <button
              type="button"
              aria-pressed={workspace === 'exam'}
              onClick={() => onSelectWorkspace('exam')}
              className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-center transition cursor-pointer ${
                workspace === 'exam'
                  ? 'bg-amber-600 text-white shadow-xs shadow-amber-600/25 dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              <span className="text-[11px] font-bold leading-none">期末实战</span>
              <span
                className={`text-[9px] leading-none ${
                  workspace === 'exam'
                    ? 'text-amber-100 dark:text-slate-900/80'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                真题·小卷
              </span>
            </button>
          </div>
        </div>

        {/* Second-Level Module Navigation (scoped to active workspace) */}
        <nav className="flex-1 overflow-y-auto space-y-1.5 px-3 py-4" aria-label="子模块导航">
          <div className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
            {workspace === 'lab'
              ? '直觉实验室 · 基础模块'
              : workspace === 'practice'
                ? '刷题练兵场 · 教材同步'
                : '期末实战演练 · 考场模块'}
          </div>

          {workspace === 'lab'
            ? LAB_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    aria-current={isActive ? 'page' : undefined}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`group flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600/10 text-indigo-700 ring-1 ring-inset ring-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/30'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/30 dark:bg-indigo-500'
                          : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                          {item.shortLabel}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            isActive
                              ? 'bg-indigo-600/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200'
                              : 'text-[var(--text-secondary)] tabular-nums'
                          }`}
                        >
                          {item.id === 'concepts'
                            ? `${totalConcepts}概念`
                            : item.id === 'drill'
                              ? `${totalFormulas}公式`
                              : item.id === 'trigger'
                                ? `${totalTriggerProblems}题·${totalTricks}技`
                                : item.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })
            : workspace === 'practice'
              ? PRACTICE_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.id === practiceSubTab;
                  return (
                    <button
                      key={item.id}
                      aria-current={isActive ? 'page' : undefined}
                      type="button"
                      onClick={() => onSelectPracticeSubTab(item.id)}
                      className={`group flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600/10 text-emerald-800 ring-1 ring-inset ring-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/30'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                          isActive
                            ? 'bg-emerald-600 text-white shadow-xs shadow-emerald-600/25'
                            : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {item.shortLabel}
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                              item.id === 'mistakes' && practiceActiveMistakeCount > 0
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : isActive
                                  ? 'bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200'
                                  : 'text-[var(--text-secondary)] tabular-nums'
                            }`}
                          >
                            {item.id === 'bank'
                              ? `${totalPracticeQuestions}题`
                              : `${practiceActiveMistakeCount}待攻克`}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })
              : EXAM_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === examSubTab;
                return (
                  <button
                    key={item.id}
                    aria-current={isActive ? 'page' : undefined}
                    type="button"
                    onClick={() => onSelectExamSubTab(item.id)}
                    className={`group flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/12 text-amber-800 ring-1 ring-inset ring-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/30'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                        isActive
                          ? 'bg-amber-600 text-white shadow-xs shadow-amber-600/25 dark:bg-amber-500 dark:text-slate-950'
                          : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                          {item.shortLabel}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            isActive
                              ? 'bg-amber-500/18 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200'
                              : 'text-[var(--text-secondary)] tabular-nums'
                          }`}
                        >
                          {item.id === 'bank'
                            ? `${totalExamProblems}大题`
                            : mockAttemptCount > 0
                              ? `${mockAttemptCount}次记录`
                              : '抽题计时'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
        </nav>

        <div className="space-y-2.5 border-t border-[var(--border-subtle)] p-4">
          <button
            type="button"
            onClick={onOpenSyncModal}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2">
              {syncStatus === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-500" />
              ) : syncStatus === 'offline' ? (
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
              )}
              <span className="truncate">{syncLabel}</span>
            </span>
            <span className={`h-2 w-2 shrink-0 rounded-full ${syncDotClass}`} />
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="pill" />
        </div>
      </aside>

      {/* Mobile Top Header with Top-Level Workspace Toggle */}
      <header className="cc-header-mobile sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 lg:hidden">
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-base font-serif italic text-white">
            ∫
          </div>
          <span className="hidden text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:inline">
            CalcCraft
          </span>
        </div>

        <div role="group" aria-label="顶级学习空间切换" className="cc-workspaces inline-flex rounded-xl bg-[var(--bg-canvas)] p-0.5 ring-1 ring-inset ring-[var(--border-subtle)]">
          <button
            type="button"
            aria-pressed={workspace === 'lab'}
            onClick={() => onSelectWorkspace('lab')}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              workspace === 'lab'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FlaskConical className="hidden h-3.5 w-3.5 sm:inline" />
            <span>实验室</span>
          </button>
          <button
            type="button"
            aria-pressed={workspace === 'practice'}
            onClick={() => onSelectWorkspace('practice')}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              workspace === 'practice'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <PenTool className="hidden h-3.5 w-3.5 sm:inline" />
            <span>练兵场</span>
          </button>
          <button
            type="button"
            aria-pressed={workspace === 'exam'}
            onClick={() => onSelectWorkspace('exam')}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              workspace === 'exam'
                ? 'bg-amber-600 text-white shadow-2xs dark:bg-amber-500 dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <GraduationCap className="hidden h-3.5 w-3.5 sm:inline" />
            <span>期末卷</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSyncModal}
            aria-label={syncLabel}
            title={syncLabel}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 transition hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300 cursor-pointer"
          >
            {syncStatus === 'syncing' ? (
              <RefreshCw className="h-4 w-4 animate-spin text-indigo-500" />
            ) : syncStatus === 'offline' ? (
              <CloudOff className="h-4 w-4 text-amber-500" />
            ) : (
              <Cloud className="h-4 w-4" />
            )}
            <span
              className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--bg-canvas)] ${syncDotClass}`}
            />
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="icon" />
        </div>
      </header>

      {/* Main Content Area */}
      <div className="lg:pl-72">
        <main className="cc-main mx-auto w-full max-w-5xl px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-12">
          {/* Desktop Module Header */}
          <div className="mb-6 hidden items-center justify-between border-b border-[var(--border-subtle)] pb-4 lg:flex">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    workspace === 'lab'
                      ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                      : workspace === 'practice'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {workspace === 'lab' ? (
                    <>
                      <FlaskConical className="h-3 w-3" />
                      <span>直觉实验室</span>
                    </>
                  ) : workspace === 'practice' ? (
                    <>
                      <PenTool className="h-3 w-3" />
                      <span>刷题练兵场</span>
                    </>
                  ) : (
                    <>
                      <GraduationCap className="h-3 w-3" />
                      <span>期末实战演练</span>
                    </>
                  )}
                </span>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {headerTitle}
                </h1>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {headerSubtitle}
              </p>
            </div>

            {workspace === 'practice' ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs dark:text-slate-300">
                <BookOpenCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  已攻克{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {practiceCorrectCount}/{totalPracticeQuestions}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-600">|</span>
                <span>
                  待攻克错题{' '}
                  <strong className="font-mono text-rose-600 dark:text-rose-400">
                    {practiceActiveMistakeCount}
                  </strong>
                </span>
              </div>
            ) : workspace === 'exam' ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs dark:text-slate-300">
                <Award className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  真题通关{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {examCompletedCount}/{totalExamProblems}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-600">|</span>
                <span>
                  累计最高{' '}
                  <strong className="font-mono text-amber-600 dark:text-amber-400">
                    {examBestTotalScore}/{examMaxTotalScore} 分
                  </strong>
                </span>
              </div>
            ) : activeTab === 'concepts' ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/25 bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs dark:text-slate-300">
                <BookOpen className="h-3.5 w-3.5 text-teal-500" />
                <span>
                  概念掌握{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {conceptMasteredCount}/{totalConcepts}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-600">|</span>
                <span>全 4 章基础打底</span>
              </div>
            ) : activeTab === 'trigger' ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs dark:text-slate-300">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  母题通关{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {triggerCompletedCount}/{totalTriggerProblems}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-600">|</span>
                <span>
                  秒杀技巧{' '}
                  <strong className="font-mono text-indigo-600 dark:text-indigo-400">
                    {trickMasteredCount}/{totalTricks}
                  </strong>
                </span>
              </div>
            ) : activeTab === 'sandbox' ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs dark:text-slate-300">
                <Activity className="h-3.5 w-3.5 text-sky-500" />
                <span>HTML5 Canvas · 高清交互实验台</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs dark:text-slate-300">
                <Flame className="h-3.5 w-3.5 text-orange-500" />
                <span>
                  已掌握{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {masteredCount}/{totalFormulas}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-600">|</span>
                <span>
                  最高连击{' '}
                  <strong className="font-mono text-indigo-600 dark:text-indigo-400">
                    {bestCombo}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {children}
        </main>
      </div>

      {/* Mobile Bottom Sub-Navigation (adapts to active top-level workspace) */}
      <nav
        aria-label="移动端模块导航"
        className="cc-dock fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {workspace === 'lab' ? (
          <div className="grid grid-cols-4">
            {LAB_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition cursor-pointer ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                      isActive
                        ? 'bg-indigo-600/12 dark:bg-indigo-400/18'
                        : 'bg-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        ) : workspace === 'practice' ? (
          <div className="grid grid-cols-2">
            {PRACTICE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === practiceSubTab;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  type="button"
                  onClick={() => onSelectPracticeSubTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`relative flex h-7 w-14 items-center justify-center rounded-full transition ${
                      isActive
                        ? 'bg-emerald-500/15 dark:bg-emerald-400/20'
                        : 'bg-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.id === 'mistakes' && practiceActiveMistakeCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 rounded-full bg-rose-600 px-1 font-mono text-[9px] font-bold text-white">
                        {practiceActiveMistakeCount}
                      </span>
                    )}
                  </span>
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2">
            {EXAM_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === examSubTab;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  type="button"
                  onClick={() => onSelectExamSubTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`flex h-7 w-14 items-center justify-center rounded-full transition ${
                      isActive
                        ? 'bg-amber-500/15 dark:bg-amber-400/20'
                        : 'bg-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}
      </nav>
    </div>
  );
}

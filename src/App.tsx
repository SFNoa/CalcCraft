import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, X } from 'lucide-react';
import { AppShell } from './components/common/AppShell';
import { SyncModal } from './components/common/SyncModal';
import { ConceptView } from './components/concepts/ConceptView';
import { DrillView } from './components/drill/DrillView';
import { ExamView } from './components/exam/ExamView';
import { PracticeView } from './components/practice/PracticeView';
import { SandboxView } from './components/sandbox/SandboxView';
import { TriggerView } from './components/trigger/TriggerView';
import { CONCEPT_DEFINITIONS } from './data/conceptDefinitions';
import { EXAM_TRICKS } from './data/examTricks';
import { FINAL_EXAM_PROBLEMS } from './data/finalExamProblems';
import { FORMULAS } from './data/formulas';
import { PRACTICE_QUESTIONS } from './data/practice';
import { TRIGGER_PROBLEMS } from './data/triggerProblems';
import { useAiConfig } from './hooks/useAiConfig';
import { useAppStorage } from './hooks/useAppStorage';
import { useCloudSync } from './hooks/useCloudSync';
import { useCustomFormulas } from './hooks/useCustomFormulas';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import { getEffectiveMistakeStage } from './types/practice';
import type {
  AppTab,
  AppWorkspace,
  ExamSubTab,
  PracticeSubTab,
} from './types/storage';
import { isMasteredFormula } from './utils/weightedPicker';

export default function App() {
  useDeviceProfile();
  const [workspace, setWorkspace] = useState<AppWorkspace>('lab');
  const [activeTab, setActiveTab] = useState<AppTab>('drill');
  const [practiceSubTab, setPracticeSubTab] = useState<PracticeSubTab>('bank');
  const [examSubTab, setExamSubTab] = useState<ExamSubTab>('bank');
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const getCurrentScriptPath = (): string | null => {
      const scripts = document.querySelectorAll('script[src]');
      for (const s of scripts) {
        const src = s.getAttribute('src');
        if (src && src.includes('/assets/index-')) {
          try {
            return new URL(src, window.location.origin).pathname;
          } catch {
            return src;
          }
        }
      }
      return null;
    };

    const requestUpdateCheck = () => {
      const currentScriptPath = getCurrentScriptPath();
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CALCCRAFT_CHECK_UPDATE',
          currentScriptPath,
        });
      }
      navigator.serviceWorker.getRegistration().then((reg) => {
        reg?.update().catch(() => {});
      }).catch(() => {});
    };

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'CALCCRAFT_SW_UPDATED') {
        setSwUpdateAvailable(true);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestUpdateCheck();
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    document.addEventListener('visibilitychange', handleVisibility);
    requestUpdateCheck();

    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const {
    storage,
    theme,
    toggleTheme,
    recordDrillOutcome,
    recordConceptOutcome,
    resetConceptProgress,
    recordTriggerResult,
    recordTrickOutcome,
    resetTrickProgress,
    recordExamProblemResult,
    recordMockExamSummary,
    recordPracticeAttempt,
    togglePracticeMistakeBookmark,
    updatePracticeMistakeMeta,
    saveAiPracticeQuestion,
    deleteAiPracticeQuestion,
    addPracticeDistilledInsights,
    removePracticeDistilledInsight,
    setPracticeReviewInterval,
    resetDrillProgress,
    replaceStorage,
  } = useAppStorage();

  const {
    customRecords,
    customCoreFormulas,
    customTricks,
    addCustomCard,
    deleteCustomCard,
    replaceCustomRecords,
  } = useCustomFormulas();

  const handleApplyRemote = useCallback(
    (nextState: typeof storage, nextCards: typeof customRecords) => {
      replaceStorage(nextState);
      replaceCustomRecords(nextCards);
    },
    [replaceStorage, replaceCustomRecords],
  );

  const cloudSync = useCloudSync({
    storage,
    customRecords,
    onApplyRemote: handleApplyRemote,
  });

  const handleDeleteCustomCard = useCallback(
    (id: string) => {
      deleteCustomCard(id);
      cloudSync.markCustomCardDeleted(id);
    },
    [deleteCustomCard, cloudSync],
  );

  const handleDeleteAiQuestion = useCallback(
    (id: string) => {
      deleteAiPracticeQuestion(id);
      cloudSync.markAiQuestionDeleted(id);
    },
    [deleteAiPracticeQuestion, cloudSync],
  );

  const handleResetDrillProgress = useCallback(() => {
    resetDrillProgress();
    cloudSync.markDrillReset();
  }, [resetDrillProgress, cloudSync]);

  const handleResetTrickProgress = useCallback(() => {
    resetTrickProgress();
    cloudSync.markTrickReset();
  }, [resetTrickProgress, cloudSync]);

  const handleResetConceptProgress = useCallback(() => {
    resetConceptProgress();
    cloudSync.markConceptReset();
  }, [resetConceptProgress, cloudSync]);

  const {
    config: aiConfig,
    isConfigured: isAiConfigured,
    updateConfig: updateAiConfig,
    clearConfig: clearAiConfig,
  } = useAiConfig();

  const allFormulas = useMemo(
    () => [...FORMULAS, ...customCoreFormulas],
    [customCoreFormulas],
  );

  const allTricks = useMemo(
    () => [...EXAM_TRICKS, ...customTricks],
    [customTricks],
  );

  const masteredCount = useMemo(
    () =>
      allFormulas.filter((item) =>
        isMasteredFormula(storage.drill.items[item.id]),
      ).length,
    [allFormulas, storage.drill.items],
  );

  const conceptMasteredCount = useMemo(
    () =>
      CONCEPT_DEFINITIONS.filter((item) =>
        isMasteredFormula(storage.concepts.items[item.id]),
      ).length,
    [storage.concepts.items],
  );

  const triggerCompletedCount = useMemo(
    () =>
      TRIGGER_PROBLEMS.filter((p) => storage.trigger.records[p.id]?.completed)
        .length,
    [storage.trigger.records],
  );

  const trickMasteredCount = useMemo(
    () =>
      allTricks.filter((t) =>
        isMasteredFormula(storage.trigger.trickItems[t.id]),
      ).length,
    [allTricks, storage.trigger.trickItems],
  );

  const examCompletedCount = useMemo(
    () =>
      FINAL_EXAM_PROBLEMS.filter((p) => storage.exam.records[p.id]?.completed)
        .length,
    [storage.exam.records],
  );

  const examMaxTotalScore = useMemo(
    () => FINAL_EXAM_PROBLEMS.reduce((sum, p) => sum + p.points, 0),
    [],
  );

  const examBestTotalScore = useMemo(
    () =>
      FINAL_EXAM_PROBLEMS.reduce(
        (sum, p) => sum + (storage.exam.records[p.id]?.bestScore ?? 0),
        0,
      ),
    [storage.exam.records],
  );

  const allPracticeCount =
    PRACTICE_QUESTIONS.length + storage.practice.savedAiQuestions.length;

  const practiceCorrectCount = useMemo(
    () =>
      [...PRACTICE_QUESTIONS, ...storage.practice.savedAiQuestions].filter(
        (q) => storage.practice.records[q.id]?.lastStatus === 'correct',
      ).length,
    [storage.practice.records, storage.practice.savedAiQuestions],
  );

  const practiceActiveMistakeCount = useMemo(
    () =>
      Object.values(storage.practice.records).filter(
        (r) => r.inMistakeBook && getEffectiveMistakeStage(r) !== 'mastered',
      ).length,
    [storage.practice.records],
  );

  const handleJumpToLabFormula = useCallback(() => {
    setWorkspace('lab');
    setActiveTab('drill');
  }, []);

  const handleJumpToLabTrick = useCallback(() => {
    setWorkspace('lab');
    setActiveTab('trigger');
  }, []);

  return (
    <AppShell
      workspace={workspace}
      onSelectWorkspace={setWorkspace}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      practiceSubTab={practiceSubTab}
      onSelectPracticeSubTab={setPracticeSubTab}
      examSubTab={examSubTab}
      onSelectExamSubTab={setExamSubTab}
      theme={theme}
      onToggleTheme={toggleTheme}
      conceptMasteredCount={conceptMasteredCount}
      totalConcepts={CONCEPT_DEFINITIONS.length}
      masteredCount={masteredCount}
      totalFormulas={allFormulas.length}
      bestCombo={storage.drill.bestCombo}
      triggerCompletedCount={triggerCompletedCount}
      totalTriggerProblems={TRIGGER_PROBLEMS.length}
      trickMasteredCount={trickMasteredCount}
      totalTricks={allTricks.length}
      practiceCorrectCount={practiceCorrectCount}
      totalPracticeQuestions={allPracticeCount}
      practiceActiveMistakeCount={practiceActiveMistakeCount}
      examCompletedCount={examCompletedCount}
      totalExamProblems={FINAL_EXAM_PROBLEMS.length}
      examBestTotalScore={examBestTotalScore}
      examMaxTotalScore={examMaxTotalScore}
      mockAttemptCount={storage.exam.mockHistory.length}
      syncStatus={cloudSync.status}
      syncHasPending={cloudSync.hasPendingChanges}
      onOpenSyncModal={() => setIsSyncModalOpen(true)}
    >
      {swUpdateAvailable && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>后台已静默缓存新版 CalcCraft，刷新即可体验最新更新（本地进度不受影响）。</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              立即刷新
            </button>
            <button
              type="button"
              onClick={() => setSwUpdateAvailable(false)}
              aria-label="稍后刷新"
              className="rounded-lg p-1 hover:bg-indigo-500/20 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {cloudSync.pairingNotice && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{cloudSync.pairingNotice}</span>
          </div>
          <button
            type="button"
            onClick={cloudSync.dismissPairingNotice}
            aria-label="关闭提示"
            className="rounded-lg p-1 hover:bg-emerald-500/20 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {workspace === 'lab' ? (
        <>
          {activeTab === 'concepts' && (
            <ConceptView
              concepts={CONCEPT_DEFINITIONS}
              conceptItemsProgress={storage.concepts.items}
              onRecordOutcome={recordConceptOutcome}
              onResetProgress={handleResetConceptProgress}
            />
          )}

          {activeTab === 'drill' && (
            <DrillView
              formulas={allFormulas}
              drillState={storage.drill}
              aiConfig={aiConfig}
              isAiConfigured={isAiConfigured}
              onRecordOutcome={recordDrillOutcome}
              onAddCustomCard={addCustomCard}
              onDeleteCustomCard={handleDeleteCustomCard}
              onResetDrill={handleResetDrillProgress}
            />
          )}

          {activeTab === 'trigger' && (
            <TriggerView
              records={storage.trigger.records}
              tricks={allTricks}
              trickItemsProgress={storage.trigger.trickItems}
              aiConfig={aiConfig}
              isAiConfigured={isAiConfigured}
              onUpdateAiConfig={updateAiConfig}
              onClearAiConfig={clearAiConfig}
              onCompleteProblem={recordTriggerResult}
              onRecordTrickOutcome={recordTrickOutcome}
              onAddCustomTrick={addCustomCard}
              onDeleteCustomTrick={handleDeleteCustomCard}
              onResetTrickProgress={handleResetTrickProgress}
            />
          )}

          {activeTab === 'sandbox' && <SandboxView theme={theme} />}
        </>
      ) : workspace === 'practice' ? (
        <PracticeView
          storage={storage}
          activeSubTab={practiceSubTab}
          onChangeSubTab={setPracticeSubTab}
          aiConfig={aiConfig}
          isAiConfigured={isAiConfigured}
          onUpdateAiConfig={updateAiConfig}
          onClearAiConfig={clearAiConfig}
          onRecordAttempt={recordPracticeAttempt}
          onToggleBookmark={togglePracticeMistakeBookmark}
          onSaveAiQuestion={saveAiPracticeQuestion}
          onDeleteAiQuestion={handleDeleteAiQuestion}
          onUpdateMistakeMeta={updatePracticeMistakeMeta}
          onAddDistilledInsights={addPracticeDistilledInsights}
          onRemoveDistilledInsight={removePracticeDistilledInsight}
          onChangeReviewInterval={setPracticeReviewInterval}
          onJumpToLabFormula={handleJumpToLabFormula}
          onJumpToLabTrick={handleJumpToLabTrick}
        />
      ) : (
        <ExamView
          activeSubTab={examSubTab}
          onChangeSubTab={setExamSubTab}
          examRecords={storage.exam.records}
          mockHistory={storage.exam.mockHistory}
          aiConfig={aiConfig}
          isAiConfigured={isAiConfigured}
          onUpdateAiConfig={updateAiConfig}
          onClearAiConfig={clearAiConfig}
          onRecordProblemResult={recordExamProblemResult}
          onFinishMockPaper={recordMockExamSummary}
        />
      )}

      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        syncKey={cloudSync.syncKey}
        isEnabled={cloudSync.isEnabled}
        status={cloudSync.status}
        hasPendingChanges={cloudSync.hasPendingChanges}
        nextRetryAt={cloudSync.nextRetryAt}
        lastSyncedAt={cloudSync.lastSyncedAt}
        lastRevision={cloudSync.lastRevision}
        errorMessage={cloudSync.errorMessage}
        onEnableNewSync={cloudSync.enableNewSync}
        onBindSyncKey={cloudSync.bindExistingSyncKey}
        onSyncNow={cloudSync.syncNow}
        onUnbindLocal={cloudSync.unbindLocal}
        onDeleteCloudAndUnbind={cloudSync.deleteCloudAndUnbind}
        onExportBackupJson={cloudSync.exportBackupJson}
        onImportBackupJson={cloudSync.importBackupJson}
      />
    </AppShell>
  );
}

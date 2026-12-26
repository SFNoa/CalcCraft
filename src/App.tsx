import { useMemo, useState } from 'react';
import { AppShell } from './components/common/AppShell';
import { DrillView } from './components/drill/DrillView';
import { ExamView } from './components/exam/ExamView';
import { SandboxView } from './components/sandbox/SandboxView';
import { TriggerView } from './components/trigger/TriggerView';
import { EXAM_TRICKS } from './data/examTricks';
import { FINAL_EXAM_PROBLEMS } from './data/finalExamProblems';
import { FORMULAS } from './data/formulas';
import { TRIGGER_PROBLEMS } from './data/triggerProblems';
import { useAiConfig } from './hooks/useAiConfig';
import { useAppStorage } from './hooks/useAppStorage';
import { useCustomFormulas } from './hooks/useCustomFormulas';
import type { AppTab, AppWorkspace, ExamSubTab } from './types/storage';
import { isMasteredFormula } from './utils/weightedPicker';

export default function App() {
  const [workspace, setWorkspace] = useState<AppWorkspace>('lab');
  const [activeTab, setActiveTab] = useState<AppTab>('drill');
  const [examSubTab, setExamSubTab] = useState<ExamSubTab>('bank');

  const {
    storage,
    theme,
    toggleTheme,
    recordDrillOutcome,
    recordTriggerResult,
    recordTrickOutcome,
    resetTrickProgress,
    recordExamProblemResult,
    recordMockExamSummary,
    resetDrillProgress,
  } = useAppStorage();

  const { customCoreFormulas, customTricks, addCustomCard, deleteCustomCard } =
    useCustomFormulas();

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

  return (
    <AppShell
      workspace={workspace}
      onSelectWorkspace={setWorkspace}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      examSubTab={examSubTab}
      onSelectExamSubTab={setExamSubTab}
      theme={theme}
      onToggleTheme={toggleTheme}
      masteredCount={masteredCount}
      totalFormulas={allFormulas.length}
      bestCombo={storage.drill.bestCombo}
      triggerCompletedCount={triggerCompletedCount}
      totalTriggerProblems={TRIGGER_PROBLEMS.length}
      trickMasteredCount={trickMasteredCount}
      totalTricks={allTricks.length}
      examCompletedCount={examCompletedCount}
      totalExamProblems={FINAL_EXAM_PROBLEMS.length}
      examBestTotalScore={examBestTotalScore}
      examMaxTotalScore={examMaxTotalScore}
      mockAttemptCount={storage.exam.mockHistory.length}
    >
      {workspace === 'lab' ? (
        <>
          {activeTab === 'drill' && (
            <DrillView
              formulas={allFormulas}
              drillState={storage.drill}
              aiConfig={aiConfig}
              isAiConfigured={isAiConfigured}
              onRecordOutcome={recordDrillOutcome}
              onAddCustomCard={addCustomCard}
              onDeleteCustomCard={deleteCustomCard}
              onResetDrill={resetDrillProgress}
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
              onDeleteCustomTrick={deleteCustomCard}
              onResetTrickProgress={resetTrickProgress}
            />
          )}

          {activeTab === 'sandbox' && <SandboxView theme={theme} />}
        </>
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
    </AppShell>
  );
}

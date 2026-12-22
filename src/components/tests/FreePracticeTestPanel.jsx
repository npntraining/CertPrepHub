import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  LayoutGrid,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { MobileDrawer } from '@/components/common/MobileDrawer';
import { Modal } from '@/components/common/Modal';
import { ProgressBar } from '@/components/common/ProgressBar';
import { QuestionPalette } from '@/components/examination/QuestionPalette';
import { QuestionRenderer } from '@/components/examination/QuestionRenderer';
import { evaluateSparkQuestion, isAnswerProvided } from '@/utils/sparkScoring';

const FREE_PALETTE_STATE_CONFIG = {
  correct: {
    label: 'Correct',
    badgeClass: 'border-emerald-600 bg-emerald-600 text-white',
    symbol: '✓',
  },
  incorrect: {
    label: 'Incorrect',
    badgeClass: 'border-red-600 bg-red-600 text-white',
    symbol: '✕',
  },
  viewed: {
    label: 'Viewed Answer',
    badgeClass: 'border-primary-600 bg-primary-600 text-white',
    symbol: '◉',
  },
  not_answered: {
    label: 'Not Answered',
    badgeClass: 'border-red-300 bg-red-50 text-red-700',
    symbol: '—',
  },
  not_visited: {
    label: 'Not Visited',
    badgeClass: 'border-slate-300 bg-white text-slate-700',
    symbol: '○',
  },
};

function isSingleClickQuestion(question) {
  const qType = question?.type;
  if (
    qType === 'single_choice' ||
    qType === 'true_false' ||
    qType === 'code_mcq' ||
    qType === 'scenario' ||
    qType === 'image_based' ||
    qType === 'passage_based'
  ) {
    return true;
  }
  if (qType === 'google-doc-mcq') {
    const isMulti = Boolean(question.multiSelect) || (question.correctAnswers || []).length > 1;
    return !isMulti;
  }
  return false;
}

function formatCorrectAnswers(question, rawAnswers = []) {
  const answers = Array.isArray(rawAnswers) ? rawAnswers : [rawAnswers].filter(Boolean);
  if (!answers.length) return '';

  const qType = question?.type;
  if (qType === 'coding') {
    return answers.join('\n');
  }

  if (qType === 'true_false') {
    return answers
      .map((val) => {
        const lower = String(val).toLowerCase();
        if (lower === 'true') return 'True';
        if (lower === 'false') return 'False';
        return String(val);
      })
      .join(', ');
  }

  if (qType === 'matching') {
    const leftMap = new Map((question.pairs?.left || []).map((l) => [String(l.id), l.text]));
    const rightMap = new Map((question.pairs?.right || []).map((r) => [String(r.id), r.text]));
    return answers
      .map((entry) => {
        const [leftId, rightId] = String(entry).split(':');
        const leftLabel = leftMap.get(String(leftId)) || leftId;
        const rightLabel = rightMap.get(String(rightId)) || rightId;
        return rightId !== undefined ? `${leftLabel} → ${rightLabel}` : String(entry);
      })
      .join(', ');
  }

  if (qType === 'fill_in_blank' || qType === 'fill-in-blank' || qType === 'drag-fill-blank') {
    const bank = question.options?.length ? question.options : question.wordBank || [];
    const bankMap = new Map(
      bank.map((item) =>
        typeof item === 'string' ? [item, item] : [String(item.id), item.text]
      )
    );
    const blanks = Array.isArray(question.blanks) ? question.blanks : [];
    return answers
      .map((entry, idx) => {
        const str = String(entry);
        const colonIdx = str.indexOf(':');
        if (colonIdx > 0) {
          const bId = str.slice(0, colonIdx);
          const rawVal = str.slice(colonIdx + 1);
          const bIdx = blanks.findIndex((b) => String(b.id) === bId);
          const blankLabel =
            bIdx >= 0 ? blanks[bIdx].label || `Blank ${bIdx + 1}` : `Blank ${idx + 1}`;
          const textVal = bankMap.get(rawVal) || rawVal;
          return `${blankLabel}: ${textVal}`;
        }
        return bankMap.get(str) || str;
      })
      .join(', ');
  }

  const options = Array.isArray(question?.options) ? question.options : [];
  if (options.length > 0) {
    return answers
      .map((id) => {
        const idx = options.findIndex((opt) => String(opt.id) === String(id));
        if (idx >= 0) {
          const letter = String.fromCharCode(65 + idx);
          return `${letter}. ${options[idx].text}`;
        }
        return String(id);
      })
      .join(' | ');
  }

  return answers.join(', ');
}

export function FreePracticeTestPanel({
  test,
  hasActiveSubscription = false,
  onUnlockClick,
}) {
  const questions = useMemo(() => (Array.isArray(test?.questions) ? test.questions : []), [test]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [feedbackById, setFeedbackById] = useState({});
  const [visitedIds, setVisitedIds] = useState(() =>
    questions[0]?.id ? { [questions[0].id]: true } : {}
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const currentQuestion = questions[currentIndex] || null;
  const total = questions.length;

  const stats = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let incorrect = 0;
    let revealed = 0;
    for (const q of questions) {
      const fb = feedbackById[q.id];
      if (!fb) continue;
      if (fb.revealedOnly) {
        revealed += 1;
      } else {
        attempted += 1;
        if (fb.isCorrect) correct += 1;
        else incorrect += 1;
      }
    }
    const completed = attempted + revealed;
    const unanswered = Math.max(0, total - completed);
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const progressPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { attempted, correct, incorrect, revealed, unanswered, completed, accuracy, progressPct };
  }, [questions, feedbackById, total]);

  if (!currentQuestion) return null;

  const currentFeedback = feedbackById[currentQuestion.id] || null;
  const currentAnswer = answers[currentQuestion.id] ?? null;
  const hasDraftAnswer = isAnswerProvided(currentQuestion.type, currentAnswer);
  const isSingleClick = isSingleClickQuestion(currentQuestion);
  const isAllComplete = stats.completed === total && total > 0;

  const getQuestionState = (qId) => {
    const fb = feedbackById[qId];
    if (fb?.revealedOnly) return 'viewed';
    if (fb?.isCorrect) return 'correct';
    if (fb) return 'incorrect';
    if (visitedIds[qId]) return 'not_answered';
    return 'not_visited';
  };

  const buildEvaluatedFeedback = (question, answerValue) => {
    const outcome = evaluateSparkQuestion({
      question,
      responsePayload: { answer: answerValue },
      negativeMarkingEnabled: false,
    });
    return {
      ...outcome,
      revealedOnly: false,
      formattedCorrectAnswers: formatCorrectAnswers(question, outcome.correctAnswers),
      explanation: question.explanation || '',
      references: question.references || [],
      referenceLink: question.referenceLink || '',
    };
  };

  const handleAnswerChange = (qId, value) => {
    if (feedbackById[qId]) return;
    setAnswers((prev) => ({ ...prev, [qId]: value }));

    if (qId === currentQuestion.id && isSingleClickQuestion(currentQuestion)) {
      if (isAnswerProvided(currentQuestion.type, value)) {
        const fb = buildEvaluatedFeedback(currentQuestion, value);
        setFeedbackById((prev) => ({ ...prev, [qId]: fb }));
      }
    }
  };

  const handleCheckAnswer = () => {
    if (currentFeedback || !hasDraftAnswer) return;
    const fb = buildEvaluatedFeedback(currentQuestion, currentAnswer);
    setFeedbackById((prev) => ({ ...prev, [currentQuestion.id]: fb }));
  };

  const handleShowAnswer = () => {
    if (currentFeedback) return;
    setFeedbackById((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        status: 'revealed',
        isCorrect: false,
        revealedOnly: true,
        correctAnswers: currentQuestion.correctAnswers || [],
        formattedCorrectAnswers: formatCorrectAnswers(
          currentQuestion,
          currentQuestion.correctAnswers || []
        ),
        explanation: currentQuestion.explanation || '',
        references: currentQuestion.references || [],
        referenceLink: currentQuestion.referenceLink || '',
      },
    }));
  };

  const handleReset = () => {
    setAnswers({});
    setFeedbackById({});
    setCurrentIndex(0);
    setVisitedIds(questions[0]?.id ? { [questions[0].id]: true } : {});
    setSummaryOpen(false);
    setPaletteOpen(false);
  };

  const goToIndex = (nextIdx) => {
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    setCurrentIndex(clamped);
    const nextQuestion = questions[clamped];
    if (nextQuestion?.id) {
      setVisitedIds((prev) => (prev[nextQuestion.id] ? prev : { ...prev, [nextQuestion.id]: true }));
    }
  };

  return (
    <div className="space-y-3">
      {/* Slim 1-Line Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">Free · No Enrollment</Badge>
          <Badge tone="primary">Instant Answers</Badge>
        </div>

        <div className="flex items-center gap-3">
          <p className="text-xs font-medium text-slate-600 tabular-nums">
            Score:{' '}
            <strong className="text-slate-900">
              {stats.correct}/{stats.attempted}
            </strong>
            {stats.attempted > 0 ? ` (${stats.accuracy}%)` : ''}
            <span className="mx-1.5 text-slate-300">|</span>
            {stats.completed}/{total} done
          </p>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open question palette"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-ring lg:hidden"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Palette
          </button>
        </div>
      </div>

      {/* 2-Column Exam-Style Layout */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left: Question Card + Action Controls */}
        <div className="min-w-0 flex-1 space-y-3.5">
          <Card padding="p-4 sm:p-5">
            <QuestionRenderer
              question={currentQuestion}
              questionNumber={currentIndex + 1}
              totalQuestions={total}
              response={{ answer: currentAnswer }}
              onChangeAnswer={handleAnswerChange}
              isInstantFeedback={false}
              instantFeedback={currentFeedback}
            />
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                disabled={currentIndex === 0}
                onClick={() => goToIndex(currentIndex - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              {!currentFeedback && !isSingleClick && (
                <Button
                  variant="primary"
                  disabled={!hasDraftAnswer}
                  onClick={handleCheckAnswer}
                >
                  <Sparkles className="h-4 w-4" />
                  Check Answer
                </Button>
              )}
              {!currentFeedback && (
                <Button variant="secondary" onClick={handleShowAnswer}>
                  <Eye className="h-4 w-4" />
                  Show Answer
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {currentIndex < total - 1 ? (
                <Button onClick={() => goToIndex(currentIndex + 1)}>
                  Next Question
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="success" onClick={() => setSummaryOpen(true)}>
                  <BarChart3 className="h-4 w-4" />
                  View Score Summary
                </Button>
              )}
            </div>
          </div>

          {isAllComplete && (
            <Card className="border-emerald-200 bg-emerald-50/60 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    All {total} questions completed — {stats.correct} of {stats.attempted} graded
                    correct
                    {stats.attempted > 0 ? ` (${stats.accuracy}% accuracy)` : ''}
                    {stats.revealed > 0
                      ? `, ${stats.revealed} viewed.`
                      : '.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={handleReset}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Try Again
                  </Button>
                  <Button variant="success" size="sm" onClick={() => setSummaryOpen(true)}>
                    <BarChart3 className="h-3.5 w-3.5" />
                    Summary
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Right: Sticky Question Palette Sidebar (Desktop) */}
        <aside className="hidden w-72 shrink-0 lg:block">
          <Card padding="p-4" className="sticky top-20 space-y-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Question Palette</h2>
            <QuestionPalette
              questions={questions}
              currentIndex={currentIndex}
              getQuestionState={getQuestionState}
              onSelectQuestion={goToIndex}
              stateConfig={FREE_PALETTE_STATE_CONFIG}
            />
            <div className="space-y-2 pt-1">
              <Button
                variant="success"
                className="w-full"
                onClick={() => setSummaryOpen(true)}
              >
                <BarChart3 className="h-4 w-4" />
                View Score Summary
              </Button>
              <Button variant="secondary" className="w-full" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" />
                Reset
              </Button>
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile Palette Drawer */}
      <MobileDrawer
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        title="Question Palette"
        side="right"
      >
        <div className="space-y-4">
          <QuestionPalette
            questions={questions}
            currentIndex={currentIndex}
            getQuestionState={getQuestionState}
            onSelectQuestion={(idx) => {
              goToIndex(idx);
              setPaletteOpen(false);
            }}
            stateConfig={FREE_PALETTE_STATE_CONFIG}
          />
          <div className="space-y-2 pt-1">
            <Button
              variant="success"
              className="w-full"
              onClick={() => {
                setPaletteOpen(false);
                setSummaryOpen(true);
              }}
            >
              <BarChart3 className="h-4 w-4" />
              View Score Summary
            </Button>
            <Button variant="secondary" className="w-full" onClick={handleReset}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          </div>
        </div>
      </MobileDrawer>

      {/* Score Summary Modal */}
      <Modal
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        title="Free Practice Score Summary"
        description={test?.title || 'Progress across this open practice test.'}
        footer={
          <>
            <Button variant="secondary" onClick={handleReset}>
              <RotateCcw className="h-4 w-4" />
              Try Again
            </Button>
            {!hasActiveSubscription && onUnlockClick ? (
              <Button
                onClick={() => {
                  setSummaryOpen(false);
                  onUnlockClick();
                }}
              >
                <CreditCard className="h-4 w-4" />
                Unlock Full Certificate Access
              </Button>
            ) : (
              <Button onClick={() => setSummaryOpen(false)}>Close</Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <p className="text-[11px] font-medium text-emerald-700">Correct</p>
              <p className="font-display text-xl font-bold tabular-nums text-emerald-900">
                {stats.correct}
              </p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
              <p className="text-[11px] font-medium text-red-700">Incorrect</p>
              <p className="font-display text-xl font-bold tabular-nums text-red-900">
                {stats.incorrect}
              </p>
            </div>
            <div className="rounded-xl border border-primary-200 bg-primary-50/70 p-3">
              <p className="text-[11px] font-medium text-primary-700">Viewed Answer</p>
              <p className="font-display text-xl font-bold tabular-nums text-primary-900">
                {stats.revealed}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-500">Unanswered</p>
              <p className="font-display text-xl font-bold tabular-nums text-slate-900">
                {stats.unanswered}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
              <p className="text-[11px] font-medium text-slate-500">Accuracy (Graded)</p>
              <p className="font-display text-xl font-bold tabular-nums text-slate-900">
                {stats.attempted > 0 ? `${stats.accuracy}%` : '—'}
                <span className="ml-2 text-xs font-medium text-slate-500">
                  ({stats.correct} / {stats.attempted})
                </span>
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-600">
              Overall Progress ({stats.completed} of {total} questions reviewed)
            </p>
            <ProgressBar value={stats.progressPct} showPercent />
          </div>
        </div>
      </Modal>
    </div>
  );
}

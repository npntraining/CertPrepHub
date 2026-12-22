import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Flag,
  Grid,
  Send,
  AlertTriangle,
} from 'lucide-react';
import {
  getAttemptQuestions,
  getServerTime,
  logExamIntegrityEvent,
  saveAttemptAnswers,
  submitTestAttempt,
} from '@/services/examService';
import { useExamStore } from '@/store/examStore';
import { notifyError, notifyInfo, notifySuccess } from '@/store/toastStore';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { MobileDrawer } from '@/components/common/MobileDrawer';
import { Skeleton } from '@/components/common/Skeleton';
import { ExamTimer } from '@/components/examination/ExamTimer';
import { SyncStatusBadge } from '@/components/examination/SyncStatusBadge';
import { QuestionPalette } from '@/components/examination/QuestionPalette';
import { QuestionRenderer } from '@/components/examination/QuestionRenderer';

export function ExamPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const {
    attempt,
    questions,
    currentIndex,
    responses,
    dirtyQuestionIds,
    instantFeedbackMap,
    syncStatus,
    serverTimeOffsetMs,
    multiTabWarning,
    initExamSession,
    setCurrentIndex,
    setAnswer,
    clearResponse,
    toggleMarkForReview,
    applyInstantFeedback,
    setSyncState,
    reconcileServerTime,
    setMultiTabWarning,
    getQuestionState,
    getSummaryCounts,
    resetExamStore,
  } = useExamStore();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingFeedback, setCheckingFeedback] = useState(false);
  const flushingRef = useRef(false);

  // Load authorized questions & saved progress from server
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    getAttemptQuestions({ attemptId })
      .then((data) => {
        if (!active) return;
        initExamSession(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err?.message || 'Unable to load examination session.';
        if (msg.toLowerCase().includes('submitted') || msg.toLowerCase().includes('expired')) {
          navigate(`/student/results/${attemptId}`, { replace: true });
          return;
        }
        setLoadError(msg);
        setLoading(false);
      });

    return () => {
      active = false;
      resetExamStore();
    };
  }, [attemptId, initExamSession, resetExamStore, navigate]);

  // Flush dirty answers to server
  const flushDirtyAnswers = useCallback(async () => {
    const state = useExamStore.getState();
    const dirtyIds = [...state.dirtyQuestionIds];
    if (!dirtyIds.length || flushingRef.current) return true;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
      return false;
    }

    flushingRef.current = true;
    setSyncState('saving');
    try {
      const payload = dirtyIds.map((qId) => ({
        questionId: qId,
        answer: state.responses[qId]?.answer ?? null,
        markedForReview: Boolean(state.responses[qId]?.markedForReview),
      }));
      const res = await saveAttemptAnswers({ attemptId, responses: payload });
      if (res?.serverTime) reconcileServerTime(res.serverTime);
      setSyncState('synced', dirtyIds);
      return true;
    } catch (err) {
      setSyncState('error');
      if (err?.message?.toLowerCase().includes('expired')) {
        navigate(`/student/results/${attemptId}`, { replace: true });
      }
      return false;
    } finally {
      flushingRef.current = false;
    }
  }, [attemptId, navigate, reconcileServerTime, setSyncState]);

  // Debounced autosave when dirtyQuestionIds change
  useEffect(() => {
    if (dirtyQuestionIds.size === 0) return undefined;
    const timer = setTimeout(() => {
      flushDirtyAnswers();
    }, 1500);
    return () => clearTimeout(timer);
  }, [dirtyQuestionIds, flushDirtyAnswers]);

  // Online / offline listeners
  useEffect(() => {
    const handleOffline = () => setSyncState('offline');
    const handleOnline = () => {
      notifyInfo('Connection restored', 'Synchronizing pending responses...');
      flushDirtyAnswers();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [flushDirtyAnswers, setSyncState]);

  // Periodic server time reconciliation (every 45s)
  useEffect(() => {
    if (!attempt?.isTimed) return undefined;
    const interval = setInterval(() => {
      getServerTime()
        .then((res) => reconcileServerTime(res?.serverTime))
        .catch(() => {});
    }, 45000);
    return () => clearInterval(interval);
  }, [attempt?.isTimed, reconcileServerTime]);

  // Advisory visibility & multi-tab detection
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && attempt?.status === 'in_progress') {
        logExamIntegrityEvent({
          attemptId,
          eventType: 'visibility_hidden',
          detail: 'Tab switched or minimized',
        }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    let channel;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(`certprephub_attempt_${attemptId}`);
      channel.postMessage({ type: 'TAB_OPEN' });
      channel.onmessage = (event) => {
        if (event.data?.type === 'TAB_OPEN') {
          setMultiTabWarning(true);
        }
      };
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      channel?.close();
    };
  }, [attemptId, attempt?.status, setMultiTabWarning]);

  const handleFinalSubmit = useCallback(
    async (isAutoExpire = false) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        await flushDirtyAnswers();
        await submitTestAttempt({ attemptId });
        notifySuccess(
          isAutoExpire ? 'Time Expired — Submitted' : 'Examination Submitted',
          'Your answers have been graded on the server.'
        );
        navigate(`/student/results/${attemptId}`, { replace: true });
      } catch (err) {
        notifyError('Submission error', err?.message || 'Could not submit test.');
        setSubmitting(false);
      }
    },
    [attemptId, flushDirtyAnswers, navigate, submitting]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (!e.altKey) return;
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setCurrentIndex(currentIndex + 1);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCurrentIndex(currentIndex - 1);
      } else if (e.key.toLowerCase() === 'm' && questions[currentIndex]) {
        e.preventDefault();
        toggleMarkForReview(questions[currentIndex].id);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSubmitModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIndex, questions, setCurrentIndex, toggleMarkForReview]);

  const handleCheckInstantFeedback = async (questionId) => {
    try {
      setCheckingFeedback(true);
      const currentResp = responses[questionId];
      const res = await saveAttemptAnswers({
        attemptId,
        responses: [
          {
            questionId,
            answer: currentResp?.answer ?? null,
            markedForReview: Boolean(currentResp?.markedForReview),
          },
        ],
        finalizeQuestionId: questionId,
      });
      if (res?.instantFeedback) {
        applyInstantFeedback(questionId, res.instantFeedback);
      }
      setSyncState('synced', [questionId]);
    } catch (err) {
      notifyError('Could not verify answer', err?.message || 'Try again.');
    } finally {
      setCheckingFeedback(false);
    }
  };

  if (loading) {
    return (
      <div className="container-page space-y-4 py-10">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (loadError || !attempt || !questions.length) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="h-10 w-10 text-danger" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          Unable to Open Examination
        </h1>
        <p className="mt-1 max-w-md text-sm text-slate-600">
          {loadError || 'No questions were loaded for this attempt.'}
        </p>
        <Button className="mt-5" onClick={() => navigate('/student/dashboard')}>
          Return to Dashboard
        </Button>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const currentResponse = responses[currentQuestion.id] || {};
  const counts = getSummaryCounts();
  const progressPct = Math.round(((counts.answered + counts.answered_marked) / counts.total) * 100);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Sticky Exam Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="container-page flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {attempt.testTitle}
            </h1>
            <p className="text-xs text-slate-500">
              {counts.answered + counts.answered_marked} of {counts.total} answered ({progressPct}%)
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <SyncStatusBadge
              syncStatus={syncStatus}
              dirtyCount={dirtyQuestionIds.size}
              onRetry={flushDirtyAnswers}
            />
            <ExamTimer
              isTimed={attempt.isTimed}
              expiresAt={attempt.expiresAt}
              durationMinutes={attempt.durationMinutes}
              serverTimeOffsetMs={serverTimeOffsetMs}
              onTimeWarning={(level) => {
                if (level === '5min') {
                  notifyInfo('5 Minutes Remaining', 'Please review your flagged or unanswered questions.');
                } else if (level === '1min') {
                  notifyError('1 Minute Remaining', 'Examination will auto-submit when time expires.');
                }
              }}
              onExpire={() => handleFinalSubmit(true)}
            />
            <Button
              size="sm"
              variant="secondary"
              className="lg:hidden"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open question palette"
            >
              <Grid className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="success"
              onClick={() => setSubmitModalOpen(true)}
              className="hidden sm:inline-flex"
            >
              <Send className="h-4 w-4" />
              Submit Test
            </Button>
          </div>
        </div>

        {multiTabWarning && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
            This attempt appears open in another browser tab. Use a single tab to prevent conflicting edits.
          </div>
        )}

        {/* Thin Exam Progress Track */}
        <div className="h-1 w-full bg-slate-100" aria-hidden="true">
          <div
            className="h-full bg-primary-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Content + Desktop Palette */}
      <main className="container-page flex flex-1 gap-5 py-4 pb-20 lg:pb-6">
        <div className="min-w-0 flex-1 space-y-3.5">
          <Card padding="p-4 sm:p-5">
            <QuestionRenderer
              question={currentQuestion}
              questionNumber={currentIndex + 1}
              totalQuestions={questions.length}
              response={currentResponse}
              onChangeAnswer={setAnswer}
              isInstantFeedback={attempt.isInstantFeedback}
              instantFeedback={instantFeedbackMap[currentQuestion.id] || null}
              onCheckInstantFeedback={handleCheckInstantFeedback}
              checkingFeedback={checkingFeedback}
            />
          </Card>

          {/* Desktop Action Controls */}
          <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex(currentIndex - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={Boolean(currentResponse.locked)}
                onClick={() => clearResponse(currentQuestion.id)}
              >
                <Eraser className="h-4 w-4" />
                Clear Response
              </Button>
              <Button
                variant={currentResponse.markedForReview ? 'primary' : 'secondary'}
                onClick={() => toggleMarkForReview(currentQuestion.id)}
              >
                <Flag className="h-4 w-4" />
                {currentResponse.markedForReview ? 'Marked' : 'Mark for Review'}
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {currentIndex < questions.length - 1 ? (
                <Button
                  onClick={async () => {
                    await flushDirtyAnswers();
                    setCurrentIndex(currentIndex + 1);
                  }}
                >
                  Save & Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="success" onClick={() => setSubmitModalOpen(true)}>
                  <Send className="h-4 w-4" />
                  Review & Submit
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Question Palette */}
        <aside className="hidden w-72 shrink-0 lg:block">
          <Card padding="p-4" className="sticky top-20 space-y-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Question Palette
            </h2>
            <QuestionPalette
              questions={questions}
              currentIndex={currentIndex}
              getQuestionState={getQuestionState}
              onSelectQuestion={setCurrentIndex}
            />
            <Button
              variant="success"
              className="w-full"
              onClick={() => setSubmitModalOpen(true)}
            >
              <Send className="h-4 w-4" />
              Submit Test
            </Button>
          </Card>
        </aside>
      </main>

      {/* Mobile Sticky Bottom Controls */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white p-3 shadow-lg lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex(currentIndex - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>
          <Button
            size="sm"
            variant={currentResponse.markedForReview ? 'primary' : 'secondary'}
            onClick={() => toggleMarkForReview(currentQuestion.id)}
          >
            <Flag className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={Boolean(currentResponse.locked)}
            onClick={() => clearResponse(currentQuestion.id)}
          >
            <Eraser className="h-4 w-4" />
          </Button>
          {currentIndex < questions.length - 1 ? (
            <Button
              size="sm"
              onClick={async () => {
                await flushDirtyAnswers();
                setCurrentIndex(currentIndex + 1);
              }}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button size="sm" variant="success" onClick={() => setSubmitModalOpen(true)}>
              Submit
            </Button>
          )}
        </div>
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
              setCurrentIndex(idx);
              setPaletteOpen(false);
            }}
          />
          <Button
            variant="success"
            className="w-full"
            onClick={() => {
              setPaletteOpen(false);
              setSubmitModalOpen(true);
            }}
          >
            <Send className="h-4 w-4" />
            Submit Test
          </Button>
        </div>
      </MobileDrawer>

      {/* Submission Confirmation Dialog */}
      <ConfirmDialog
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        onConfirm={() => handleFinalSubmit(false)}
        title="Submit Examination?"
        confirmLabel="Submit Final Answers"
        variant="success"
        loading={submitting}
      >
        <div className="space-y-3">
          <p>Once submitted, you cannot modify responses for this attempt.</p>
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
            <span>Answered: <strong>{counts.answered + counts.answered_marked}</strong></span>
            <span>Unanswered: <strong>{counts.not_answered + counts.not_visited}</strong></span>
            <span>Marked: <strong>{counts.marked + counts.answered_marked}</strong></span>
            <span>Total Questions: <strong>{counts.total}</strong></span>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}

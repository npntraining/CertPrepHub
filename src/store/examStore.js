import { create } from 'zustand';

function hasValue(answer) {
  if (answer === null || answer === undefined) return false;
  if (Array.isArray(answer)) return answer.length > 0;
  if (typeof answer === 'object') return Object.values(answer).some((v) => Boolean(v));
  return String(answer).trim().length > 0;
}

export const useExamStore = create((set, get) => ({
  attempt: null,
  questions: [],
  currentIndex: 0,
  responses: {}, // { [questionId]: { answer, markedForReview, locked } }
  visitedIds: new Set(),
  dirtyQuestionIds: new Set(),
  instantFeedbackMap: {}, // { [questionId]: { isCorrect, correctAnswers, explanation, locked } }
  syncStatus: 'synced', // 'synced' | 'saving' | 'dirty' | 'offline' | 'error'
  lastSyncedAt: null,
  serverTimeOffsetMs: 0,
  multiTabWarning: false,

  initExamSession: ({ attempt, questions, responses = {}, serverTime }) => {
    const serverMs = serverTime ? new Date(serverTime).getTime() : Date.now();
    const offset = serverMs - Date.now();

    const visited = new Set();
    if (questions.length > 0) visited.add(questions[0].id);
    for (const qId of Object.keys(responses)) {
      visited.add(qId);
    }

    set({
      attempt,
      questions,
      currentIndex: 0,
      responses,
      visitedIds: visited,
      dirtyQuestionIds: new Set(),
      instantFeedbackMap: {},
      syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
      lastSyncedAt: new Date().toISOString(),
      serverTimeOffsetMs: offset,
      multiTabWarning: false,
    });
  },

  setCurrentIndex: (idx) => {
    const { questions, visitedIds } = get();
    if (idx < 0 || idx >= questions.length) return;
    const nextVisited = new Set(visitedIds);
    nextVisited.add(questions[idx].id);
    set({ currentIndex: idx, visitedIds: nextVisited });
  },

  setAnswer: (questionId, answer) => {
    const { responses, dirtyQuestionIds, visitedIds } = get();
    if (responses[questionId]?.locked) return;
    const nextDirty = new Set(dirtyQuestionIds);
    nextDirty.add(questionId);
    const nextVisited = new Set(visitedIds);
    nextVisited.add(questionId);

    set({
      responses: {
        ...responses,
        [questionId]: {
          ...(responses[questionId] || {}),
          questionId,
          answer,
        },
      },
      dirtyQuestionIds: nextDirty,
      visitedIds: nextVisited,
      syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'dirty',
    });
  },

  clearResponse: (questionId) => {
    const { responses, dirtyQuestionIds } = get();
    if (responses[questionId]?.locked) return;
    const nextDirty = new Set(dirtyQuestionIds);
    nextDirty.add(questionId);

    set({
      responses: {
        ...responses,
        [questionId]: {
          ...(responses[questionId] || {}),
          questionId,
          answer: null,
        },
      },
      dirtyQuestionIds: nextDirty,
      syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'dirty',
    });
  },

  toggleMarkForReview: (questionId) => {
    const { responses, dirtyQuestionIds, visitedIds } = get();
    const current = responses[questionId] || {};
    const nextDirty = new Set(dirtyQuestionIds);
    nextDirty.add(questionId);
    const nextVisited = new Set(visitedIds);
    nextVisited.add(questionId);

    set({
      responses: {
        ...responses,
        [questionId]: {
          ...current,
          questionId,
          markedForReview: !current.markedForReview,
        },
      },
      dirtyQuestionIds: nextDirty,
      visitedIds: nextVisited,
      syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'dirty',
    });
  },

  applyInstantFeedback: (questionId, feedback) => {
    const { responses, instantFeedbackMap } = get();
    set({
      responses: {
        ...responses,
        [questionId]: {
          ...(responses[questionId] || {}),
          locked: Boolean(feedback.locked),
        },
      },
      instantFeedbackMap: {
        ...instantFeedbackMap,
        [questionId]: feedback,
      },
    });
  },

  setSyncState: (status, syncedIds = []) => {
    const { dirtyQuestionIds } = get();
    const nextDirty = new Set(dirtyQuestionIds);
    for (const id of syncedIds) nextDirty.delete(id);
    set({
      syncStatus: status,
      dirtyQuestionIds: nextDirty,
      lastSyncedAt: status === 'synced' ? new Date().toISOString() : get().lastSyncedAt,
    });
  },

  reconcileServerTime: (serverTime) => {
    if (!serverTime) return;
    set({ serverTimeOffsetMs: new Date(serverTime).getTime() - Date.now() });
  },

  setMultiTabWarning: (val) => set({ multiTabWarning: Boolean(val) }),

  getQuestionState: (questionId) => {
    const { responses, visitedIds } = get();
    const resp = responses[questionId];
    const answered = hasValue(resp?.answer);
    const marked = Boolean(resp?.markedForReview);
    const visited = visitedIds.has(questionId);

    if (answered && marked) return 'answered_marked';
    if (marked) return 'marked';
    if (answered) return 'answered';
    if (visited) return 'not_answered';
    return 'not_visited';
  },

  getSummaryCounts: () => {
    const { questions, getQuestionState } = get();
    const counts = {
      total: questions.length,
      answered: 0,
      not_answered: 0,
      marked: 0,
      answered_marked: 0,
      not_visited: 0,
    };
    for (const q of questions) {
      const state = getQuestionState(q.id);
      counts[state] += 1;
    }
    return counts;
  },

  resetExamStore: () =>
    set({
      attempt: null,
      questions: [],
      currentIndex: 0,
      responses: {},
      visitedIds: new Set(),
      dirtyQuestionIds: new Set(),
      instantFeedbackMap: {},
      syncStatus: 'synced',
      lastSyncedAt: null,
      multiTabWarning: false,
    }),
}));

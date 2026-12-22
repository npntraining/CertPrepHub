export function roundToTwo(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function normalizeTextAnswer(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isAnswerProvided(questionType, rawResponse) {
  if (rawResponse === null || rawResponse === undefined) return false;
  if (questionType === 'fill_in_blank' || questionType === 'fill-in-blank') {
    if (Array.isArray(rawResponse)) {
      return rawResponse.some((v) => normalizeTextAnswer(v).length > 0);
    }
    if (typeof rawResponse === 'object') {
      return Object.values(rawResponse).some((v) => normalizeTextAnswer(v).length > 0);
    }
    return normalizeTextAnswer(rawResponse).length > 0;
  }
  if (questionType === 'matching' || questionType === 'drag-fill-blank') {
    if (Array.isArray(rawResponse)) return rawResponse.some((v) => Boolean(v));
    if (typeof rawResponse === 'object') {
      return Object.values(rawResponse).some((v) => Boolean(v));
    }
    return false;
  }
  if (questionType === 'coding') {
    return String(rawResponse).replace(/\r\n?/g, '\n').trim().length > 0;
  }
  if (Array.isArray(rawResponse)) return rawResponse.length > 0;
  return String(rawResponse).trim().length > 0;
}

function deriveTemplateBlanks(record) {
  if (Array.isArray(record.blanks) && record.blanks.length > 0) {
    return record.blanks;
  }
  const source = record.codeTemplate || record.code || record.question || '';
  const count = (String(source).replace(/______/g, '___').match(/___/g) || []).length;
  if (count > 0) {
    return Array.from({ length: count }, (_, idx) => ({ id: `b${idx + 1}` }));
  }
  return [];
}

function resolveOptionIdOrText(val, answerKey) {
  const normalized = normalizeTextAnswer(val);
  if (!normalized) return '';
  const bank = answerKey.options?.length ? answerKey.options : answerKey.wordBank || [];
  for (const item of bank) {
    if (typeof item === 'string') {
      if (normalizeTextAnswer(item) === normalized) return normalized;
    } else if (item && (normalizeTextAnswer(item.id) === normalized || normalizeTextAnswer(item.text) === normalized)) {
      return normalizeTextAnswer(item.id);
    }
  }
  return normalized;
}

export function evaluateQuestionResponse({
  answerKey,
  responsePayload,
  negativeMarkingEnabled = false,
}) {
  const qType = answerKey.type;
  const maxMarks = Number(answerKey.marks || 1);
  const penaltyUnit = negativeMarkingEnabled ? Number(answerKey.negativeMarks || 0) : 0;
  const rawAnswer = responsePayload?.answer ?? null;
  const answered = isAnswerProvided(qType, rawAnswer);

  if (!answered) {
    return {
      questionId: answerKey.questionId,
      status: 'unanswered',
      isCorrect: false,
      marksEarned: 0,
      negativeDeducted: 0,
      maxMarks,
      studentAnswer: null,
      correctAnswers: answerKey.correctAnswers,
    };
  }

  let isCorrect = false;
  let marksEarned = 0;
  let negativeDeducted = 0;

  const isMultiChoice =
    qType === 'multiple_choice' ||
    (qType === 'google-doc-mcq' &&
      (Boolean(answerKey.multiSelect) || (answerKey.correctAnswers || []).length > 1));

  if (qType === 'coding') {
    const studentCode = String(rawAnswer ?? '').replace(/\r\n?/g, '\n').trim();
    const accepted = (answerKey.correctAnswers || []).map((a) =>
      String(a ?? '').replace(/\r\n?/g, '\n').trim()
    );
    isCorrect = accepted.includes(studentCode);
    if (isCorrect) {
      marksEarned = maxMarks;
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  } else if (qType === 'fill_in_blank' || qType === 'fill-in-blank') {
    const effectiveBlanks = deriveTemplateBlanks(answerKey);
    const usesPairs = (answerKey.correctAnswers || []).some((a) => String(a).includes(':'));
    const hasBlanks = Boolean(effectiveBlanks.length) || usesPairs || (rawAnswer && typeof rawAnswer === 'object');

    if (hasBlanks && (effectiveBlanks.length || usesPairs)) {
      const expectedMap = new Map();
      if (usesPairs) {
        for (const entry of answerKey.correctAnswers || []) {
          const idx = String(entry).indexOf(':');
          const bId = idx > 0 ? String(entry).slice(0, idx) : 'b1';
          const val = idx > 0 ? String(entry).slice(idx + 1) : String(entry);
          if (!expectedMap.has(bId)) expectedMap.set(bId, new Set());
          expectedMap.get(bId).add(normalizeTextAnswer(val));
        }
      } else {
        effectiveBlanks.forEach((b, idx) => {
          expectedMap.set(b.id, new Set([normalizeTextAnswer(answerKey.correctAnswers?.[idx] || '')]));
        });
      }

      const studentMap = {};
      if (Array.isArray(rawAnswer)) {
        rawAnswer.forEach((v, i) => {
          const bId = effectiveBlanks[i]?.id || `b${i + 1}`;
          studentMap[bId] = v;
        });
      } else if (rawAnswer && typeof rawAnswer === 'object') {
        Object.assign(studentMap, rawAnswer);
      } else {
        const firstBlank = [...expectedMap.keys()][0] || 'b1';
        studentMap[firstBlank] = rawAnswer;
      }

      let matched = 0;
      for (const [bId, acceptedSet] of expectedMap.entries()) {
        if (acceptedSet.has(normalizeTextAnswer(studentMap[bId] || ''))) {
          matched += 1;
        }
      }

      isCorrect = expectedMap.size > 0 && matched === expectedMap.size;
      if (isCorrect) {
        marksEarned = maxMarks;
      } else if (answerKey.partialMarking && matched > 0 && expectedMap.size > 0) {
        marksEarned = roundToTwo((matched / expectedMap.size) * maxMarks);
      } else {
        marksEarned = -penaltyUnit;
        negativeDeducted = penaltyUnit;
      }
    } else {
      const studentStr = Array.isArray(rawAnswer)
        ? String(rawAnswer[0] || '')
        : typeof rawAnswer === 'object'
        ? String(Object.values(rawAnswer)[0] || '')
        : String(rawAnswer || '');
      const normalizedStudent = normalizeTextAnswer(studentStr);
      const accepted = new Set((answerKey.correctAnswers || []).map(normalizeTextAnswer));
      isCorrect = accepted.has(normalizedStudent);
      if (isCorrect) {
        marksEarned = maxMarks;
      } else {
        marksEarned = -penaltyUnit;
        negativeDeducted = penaltyUnit;
      }
    }
  } else if (qType === 'drag-fill-blank') {
    const effectiveBlanks = deriveTemplateBlanks(answerKey);
    const usesPairs = (answerKey.correctAnswers || []).some((a) => String(a).includes(':'));
    const expectedEntries = (answerKey.correctAnswers || []).map((entry, idx) => {
      if (usesPairs) {
        const colonIdx = String(entry).indexOf(':');
        return [
          colonIdx > 0 ? String(entry).slice(0, colonIdx) : `b${idx + 1}`,
          colonIdx > 0 ? String(entry).slice(colonIdx + 1) : String(entry),
        ];
      }
      return [effectiveBlanks[idx]?.id || `b${idx + 1}`, String(entry)];
    });

    const studentMap = {};
    if (Array.isArray(rawAnswer)) {
      rawAnswer.forEach((entry, idx) => {
        const str = String(entry || '');
        if (str.includes(':')) {
          const colonIdx = str.indexOf(':');
          studentMap[str.slice(0, colonIdx)] = str.slice(colonIdx + 1);
        } else {
          const bId = effectiveBlanks[idx]?.id || expectedEntries[idx]?.[0] || `b${idx + 1}`;
          studentMap[bId] = str;
        }
      });
    } else if (rawAnswer && typeof rawAnswer === 'object') {
      Object.assign(studentMap, rawAnswer);
    }

    let matched = 0;
    for (const [bId, expectedOpt] of expectedEntries) {
      if (
        resolveOptionIdOrText(studentMap[bId], answerKey) ===
        resolveOptionIdOrText(expectedOpt, answerKey)
      ) {
        matched += 1;
      }
    }

    isCorrect = expectedEntries.length > 0 && matched === expectedEntries.length;
    if (isCorrect) {
      marksEarned = maxMarks;
    } else if (answerKey.partialMarking && matched > 0 && expectedEntries.length > 0) {
      marksEarned = roundToTwo((matched / expectedEntries.length) * maxMarks);
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  } else if (qType === 'matching') {
    const expectedPairs = new Set(answerKey.correctAnswers || []);
    let studentPairs = [];
    if (Array.isArray(rawAnswer)) {
      studentPairs = rawAnswer;
    } else if (rawAnswer && typeof rawAnswer === 'object') {
      studentPairs = Object.entries(rawAnswer)
        .filter(([, r]) => Boolean(r))
        .map(([l, r]) => `${l}:${r}`);
    }
    const studentSet = new Set(studentPairs);
    const exactMatch =
      studentSet.size === expectedPairs.size &&
      [...expectedPairs].every((p) => studentSet.has(p));

    if (exactMatch) {
      isCorrect = true;
      marksEarned = maxMarks;
    } else if (answerKey.partialMarking && expectedPairs.size > 0) {
      let matched = 0;
      for (const p of studentSet) {
        if (expectedPairs.has(p)) matched += 1;
      }
      if (matched > 0) {
        marksEarned = roundToTwo((matched / expectedPairs.size) * maxMarks);
      } else {
        marksEarned = -penaltyUnit;
        negativeDeducted = penaltyUnit;
      }
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  } else if (isMultiChoice) {
    const expected = new Set(answerKey.correctAnswers || []);
    const selectedArr = Array.isArray(rawAnswer) ? rawAnswer : [String(rawAnswer)];
    const selected = new Set(selectedArr.filter(Boolean));

    const exactMatch =
      selected.size === expected.size &&
      [...expected].every((id) => selected.has(id));

    if (exactMatch) {
      isCorrect = true;
      marksEarned = maxMarks;
    } else if (answerKey.partialMarking && expected.size > 0) {
      let wrongCount = 0;
      let rightCount = 0;
      for (const id of selected) {
        if (expected.has(id)) rightCount += 1;
        else wrongCount += 1;
      }
      if (wrongCount === 0 && rightCount > 0) {
        marksEarned = roundToTwo((rightCount / expected.size) * maxMarks);
      } else {
        marksEarned = -penaltyUnit;
        negativeDeducted = penaltyUnit;
      }
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  } else {
    // single_choice, true_false, code_mcq, scenario, image_based, passage_based, single google-doc-mcq
    const chosen = Array.isArray(rawAnswer) ? String(rawAnswer[0] || '') : String(rawAnswer || '');
    isCorrect = chosen === String(answerKey.correctAnswers?.[0] || '');
    if (isCorrect) {
      marksEarned = maxMarks;
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  }

  return {
    questionId: answerKey.questionId,
    status: isCorrect ? 'correct' : 'incorrect',
    isCorrect,
    marksEarned: roundToTwo(marksEarned),
    negativeDeducted: roundToTwo(negativeDeducted),
    maxMarks,
    studentAnswer: rawAnswer,
    correctAnswers: answerKey.correctAnswers,
  };
}

function accumulateBucket(map, key, outcome) {
  const safeKey = key || 'General';
  if (!map.has(safeKey)) {
    map.set(safeKey, {
      name: safeKey,
      total: 0,
      answered: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      obtainedMarks: 0,
      maxMarks: 0,
    });
  }
  const b = map.get(safeKey);
  b.total += 1;
  b.maxMarks = roundToTwo(b.maxMarks + outcome.maxMarks);
  b.obtainedMarks = roundToTwo(b.obtainedMarks + outcome.marksEarned);
  if (outcome.status === 'unanswered') {
    b.unanswered += 1;
  } else {
    b.answered += 1;
    if (outcome.isCorrect) b.correct += 1;
    else b.incorrect += 1;
  }
}

function finalizeBuckets(map) {
  return [...map.values()].map((b) => ({
    ...b,
    accuracyPercentage: b.answered > 0 ? roundToTwo((b.correct / b.answered) * 100) : 0,
    scorePercentage: b.maxMarks > 0 ? roundToTwo((b.obtainedMarks / b.maxMarks) * 100) : 0,
  }));
}

/**
 * Authoritative server-side grading calculation.
 * Pass/fail uses exact unrounded percentage >= passingPercentage.
 */
export function scoreAttempt({
  answerKeys = [],
  responsesByQuestionId = {},
  passingPercentage = 70,
  negativeMarkingEnabled = false,
  moduleNamesById = {},
}) {
  let obtainedMarks = 0;
  let maxMarks = 0;
  let negativeMarksDeducted = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const moduleBuckets = new Map();
  const topicBuckets = new Map();
  const difficultyBuckets = new Map();
  const questionOutcomes = [];

  for (const key of answerKeys) {
    const responsePayload = responsesByQuestionId[key.questionId];
    const outcome = evaluateQuestionResponse({
      answerKey: key,
      responsePayload,
      negativeMarkingEnabled,
    });

    maxMarks += outcome.maxMarks;
    obtainedMarks += outcome.marksEarned;
    negativeMarksDeducted += outcome.negativeDeducted;

    if (outcome.status === 'unanswered') unansweredCount += 1;
    else if (outcome.isCorrect) correctCount += 1;
    else incorrectCount += 1;

    const moduleLabel = key.moduleId ? moduleNamesById[key.moduleId] || key.moduleId : 'General';
    accumulateBucket(moduleBuckets, moduleLabel, outcome);
    accumulateBucket(topicBuckets, key.topic, outcome);
    accumulateBucket(difficultyBuckets, key.difficulty, outcome);

    questionOutcomes.push({
      ...outcome,
      topic: key.topic,
      moduleId: key.moduleId || null,
      difficulty: key.difficulty,
      explanation: key.explanation,
      references: key.references || [],
    });
  }

  const totalQuestions = answerKeys.length;
  const answeredCount = correctCount + incorrectCount;
  const rawPercentage = maxMarks > 0 ? (obtainedMarks / maxMarks) * 100 : 0;
  const passed = rawPercentage >= passingPercentage;
  const percentage = roundToTwo(rawPercentage);
  const accuracyPercentage = answeredCount > 0 ? roundToTwo((correctCount / answeredCount) * 100) : 0;

  const topicBreakdown = finalizeBuckets(topicBuckets);
  const moduleBreakdown = finalizeBuckets(moduleBuckets);
  const difficultyBreakdown = finalizeBuckets(difficultyBuckets);

  const strongTopics = topicBreakdown
    .filter((t) => t.scorePercentage >= 75)
    .map((t) => t.name);
  const weakTopics = topicBreakdown
    .filter((t) => t.scorePercentage < passingPercentage)
    .map((t) => t.name);

  return {
    obtainedMarks: roundToTwo(obtainedMarks),
    maxMarks: roundToTwo(maxMarks),
    negativeMarksDeducted: roundToTwo(negativeMarksDeducted),
    rawPercentage,
    percentage,
    passingPercentage,
    passed,
    totalQuestions,
    answeredCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    accuracyPercentage,
    moduleBreakdown,
    topicBreakdown,
    difficultyBreakdown,
    strongTopics,
    weakTopics,
    questionOutcomes,
  };
}

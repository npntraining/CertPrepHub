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

function resolveOptionIdOrText(val, question) {
  const normalized = normalizeTextAnswer(val);
  if (!normalized) return '';
  const bank = question.options?.length ? question.options : question.wordBank || [];
  for (const item of bank) {
    if (typeof item === 'string') {
      if (normalizeTextAnswer(item) === normalized) return normalized;
    } else if (item && (normalizeTextAnswer(item.id) === normalized || normalizeTextAnswer(item.text) === normalized)) {
      return normalizeTextAnswer(item.id);
    }
  }
  return normalized;
}

export function evaluateSparkQuestion({
  question,
  responsePayload,
  negativeMarkingEnabled = false,
}) {
  const qType = question.type;
  const maxMarks = Number(question.marks || 1);
  const penaltyUnit = negativeMarkingEnabled ? Number(question.negativeMarks || 0) : 0;
  const rawAnswer = responsePayload?.answer ?? null;
  const answered = isAnswerProvided(qType, rawAnswer);

  if (!answered) {
    return {
      questionId: question.id,
      status: 'unanswered',
      isCorrect: false,
      marksEarned: 0,
      negativeDeducted: 0,
      maxMarks,
      studentAnswer: null,
      correctAnswers: question.correctAnswers || [],
    };
  }

  let isCorrect = false;
  let marksEarned = 0;
  let negativeDeducted = 0;

  const isMultiChoice =
    qType === 'multiple_choice' ||
    (qType === 'google-doc-mcq' &&
      (Boolean(question.multiSelect) || (question.correctAnswers || []).length > 1));

  if (qType === 'coding') {
    const studentCode = String(rawAnswer ?? '').replace(/\r\n?/g, '\n').trim();
    const accepted = (question.correctAnswers || []).map((a) =>
      String(a ?? '').replace(/\r\n?/g, '\n').trim()
    );
    isCorrect = accepted.includes(studentCode);
    marksEarned = isCorrect ? maxMarks : -penaltyUnit;
    if (!isCorrect) negativeDeducted = penaltyUnit;
  } else if (qType === 'fill_in_blank' || qType === 'fill-in-blank') {
    const effectiveBlanks = deriveTemplateBlanks(question);
    const usesPairs = (question.correctAnswers || []).some((a) => String(a).includes(':'));
    const hasBlanks = Boolean(effectiveBlanks.length) || usesPairs || (rawAnswer && typeof rawAnswer === 'object');

    if (hasBlanks && (effectiveBlanks.length || usesPairs)) {
      const expectedMap = new Map();
      if (usesPairs) {
        for (const entry of question.correctAnswers || []) {
          const idx = String(entry).indexOf(':');
          const bId = idx > 0 ? String(entry).slice(0, idx) : 'b1';
          const val = idx > 0 ? String(entry).slice(idx + 1) : String(entry);
          if (!expectedMap.has(bId)) expectedMap.set(bId, new Set());
          expectedMap.get(bId).add(normalizeTextAnswer(val));
        }
      } else {
        effectiveBlanks.forEach((b, idx) => {
          expectedMap.set(b.id, new Set([normalizeTextAnswer(question.correctAnswers?.[idx] || '')]));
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
      } else if (question.partialMarking && matched > 0 && expectedMap.size > 0) {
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
      const accepted = new Set((question.correctAnswers || []).map(normalizeTextAnswer));
      isCorrect = accepted.has(normalizedStudent);
      marksEarned = isCorrect ? maxMarks : -penaltyUnit;
      if (!isCorrect) negativeDeducted = penaltyUnit;
    }
  } else if (qType === 'drag-fill-blank') {
    const effectiveBlanks = deriveTemplateBlanks(question);
    const usesPairs = (question.correctAnswers || []).some((a) => String(a).includes(':'));
    const expectedEntries = (question.correctAnswers || []).map((entry, idx) => {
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
        resolveOptionIdOrText(studentMap[bId], question) ===
        resolveOptionIdOrText(expectedOpt, question)
      ) {
        matched += 1;
      }
    }

    isCorrect = expectedEntries.length > 0 && matched === expectedEntries.length;
    if (isCorrect) {
      marksEarned = maxMarks;
    } else if (question.partialMarking && matched > 0 && expectedEntries.length > 0) {
      marksEarned = roundToTwo((matched / expectedEntries.length) * maxMarks);
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  } else if (qType === 'matching') {
    const expectedPairs = new Set(question.correctAnswers || []);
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
    } else if (question.partialMarking && expectedPairs.size > 0) {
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
    const expected = new Set(question.correctAnswers || []);
    const selectedArr = Array.isArray(rawAnswer) ? rawAnswer : [String(rawAnswer)];
    const selected = new Set(selectedArr.filter(Boolean));
    const exactMatch =
      selected.size === expected.size &&
      [...expected].every((id) => selected.has(id));

    if (exactMatch) {
      isCorrect = true;
      marksEarned = maxMarks;
    } else if (question.partialMarking && expected.size > 0) {
      let correctChosen = 0;
      let wrongChosen = 0;
      for (const id of selected) {
        if (expected.has(id)) correctChosen += 1;
        else wrongChosen += 1;
      }
      if (wrongChosen === 0 && correctChosen > 0) {
        marksEarned = roundToTwo((correctChosen / expected.size) * maxMarks);
      } else {
        marksEarned = -penaltyUnit;
        negativeDeducted = penaltyUnit;
      }
    } else {
      marksEarned = -penaltyUnit;
      negativeDeducted = penaltyUnit;
    }
  } else {
    const chosen = Array.isArray(rawAnswer) ? String(rawAnswer[0] || '') : String(rawAnswer || '');
    const expectedId = String((question.correctAnswers || [])[0] || '');
    isCorrect = chosen === expectedId;
    marksEarned = isCorrect ? maxMarks : -penaltyUnit;
    if (!isCorrect) negativeDeducted = penaltyUnit;
  }

  return {
    questionId: question.id,
    status: isCorrect ? 'correct' : 'incorrect',
    isCorrect,
    marksEarned: roundToTwo(marksEarned),
    negativeDeducted: roundToTwo(negativeDeducted),
    maxMarks,
    studentAnswer: rawAnswer,
    correctAnswers: question.correctAnswers || [],
  };
}

function accumulateBucket(map, name, outcome) {
  const key = name || 'General';
  if (!map.has(key)) {
    map.set(key, {
      name: key,
      total: 0,
      answered: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      obtainedMarks: 0,
      maxMarks: 0,
    });
  }
  const b = map.get(key);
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

export function scoreSparkAttempt({
  questions = [],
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

  for (const q of questions) {
    const outcome = evaluateSparkQuestion({
      question: q,
      responsePayload: responsesByQuestionId[q.id],
      negativeMarkingEnabled,
    });

    maxMarks += outcome.maxMarks;
    obtainedMarks += outcome.marksEarned;
    negativeMarksDeducted += outcome.negativeDeducted;

    if (outcome.status === 'unanswered') unansweredCount += 1;
    else if (outcome.isCorrect) correctCount += 1;
    else incorrectCount += 1;

    const moduleLabel = q.moduleId ? moduleNamesById[q.moduleId] || q.moduleId : 'General';
    accumulateBucket(moduleBuckets, moduleLabel, outcome);
    accumulateBucket(topicBuckets, q.topic, outcome);
    accumulateBucket(difficultyBuckets, q.difficulty, outcome);

    questionOutcomes.push({
      ...outcome,
      topic: q.topic || 'General',
      moduleId: q.moduleId || null,
      difficulty: q.difficulty || 'intermediate',
      explanation: q.explanation || '',
      references: q.references || [],
    });
  }

  const totalQuestions = questions.length;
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

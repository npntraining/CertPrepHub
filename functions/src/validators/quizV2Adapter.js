const ID_RE = /^[a-zA-Z0-9_-]+$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GOOGLE_DOC_URL_RE = /https?:\/\/docs\.google\.com\/document\//i;

const DIFFICULTY_MAP = {
  easy: 'beginner',
  beginner: 'beginner',
  medium: 'intermediate',
  intermediate: 'intermediate',
  hard: 'advanced',
  advanced: 'advanced',
};

const CHOICE_TYPES = new Set([
  'single_choice',
  'multiple_choice',
  'true_false',
  'code_mcq',
  'scenario',
  'image_based',
  'passage_based',
  'google-doc-mcq',
]);

function slugify(value, fallback = 'quiz') {
  const cleaned = String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

function safeId(value, fallback = 'quiz-1') {
  const str = String(value || '').trim();
  if (ID_RE.test(str)) return str;
  const cleaned = slugify(str, fallback);
  return ID_RE.test(cleaned) ? cleaned : fallback;
}

function safeSlug(value, fallback = 'quiz-1') {
  const cleaned = slugify(value, fallback);
  return SLUG_RE.test(cleaned) ? cleaned : fallback;
}

function isValidHttpUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function rawFilenameStem(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return '';
  const clean = fileUrl.replaceAll('\\', '/').split('?')[0].split('#')[0];
  const parts = clean.split('/').filter(Boolean);
  const file = parts[parts.length - 1] || '';
  return file.replace(/\.json$/i, '');
}

function humanizeStem(rawName) {
  const spaced = String(rawName || '')
    .replace(/\.json$/i, '')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Assessment';
  return spaced.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function fileStemFromUrl(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return '';
  const clean = fileUrl.replaceAll('\\', '/').split('?')[0].split('#')[0];
  const match = clean.match(/\/(?:certifications|courses)\/(.+)\.json$/i);
  if (match) {
    const shortened = match[1]
      .replace(/\/all-domain-practis[ec]-tests\//i, '/practice/')
      .replace(/\/domain-wise-practis[ec]-tests\//i, '/domain/')
      .replace(/\/full-length-mock-(?:exams|tests)\//i, '/mock/')
      .replace(/\/practice-tests\//i, '/practice/')
      .replace(/\/mock-tests\//i, '/mock/');
    return slugify(shortened, 'imported-quiz');
  }
  return rawFilenameStem(fileUrl);
}

function inferCourseAndModuleFromFileUrl(fileUrl = '', modules = [], fallbackCourseId = '') {
  const normalizedUrl = String(fileUrl || '').replaceAll('\\', '/');
  let courseId = fallbackCourseId;
  if (!courseId) {
    const nested = normalizedUrl.match(
      /\/(?:certifications|courses)\/(?:.+\/)?([^/]+)\/(?:all-domain-practis[ec]-tests|domain-wise-practis[ec]-tests|full-length-mock-(?:exams|tests)|practice-tests|mock-tests)\//i
    );
    const m = nested || normalizedUrl.match(/\/(?:certifications|courses)\/([^/]+)\//i);
    if (m) courseId = m[1];
  }

  let folderRole = null;
  let inferredType = null;
  if (/\/(?:full-length-mock-(?:exams|tests)|mock-tests)\//i.test(normalizedUrl)) {
    folderRole = 'mock';
    inferredType = 'mock';
  } else if (/\/domain-wise-practis[ec]-tests\//i.test(normalizedUrl)) {
    folderRole = 'domain_wise';
    inferredType = 'practice';
  } else if (/\/(?:all-domain-practis[ec]-tests|practice-tests)\//i.test(normalizedUrl)) {
    folderRole = 'all_domain_practice';
    inferredType = 'practice';
  }

  let inferredModuleId = null;
  const modMatch = normalizedUrl.match(/\/module-(\d+)\//i);
  if (modMatch && Array.isArray(modules) && modules.length > 0) {
    const modIndex = Math.max(0, Number.parseInt(modMatch[1], 10) - 1);
    inferredModuleId = modules[modIndex]?.id || modules[0]?.id || null;
  }

  return { courseId, inferredType, folderRole, inferredModuleId };
}

function resolveModuleIds(raw, context = {}) {
  if (Array.isArray(raw?.moduleIds) && raw.moduleIds.length > 0) {
    return raw.moduleIds;
  }
  const modules = Array.isArray(context.modules) ? context.modules : [];
  if (raw?.moduleId !== undefined && raw?.moduleId !== null && raw?.moduleId !== '') {
    const modIdStr = String(raw.moduleId).trim();
    const matched = modules.find(
      (m) => m.id === modIdStr || m.slug === modIdStr || String(m.sortOrder) === modIdStr
    );
    if (matched) return [matched.id];
    if (ID_RE.test(modIdStr)) return [modIdStr];
  }
  const { inferredModuleId, inferredType } = inferCourseAndModuleFromFileUrl(
    context.fileUrl,
    modules
  );
  const resolvedType = raw?.type || context.type || inferredType || 'practice';
  if (resolvedType === 'mock' && modules.length > 0) {
    return modules.map((m) => m.id).filter(Boolean);
  }
  if (Array.isArray(context.moduleIds) && context.moduleIds.length > 0) {
    return context.moduleIds;
  }
  if (context.moduleId) {
    return [String(context.moduleId)];
  }
  if (inferredModuleId) return [inferredModuleId];
  if (modules.length > 0 && modules[0]?.id) return [modules[0].id];
  return ['module-01'];
}

function countTemplateBlanks(templateText = '') {
  const matches = String(templateText || '').match(/___/g);
  return matches ? matches.length : 0;
}

export function isV2Question(q) {
  if (!q || typeof q !== 'object') return false;
  if (q.answer !== undefined && q.correctAnswers === undefined) return true;
  if (Object.prototype.hasOwnProperty.call(q, 'points') && q.marks === undefined) return true;
  if (Array.isArray(q.options) && q.options.some((o) => typeof o === 'string')) return true;
  if (typeof q.code === 'string' && !q.codeSnippet && !q.codeTemplate) return true;
  if (typeof q.referenceLink === 'string' || typeof q.refrenceLink === 'string') return true;
  if (!q.type) return true;
  return false;
}

export function isV2TestPayload(raw) {
  if (!raw) return false;
  if (Array.isArray(raw)) return true;
  if (typeof raw !== 'object') return false;
  if (Array.isArray(raw.modules)) return true;
  if (Array.isArray(raw.questions)) {
    if (
      !raw.schemaVersion ||
      !raw.id ||
      !raw.courseId ||
      !Array.isArray(raw.moduleIds) ||
      raw.passThreshold !== undefined ||
      raw.duration !== undefined ||
      raw.points !== undefined ||
      raw.questions.some(isV2Question)
    ) {
      return true;
    }
  }
  return false;
}

export function normalizeV2Question(
  q,
  { index = 0, defaultPoints = 1, defaultTopic = 'General', moduleId = null } = {}
) {
  if (!q || typeof q !== 'object') return q;

  const v2Shaped = isV2Question(q);
  const rawQuestionText = String(q.question || '').trim();

  // Preserve explicit type untouched so invalid types fail Zod validation; infer only if missing.
  let type = typeof q.type === 'string' && q.type.trim() ? q.type.trim() : '';
  if (!type) {
    if (GOOGLE_DOC_URL_RE.test(rawQuestionText)) {
      type = 'google-doc-mcq';
    } else if (Array.isArray(q.answer) && q.answer.length > 1) {
      type = 'multiple_choice';
    } else if ((q.code || q.codeSnippet) && !q.options) {
      type = 'coding';
    } else {
      type = 'single_choice';
    }
  }

  const rawDifficulty = typeof q.difficulty === 'string' ? q.difficulty.trim().toLowerCase() : '';
  const difficulty = DIFFICULTY_MAP[rawDifficulty] || q.difficulty || 'intermediate';

  const id =
    typeof q.id === 'string' && ID_RE.test(q.id.trim())
      ? q.id.trim()
      : `q${String(index + 1).padStart(3, '0')}`;

  const rawMarks = q.marks ?? q.points ?? defaultPoints ?? 1;
  const marks = Number.isFinite(Number(rawMarks)) && Number(rawMarks) > 0 ? Number(rawMarks) : 1;

  const isBlankQuestion = type === 'fill-in-blank' || type === 'fill_in_blank';
  const isDragBlankQuestion = type === 'drag-fill-blank';

  let codeTemplate = q.codeTemplate;
  let codeSnippet = q.codeSnippet;
  if (isBlankQuestion || isDragBlankQuestion) {
    if (!codeTemplate && typeof q.code === 'string' && q.code.trim()) {
      codeTemplate = q.code.replace(/\r\n?/g, '\n');
    }
  } else if (typeof q.code === 'string' && q.code.trim() && !codeSnippet) {
    codeSnippet = q.code.replace(/\r\n?/g, '\n');
  }

  // Normalize options when V2 string array is provided
  let options = q.options;
  if (Array.isArray(q.options) && q.options.some((o) => typeof o === 'string')) {
    if (isDragBlankQuestion) {
      options = q.options.map((opt, idx) =>
        typeof opt === 'string' ? { id: `opt_${idx + 1}`, text: opt } : opt
      );
    } else {
      options = q.options.map((opt, idx) =>
        typeof opt === 'string'
          ? {
              id: idx < 26 ? String.fromCharCode(97 + idx) : `opt_${idx + 1}`,
              text: opt.replace(/\\n/g, '\n'),
            }
          : opt
      );
    }
  }

  // Build blanks when using ___ template syntax without explicit blanks
  let blanks = Array.isArray(q.blanks) && q.blanks.length > 0 ? q.blanks : undefined;
  const hasMustacheTokens = /\{\{[a-zA-Z0-9_-]+\}\}/.test(rawQuestionText);
  if ((isBlankQuestion || isDragBlankQuestion) && !blanks && !hasMustacheTokens) {
    const templateSource =
      codeTemplate ||
      (typeof q.code === 'string' ? q.code : '') ||
      (rawQuestionText.includes('______') || rawQuestionText.includes('___')
        ? rawQuestionText.replace(/______/g, '___')
        : '');
    const count = countTemplateBlanks(templateSource);
    if (count > 0) {
      blanks = Array.from({ length: count }, (_, i) => ({
        id: `b${i + 1}`,
        label: `Blank ${i + 1}`,
      }));
    }
  }

  // Preserve canonical correctAnswers strictly; only derive from V2 q.answer when absent
  let correctAnswers = q.correctAnswers;
  if (correctAnswers === undefined && q.answer !== undefined && q.answer !== null) {
    const rawAnswers = Array.isArray(q.answer) ? q.answer : [q.answer];

    if (CHOICE_TYPES.has(type)) {
      const optList = Array.isArray(options) ? options : [];
      correctAnswers = rawAnswers.map((ans) => {
        const cleanAns = String(ans).replace(/\\n/g, '\n').trim();
        const byId = optList.find((o) => String(o.id).trim() === cleanAns);
        if (byId) return byId.id;
        const byText = optList.find((o) => String(o.text).trim() === cleanAns);
        if (byText) return byText.id;
        return cleanAns;
      });
    } else if (isBlankQuestion) {
      if (blanks && blanks.length > 0) {
        correctAnswers = rawAnswers.map((ans, idx) => {
          const bId = blanks[idx]?.id || `b${idx + 1}`;
          return `${bId}:${String(ans).trim()}`;
        });
      } else {
        correctAnswers = rawAnswers.map((ans) => String(ans).trim());
      }
    } else if (isDragBlankQuestion) {
      const optList = Array.isArray(options)
        ? options
        : Array.isArray(q.wordBank)
        ? q.wordBank.map((w) => (typeof w === 'string' ? { id: w, text: w } : w))
        : [];
      correctAnswers = rawAnswers.map((ans, idx) => {
        const cleanAns = String(ans).trim();
        const matched =
          optList.find((o) => String(o.id).trim() === cleanAns) ||
          optList.find((o) => String(o.text).trim() === cleanAns);
        const targetId = matched ? matched.id : cleanAns;
        const bId = blanks?.[idx]?.id || `b${idx + 1}`;
        return `${bId}:${targetId}`;
      });
    } else if (type === 'coding') {
      correctAnswers = [String(q.answer).replace(/\r\n?/g, '\n').trim()];
    } else {
      correctAnswers = rawAnswers.map((ans) => String(ans).trim());
    }
  }

  // Merge referenceLink / refrenceLink (V2 typo preserved) into references[]
  const rawRefUrl = q.referenceLink || q.refrenceLink || '';
  const references = Array.isArray(q.references) ? [...q.references] : [];
  if (isValidHttpUrl(rawRefUrl)) {
    const cleanRef = rawRefUrl.trim();
    if (!references.some((r) => r?.url === cleanRef)) {
      references.push({ label: 'Reference Document', url: cleanRef });
    }
  }

  let explanation = q.explanation;
  if ((!explanation || !String(explanation).trim()) && v2Shaped) {
    explanation = 'Review the correct answer and reference materials for this question.';
  }

  const normalized = {
    ...q,
    id,
    type,
    topic: q.topic || defaultTopic || 'General',
    difficulty,
    question: rawQuestionText || (type === 'coding' ? 'Predict the output of the following code:' : ''),
    marks,
    negativeMarks: Number(q.negativeMarks ?? 0),
    tags: Array.isArray(q.tags) ? q.tags : [],
    references,
    ...(explanation !== undefined ? { explanation } : {}),
    ...(options !== undefined ? { options } : {}),
    ...(blanks !== undefined ? { blanks } : {}),
    ...(correctAnswers !== undefined ? { correctAnswers } : {}),
    ...(codeTemplate !== undefined ? { codeTemplate } : {}),
    ...(codeSnippet !== undefined ? { codeSnippet } : {}),
    ...(moduleId && !q.moduleId ? { moduleId } : {}),
  };

  const resolvedDragEnabled =
    typeof q.dragisEnabled === 'boolean'
      ? q.dragisEnabled
      : typeof q.isDragEnabled === 'boolean'
      ? q.isDragEnabled
      : undefined;
  if (typeof resolvedDragEnabled === 'boolean') {
    normalized.isDragEnabled = resolvedDragEnabled;
    normalized.dragisEnabled = resolvedDragEnabled;
  }
  if (typeof q.hint === 'string' && q.hint.trim()) {
    normalized.hint = q.hint.trim();
  }
  if (isValidHttpUrl(rawRefUrl)) {
    normalized.referenceLink = rawRefUrl.trim();
  }

  return normalized;
}

function normalizeSingleTestObject(raw, context = {}) {
  const {
    passThreshold: _pt,
    duration: _dur,
    points: _pts,
    courseName: _cn,
    moduleId: _mid,
    ...preservedRaw
  } = raw || {};

  const {
    courseId: urlCourseId,
    inferredType,
    inferredModuleId,
  } = inferCourseAndModuleFromFileUrl(context.fileUrl, context.modules, context.courseId);

  const v2Payload = isV2TestPayload(raw);
  const type = raw.type || context.type || inferredType || 'practice';
  const rawFeedbackMode = raw.feedbackMode || context.feedbackMode || 'afterSubmission';
  const feedbackMode =
    type === 'mock' && rawFeedbackMode === 'instant' ? 'afterSubmission' : rawFeedbackMode;

  // If canonical object with all canonical fields and no V2 questions, keep existing metadata cleanly
  const courseId = raw.courseId || urlCourseId || slugify(raw.courseName || 'general-course');
  const moduleIds = resolveModuleIds(raw, {
    ...context,
    type,
    moduleId: context.moduleId || inferredModuleId,
  });

  const stem = fileStemFromUrl(context.fileUrl);
  const rawBaseId = context.baseId || raw.id || raw.slug || stem || raw.title || 'imported-quiz';
  const id =
    typeof raw.id === 'string' && ID_RE.test(raw.id.trim()) && raw.schemaVersion
      ? raw.id.trim()
      : safeId(rawBaseId, 'imported-quiz');
  const slug =
    typeof raw.slug === 'string' && SLUG_RE.test(raw.slug.trim()) && raw.schemaVersion
      ? raw.slug.trim()
      : safeSlug(raw.slug || id, slugify(id, 'imported-quiz'));

  const title = raw.title || 'Practice Assessment';
  const description =
    raw.description ||
    raw.subtitle ||
    `Practice questions and self-assessment for ${title}.`;

  let durationMinutes;
  if (raw.durationMinutes !== undefined && raw.durationMinutes !== null) {
    durationMinutes = Number(raw.durationMinutes);
  } else if (raw.duration !== undefined && raw.duration !== null) {
    durationMinutes = Math.max(1, Math.round(Number(raw.duration) / 60));
  } else {
    durationMinutes = 30;
  }

  const isTimed =
    raw.isTimed !== undefined
      ? Boolean(raw.isTimed)
      : Boolean(raw.durationMinutes || raw.duration || durationMinutes > 0);

  const passingPercentage = Number(raw.passingPercentage ?? raw.passThreshold ?? 70);
  const defaultPoints = Number(raw.points ?? 1) || 1;
  const defaultTopic =
    (Array.isArray(raw.topics) && raw.topics[0]) || raw.topic || title || 'General';
  const primaryModuleId = moduleIds[0] || null;

  const questions = (Array.isArray(raw.questions) ? raw.questions : []).map((q, idx) =>
    normalizeV2Question(q, {
      index: idx,
      defaultPoints,
      defaultTopic,
      moduleId: primaryModuleId,
    })
  );

  return {
    ...preservedRaw,
    schemaVersion: raw.schemaVersion ?? 1,
    contentVersion: raw.contentVersion ?? 1,
    id,
    courseId,
    moduleIds,
    slug,
    title,
    description,
    type,
    difficulty: DIFFICULTY_MAP[String(raw.difficulty || '').toLowerCase()] || raw.difficulty || 'intermediate',
    durationMinutes,
    passingPercentage,
    maxAttempts: raw.maxAttempts !== undefined ? raw.maxAttempts : null,
    isTimed,
    isFree:
      raw.isFree !== undefined
        ? Boolean(raw.isFree)
        : context.isFree !== undefined
        ? Boolean(context.isFree)
        : true,
    requiresEnrollment: true,
    shuffleQuestions:
      raw.shuffleQuestions !== undefined ? Boolean(raw.shuffleQuestions) : !v2Payload,
    shuffleOptions: raw.shuffleOptions !== undefined ? Boolean(raw.shuffleOptions) : !v2Payload,
    allowResume: raw.allowResume !== undefined ? Boolean(raw.allowResume) : true,
    allowReview: raw.allowReview !== undefined ? Boolean(raw.allowReview) : true,
    feedbackMode,
    lockAnswerOnInstantFeedback:
      raw.lockAnswerOnInstantFeedback !== undefined ? Boolean(raw.lockAnswerOnInstantFeedback) : true,
    negativeMarkingEnabled:
      raw.negativeMarkingEnabled !== undefined ? Boolean(raw.negativeMarkingEnabled) : false,
    isRequiredForCompletion:
      raw.isRequiredForCompletion !== undefined ? Boolean(raw.isRequiredForCompletion) : true,
    status: raw.status || 'published',
    instructions: Array.isArray(raw.instructions) ? raw.instructions : [],
    questions,
  };
}

export function normalizeV2TestFileBundle(rawJson, context = {}) {
  if (!rawJson) return { tests: [], modules: [], moduleDrills: [] };

  // Shape 1: Bare array of questions [ { ... } ]
  if (Array.isArray(rawJson)) {
    const stem = fileStemFromUrl(context.fileUrl);
    return {
      tests: [
        normalizeSingleTestObject(
          {
            id: context.baseId || stem || 'imported-quiz',
            title: context.title || 'Imported Quiz',
            questions: rawJson,
          },
          context
        ),
      ],
      modules: [],
      moduleDrills: [],
    };
  }

  if (typeof rawJson !== 'object') {
    return { tests: [], modules: [], moduleDrills: [] };
  }

  // Shape 2: V2 multi-module syllabus bundle { modules: [ { id, title, questions, ... } ] }
  // Produces 1 combined test across all modules + derived syllabus modules & per-module drills.
  if (Array.isArray(rawJson.modules)) {
    const nonEmptyModules = rawJson.modules.filter(
      (mod) => mod && Array.isArray(mod.questions) && mod.questions.length > 0
    );
    if (!nonEmptyModules.length) {
      return { tests: [], modules: [], moduleDrills: [] };
    }

    const {
      courseId: urlCourseId,
      inferredType,
      folderRole,
    } = inferCourseAndModuleFromFileUrl(context.fileUrl, context.modules, context.courseId);

    const courseId =
      rawJson.courseId || urlCourseId || slugify(rawJson.courseName || 'general-course');
    const type = rawJson.type || context.type || inferredType || 'practice';
    const rawFeedbackMode = rawJson.feedbackMode || context.feedbackMode || 'afterSubmission';
    const feedbackMode =
      type === 'mock' && rawFeedbackMode === 'instant' ? 'afterSubmission' : rawFeedbackMode;

    const scopedStem = fileStemFromUrl(context.fileUrl);
    const basePrefix = slugify(
      context.baseId || rawJson.id || rawJson.slug || scopedStem || rawJson.title || 'quiz-pack'
    );
    const filenameLabel = humanizeStem(
      rawFilenameStem(context.fileUrl) || rawJson.id || rawJson.title || 'assessment'
    );

    const existingModules = Array.isArray(context.modules) ? context.modules : [];
    const baseSortOrder = Number(context.existingModuleCount ?? existingModules.length ?? 0);

    const isAllDomainWithExistingMods =
      folderRole === 'all_domain_practice' && existingModules.length > 0;
    const isDomainWise = folderRole === 'domain_wise';

    const derivedModules = [];
    const moduleDrills = [];
    const allQuestions = [];
    const seenModuleIds = new Set(
      isAllDomainWithExistingMods ? existingModules.map((m) => m.id).filter(Boolean) : []
    );

    nonEmptyModules.forEach((mod, idx) => {
      const modTitle = isDomainWise
        ? mod.title ||
          (nonEmptyModules.length === 1 ? rawJson.title : '') ||
          (nonEmptyModules.length === 1 ? humanizeStem(rawFilenameStem(context.fileUrl)) : '') ||
          `Domain ${baseSortOrder + idx + 1}`
        : mod.title || `Module ${idx + 1}`;
      const modSlug = slugify(modTitle, `module-${idx + 1}`);
      const existingMatch = existingModules.find(
        (m) =>
          m.slug === modSlug ||
          m.id === String(mod.id || '') ||
          m.id === String(mod.moduleId || '')
      );

      let targetMod = null;
      if (!isAllDomainWithExistingMods) {
        targetMod = existingMatch || {
          id: safeId(`${courseId}-mod-${modSlug}`, `${courseId}-mod-${idx + 1}`),
          courseId,
          slug: safeSlug(modTitle, `module-${idx + 1}`),
          title: modTitle,
          description:
            mod.description ||
            mod.subtitle ||
            `Focused practice questions covering ${modTitle}.`,
          sortOrder: baseSortOrder + idx + 1,
          isPublished: true,
          isDerivedFromV2: true,
        };

        if (!seenModuleIds.has(targetMod.id)) {
          seenModuleIds.add(targetMod.id);
          if (!existingMatch) {
            derivedModules.push(targetMod);
          }
        }
      }

      const targetModuleId = targetMod?.id || existingModules[0]?.id || null;
      const defaultPoints = Number(mod.points ?? rawJson.points ?? 1) || 1;
      const modQuestions = mod.questions.map((q, qIdx) => {
        const qNorm = normalizeV2Question(q, {
          index: qIdx,
          defaultPoints,
          defaultTopic: targetMod?.title || modTitle || 'General',
          moduleId: targetModuleId,
        });
        const uniqueQId = safeId(`m${idx + 1}-${qNorm.id}`, `m${idx + 1}-q${qIdx + 1}`);
        return {
          ...qNorm,
          id: uniqueQId,
          ...(targetModuleId ? { moduleId: targetModuleId } : {}),
        };
      });

      allQuestions.push(...modQuestions);

      if (!isAllDomainWithExistingMods && targetMod) {
        const drillDuration = mod.duration
          ? Math.max(1, Math.round(Number(mod.duration) / 60))
          : Math.max(10, modQuestions.length * 2);
        const filePart = slugify(rawFilenameStem(context.fileUrl), `part-${idx + 1}`);
        const isAdditionalDomainTest = Boolean(isDomainWise && existingMatch);
        const drillId = isAdditionalDomainTest
          ? safeId(`${targetMod.id}-${filePart}-drill`)
          : safeId(`${targetMod.id}-drill`);
        const drillSlug = isAdditionalDomainTest
          ? safeSlug(`${targetMod.slug}-${filePart}-drill`)
          : safeSlug(`${targetMod.slug}-drill`);
        const drillTitle = isAdditionalDomainTest
          ? `${targetMod.title} — ${filenameLabel}`
          : isDomainWise
          ? `${targetMod.title} — Practice Test`
          : `${targetMod.title} — Module Practice`;

        moduleDrills.push({
          schemaVersion: rawJson.schemaVersion ?? 1,
          contentVersion: rawJson.contentVersion ?? 1,
          id: drillId,
          courseId,
          moduleIds: [targetMod.id],
          slug: drillSlug,
          title: drillTitle,
          description: `Focused ${modQuestions.length}-question practice drill covering ${targetMod.title}.`,
          type: 'practice',
          difficulty:
            DIFFICULTY_MAP[String(mod.difficulty || rawJson.difficulty || '').toLowerCase()] ||
            mod.difficulty ||
            rawJson.difficulty ||
            'intermediate',
          durationMinutes: drillDuration,
          passingPercentage: Number(
            mod.passingPercentage ?? mod.passThreshold ?? rawJson.passingPercentage ?? rawJson.passThreshold ?? 70
          ),
          maxAttempts: null,
          isTimed: Boolean(mod.duration),
          isFree:
            mod.isFree !== undefined
              ? Boolean(mod.isFree)
              : rawJson.isFree !== undefined
              ? Boolean(rawJson.isFree)
              : context.isFree !== undefined
              ? Boolean(context.isFree)
              : true,
          requiresEnrollment: true,
          shuffleQuestions: false,
          shuffleOptions: false,
          allowResume: true,
          allowReview: true,
          feedbackMode: 'afterSubmission',
          lockAnswerOnInstantFeedback: true,
          negativeMarkingEnabled: false,
          isRequiredForCompletion: false,
          isModuleDrill: true,
          countsTowardCourseQuestions: isDomainWise,
          status: rawJson.status || 'published',
          instructions: [],
          questions: modQuestions,
        });
      }
    });

    if (isDomainWise) {
      return {
        tests: [],
        modules: derivedModules,
        moduleDrills,
      };
    }

    const summedModuleSeconds = nonEmptyModules.reduce(
      (sum, m) => sum + (Number(m.duration) || 0),
      0
    );
    let durationMinutes;
    if (rawJson.durationMinutes !== undefined && rawJson.durationMinutes !== null) {
      durationMinutes = Number(rawJson.durationMinutes);
    } else if (rawJson.duration !== undefined && rawJson.duration !== null) {
      durationMinutes = Math.max(1, Math.round(Number(rawJson.duration) / 60));
    } else if (summedModuleSeconds > 0) {
      durationMinutes = Math.max(1, Math.round(summedModuleSeconds / 60));
    } else {
      durationMinutes = Math.min(180, Math.max(30, Math.ceil((allQuestions.length * 1.5) / 5) * 5));
    }

    const effectiveModCount = seenModuleIds.size;
    const previewModNames = (isAllDomainWithExistingMods ? existingModules : derivedModules)
      .map((m) => m.title)
      .slice(0, 4)
      .join(', ');
    const defaultDesc = `Complete ${allQuestions.length}-question ${
      type === 'mock' ? 'mock examination' : 'practice test'
    } covering ${effectiveModCount} modules${previewModNames ? `: ${previewModNames}` : ''}${
      effectiveModCount > 4 ? ', and more' : ''
    }.`;

    const singleSectionTitle =
      nonEmptyModules.length === 1 && nonEmptyModules[0].title ? nonEmptyModules[0].title : null;

    const combinedTest = {
      schemaVersion: rawJson.schemaVersion ?? 1,
      contentVersion: rawJson.contentVersion ?? 1,
      id: safeId(basePrefix, 'imported-quiz'),
      courseId,
      moduleIds: Array.from(seenModuleIds).length > 0 ? Array.from(seenModuleIds) : ['module-01'],
      slug: safeSlug(basePrefix, 'imported-quiz'),
      title:
        rawJson.title ||
        (folderRole === 'all_domain_practice' && singleSectionTitle
          ? singleSectionTitle
          : `${filenameLabel} — ${type === 'mock' ? 'Full Mock Exam' : 'Full Practice Test'}`),
      description: rawJson.description || defaultDesc,
      type,
      difficulty:
        DIFFICULTY_MAP[String(rawJson.difficulty || '').toLowerCase()] ||
        rawJson.difficulty ||
        'intermediate',
      durationMinutes,
      passingPercentage: Number(rawJson.passingPercentage ?? rawJson.passThreshold ?? 70),
      maxAttempts: rawJson.maxAttempts !== undefined ? rawJson.maxAttempts : null,
      isTimed:
        rawJson.isTimed !== undefined ? Boolean(rawJson.isTimed) : Boolean(durationMinutes > 0),
      isFree:
        rawJson.isFree !== undefined
          ? Boolean(rawJson.isFree)
          : context.isFree !== undefined
          ? Boolean(context.isFree)
          : true,
      requiresEnrollment: true,
      shuffleQuestions:
        rawJson.shuffleQuestions !== undefined ? Boolean(rawJson.shuffleQuestions) : false,
      shuffleOptions:
        rawJson.shuffleOptions !== undefined ? Boolean(rawJson.shuffleOptions) : false,
      allowResume: rawJson.allowResume !== undefined ? Boolean(rawJson.allowResume) : true,
      allowReview: rawJson.allowReview !== undefined ? Boolean(rawJson.allowReview) : true,
      feedbackMode,
      lockAnswerOnInstantFeedback:
        rawJson.lockAnswerOnInstantFeedback !== undefined
          ? Boolean(rawJson.lockAnswerOnInstantFeedback)
          : true,
      negativeMarkingEnabled:
        rawJson.negativeMarkingEnabled !== undefined
          ? Boolean(rawJson.negativeMarkingEnabled)
          : false,
      isRequiredForCompletion:
        rawJson.isRequiredForCompletion !== undefined
          ? Boolean(rawJson.isRequiredForCompletion)
          : true,
      isModuleDrill: false,
      status: rawJson.status || 'published',
      instructions: Array.isArray(rawJson.instructions) ? rawJson.instructions : [],
      questions: allQuestions,
    };

    return {
      tests: [combinedTest],
      modules: derivedModules,
      moduleDrills,
    };
  }

  // Shape 3: Canonical or single V2 test object
  const { courseId: urlCourseId, folderRole } = inferCourseAndModuleFromFileUrl(
    context.fileUrl,
    context.modules,
    context.courseId
  );

  if (folderRole === 'domain_wise') {
    const courseId =
      rawJson.courseId || urlCourseId || slugify(rawJson.courseName || 'general-course');
    const existingModules = Array.isArray(context.modules) ? context.modules : [];
    const baseSortOrder = Number(context.existingModuleCount ?? existingModules.length ?? 0);
    const filenameLabel = humanizeStem(
      rawFilenameStem(context.fileUrl) || rawJson.id || rawJson.title || 'practice-test'
    );
    const domainTitle = rawJson.title || filenameLabel || `Domain ${baseSortOrder + 1}`;
    const modSlug = slugify(domainTitle, `domain-${baseSortOrder + 1}`);
    const existingMatch = existingModules.find(
      (m) =>
        m.slug === modSlug ||
        (rawJson.moduleId !== undefined &&
          rawJson.moduleId !== null &&
          rawJson.moduleId !== '' &&
          m.id === String(rawJson.moduleId))
    );

    const targetMod = existingMatch || {
      id: safeId(`${courseId}-mod-${modSlug}`, `${courseId}-mod-${baseSortOrder + 1}`),
      courseId,
      slug: safeSlug(domainTitle, `domain-${baseSortOrder + 1}`),
      title: domainTitle,
      description:
        rawJson.description ||
        rawJson.subtitle ||
        `Focused practice questions covering ${domainTitle}.`,
      sortOrder: baseSortOrder + 1,
      isPublished: true,
      isDerivedFromV2: true,
    };

    const normalizedSingle = normalizeSingleTestObject(rawJson, {
      ...context,
      courseId,
      type: 'practice',
      moduleIds: [targetMod.id],
    });

    const filePart = slugify(rawFilenameStem(context.fileUrl), 'part');
    const drill = {
      ...normalizedSingle,
      id: existingMatch
        ? safeId(`${targetMod.id}-${filePart}-drill`)
        : safeId(`${targetMod.id}-drill`),
      slug: existingMatch
        ? safeSlug(`${targetMod.slug}-${filePart}-drill`)
        : safeSlug(`${targetMod.slug}-drill`),
      title: existingMatch
        ? `${targetMod.title} — ${filenameLabel}`
        : `${targetMod.title} — Practice Test`,
      type: 'practice',
      moduleIds: [targetMod.id],
      isModuleDrill: true,
      countsTowardCourseQuestions: true,
      isRequiredForCompletion: false,
    };

    return {
      tests: [],
      modules: existingMatch ? [] : [targetMod],
      moduleDrills: [drill],
    };
  }

  return {
    tests: [normalizeSingleTestObject(rawJson, context)],
    modules: [],
    moduleDrills: [],
  };
}

export function normalizeV2TestFileToTests(rawJson, context = {}) {
  return normalizeV2TestFileBundle(rawJson, context).tests;
}

import { z } from 'zod';

export const QUESTION_TYPES = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_in_blank',
  'fill-in-blank',
  'drag-fill-blank',
  'google-doc-mcq',
  'coding',
  'code_mcq',
  'scenario',
  'image_based',
  'passage_based',
  'matching',
];

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
export const TEST_TYPES = ['practice', 'mock'];
export const TEST_STATUSES = ['draft', 'published', 'archived'];
export const FEEDBACK_MODES = ['instant', 'afterSubmission', 'disabled'];

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const idRegex = /^[a-zA-Z0-9_-]+$/;

export const categorySchema = z.object({
  id: z.string().min(2).regex(idRegex, 'Category ID must contain alphanumeric, hyphen, or underscore characters'),
  slug: z.string().min(2).regex(slugRegex, 'Category slug must be lowercase kebab-case'),
  title: z.string().min(2).max(120),
  description: z.string().min(5).max(500),
  icon: z.string().min(1).default('Layers'),
  sortOrder: z.number().int().min(0).default(0),
  isPublished: z.boolean().default(true),
});

export const categoriesFileSchema = z.object({
  schemaVersion: z.number().int().min(1),
  categories: z.array(categorySchema).min(1),
});

export const platformSettingsSchema = z.object({
  schemaVersion: z.number().int().min(1),
  platformName: z.string().min(2).max(100),
  supportEmail: z.string().email(),
  defaultPassingPercentage: z.number().min(1).max(100),
  defaultAllowResume: z.boolean().default(true),
  defaultAllowReview: z.boolean().default(true),
  autosaveDebounceMs: z.number().int().min(500).max(30000).default(1500),
  maxActiveAttemptsPerUser: z.number().int().min(1).max(10).default(3),
  maintenanceMode: z.boolean().default(false),
});

export const coursePricingSchema = z.object({
  currency: z.string().min(3).max(6).default('INR'),
  sixMonthPrice: z.number().positive().default(999),
  oneYearPrice: z.number().positive().default(1699),
  requiresSubscription: z.boolean().default(true),
});

export const courseSchema = z.object({
  schemaVersion: z.number().int().min(1),
  id: z.string().min(2).regex(idRegex),
  categoryId: z.string().min(2).regex(idRegex),
  slug: z.string().min(2).regex(slugRegex),
  title: z.string().min(3).max(160),
  shortDescription: z.string().min(5).max(300),
  description: z.string().min(10).max(5000),
  thumbnail: z.string().min(1),
  difficulty: z.enum(DIFFICULTIES),
  language: z.string().min(2).max(12).default('en'),
  tags: z.array(z.string().min(1)).default([]),
  pricing: coursePricingSchema.default({
    currency: 'INR',
    sixMonthPrice: 999,
    oneYearPrice: 1699,
    requiresSubscription: true,
  }),
  isPublished: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

export const moduleItemSchema = z.object({
  id: z.string().min(2).regex(idRegex),
  courseId: z.string().min(2).regex(idRegex),
  slug: z.string().min(2).regex(slugRegex),
  title: z.string().min(2).max(160),
  description: z.string().min(5).max(2000),
  sortOrder: z.number().int().min(0),
  isPublished: z.boolean().default(true),
});

export const modulesFileSchema = z.object({
  schemaVersion: z.number().int().min(1),
  courseId: z.string().min(2).regex(idRegex),
  modules: z.array(moduleItemSchema).min(1),
});

const optionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});

const matchingPairItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});

const blankItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional(),
  placeholder: z.string().optional(),
});

const wordBankEntrySchema = z.union([optionSchema, z.string().min(1)]);

export const questionSchema = z
  .object({
    id: z.string().min(1).regex(idRegex),
    type: z.enum(QUESTION_TYPES),
    moduleId: z.string().min(1).regex(idRegex).optional(),
    topic: z.string().min(1).max(120),
    difficulty: z.enum(DIFFICULTIES).default('intermediate'),
    question: z.string().min(3),
    passage: z.string().optional(),
    documentContent: z.string().optional(),
    docUrl: z.string().url().optional(),
    imageUrl: z.string().optional(),
    image: z.string().optional(),
    images: z.array(z.string().min(1)).optional(),
    codeSnippet: z.string().optional(),
    codeLanguage: z.string().optional(),
    codeTemplate: z.string().optional(),
    code: z.string().optional(),
    isDragEnabled: z.boolean().optional(),
    dragisEnabled: z.boolean().optional(),
    hint: z.string().optional(),
    referenceLink: z.string().optional(),
    refrenceLink: z.string().optional(),
    multiSelect: z.boolean().optional(),
    options: z.array(optionSchema).optional(),
    blanks: z.array(blankItemSchema).optional(),
    wordBank: z.array(wordBankEntrySchema).optional(),
    allowReuse: z.boolean().default(false),
    leftItems: z.array(matchingPairItemSchema).optional(),
    rightItems: z.array(matchingPairItemSchema).optional(),
    correctAnswers: z.array(z.string().min(1)).min(1, 'At least one correct answer is required'),
    explanation: z.string().min(3, 'Explanation is required for review readiness'),
    marks: z.number().positive('Marks must be greater than 0'),
    negativeMarks: z.number().min(0).default(0),
    partialMarking: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    references: z
      .array(
        z.object({
          label: z.string().min(1),
          url: z.string().url(),
        })
      )
      .default([]),
  })
  .superRefine((q, ctx) => {
    const choiceTypes = [
      'single_choice',
      'multiple_choice',
      'true_false',
      'code_mcq',
      'scenario',
      'image_based',
      'passage_based',
      'google-doc-mcq',
    ];

    if (choiceTypes.includes(q.type)) {
      if (!q.options || q.options.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: `Question "${q.id}" of type "${q.type}" requires at least 2 options`,
        });
        return;
      }

      const optionIds = new Set(q.options.map((o) => o.id));
      if (optionIds.size !== q.options.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: `Question "${q.id}" contains duplicate option IDs`,
        });
      }

      const allowsMulti =
        q.type === 'multiple_choice' ||
        (q.type === 'google-doc-mcq' && q.multiSelect !== false);

      if (!allowsMulti && q.correctAnswers.length !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correctAnswers'],
          message: `Question "${q.id}" of type "${q.type}" must have exactly 1 correct answer`,
        });
      }

      for (const ans of q.correctAnswers) {
        if (!optionIds.has(ans)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctAnswers'],
            message: `Question "${q.id}" references unknown option ID "${ans}" in correctAnswers`,
          });
        }
      }
    }

    if (q.type === 'fill-in-blank' || q.type === 'fill_in_blank') {
      if (q.blanks?.length) {
        const blankIds = new Set(q.blanks.map((b) => b.id));
        if (blankIds.size !== q.blanks.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['blanks'],
            message: `Question "${q.id}" contains duplicate blank IDs`,
          });
        }
        const usesPairs = q.correctAnswers.some((a) => a.includes(':'));
        if (usesPairs) {
          const covered = new Set();
          for (const entry of q.correctAnswers) {
            const colonIdx = entry.indexOf(':');
            const blankId = colonIdx > 0 ? entry.slice(0, colonIdx) : '';
            const val = colonIdx > 0 ? entry.slice(colonIdx + 1).trim() : '';
            if (!blankIds.has(blankId) || !val) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['correctAnswers'],
                message: `Question "${q.id}" has invalid blank pair "${entry}"`,
              });
            } else {
              covered.add(blankId);
            }
          }
          for (const bId of blankIds) {
            if (!covered.has(bId)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['correctAnswers'],
                message: `Question "${q.id}" missing correct answer for blank "${bId}"`,
              });
            }
          }
        } else if (q.correctAnswers.length !== q.blanks.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctAnswers'],
            message: `Question "${q.id}" must provide one answer per blank (${q.blanks.length}) or use blankId:value pairs`,
          });
        }
      }
    }

    if (q.type === 'drag-fill-blank') {
      const rawBank = q.options?.length ? q.options : q.wordBank || [];
      if (!rawBank.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: `Question "${q.id}" of type "drag-fill-blank" requires options or wordBank`,
        });
        return;
      }

      const bankItems = rawBank.map((item) =>
        typeof item === 'string' ? { id: item, text: item } : item
      );
      const bankIds = new Set(bankItems.map((i) => i.id));
      if (bankIds.size !== bankItems.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: `Question "${q.id}" contains duplicate word bank item IDs`,
        });
      }

      const tokenIds = Array.from(
        new Set([...q.question.matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/g)].map((m) => m[1]))
      );
      const templateSource = q.codeTemplate || q.code || q.question || '';
      const underscoreCount = (String(templateSource).match(/___/g) || []).length;
      const derivedTemplateIds =
        underscoreCount > 0
          ? Array.from({ length: underscoreCount }, (_, idx) => `b${idx + 1}`)
          : [];
      const blankIdsList = q.blanks?.length
        ? q.blanks.map((b) => b.id)
        : tokenIds.length > 0
        ? tokenIds
        : derivedTemplateIds;
      if (!blankIdsList.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['blanks'],
          message: `Question "${q.id}" of type "drag-fill-blank" requires blanks, {{blankId}}, or ___ template placeholders`,
        });
        return;
      }

      const blankIdsSet = new Set(blankIdsList);
      if (blankIdsSet.size !== blankIdsList.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['blanks'],
          message: `Question "${q.id}" contains duplicate blank IDs`,
        });
      }

      const bankTextSet = new Set(bankItems.map((i) => i.text));
      const usesPairs = q.correctAnswers.some((a) => a.includes(':'));
      if (usesPairs) {
        if (q.correctAnswers.length !== blankIdsList.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctAnswers'],
            message: `Question "${q.id}" drag-fill-blank correctAnswers must map every blank`,
          });
        }
        for (const pair of q.correctAnswers) {
          const colonIdx = pair.indexOf(':');
          const bId = colonIdx > 0 ? pair.slice(0, colonIdx) : '';
          const optId = colonIdx > 0 ? pair.slice(colonIdx + 1) : '';
          if (!blankIdsSet.has(bId) || (!bankIds.has(optId) && !bankTextSet.has(optId))) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['correctAnswers'],
              message: `Question "${q.id}" has invalid drag-fill-blank pair "${pair}"`,
            });
          }
        }
      } else {
        if (q.correctAnswers.length !== blankIdsList.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctAnswers'],
            message: `Question "${q.id}" drag-fill-blank must provide one answer per blank (${blankIdsList.length})`,
          });
        }
        for (const ans of q.correctAnswers) {
          if (!bankIds.has(ans) && !bankTextSet.has(ans)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['correctAnswers'],
              message: `Question "${q.id}" references unknown word bank option "${ans}"`,
            });
          }
        }
      }
    }

    if (q.type === 'passage_based' && !q.passage) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['passage'],
        message: `Question "${q.id}" of type "passage_based" requires a passage field`,
      });
    }

    if (q.type === 'matching') {
      if (!q.leftItems?.length || !q.rightItems?.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['leftItems'],
          message: `Question "${q.id}" of type "matching" requires leftItems and rightItems`,
        });
        return;
      }
      const leftIds = new Set(q.leftItems.map((i) => i.id));
      const rightIds = new Set(q.rightItems.map((i) => i.id));
      if (q.correctAnswers.length !== q.leftItems.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correctAnswers'],
          message: `Question "${q.id}" matching correctAnswers must map every leftItem`,
        });
      }
      for (const pair of q.correctAnswers) {
        const [leftId, rightId] = pair.split(':');
        if (!leftIds.has(leftId) || !rightIds.has(rightId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctAnswers'],
            message: `Question "${q.id}" has invalid matching pair "${pair}"`,
          });
        }
      }
    }
  });

export const testSchema = z
  .object({
    schemaVersion: z.number().int().min(1),
    contentVersion: z.number().int().min(1),
    id: z.string().min(2).regex(idRegex),
    courseId: z.string().min(2).regex(idRegex),
    moduleIds: z.array(z.string().min(2).regex(idRegex)).min(1),
    slug: z.string().min(2).regex(slugRegex),
    title: z.string().min(3).max(180),
    description: z.string().min(5).max(2000),
    type: z.enum(TEST_TYPES),
    difficulty: z.enum(DIFFICULTIES),
    durationMinutes: z.number().int().min(0).max(480),
    passingPercentage: z.number().min(1).max(100),
    maxAttempts: z.number().int().min(1).nullable(),
    isTimed: z.boolean(),
    isFree: z.boolean().default(false),
    requiresEnrollment: z.literal(true).default(true),
    shuffleQuestions: z.boolean().default(true),
    shuffleOptions: z.boolean().default(true),
    allowResume: z.boolean().default(true),
    allowReview: z.boolean().default(true),
    feedbackMode: z.enum(FEEDBACK_MODES).default('afterSubmission'),
    lockAnswerOnInstantFeedback: z.boolean().default(true),
    negativeMarkingEnabled: z.boolean().default(false),
    isRequiredForCompletion: z.boolean().default(true),
    isModuleDrill: z.boolean().default(false),
    countsTowardCourseQuestions: z.boolean().optional(),
    status: z.enum(TEST_STATUSES).default('published'),
    instructions: z.array(z.string().min(3)).default([]),
    questions: z.array(questionSchema).min(1, 'A test must contain at least 1 question'),
  })
  .superRefine((t, ctx) => {
    if (t.isTimed && t.durationMinutes <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['durationMinutes'],
        message: `Timed test "${t.id}" must have durationMinutes > 0`,
      });
    }
    if (t.type === 'mock' && !t.isTimed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['isTimed'],
        message: `Mock test "${t.id}" must be timed`,
      });
    }
    if (t.type === 'mock' && t.feedbackMode === 'instant') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['feedbackMode'],
        message: `Mock test "${t.id}" cannot use instant feedback mode`,
      });
    }
  });

/**
 * Validates a complete content bundle (categories, settings, courses, modules, tests)
 * including cross-references, unique IDs/slugs, duplicate questions, and server-derived totals.
 */
export function validateContentBundle({
  categoriesFile,
  platformSettings,
  courses = [],
  modulesFiles = [],
  tests = [],
}) {
  const errors = [];
  const warnings = [];

  const catParsed = categoriesFileSchema.safeParse(categoriesFile);
  if (!catParsed.success) {
    for (const issue of catParsed.error.issues) {
      errors.push({ file: 'categories.json', path: issue.path.join('.'), message: issue.message });
    }
  }

  const settingsParsed = platformSettingsSchema.safeParse(platformSettings);
  if (!settingsParsed.success) {
    for (const issue of settingsParsed.error.issues) {
      errors.push({ file: 'platform-settings.json', path: issue.path.join('.'), message: issue.message });
    }
  }

  const categoryIds = new Set();
  const categorySlugs = new Set();
  for (const cat of catParsed.success ? catParsed.data.categories : []) {
    if (categoryIds.has(cat.id)) {
      errors.push({ file: 'categories.json', message: `Duplicate category ID "${cat.id}"` });
    }
    if (categorySlugs.has(cat.slug)) {
      errors.push({ file: 'categories.json', message: `Duplicate category slug "${cat.slug}"` });
    }
    categoryIds.add(cat.id);
    categorySlugs.add(cat.slug);
  }

  const courseIds = new Set();
  const courseSlugs = new Set();
  const validatedCourses = [];

  for (const entry of courses) {
    const fileLabel = entry._file || `courses/${entry.data?.id || 'unknown'}/course.json`;
    const parsed = courseSchema.safeParse(entry.data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ file: fileLabel, path: issue.path.join('.'), message: issue.message });
      }
      continue;
    }
    const course = parsed.data;
    if (courseIds.has(course.id)) {
      errors.push({ file: fileLabel, message: `Duplicate course ID "${course.id}"` });
    }
    if (courseSlugs.has(course.slug)) {
      errors.push({ file: fileLabel, message: `Duplicate course slug "${course.slug}"` });
    }
    if (categoryIds.size > 0 && !categoryIds.has(course.categoryId)) {
      errors.push({
        file: fileLabel,
        message: `Course "${course.id}" references missing categoryId "${course.categoryId}"`,
      });
    }
    courseIds.add(course.id);
    courseSlugs.add(course.slug);
    validatedCourses.push(course);
  }

  const moduleIdsByCourse = new Map();
  const allModuleIds = new Set();
  const validatedModules = [];

  for (const entry of modulesFiles) {
    const fileLabel = entry._file || `modules.json`;
    const parsed = modulesFileSchema.safeParse(entry.data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ file: fileLabel, path: issue.path.join('.'), message: issue.message });
      }
      continue;
    }
    const modFile = parsed.data;
    if (!courseIds.has(modFile.courseId)) {
      errors.push({
        file: fileLabel,
        message: `Modules file references missing courseId "${modFile.courseId}"`,
      });
    }
    const slugsInCourse = new Set();
    const idsInCourse = new Set();
    for (const mod of modFile.modules) {
      if (mod.courseId !== modFile.courseId) {
        errors.push({
          file: fileLabel,
          message: `Module "${mod.id}" courseId "${mod.courseId}" mismatches file courseId "${modFile.courseId}"`,
        });
      }
      if (allModuleIds.has(mod.id)) {
        errors.push({ file: fileLabel, message: `Duplicate module ID "${mod.id}"` });
      }
      if (slugsInCourse.has(mod.slug)) {
        errors.push({ file: fileLabel, message: `Duplicate module slug "${mod.slug}" in course "${modFile.courseId}"` });
      }
      allModuleIds.add(mod.id);
      idsInCourse.add(mod.id);
      slugsInCourse.add(mod.slug);
      validatedModules.push(mod);
    }
    moduleIdsByCourse.set(modFile.courseId, idsInCourse);
  }

  const testIds = new Set();
  const testSlugs = new Set();
  const validatedTests = [];

  for (const entry of tests) {
    const fileLabel = entry._file || `test/${entry.data?.id || 'unknown'}.json`;
    const parsed = testSchema.safeParse(entry.data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ file: fileLabel, path: issue.path.join('.'), message: issue.message });
      }
      continue;
    }

    const test = parsed.data;
    if (testIds.has(test.id)) {
      errors.push({ file: fileLabel, message: `Duplicate test ID "${test.id}"` });
    }
    if (testSlugs.has(test.slug)) {
      errors.push({ file: fileLabel, message: `Duplicate test slug "${test.slug}"` });
    }
    if (!courseIds.has(test.courseId)) {
      errors.push({
        file: fileLabel,
        message: `Test "${test.id}" references missing courseId "${test.courseId}"`,
      });
    }

    const validCourseModules = moduleIdsByCourse.get(test.courseId) || new Set();
    for (const modId of test.moduleIds) {
      if (!validCourseModules.has(modId)) {
        errors.push({
          file: fileLabel,
          message: `Test "${test.id}" references invalid moduleId "${modId}" for course "${test.courseId}"`,
        });
      }
    }

    const seenQIds = new Set();
    const seenPrompts = new Set();
    let maxMarks = 0;

    for (const q of test.questions) {
      if (seenQIds.has(q.id)) {
        errors.push({
          file: fileLabel,
          questionId: q.id,
          message: `Duplicate question ID "${q.id}" inside test "${test.id}"`,
        });
      }
      seenQIds.add(q.id);

      const normalizedPrompt = q.question.trim().toLowerCase().replace(/\s+/g, ' ');
      if (seenPrompts.has(normalizedPrompt)) {
        errors.push({
          file: fileLabel,
          questionId: q.id,
          message: `Duplicate question prompt detected for "${q.id}" inside test "${test.id}"`,
        });
      }
      seenPrompts.add(normalizedPrompt);

      if (q.moduleId && !validCourseModules.has(q.moduleId)) {
        errors.push({
          file: fileLabel,
          questionId: q.id,
          message: `Question "${q.id}" references unknown moduleId "${q.moduleId}"`,
        });
      }

      if (!test.negativeMarkingEnabled && q.negativeMarks > 0) {
        warnings.push({
          file: fileLabel,
          questionId: q.id,
          message: `Question "${q.id}" specifies negativeMarks (${q.negativeMarks}) while negativeMarkingEnabled is false`,
        });
      }

      maxMarks += q.marks;
    }

    testIds.add(test.id);
    testSlugs.add(test.slug);
    validatedTests.push({
      ...test,
      questionCount: test.questions.length,
      maxMarks: Math.round((maxMarks + Number.EPSILON) * 100) / 100,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      categories: catParsed.success ? catParsed.data.categories.length : 0,
      courses: validatedCourses.length,
      modules: validatedModules.length,
      tests: validatedTests.length,
      questions: validatedTests.reduce((acc, t) => acc + t.questionCount, 0),
    },
    data: {
      categories: catParsed.success ? catParsed.data.categories : [],
      platformSettings: settingsParsed.success ? settingsParsed.data : null,
      courses: validatedCourses,
      modules: validatedModules,
      tests: validatedTests,
    },
  };
}

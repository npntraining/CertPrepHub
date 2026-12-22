import fs from 'node:fs';
import path from 'node:path';
import { questionSchema, validateContentBundle } from '../functions/src/validators/contentSchemas.js';
import {
  isV2Question,
  isV2TestPayload,
  normalizeV2TestFileBundle,
} from '../functions/src/validators/quizV2Adapter.js';

const TEST_SUBDIRS = [
  'domain-wise-practise-tests',
  'domain-wise-practice-tests',
  'all-domain-practise-tests',
  'all-domain-practice-tests',
  'practice-tests',
  'full-length-mock-exams',
  'full-length-mock-tests',
  'mock-tests',
];

function discoverCourseDirs(rootCertsDir) {
  const dirs = [];
  const walk = (dir) => {
    const courseJson = path.join(dir, 'course.json');
    if (fs.existsSync(courseJson)) {
      dirs.push(dir);
      return;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (TEST_SUBDIRS.includes(entry.name)) continue;
      walk(path.join(dir, entry.name));
    }
  };
  walk(rootCertsDir);
  return dirs.sort((a, b) => a.localeCompare(b));
}

export function loadContentBundleFromDisk(rootDir = process.cwd(), courseFilter = null) {
  const contentDir = path.join(rootDir, 'public');
  if (!fs.existsSync(contentDir)) {
    throw new Error(`Public content directory not found at ${contentDir}`);
  }

  const categoriesFile = JSON.parse(
    fs.readFileSync(path.join(contentDir, 'categories.json'), 'utf8')
  );
  const platformSettings = JSON.parse(
    fs.readFileSync(path.join(contentDir, 'platform-settings.json'), 'utf8')
  );

  const coursesDir = path.join(contentDir, 'certifications');
  const courses = [];
  const modulesFiles = [];
  const tests = [];
  const seenDrillIds = new Set();

  if (fs.existsSync(coursesDir)) {
    const courseDirs = discoverCourseDirs(coursesDir);

    for (const courseBase of courseDirs) {
      const relFolder = path.relative(coursesDir, courseBase).replaceAll('\\', '/');
      const folder = path.basename(courseBase);
      let parsedCourse = null;
      const coursePath = path.join(courseBase, 'course.json');
      if (fs.existsSync(coursePath)) {
        parsedCourse = JSON.parse(fs.readFileSync(coursePath, 'utf8'));
      }
      if (
        courseFilter &&
        courseFilter !== parsedCourse?.id &&
        courseFilter !== folder &&
        courseFilter !== relFolder
      ) {
        continue;
      }
      if (parsedCourse) {
        courses.push({
          _file: path.relative(rootDir, coursePath),
          data: parsedCourse,
        });
      }

      let courseModulesEntry = null;
      const modulesPath = path.join(courseBase, 'modules.json');
      if (fs.existsSync(modulesPath)) {
        const modData = JSON.parse(fs.readFileSync(modulesPath, 'utf8'));
        courseModulesEntry = {
          _file: path.relative(rootDir, modulesPath),
          data: {
            ...modData,
            modules: [...(modData?.modules || [])],
          },
        };
        modulesFiles.push(courseModulesEntry);
      }

      const mergeDerivedModules = (derivedModules) => {
        if (!derivedModules.length) return;
        const targetCourseId = parsedCourse?.id || folder;
        if (!courseModulesEntry) {
          courseModulesEntry = {
            _file: path.relative(rootDir, modulesPath),
            data: {
              schemaVersion: 1,
              courseId: targetCourseId,
              modules: [],
            },
          };
          modulesFiles.push(courseModulesEntry);
        }
        const existingList = courseModulesEntry.data.modules;
        for (const m of derivedModules) {
          if (!existingList.some((ex) => ex.id === m.id || ex.slug === m.slug)) {
            existingList.push({
              ...m,
              sortOrder: existingList.length + 1,
            });
          }
        }
      };

      const walkJsonFiles = (dirPath) => {
        if (!fs.existsSync(dirPath)) return;
        const entries = fs
          .readdirSync(dirPath, { withFileTypes: true })
          .sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          const full = path.join(dirPath, entry.name);
          if (entry.isDirectory()) {
            walkJsonFiles(full);
          } else if (entry.isFile() && entry.name.endsWith('.json')) {
            const rawData = JSON.parse(fs.readFileSync(full, 'utf8'));
            const relFile = path.relative(rootDir, full);
            const isDomainWiseFile = /\/domain-wise-practis[ec]-tests\//i.test(
              relFile.replaceAll('\\', '/')
            );
            const hasV2 =
              isV2TestPayload(rawData) ||
              (Array.isArray(rawData?.questions) && rawData.questions.some(isV2Question));
            if (hasV2 || isDomainWiseFile) {
              const currentMods = courseModulesEntry?.data?.modules || [];
              const bundle = normalizeV2TestFileBundle(rawData, {
                courseId: parsedCourse?.id || folder,
                modules: currentMods,
                existingModuleCount: currentMods.length,
                fileUrl: `/${relFile.replaceAll('\\', '/')}`,
              });
              mergeDerivedModules(bundle.modules);
              for (const t of bundle.tests) {
                tests.push({ _file: relFile, data: t });
              }
              for (const drill of bundle.moduleDrills) {
                if (!seenDrillIds.has(drill.id)) {
                  seenDrillIds.add(drill.id);
                  tests.push({ _file: relFile, data: drill });
                }
              }
            } else {
              tests.push({ _file: relFile, data: rawData });
            }
          }
        }
      };

      for (const sub of TEST_SUBDIRS) {
        walkJsonFiles(path.join(courseBase, sub));
      }
    }
  }

  return { categoriesFile, platformSettings, courses, modulesFiles, tests };
}

export function validateFreePracticeFiles(rootDir = process.cwd()) {
  const coursesDir = path.join(rootDir, 'public', 'certifications');
  const errors = [];
  let validatedCount = 0;

  if (!fs.existsSync(coursesDir)) {
    return { valid: true, errors, count: 0 };
  }

  for (const courseBase of discoverCourseDirs(coursesDir)) {
    const freeTestPath = path.join(courseBase, 'free-test.json');
    if (!fs.existsSync(freeTestPath)) continue;
    const rawText = fs.readFileSync(freeTestPath, 'utf8').trim();
    if (!rawText) continue;

    const relFile = path.relative(rootDir, freeTestPath);
    let rawData;
    try {
      rawData = JSON.parse(rawText);
    } catch (err) {
      errors.push({ file: relFile, message: `Invalid JSON: ${err.message}` });
      continue;
    }

    const folder = path.basename(courseBase);
    let courseId = folder;
    const courseJsonPath = path.join(courseBase, 'course.json');
    if (fs.existsSync(courseJsonPath)) {
      try {
        const parsedCourse = JSON.parse(fs.readFileSync(courseJsonPath, 'utf8'));
        if (parsedCourse?.id) courseId = parsedCourse.id;
      } catch {
        // Leave fallback folder id
      }
    }

    const hasV2 =
      isV2TestPayload(rawData) ||
      (Array.isArray(rawData?.questions) && rawData.questions.some(isV2Question));

    let questions = [];
    if (hasV2) {
      const bundle = normalizeV2TestFileBundle(rawData, {
        courseId,
        modules: [],
        existingModuleCount: 0,
        fileUrl: `/${relFile.replaceAll('\\', '/')}`,
      });
      const merged = [];
      for (const t of [...bundle.tests, ...bundle.moduleDrills]) {
        if (Array.isArray(t?.questions)) merged.push(...t.questions);
      }
      questions = merged;
    } else if (Array.isArray(rawData?.questions)) {
      questions = rawData.questions;
    } else if (Array.isArray(rawData)) {
      questions = rawData;
    }

    if (questions.length === 0) {
      errors.push({
        file: relFile,
        message: 'free-test.json must contain at least 1 valid question.',
      });
      continue;
    }

    questions.forEach((q, idx) => {
      const parsed = questionSchema.safeParse(q);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        errors.push({
          file: relFile,
          questionId: q?.id || `index:${idx}`,
          message: `${issue?.path?.join('.') || 'question'}: ${issue?.message || 'Invalid question schema'}`,
        });
      }
    });

    validatedCount += 1;
  }

  return { valid: errors.length === 0, errors, count: validatedCount };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  try {
    const bundle = loadContentBundleFromDisk();
    const result = validateContentBundle(bundle);
    const freeResult = validateFreePracticeFiles();
    console.log('Content validation summary:', JSON.stringify(result.summary, null, 2));
    if (freeResult.count > 0) {
      console.log(`Validated ${freeResult.count} free-test.json file(s).`);
    }
    if (result.warnings.length > 0) {
      console.warn('Warnings:', JSON.stringify(result.warnings, null, 2));
    }
    const allErrors = [...result.errors, ...freeResult.errors];
    if (!result.valid || !freeResult.valid) {
      console.error('Validation errors:', JSON.stringify(allErrors, null, 2));
      process.exit(1);
    }
    console.log('All JSON content files passed schema and cross-reference validation.');
  } catch (err) {
    console.error('Content validation failed:', err.message);
    process.exit(1);
  }
}

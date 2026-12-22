import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/config/firebase';
import {
  isV2Question,
  isV2TestPayload,
  normalizeV2TestFileBundle,
} from '@/utils/quizV2Adapter';

function mapDocs(snapshot) {
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function testFilePriority(url = '') {
  const s = String(url).replaceAll('\\', '/');
  if (/\/domain-wise-practis[ec]-tests\//i.test(s)) return 0;
  if (/\/(?:all-domain-practis[ec]-tests|practice-tests)\//i.test(s)) return 1;
  return 2;
}

let cachedPublicCatalogPromise = null;
let firestoreCatalogTimedOut = false;

async function tryFirestoreRead(fn, timeoutMs = 1500) {
  if (!isFirebaseConfigured || !db || firestoreCatalogTimedOut) {
    return null;
  }
  try {
    const result = await Promise.race([
      fn(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('FIRESTORE_CATALOG_TIMEOUT')), timeoutMs)
      ),
    ]);
    return result;
  } catch (err) {
    if (err?.message === 'FIRESTORE_CATALOG_TIMEOUT') {
      firestoreCatalogTimedOut = true;
    }
    return null;
  }
}

async function fetchJsonSafe(url, retries = 1) {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load ${url} (${res.status})`);
    }
    return await res.json();
  } catch (err) {
    if (retries > 0) {
      await new Promise((r) => setTimeout(r, 80));
      return fetchJsonSafe(url, retries - 1);
    }
    throw err;
  }
}

/**
 * Loads published catalog metadata dynamically from /categories.json, /platform-settings.json,
 * and /certifications/index.json in public/. Strips question payloads and answer keys from public test metadata.
 */
export async function loadPublicCatalogFromJson({ forceRefresh = false } = {}) {
  if (typeof window === 'undefined') {
    return { categories: [], courses: [], modules: [], tests: [], platformSettings: null };
  }
  if (!forceRefresh && cachedPublicCatalogPromise) {
    return cachedPublicCatalogPromise;
  }

  cachedPublicCatalogPromise = (async () => {
    const [categoriesFile, platformSettings, indexFile] = await Promise.all([
      fetchJsonSafe('/categories.json').catch(() => ({ categories: [] })),
      fetchJsonSafe('/platform-settings.json').catch(() => null),
      fetchJsonSafe('/certifications/index.json').catch(() => ({ courses: [] })),
    ]);

    const rawCategories = (categoriesFile?.categories || []).filter((c) => c.isPublished !== false);
    const rawCourses = [];
    const rawModules = [];
    const rawTests = [];
    const seenDrillIds = new Set();

    const toPublicTestMeta = (testJson) => {
      const questions = Array.isArray(testJson.questions) ? testJson.questions : [];
      const questionCount = questions.length;
      const maxMarks =
        Math.round(
          (questions.reduce((sum, q) => sum + Number(q.marks || 0), 0) + Number.EPSILON) * 100
        ) / 100;
      const questionTypes = Array.from(new Set(questions.map((q) => q.type).filter(Boolean)));
      const { questions: _stripped, ...publicMeta } = testJson;
      return {
        ...publicMeta,
        questionCount,
        maxMarks,
        questionTypes,
      };
    };

    const courseEntries = indexFile?.courses || [];
    await Promise.all(
      courseEntries.map(async (entry) => {
        const courseData = await fetchJsonSafe(entry.courseFile).catch(() => null);
        if (!courseData || courseData.isPublished === false) return;
        rawCourses.push({
          ...courseData,
          freeTestFile: entry.freeTestFile || null,
        });

        const courseModules = [];
        const seenModIds = new Set();
        const seenModSlugs = new Set();
        if (entry.modulesFile) {
          const modFile = await fetchJsonSafe(entry.modulesFile).catch(() => null);
          for (const mod of modFile?.modules || []) {
            if (mod.isPublished !== false && !seenModIds.has(mod.id)) {
              seenModIds.add(mod.id);
              if (mod.slug) seenModSlugs.add(mod.slug);
              rawModules.push(mod);
              courseModules.push(mod);
            }
          }
        }

        const orderedTestUrls = [...(entry.testFiles || [])].sort(
          (a, b) => testFilePriority(a) - testFilePriority(b) || String(a).localeCompare(String(b))
        );

        const fetchedTests = await Promise.all(
          orderedTestUrls.map(async (testUrl) => ({
            testUrl,
            rawTestJson: await fetchJsonSafe(testUrl).catch(() => null),
          }))
        );

        for (const { testUrl, rawTestJson } of fetchedTests) {
          if (!rawTestJson) continue;
          const bundle = normalizeV2TestFileBundle(rawTestJson, {
            courseId: courseData.id,
            modules: courseModules,
            existingModuleCount: courseModules.length,
            fileUrl: testUrl,
          });

          for (const mod of bundle.modules) {
            if (mod.isPublished === false) continue;
            if (!seenModIds.has(mod.id) && !seenModSlugs.has(mod.slug)) {
              seenModIds.add(mod.id);
              seenModSlugs.add(mod.slug);
              rawModules.push(mod);
              courseModules.push(mod);
            }
          }

          for (const testJson of bundle.tests) {
            if (!testJson || testJson.status !== 'published') continue;
            rawTests.push(toPublicTestMeta(testJson));
          }

          for (const drill of bundle.moduleDrills) {
            if (!drill || drill.status !== 'published') continue;
            if (!seenDrillIds.has(drill.id)) {
              seenDrillIds.add(drill.id);
              rawTests.push(toPublicTestMeta(drill));
            }
          }
        }
      })
    );

    const enrichedModules = rawModules
      .map((mod) => {
        const drills = rawTests.filter(
          (t) => t.isModuleDrill && (t.moduleIds || []).includes(mod.id)
        );
        if (drills.length > 0) {
          const directPractice = rawTests.filter(
            (t) =>
              !t.isModuleDrill &&
              t.type === 'practice' &&
              (t.moduleIds || []).length === 1 &&
              t.moduleIds[0] === mod.id
          );
          const focusedTests = [...drills, ...directPractice];
          return {
            ...mod,
            practiceTestCount: focusedTests.length,
            testCount: focusedTests.length,
            questionCount: focusedTests.reduce((sum, t) => sum + (t.questionCount || 0), 0),
          };
        }
        const modTests = rawTests.filter(
          (t) => !t.isModuleDrill && (t.moduleIds || []).includes(mod.id)
        );
        return {
          ...mod,
          practiceTestCount: modTests.filter((t) => t.type === 'practice').length,
          testCount: modTests.length,
          questionCount: modTests.reduce((sum, t) => sum + (t.questionCount || 0), 0),
        };
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const enrichedCourses = rawCourses
      .map((course) => {
        const courseMods = enrichedModules.filter((m) => m.courseId === course.id);
        const primaryTests = rawTests.filter((t) => t.courseId === course.id && !t.isModuleDrill);
        const countedDomainDrills = rawTests.filter(
          (t) =>
            t.courseId === course.id &&
            t.isModuleDrill &&
            t.countsTowardCourseQuestions === true
        );
        return {
          ...course,
          moduleCount: courseMods.length,
          practiceTestCount: primaryTests.filter((t) => t.type === 'practice').length,
          mockTestCount: primaryTests.filter((t) => t.type === 'mock').length,
          testCount: primaryTests.length,
          requiredTestsCount: primaryTests.filter((t) => t.isRequiredForCompletion !== false).length,
          totalQuestions:
            primaryTests.reduce((sum, t) => sum + (t.questionCount || 0), 0) +
            countedDomainDrills.reduce((sum, t) => sum + (t.questionCount || 0), 0),
        };
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const enrichedCategories = rawCategories
      .map((cat) => ({
        ...cat,
        courseCount: enrichedCourses.filter((c) => c.categoryId === cat.id).length,
      }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const sortedTests = [...rawTests].sort((a, b) => (a.title || '').localeCompare(b.title || ''));

    return {
      categories: enrichedCategories,
      courses: enrichedCourses,
      modules: enrichedModules,
      tests: sortedTests,
      platformSettings,
    };
  })();

  return cachedPublicCatalogPromise;
}

export async function fetchPublishedCategories() {
  const items = await tryFirestoreRead(async () => {
    const q = query(
      collection(db, 'categories'),
      where('isPublished', '==', true),
      orderBy('sortOrder', 'asc')
    );
    const snap = await getDocs(q);
    return mapDocs(snap);
  });
  if (items && items.length > 0) return items;

  const catalog = await loadPublicCatalogFromJson();
  return catalog.categories;
}

export async function fetchPublishedCourses() {
  const items = await tryFirestoreRead(async () => {
    const q = query(
      collection(db, 'courses'),
      where('isPublished', '==', true),
      orderBy('sortOrder', 'asc')
    );
    const snap = await getDocs(q);
    return mapDocs(snap);
  });
  if (items && items.length > 0) return items;

  const catalog = await loadPublicCatalogFromJson();
  return catalog.courses;
}

export async function fetchCourseBySlug(slug) {
  if (!slug) return null;
  const item = await tryFirestoreRead(async () => {
    const q = query(
      collection(db, 'courses'),
      where('slug', '==', slug),
      where('isPublished', '==', true)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() };
  });
  if (item) return item;

  const catalog = await loadPublicCatalogFromJson();
  return catalog.courses.find((c) => c.slug === slug) || null;
}

export async function fetchModulesByCourse(courseId) {
  if (!courseId) return [];
  const items = await tryFirestoreRead(async () => {
    const q = query(
      collection(db, 'modules'),
      where('courseId', '==', courseId),
      where('isPublished', '==', true),
      orderBy('sortOrder', 'asc')
    );
    const snap = await getDocs(q);
    return mapDocs(snap);
  });
  if (items && items.length > 0) return items;

  const catalog = await loadPublicCatalogFromJson();
  return catalog.modules.filter((m) => m.courseId === courseId);
}

export async function fetchModuleBySlugs(courseSlug, moduleSlug) {
  const course = await fetchCourseBySlug(courseSlug);
  if (!course) return { course: null, module: null };
  const modules = await fetchModulesByCourse(course.id);
  const module = modules.find((m) => m.slug === moduleSlug) || null;
  return { course, module };
}

export async function fetchPublishedTests({ courseId, type, moduleId } = {}) {
  const results = await tryFirestoreRead(async () => {
    const constraints = [where('status', '==', 'published')];
    if (courseId) constraints.push(where('courseId', '==', courseId));
    if (type) constraints.push(where('type', '==', type));

    const q = query(collection(db, 'tests'), ...constraints);
    const snap = await getDocs(q);
    let mapped = mapDocs(snap);
    if (mapped.length > 0) {
      if (moduleId) {
        mapped = mapped.filter((t) => Array.isArray(t.moduleIds) && t.moduleIds.includes(moduleId));
      }
      return mapped.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return null;
  });
  if (results && results.length > 0) return results;

  const catalog = await loadPublicCatalogFromJson();
  const filtered = catalog.tests.filter((t) => {
    if (!moduleId && t.isModuleDrill) return false;
    if (courseId && t.courseId !== courseId) return false;
    if (type && t.type !== type) return false;
    if (moduleId && !(t.moduleIds || []).includes(moduleId)) return false;
    return true;
  });
  if (moduleId) {
    const hasDrills = filtered.some((t) => t.isModuleDrill);
    const domainFocused = hasDrills
      ? filtered.filter(
          (t) =>
            t.isModuleDrill ||
            (t.type === 'practice' &&
              (t.moduleIds || []).length === 1 &&
              t.moduleIds[0] === moduleId)
        )
      : filtered;
    return domainFocused.sort(
      (a, b) => Number(Boolean(b.isModuleDrill)) - Number(Boolean(a.isModuleDrill))
    );
  }
  return filtered;
}

export async function fetchTestById(testId) {
  if (!testId) return null;
  const item = await tryFirestoreRead(async () => {
    const snap = await getDoc(doc(db, 'tests', testId));
    if (snap.exists()) {
      const data = { id: snap.id, ...snap.data() };
      if (data.status === 'published') return data;
    }
    return null;
  });
  if (item) return item;

  const catalog = await loadPublicCatalogFromJson();
  return catalog.tests.find((t) => t.id === testId) || null;
}

export async function fetchPublicPlatformSettings() {
  const item = await tryFirestoreRead(async () => {
    const snap = await getDoc(doc(db, 'platformSettings', 'public'));
    return snap.exists() ? snap.data() : null;
  });
  if (item) return item;

  const catalog = await loadPublicCatalogFromJson();
  return catalog.platformSettings;
}

/**
 * Loads an optional certificate-level free-test.json file directly for open,
 * no-enrollment instant practice. Supports both canonical and V2 JSON formats.
 */
export async function fetchFreePracticeTest(course) {
  if (typeof window === 'undefined' || !course?.id) return null;

  let freeTestUrl = course.freeTestFile || null;
  if (!freeTestUrl) {
    const catalog = await loadPublicCatalogFromJson();
    const match = catalog.courses.find(
      (c) => c.id === course.id || (course.slug && c.slug === course.slug)
    );
    freeTestUrl = match?.freeTestFile || null;
  }

  if (!freeTestUrl) return null;

  let rawData = null;
  try {
    const res = await fetch(freeTestUrl);
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    if (!text) return null;
    rawData = JSON.parse(text);
  } catch {
    return null;
  }

  if (!rawData) return null;

  const hasV2 =
    isV2TestPayload(rawData) ||
    (Array.isArray(rawData?.questions) && rawData.questions.some(isV2Question));

  let questions = [];
  let title = rawData?.title || `${course.title || 'Certificate'} — Free Practice Test`;
  let description =
    rawData?.description ||
    'Try sample certification questions immediately — no login or enrollment required.';
  let id = rawData?.id || `${course.id}-free-practice-test`;

  if (hasV2) {
    const bundle = normalizeV2TestFileBundle(rawData, {
      courseId: course.id,
      modules: [],
      existingModuleCount: 0,
      fileUrl: freeTestUrl,
    });
    const combined = [];
    const seenIds = new Set();
    for (const item of [...bundle.tests, ...bundle.moduleDrills]) {
      for (const q of item?.questions || []) {
        const key = q?.id || `${combined.length}`;
        if (!seenIds.has(key)) {
          seenIds.add(key);
          combined.push(q);
        }
      }
    }
    questions = combined;
    if (!rawData?.title && bundle.tests[0]?.title) title = bundle.tests[0].title;
    if (!rawData?.description && bundle.tests[0]?.description) {
      description = bundle.tests[0].description;
    }
    if (!rawData?.id && bundle.tests[0]?.id) id = bundle.tests[0].id;
  } else if (Array.isArray(rawData?.questions)) {
    questions = rawData.questions;
  } else if (Array.isArray(rawData)) {
    questions = rawData;
  }

  if (!questions.length) return null;

  return {
    id,
    title,
    description,
    questions,
  };
}

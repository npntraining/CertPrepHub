import fs from 'node:fs';
import path from 'node:path';

const TEST_SUBDIRS = [
  'all-domain-practise-tests',
  'all-domain-practice-tests',
  'domain-wise-practise-tests',
  'domain-wise-practice-tests',
  'full-length-mock-exams',
  'full-length-mock-tests',
  'practice-tests',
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

export function buildPublicCatalogIndex(rootDir = process.cwd()) {
  const publicCertsDir = path.join(rootDir, 'public', 'certifications');
  if (!fs.existsSync(publicCertsDir)) {
    throw new Error(`public/certifications directory not found at ${publicCertsDir}`);
  }

  const courseDirs = discoverCourseDirs(publicCertsDir);
  const courses = [];

  for (const base of courseDirs) {
    const courseJson = path.join(base, 'course.json');
    if (!fs.existsSync(courseJson)) continue;

    let courseId = path.basename(base);
    try {
      const parsed = JSON.parse(fs.readFileSync(courseJson, 'utf8'));
      if (parsed?.id) courseId = parsed.id;
    } catch {
      // Fallback to directory basename if course.json cannot be parsed yet
    }

    const relDir = path.relative(publicCertsDir, base).replaceAll('\\', '/');
    const modulesJson = path.join(base, 'modules.json');
    const testFiles = [];

    const walkTests = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkTests(full);
        } else if (entry.isFile() && entry.name.endsWith('.json')) {
          const rel = path.relative(path.join(rootDir, 'public'), full).replaceAll('\\', '/');
          testFiles.push(`/${rel}`);
        }
      }
    };

    for (const sub of TEST_SUBDIRS) {
      walkTests(path.join(base, sub));
    }
    testFiles.sort();

    const freeTestPath = path.join(base, 'free-test.json');
    const hasFreeTest =
      fs.existsSync(freeTestPath) && fs.readFileSync(freeTestPath, 'utf8').trim().length > 0;

    courses.push({
      id: courseId,
      courseFile: `/certifications/${relDir}/course.json`,
      modulesFile: fs.existsSync(modulesJson) ? `/certifications/${relDir}/modules.json` : null,
      freeTestFile: hasFreeTest ? `/certifications/${relDir}/free-test.json` : null,
      testFiles,
    });
  }

  const manifest = {
    schemaVersion: 1,
    courses,
  };

  const outPath = path.join(publicCertsDir, 'index.json');
  fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  const manifest = buildPublicCatalogIndex();
  console.log(
    `Synced public/certifications/index.json with ${manifest.courses.length} certification(s).`
  );
}

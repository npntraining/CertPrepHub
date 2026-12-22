import fs from 'node:fs';
import path from 'node:path';
import { testSchema } from '../functions/src/validators/contentSchemas.js';
import { normalizeV2TestFileBundle } from '../functions/src/validators/quizV2Adapter.js';
import { buildPublicCatalogIndex } from './sync-public-catalog.js';

function parseCliArgs(argv) {
  const args = {
    input: null,
    course: null,
    module: null,
    type: null,
    feedback: null,
    free: null,
    out: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--course' && argv[i + 1]) {
      args.course = argv[++i];
    } else if (token === '--module' && argv[i + 1]) {
      args.module = argv[++i];
    } else if (token === '--type' && argv[i + 1]) {
      args.type = argv[++i];
    } else if (token === '--feedback' && argv[i + 1]) {
      args.feedback = argv[++i];
    } else if (token === '--free' && argv[i + 1]) {
      args.free = argv[++i].toLowerCase() === 'true';
    } else if (token === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    } else if (!token.startsWith('--') && !args.input) {
      args.input = token;
    }
  }
  return args;
}

function loadCourseModules(rootDir, courseId) {
  if (!courseId) return [];
  const modPath = path.join(rootDir, 'public', 'certifications', courseId, 'modules.json');
  if (!fs.existsSync(modPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(modPath, 'utf8'));
    return Array.isArray(parsed?.modules) ? parsed.modules : [];
  } catch {
    return [];
  }
}

export function convertV2File(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const inputPath = path.resolve(rootDir, options.input);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input JSON file not found: ${inputPath}`);
  }

  const rawJson = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const stem = path.basename(inputPath, path.extname(inputPath));
  const modules = loadCourseModules(rootDir, options.course);

  const folderRoleName =
    options.type === 'mock'
      ? 'full-length-mock-exams'
      : options.type === 'domain'
      ? 'domain-wise-practise-tests'
      : 'all-domain-practise-tests';
  const syntheticFileUrl = `/certifications/${options.course || 'general'}/${folderRoleName}/${stem}.json`;

  const bundle = normalizeV2TestFileBundle(rawJson, {
    courseId: options.course || undefined,
    moduleId: options.module || undefined,
    moduleIds: options.module ? [options.module] : undefined,
    modules,
    existingModuleCount: modules.length,
    type: options.type === 'domain' ? 'practice' : options.type || undefined,
    feedbackMode: options.feedback || undefined,
    isFree: options.free !== null && options.free !== undefined ? options.free : undefined,
    baseId: stem,
    fileUrl: syntheticFileUrl,
  });
  const normalizedTests = bundle.tests.length > 0 ? bundle.tests : bundle.moduleDrills;

  if (!normalizedTests.length) {
    throw new Error('No tests or questions could be converted from the input JSON.');
  }

  const writtenFiles = [];
  for (let i = 0; i < normalizedTests.length; i += 1) {
    const candidate = normalizedTests[i];
    const parsed = testSchema.safeParse(candidate);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((iss) => `${iss.path.join('.') || 'root'}: ${iss.message}`)
        .join('; ');
      throw new Error(`Converted test "${candidate.id}" failed validation: ${issues}`);
    }

    const validatedTest = parsed.data;
    const typeDir =
      options.type === 'domain'
        ? 'domain-wise-practise-tests'
        : validatedTest.type === 'mock'
        ? 'full-length-mock-exams'
        : 'all-domain-practise-tests';
    const moduleFolder = options.module || '';

    const targetDir = options.out
      ? path.resolve(rootDir, options.out)
      : path.join(rootDir, 'public', 'certifications', validatedTest.courseId, typeDir, moduleFolder);

    fs.mkdirSync(targetDir, { recursive: true });
    const outFile = path.join(
      targetDir,
      normalizedTests.length === 1 ? `${stem}.json` : `${validatedTest.slug}.json`
    );
    fs.writeFileSync(outFile, `${JSON.stringify(validatedTest, null, 2)}\n`, 'utf8');
    writtenFiles.push(path.relative(rootDir, outFile).replaceAll('\\', '/'));
  }

  const manifest = buildPublicCatalogIndex(rootDir);
  return {
    writtenFiles,
    testCount: normalizedTests.length,
    derivedModulesCount: bundle.modules.length,
    catalogCourses: manifest.courses.length,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.input) {
    console.error(
      'Usage: npm run convert:v2 -- <input.json> --course <courseId> --module <moduleId> [--type practice|mock] [--feedback instant|afterSubmission] [--free true|false] [--out <dir>]'
    );
    process.exit(1);
  }
  try {
    const result = convertV2File(args);
    console.log(
      `Converted ${result.testCount} test(s) and refreshed public/certifications/index.json (${result.catalogCourses} certifications):`
    );
    for (const file of result.writtenFiles) {
      console.log(`  - ${file}`);
    }
  } catch (err) {
    console.error('V2 conversion failed:', err.message);
    process.exit(1);
  }
}

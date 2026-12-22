import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import { loadContentBundleFromDisk } from './validate-content.js';
import { importContentBundle } from '../functions/src/admin/contentImportService.js';

function parseArgs(argv) {
  const args = {
    dryRun: argv.includes('--dry-run'),
    emulator: argv.includes('--emulator'),
    course: null,
  };
  const courseIdx = argv.indexOf('--course');
  if (courseIdx !== -1 && argv[courseIdx + 1]) {
    args.course = argv[courseIdx + 1];
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const bundle = loadContentBundleFromDisk(process.cwd(), args.course);

  if (args.emulator) {
    process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  }

  if (!args.dryRun && !process.env.FIRESTORE_EMULATOR_HOST && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error(
      'Missing credentials: set GOOGLE_APPLICATION_CREDENTIALS or run with --emulator or --dry-run.'
    );
    process.exit(1);
  }

  let db;
  if (args.dryRun) {
    // Dry-run validates without requiring live Firestore connection when no emulator/credentials exist
    const { validateContentBundle } = await import('../functions/src/validators/contentSchemas.js');
    const result = validateContentBundle(bundle);
    console.log('Dry-run validation result:', JSON.stringify({ valid: result.valid, summary: result.summary, errors: result.errors }, null, 2));
    if (!result.valid) process.exit(1);
    return;
  }

  if (getApps().length === 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || 'demo-exam-platform';
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
      const sa = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
      initializeApp({ credential: cert(sa), projectId });
    } else {
      initializeApp({ projectId });
    }
  }

  db = getFirestore();
  const result = await importContentBundle(db, bundle, {
    actorId: 'cli-import-script',
    dryRun: args.dryRun,
  });

  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});

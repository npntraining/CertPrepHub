import fs from 'node:fs';
import path from 'node:path';

const distDir = path.join(process.cwd(), 'dist');

if (!fs.existsSync(distDir)) {
  console.error('Build verification failed: dist/ does not exist. Run npm run build first.');
  process.exit(1);
}

const requiredPublicFiles = ['categories.json', 'platform-settings.json', 'certifications/index.json'];
for (const rel of requiredPublicFiles) {
  const target = path.join(distDir, rel);
  if (!fs.existsSync(target)) {
    console.error(`Build verification failed: missing expected public asset ${rel} in dist/`);
    process.exit(1);
  }
}

const forbiddenSecretPatterns = [
  'privateAnswerKeys',
  'BEGIN PRIVATE KEY',
  'cli-seed-admin',
  'RAZORPAY_KEY_SECRET',
  'FIREBASE_SERVICE_ACCOUNT_JSON',
];

function scanBundleCode(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanBundleCode(full);
    } else if (/\.(js|html|css)$/i.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      for (const pattern of forbiddenSecretPatterns) {
        if (text.includes(pattern)) {
          console.error(`Build verification failed: forbidden pattern "${pattern}" found in ${full}`);
          process.exit(1);
        }
      }
    }
  }
}

scanBundleCode(distDir);
console.log('Build verification passed: public catalog assets present in dist/ and no secrets leaked in bundle code.');

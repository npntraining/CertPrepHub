# CertPrepHub — Production-Ready Online Test & Examination Platform

A full-stack, JSON-driven online certification practice and examination platform built with **React**, **Vite**, **Tailwind CSS**, and **Firebase** (Authentication, Cloud Firestore, Cloud Functions v2, Security Rules, App Check, and Hosting).

## Key Capabilities

- **100% JSON-Driven Content Hierarchy**: `Category → Course → Module → Test → Questions` stored in `public/` (`public/categories.json`, `public/platform-settings.json`, `public/courses/`), schema-validated with Zod, indexed by `npm run sync:catalog`, and loaded dynamically by the catalog or imported server-side into Firestore without modifying application code.
- **9 Question Types & Rich Rendering**: Single-choice, multiple-choice, true/false, fill-in-the-blank, code-based MCQ, scenario, image-based (with zoom), passage-based, and matching — supporting Markdown, GFM tables, SQL/Python/JSON blocks, and KaTeX mathematical expressions with XSS-safe rendering.
- **Mandatory Individual Enrollment**: Server-enforced enrollment validation via Cloud Functions with deterministic transaction locks preventing duplicate enrollments.
- **Server-Authoritative Examination Engine**: Pinned test versions, server-seeded question/option ordering, periodic server-time reconciliation, offline detection & autosave queue, instant-feedback locking for drills, and idempotent server-side scoring with negative marking.
- **Role-Based Portals**: Public catalog, Student Portal (10 routes), Distraction-free Examination Engine, Result & Answer Review dashboards (Recharts), and Protected Administrator Portal (14 routes, custom claims RBAC, JSON dry-run/publish/rollback, CSV reports, audit logs).

## Quick Start

```bash
npm install
npm --prefix functions install
cp .env.example .env
npm run validate:content
npm run dev
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Firebase project setup, emulator execution, and deployment commands.

## Available Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run lint` | Run ESLint across `src/`, `functions/`, `scripts/`, `tests/` |
| `npm run test` | Run Vitest unit & integration tests |
| `npm run test:rules` | Run `@firebase/rules-unit-testing` against Firestore Emulator |
| `npm run test:e2e` | Run Playwright responsive & routing suite |
| `npm run sync:catalog` | Generate `public/courses/index.json` manifest from `public/courses/` |
| `npm run validate:content` | Validate all `public/` JSON catalog files and cross-references |
| `npm run import:content:dry` | Dry-run JSON content import |
| `npm run import:content` | Import validated JSON content into Firestore |
| `npm run seed:admin` | Assign Firebase custom claims (`admin: true`) to an admin account |
| `npm run build` | Build production Vite bundle into `dist/` |
| `npm run verify:build` | Verify `dist/` includes public catalog assets and leaks no private keys |

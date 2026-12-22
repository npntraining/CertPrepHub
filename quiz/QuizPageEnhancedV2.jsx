import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import "../styles/QuizPageEnhanced.css";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

/* ═══════════════════════════════════════════════════════════════════════════
   Standalone ExamPage-inspired CSS (scoped under .ep-page so zero changes to
   QuizPageEnhanced.css and zero Tailwind / CertPrepHub imports are required)
   ═══════════════════════════════════════════════════════════════════════════ */
const EXAM_PAGE_CSS = `
.ep-page {
  --ep-primary: #4f46e5;
  --ep-primary-hover: #4338ca;
  --ep-primary-soft: #eef2ff;
  --ep-primary-border: #c7d2fe;
  --ep-success: #16a34a;
  --ep-success-hover: #15803d;
  --ep-success-soft: #ecfdf5;
  --ep-success-border: #a7f3d0;
  --ep-danger: #dc2626;
  --ep-danger-soft: #fef2f2;
  --ep-danger-border: #fecaca;
  --ep-warning: #f59e0b;
  --ep-warning-soft: #fffbeb;
  --ep-warning-border: #fde68a;
  --ep-bg: #f8fafc;
  --ep-surface: #ffffff;
  --ep-surface-muted: #f8fafc;
  --ep-border: #e2e8f0;
  --ep-border-strong: #cbd5e1;
  --ep-text: #0f172a;
  --ep-text-muted: #475569;
  --ep-text-subtle: #64748b;
  --ep-shadow-card: 0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 14px rgba(15, 23, 42, 0.04);

  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--ep-bg);
  color: var(--ep-text);
  font-family: "Inter", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  line-height: 1.5;
  box-sizing: border-box;
}
.ep-page *, .ep-page *::before, .ep-page *::after { box-sizing: border-box; }

.ep-container {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 16px;
}
@media (min-width: 640px) { .ep-container { padding: 0 24px; } }

/* ── Sticky White Top Bar ── */
.ep-header {
  position: sticky;
  top: 0;
  z-index: 30;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--ep-border);
}
.ep-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
}
.ep-header-left { min-width: 0; flex: 1; }
.ep-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--ep-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (min-width: 640px) { .ep-title { font-size: 16px; } }
.ep-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--ep-text-subtle);
  font-variant-numeric: tabular-nums;
}
.ep-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.ep-progress-track {
  width: 100%;
  height: 4px;
  background: #f1f5f9;
  overflow: hidden;
}
.ep-progress-fill {
  height: 100%;
  background: var(--ep-primary);
  transition: width 260ms ease;
}

/* ── Timer & Badges ── */
.ep-timer {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--ep-border);
  background: #f1f5f9;
  color: var(--ep-text);
  font-family: ui-monospace, "DM Mono", SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.ep-timer--warn {
  background: var(--ep-warning-soft);
  border-color: var(--ep-warning-border);
  color: #92400e;
}
.ep-timer--danger {
  background: var(--ep-danger-soft);
  border-color: var(--ep-danger-border);
  color: #b91c1c;
  animation: ep-pulse 1s infinite;
}
@keyframes ep-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }

.ep-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}
.ep-badge--primary { background: var(--ep-primary-soft); color: #3730a3; border: 1px solid var(--ep-primary-border); }
.ep-badge--info { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
.ep-badge--success { background: var(--ep-success-soft); color: #166534; border: 1px solid var(--ep-success-border); }
.ep-badge--warning { background: var(--ep-warning-soft); color: #92400e; border: 1px solid var(--ep-warning-border); }
.ep-badge--danger { background: var(--ep-danger-soft); color: #991b1b; border: 1px solid var(--ep-danger-border); }
.ep-badge--neutral { background: #f1f5f9; color: var(--ep-text-muted); border: 1px solid var(--ep-border); }

/* ── Buttons ── */
.ep-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 150ms, border-color 150ms, color 150ms, box-shadow 150ms;
  white-space: nowrap;
}
.ep-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.ep-btn:focus-visible { outline: 2px solid var(--ep-primary); outline-offset: 2px; }
.ep-btn--sm { min-height: 34px; padding: 6px 12px; font-size: 12px; }
.ep-btn--lg { min-height: 44px; padding: 10px 20px; font-size: 14px; }
.ep-btn--full { width: 100%; }
.ep-btn--primary { background: var(--ep-primary); color: #fff; }
.ep-btn--primary:hover:not(:disabled) { background: var(--ep-primary-hover); }
.ep-btn--success { background: var(--ep-success); color: #fff; }
.ep-btn--success:hover:not(:disabled) { background: var(--ep-success-hover); }
.ep-btn--secondary { background: #fff; color: #334155; border-color: var(--ep-border-strong); }
.ep-btn--secondary:hover:not(:disabled) { background: #f8fafc; color: var(--ep-text); }
.ep-btn--icon { padding: 6px 10px; }

/* ── Cards ── */
.ep-card {
  background: var(--ep-surface);
  border: 1px solid var(--ep-border);
  border-radius: 16px;
  padding: 18px;
  box-shadow: var(--ep-shadow-card);
}
@media (min-width: 640px) { .ep-card { padding: 20px 22px; } }
.ep-card--intro { max-width: 760px; width: 100%; margin: 28px auto; padding: 24px 28px; }
.ep-card--review-hero { text-align: center; }

/* ── Main 2-Column Exam Grid ── */
.ep-main {
  flex: 1;
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 16px 0 92px;
}
@media (min-width: 1024px) {
  .ep-main { padding: 16px 0 28px; }
}
.ep-content-col {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ep-aside {
  display: none;
  width: 288px;
  flex-shrink: 0;
}
@media (min-width: 1024px) { .ep-aside { display: block; } }
.ep-palette-card {
  position: sticky;
  top: 84px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ep-palette-heading {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--ep-text);
}

/* ── Question Palette (5-Column Grid + Corner Badges + Legend) ── */
.ep-palette-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}
.ep-p-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
  border-radius: 8px;
  border: 1px solid var(--ep-border-strong);
  background: #fff;
  color: #334155;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: transform 120ms, box-shadow 120ms;
}
.ep-p-tile:hover { transform: translateY(-1px); }
.ep-p-tile--answered { background: #059669; border-color: #059669; color: #fff; }
.ep-p-tile--not_answered { background: #fef2f2; border-color: #fca5a5; color: #b91c1c; }
.ep-p-tile--marked { background: #f59e0b; border-color: #f59e0b; color: #fff; }
.ep-p-tile--answered_marked {
  background: var(--ep-primary);
  border-color: var(--ep-primary);
  color: #fff;
  box-shadow: 0 0 0 2px #fbbf24;
}
.ep-p-tile--not_visited { background: #fff; border-color: #cbd5e1; color: #334155; }
.ep-p-tile--current {
  box-shadow: 0 0 0 2px #fff, 0 0 0 4px #0f172a;
  transform: scale(1.04);
  z-index: 1;
}
.ep-p-symbol {
  position: absolute;
  top: -5px;
  right: -5px;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #fff;
  color: #0f172a;
  font-size: 9px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.2);
}

.ep-legend {
  border-top: 1px solid var(--ep-border);
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 12px;
}
.ep-legend-title { margin: 0 0 2px; font-weight: 700; color: #334155; }
.ep-legend-row { display: flex; align-items: center; gap: 8px; color: var(--ep-text-muted); }
.ep-legend-chip {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  border: 1px solid;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

/* ── Question Card Contents (Compact Balanced Spacing) ── */
.ep-q-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--ep-border);
  padding-bottom: 10px;
  margin-bottom: 14px;
}
.ep-q-header-left { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ep-q-number { font-size: 14px; font-weight: 700; color: var(--ep-text); }
.ep-q-marks { font-size: 12px; font-weight: 600; color: var(--ep-text-muted); font-variant-numeric: tabular-nums; }

.ep-prompt { font-size: 15px; color: var(--ep-text); line-height: 1.55; margin: 0 0 14px; }
.ep-prompt p { margin: 0 0 8px; }
.ep-prompt p:last-child { margin-bottom: 0; }
.ep-prompt ul { margin: 4px 0 8px; padding-left: 20px; }
.ep-prompt li { margin: 3px 0; }

.ep-code-pre {
  background: #0f172a;
  color: #e2e8f0;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #1e293b;
  font-family: ui-monospace, "Fira Code", "Cascadia Code", SFMono-Regular, monospace;
  font-size: 13px;
  line-height: 1.7;
  overflow-x: auto;
  white-space: pre;
  margin: 0 0 14px;
}
.ep-code-pre--wrap { white-space: pre-wrap; line-height: 2.1; overflow: visible; }
.ep-highlighted-code { margin: 12px 0 16px; }
.ep-code-language { display: inline-block; padding: 4px 9px; border: 1px solid #334155; border-bottom: 0; border-radius: 8px 8px 0 0; background: #1e293b; color: #cbd5e1; font: 600 10px/1.4 ui-monospace, monospace; letter-spacing: .08em; }
.ep-highlighted-code .ep-code-pre { border-top-left-radius: 0; margin-bottom: 0; }
.ep-syntax-keyword { color: #93c5fd; font-weight: 600; }
.ep-syntax-string { color: #86efac; }
.ep-syntax-number { color: #fcd34d; }
.ep-syntax-comment { color: #94a3b8; font-style: italic; }
.ep-syntax-operator { color: #f9a8d4; }

.ep-coding-editor {
  width: 100%;
  min-height: 130px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #334155;
  background: #0f172a;
  color: #f1f5f9;
  font-family: ui-monospace, "Fira Code", SFMono-Regular, monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  outline: none;
}
.ep-coding-editor:focus { border-color: #6366f1; box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.25); }

.ep-field-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ep-text-subtle);
  margin: 0 0 6px;
}

.ep-hint {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--ep-warning-soft);
  border: 1px solid var(--ep-warning-border);
  font-size: 13px;
  color: #78350f;
}

/* ── Option Rows (Compact ExamPage Style with A/B/C/D Badges) ── */
.ep-options { display: flex; flex-direction: column; gap: 8px; }
.ep-option {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--ep-border);
  background: #fff;
  color: #1e293b;
  font-family: inherit;
  font-size: 14px;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms, background 140ms, box-shadow 140ms;
}
.ep-option:hover:not(:disabled) { border-color: #cbd5e1; background: #f8fafc; }
.ep-option:disabled { cursor: not-allowed; opacity: 0.85; }
.ep-option--selected {
  border-color: var(--ep-primary);
  background: rgba(238, 242, 255, 0.72);
  box-shadow: 0 0 0 1px var(--ep-primary);
}
.ep-option--correct {
  border-color: var(--ep-success);
  background: var(--ep-success-soft);
  color: #065f46;
}
.ep-option--incorrect {
  border-color: var(--ep-danger);
  background: var(--ep-danger-soft);
  color: #991b1b;
}
.ep-option-radio {
  margin-top: 3px;
  width: 16px;
  height: 16px;
  accent-color: var(--ep-primary);
  flex-shrink: 0;
}
.ep-option-letter {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: #f1f5f9;
  color: var(--ep-text-muted);
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.ep-option--selected .ep-option-letter { background: var(--ep-primary); color: #fff; }
.ep-option--correct .ep-option-letter { background: var(--ep-success); color: #fff; }
.ep-option--incorrect .ep-option-letter { background: var(--ep-danger); color: #fff; }
.ep-option-text { flex: 1; min-width: 0; white-space: pre-wrap; word-break: break-word; }

/* ── Fill-in-Blank & Drag-Fill-Blank ── */
.ep-blank-input {
  display: inline-block;
  min-width: 120px;
  max-width: 100%;
  margin: 0 4px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid #60a5fa;
  background: #1e293b;
  color: #bfdbfe;
  font-family: inherit;
  font-size: inherit;
  outline: none;
}
.ep-blank-input:focus { border-color: #38bdf8; box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.25); }
.ep-drop-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 104px;
  padding: 2px 10px;
  margin: 0 4px;
  border-radius: 6px;
  border: 1.5px dashed #fbbf24;
  background: rgba(251, 191, 36, 0.14);
  color: #fde68a;
  font-size: 0.9em;
  font-weight: 600;
  vertical-align: middle;
  cursor: pointer;
}
.ep-drop-slot--filled {
  border-style: solid;
  border-color: #818cf8;
  background: var(--ep-primary);
  color: #fff;
  cursor: grab;
}
.ep-drop-select {
  margin: 0 4px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid #64748b;
  background: #1e293b;
  color: #fde68a;
  font-family: inherit;
  font-size: 0.92em;
  font-weight: 600;
  outline: none;
}
.ep-drop-select:focus { border-color: #818cf8; }
.ep-drag-bank {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--ep-border);
  background: #f8fafc;
}
.ep-drag-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; min-height: 38px; }
.ep-drag-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 10px;
  border: 1px solid var(--ep-primary-border);
  background: #fff;
  color: #3730a3;
  font-family: ui-monospace, "Fira Code", SFMono-Regular, monospace;
  font-size: 13px;
  font-weight: 600;
  cursor: grab;
}
.ep-drag-chip:hover:not(:disabled) { background: var(--ep-primary-soft); border-color: #818cf8; }
.ep-drag-chip:disabled { opacity: 0.5; cursor: not-allowed; }

/* ── Desktop & Mobile Action Bars ── */
.ep-desktop-actions {
  display: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
@media (min-width: 1024px) { .ep-desktop-actions { display: flex; } }
.ep-action-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

.ep-mobile-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  background: #fff;
  border-top: 1px solid var(--ep-border);
  box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.08);
  padding: 10px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
@media (min-width: 1024px) { .ep-mobile-bar { display: none; } }

.ep-mobile-only { display: inline-flex; }
.ep-desktop-submit { display: none; }
@media (min-width: 640px) { .ep-desktop-submit { display: inline-flex; } }
@media (min-width: 1024px) { .ep-mobile-only { display: none; } }

/* ── Feedback Banner ── */
.ep-feedback {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid;
  font-size: 13px;
}
.ep-feedback--correct { background: var(--ep-success-soft); border-color: var(--ep-success-border); color: #064e3b; }
.ep-feedback--incorrect { background: var(--ep-danger-soft); border-color: var(--ep-danger-border); color: #7f1d1d; }
.ep-feedback-title { margin: 0 0 6px; font-size: 14px; font-weight: 700; }
.ep-feedback-answer {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid var(--ep-success-border);
  color: #065f46;
  font-weight: 600;
  white-space: pre-wrap;
}
.ep-feedback-exp {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(15, 23, 42, 0.08);
  color: #1e293b;
  line-height: 1.55;
}

/* ── Mobile Drawer & Modals ── */
.ep-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(2, 6, 23, 0.55);
  backdrop-filter: blur(2px);
  padding: 16px;
}
.ep-drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: flex-end;
  background: rgba(2, 6, 23, 0.5);
  backdrop-filter: blur(2px);
}
.ep-drawer {
  width: 288px;
  max-width: 86vw;
  height: 100%;
  background: #fff;
  box-shadow: -8px 0 32px rgba(15, 23, 42, 0.16);
  display: flex;
  flex-direction: column;
}
.ep-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid var(--ep-border);
  font-weight: 700;
}
.ep-drawer-body { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; }

.ep-modal {
  width: 100%;
  max-width: 480px;
  background: #fff;
  border: 1px solid var(--ep-border);
  border-radius: 16px;
  box-shadow: 0 20px 48px rgba(15, 23, 42, 0.22);
  overflow: hidden;
}
.ep-modal-header { padding: 16px 20px; border-bottom: 1px solid var(--ep-border); }
.ep-modal-title { margin: 0; font-size: 17px; font-weight: 700; color: var(--ep-text); }
.ep-modal-desc { margin: 4px 0 0; font-size: 13px; color: var(--ep-text-muted); }
.ep-modal-body { padding: 16px 20px; }
.ep-modal-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--ep-border);
  background: #f8fafc;
}
.ep-summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center; }
.ep-summary-cell { padding: 10px 8px; border-radius: 10px; border: 1px solid var(--ep-border); }
.ep-summary-cell strong { display: block; font-size: 18px; font-variant-numeric: tabular-nums; }
.ep-summary-cell span { font-size: 11px; font-weight: 600; }

/* ── Toast / Warning ── */
.ep-toast {
  position: fixed;
  top: 72px;
  right: 16px;
  z-index: 45;
  padding: 10px 14px;
  border-radius: 10px;
  background: #fffbeb;
  border: 1px solid #fcd34d;
  color: #92400e;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14);
}
.ep-toast--urgent { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }

/* ── Google Doc Embed ── */
.ep-gdoc-frame {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--ep-border);
  overflow: hidden;
  background: #fff;
  margin-bottom: 14px;
}
.ep-gdoc-frame iframe { width: 100%; height: 420px; border: 0; display: block; }

/* ── Review Stats ── */
.ep-review-stack { max-width: 900px; width: 100%; margin: 20px auto 40px; display: flex; flex-direction: column; gap: 16px; }
.ep-review-ring {
  width: 116px;
  height: 116px;
  border-radius: 9999px;
  margin: 16px auto;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.ep-review-ring::after {
  content: "";
  position: absolute;
  inset: 10px;
  border-radius: 9999px;
  background: #fff;
}
.ep-review-ring span { position: relative; z-index: 1; font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums; }
.ep-review-stats { display: flex; flex-wrap: wrap; justify-content: center; gap: 24px; margin-top: 16px; }
.ep-review-stat-val { margin: 0; font-size: 22px; font-weight: 800; font-variant-numeric: tabular-nums; }
.ep-review-stat-lbl { margin: 2px 0 0; font-size: 12px; color: var(--ep-text-subtle); font-weight: 600; }
.ep-center { min-height: 60vh; display: flex; align-items: center; justify-content: center; color: var(--ep-text-muted); font-size: 14px; }
`;

const CODE_LIKE_TYPES = ["coding", "fill-in-blank", "drag-fill-blank"];

const PALETTE_STATE_META = {
  answered: { label: "Answered", symbol: "✓", cls: "ep-p-tile--answered" },
  not_answered: { label: "Not Answered", symbol: "—", cls: "ep-p-tile--not_answered" },
  marked: { label: "Marked for Review", symbol: "⚑", cls: "ep-p-tile--marked" },
  answered_marked: { label: "Answered & Marked", symbol: "★", cls: "ep-p-tile--answered_marked" },
  not_visited: { label: "Not Visited", symbol: "○", cls: "ep-p-tile--not_visited" },
};

/* ── Minimal inline SVG icons (zero external icon library dependency) ── */
function Icon({ name }) {
  const props = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    style: { flexShrink: 0 },
  };
  switch (name) {
    case "left":
      return <svg {...props}><path d="m15 18-6-6 6-6" /></svg>;
    case "right":
      return <svg {...props}><path d="m9 18 6-6-6-6" /></svg>;
    case "eraser":
      return <svg {...props}><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" /><path d="M22 21H7" /><path d="m5 11 9 9" /></svg>;
    case "flag":
      return <svg {...props}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" x2="4" y1="22" y2="15" /></svg>;
    case "grid":
      return <svg {...props}><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></svg>;
    case "send":
      return <svg {...props}><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>;
    case "clock":
      return <svg {...props}><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>;
    case "close":
      return <svg {...props}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>;
    case "check":
      return <svg {...props}><polyline points="20 6 9 17 4 12" /></svg>;
    default:
      return null;
  }
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isDragModeEnabled(question) {
  if (typeof question?.dragisEnabled === "boolean") return question.dragisEnabled;
  return question?.isDragEnabled === true;
}

function getFillTemplate(question) {
  if (!question) return "";
  if (question.type === "fill-in-blank") {
    return (
      question.code ||
      question.codeTemplate ||
      String(question.question || "").replace(/______/g, "___")
    );
  }
  if (question.type === "drag-fill-blank") {
    return question.codeTemplate || question.code || "";
  }
  return "";
}

function getBlankCount(question) {
  const templ = getFillTemplate(question);
  return (templ.match(/___/g) || []).length;
}

function getGoogleDocPreviewUrl(docUrl) {
  try {
    const url = new URL(String(docUrl || "").trim());
    if (url.protocol !== "https:" || url.hostname !== "docs.google.com") return null;

    const pub = url.pathname.match(/^\/document\/d\/e\/([A-Za-z0-9_-]+)/);
    if (pub) return `https://docs.google.com/document/d/e/${pub[1]}/pub?embedded=true`;

    const reg = url.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)/);
    return reg ? `https://docs.google.com/document/d/${reg[1]}/preview` : null;
  } catch {
    return null;
  }
}

function GoogleDocQuestionEmbed({ url, questionNumber }) {
  const previewUrl = getGoogleDocPreviewUrl(url);
  if (!previewUrl) {
    return (
      <div className="ep-feedback ep-feedback--incorrect" role="alert">
        Add a valid Google Docs document link to this question&apos;s JSON <code>question</code> field.
      </div>
    );
  }
  return (
    <div className="ep-gdoc-frame">
      <iframe
        src={previewUrl}
        title={`Google Doc for question ${questionNumber}`}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

function ReferenceModal({ url, onClose }) {
  if (!url) return null;
  const embedUrl = getGoogleDocPreviewUrl(url) || url;

  return (
    <div
      className="ep-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Reference document"
      onClick={onClose}
    >
      <div
        className="ep-modal"
        style={{ maxWidth: 900, height: "85vh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="ep-modal-header"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
        >
          <h3 className="ep-modal-title">Reference Document</h3>
          <button
            type="button"
            className="ep-btn ep-btn--secondary ep-btn--sm"
            onClick={onClose}
            aria-label="Close reference modal"
          >
            <Icon name="close" />
          </button>
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <iframe
            src={embedUrl}
            title="Reference Document"
            style={{ width: "100%", height: "100%", border: 0 }}
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>
    </div>
  );
}

function parseQuestionBlocks(text) {
  const normalized = String(text ?? "")
    .replace(/\\n/g, "\n")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!normalized) return [];

  const blocks = [];
  for (const rawBlock of normalized.split(/\n\s*\n/)) {
    const lines = rawBlock
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    let paragraphLines = [];
    let listItems = [];

    const flushParagraph = () => {
      if (paragraphLines.length > 0) {
        blocks.push({ type: "paragraph", text: paragraphLines.join("\n") });
        paragraphLines = [];
      }
    };
    const flushList = () => {
      if (listItems.length > 0) {
        blocks.push({ type: "list", items: listItems });
        listItems = [];
      }
    };

    for (const line of lines) {
      if (/^[-•*]\s+/.test(line)) {
        flushParagraph();
        listItems.push(line.replace(/^[-•*]\s+/, ""));
      } else {
        flushList();
        paragraphLines.push(line);
      }
    }
    flushParagraph();
    flushList();
  }
  return blocks;
}

function HighlightedCode({ code, language = "" }) {
  const tokenPattern = /(\/\*[\s\S]*?\*\/|--[^\n]*|#[^\n]*|\/\/[^\n]*|\b(?:SELECT|FROM|WHERE|AS|CREATE|OR|REFRESH|STREAMING|TABLE|INSERT|INTO|UPDATE|DELETE|JOIN|ON|AND|OR|NOT|NULL|TRUE|FALSE|GROUP|BY|ORDER|LIMIT|DISTINCT|WITH|CASE|WHEN|THEN|ELSE|END|USING|FORMAT|JSON|INCREMENTAL|OVER|PARTITION|BY|def|return|import|from|class|if|else|elif|for|in|with|as|try|except|pass|lambda|print)\b|\b\d+(?:\.\d+)?\b|'(?:[^']*)'|\"(?:[^\"]*)\"|[A-Za-z_][\w]*(?=\s*\()|[=<>!]+|[{}()[\].,;:+*/%-])/gi;
  const parts = [];
  let lastIndex = 0;
  for (const match of String(code ?? "").matchAll(tokenPattern)) {
    if (match.index > lastIndex) parts.push(code.slice(lastIndex, match.index));
    const token = match[0];
    let className = "ep-syntax-operator";
    if (/^(--|#|\/\*|\/\/)/.test(token)) className = "ep-syntax-comment";
    else if (/^['\"]/.test(token)) className = "ep-syntax-string";
    else if (/^\d/.test(token)) className = "ep-syntax-number";
    else if (/^[A-Za-z_]/.test(token)) className = "ep-syntax-keyword";
    parts.push(<span className={className} key={`${match.index}-${token}`}>{token}</span>);
    lastIndex = match.index + token.length;
  }
  if (lastIndex < String(code ?? "").length) parts.push(String(code).slice(lastIndex));
  return (
    <div className="ep-highlighted-code">
      {language && <div className="ep-code-language">{language.toUpperCase()}</div>}
      <pre className="ep-code-pre"><code>{parts}</code></pre>
    </div>
  );
}

function FormattedQuestionPrompt({ text, highlightCode = false }) {
  const normalized = String(text ?? "").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  const fencedParts = normalized.split(/```([\w+-]*)\n?([\s\S]*?)```/g);
  if (highlightCode && fencedParts.length > 1) {
    const content = [];
    for (let i = 0; i < fencedParts.length; i += 3) {
      if (fencedParts[i]?.trim()) content.push(<FormattedQuestionPrompt key={`text-${i}`} text={fencedParts[i]} />);
      if (i + 1 < fencedParts.length) content.push(<HighlightedCode key={`code-${i}`} language={fencedParts[i + 1]} code={fencedParts[i + 2]} />);
    }
    return <div className="ep-prompt">{content}</div>;
  }
  const blocks = parseQuestionBlocks(normalized);
  if (blocks.length === 0) return null;
  return (
    <div className="ep-prompt">
      {blocks.map((block, idx) => block.type === "list" ? (
        <ul key={idx}>{block.items.map((item, itemIdx) => <li key={itemIdx}>{item}</li>)}</ul>
      ) : <p key={idx} style={{ whiteSpace: "pre-wrap" }}>{block.text}</p>)}
    </div>
  );
}

function evaluateQuestion(q, qIdx, draft, dragPool = [], defaultPoints = 1) {
  const points = parseFloat(q?.points ?? q?.marks ?? defaultPoints);
  const safePoints = Number.isFinite(points) ? points : 1;
  const correctAnswer = q?.answer ?? q?.correctAnswers ?? [];
  const correctText = q?.type === "matching"
    ? (q.correctAnswers || []).map((pair) => {
        const [leftId, rightId] = String(pair).split(":");
        const left = (q.leftItems || []).find((item) => item.id === leftId)?.text || leftId;
        const right = (q.rightItems || []).find((item) => item.id === rightId)?.text || rightId;
        return `${left} → ${right}`;
      }).join("; ")
    : Array.isArray(correctAnswer) ? correctAnswer.join(", ") : String(correctAnswer ?? "");
  const referenceLink = q?.referenceLink || q?.refrenceLink || null;
  const d = draft || {};

  let isAnswered = false;
  let isCorrect = false;
  let selectedText = "";

  if (q?.type === "coding") {
    const userCode = String(d.codeInput || "").trim();
    isAnswered = userCode.length > 0;
    selectedText = userCode;
    isCorrect = isAnswered && userCode === String(q.answer ?? "").trim();
  } else if (q?.type === "fill-in-blank") {
    const blankCount = getBlankCount(q);
    const inputs = Array.isArray(d.blankInputs) ? d.blankInputs : Array(blankCount).fill("");
    isAnswered = blankCount > 0 && inputs.length === blankCount && inputs.every((v) => String(v || "").trim().length > 0);
    const trimmed = inputs.map((v) => String(v || "").trim());
    selectedText = trimmed.join(", ");
    const expected = (Array.isArray(q.answer) ? q.answer : [q.answer]).map((a) => String(a ?? "").trim());
    isCorrect = isAnswered && trimmed.length === expected.length && trimmed.every((v, i) => v === expected[i]);
  } else if (q?.type === "drag-fill-blank") {
    const blankCount = getBlankCount(q);
    const slots = Array.isArray(d.dropSlots) ? d.dropSlots : Array(blankCount).fill(null);
    isAnswered = blankCount > 0 && slots.length === blankCount && slots.every((s) => s !== null && s !== undefined);
    const chosen = slots.map((id) => {
      const chip = dragPool.find((c) => c.id === id);
      return chip ? chip.text.trim() : "";
    });
    selectedText = chosen.join(", ");
    const expected = (Array.isArray(q.answer) ? q.answer : [q.answer]).map((a) => String(a ?? "").trim());
    isCorrect = isAnswered && chosen.length === expected.length && chosen.every((v, i) => v === expected[i]);
  } else if (q?.type === "matching") {
    const matching = d.matching && typeof d.matching === "object" ? d.matching : {};
    const leftItems = Array.isArray(q.leftItems) ? q.leftItems : [];
    const expectedPairs = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
    const expected = Object.fromEntries(expectedPairs.map((pair) => {
      const [leftId, rightId] = String(pair).split(":");
      return [leftId, rightId];
    }));
    isAnswered = leftItems.length > 0 && leftItems.every((item) => matching[item.id]);
    selectedText = leftItems.map((item) => `${item.text}: ${(q.rightItems || []).find((r) => r.id === matching[item.id])?.text || ""}`).join("; ");
    isCorrect = isAnswered && leftItems.every((item) => matching[item.id] === expected[item.id]);
  } else if (q?.type === "multiple_choice") {
    const selected = Array.isArray(d.selected) ? d.selected : [];
    const expected = Array.isArray(correctAnswer) ? correctAnswer : [correctAnswer];
    isAnswered = selected.length > 0;
    selectedText = selected.join(", ");
    isCorrect = isAnswered && selected.length === expected.length && expected.every((value) => selected.includes(value));
  } else {
    isAnswered = d.selected !== null && d.selected !== undefined && d.selected !== "";
    selectedText = isAnswered ? String(d.selected) : "";
    isCorrect = isAnswered && (Array.isArray(correctAnswer) ? correctAnswer.includes(d.selected) : d.selected === correctAnswer);
  }

  return {
    isAnswered,
    isCorrect,
    selectedText,
    correctText,
    points: safePoints,
    earnedPoints: isCorrect ? safePoints : 0,
    referenceLink,
    questionNumber: qIdx + 1,
    question: q?.question,
    questionType: q?.type,
    code: q?.code || null,
    explanation: q?.explanation || "",
    isCoding: CODE_LIKE_TYPES.includes(q?.type),
  };
}

function ExamPalettePanel({ questions, currentQ, getQuestionState, onSelect, onSubmit }) {
  return (
    <>
      <div className="ep-palette-grid" role="navigation" aria-label="Question palette">
        {questions.map((_, idx) => {
          const state = getQuestionState(idx);
          const meta = PALETTE_STATE_META[state] || PALETTE_STATE_META.not_visited;
          const isCurrent = idx === currentQ;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Question ${idx + 1}: ${meta.label}${isCurrent ? " (Current)" : ""}`}
              aria-current={isCurrent ? "step" : undefined}
              className={`ep-p-tile ${meta.cls} ${isCurrent ? "ep-p-tile--current" : ""}`}
            >
              <span>{idx + 1}</span>
              <span className="ep-p-symbol" aria-hidden="true">{meta.symbol}</span>
            </button>
          );
        })}
      </div>

      <div className="ep-legend">
        <p className="ep-legend-title">Status Legend</p>
        {Object.entries(PALETTE_STATE_META).map(([key, meta]) => (
          <div key={key} className="ep-legend-row">
            <span className={`ep-legend-chip ${meta.cls}`}>{meta.symbol}</span>
            <span>{meta.label}</span>
          </div>
        ))}
      </div>

      <button type="button" className="ep-btn ep-btn--success ep-btn--full" onClick={onSubmit}>
        <Icon name="send" />
        Submit Test
      </button>
    </>
  );
}

export default function QuizPage(props) {
  const { program_name, course_name, quiz_file_name, id: paramId } = useParams();
  const location = useLocation();
  const id = props?.id ?? paramId;

  const urlMode = new URLSearchParams(location.search).get("mode");
  const isPracticeMode = (props?.mode ?? urlMode) === "practice";

  const [module, setModule] = useState(null);
  const [quizStarted, setQuizStarted] = useState(false);
  const [currentQ, setCurrentQ] = useState(0);

  // Per-question persistent state (supports free Previous/Next/Palette jumping)
  const [draftResponses, setDraftResponses] = useState({});
  const [dragPoolsByQ, setDragPoolsByQ] = useState({});
  const [markedSet, setMarkedSet] = useState(() => new Set());
  const [visitedSet, setVisitedSet] = useState(() => new Set([0]));
  const [practiceResultsMap, setPracticeResultsMap] = useState({});

  const [totalTime, setTotalTime] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isReview, setIsReview] = useState(false);
  const [activeFilter, setActiveFilter] = useState("all");
  const [showConfirm, setShowConfirm] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [timeWarning, setTimeWarning] = useState(null);
  const [shownWarnings, setShownWarnings] = useState(() => new Set());
  const [referenceModalUrl, setReferenceModalUrl] = useState(null);

  const [priorScore, setPriorScore] = useState(null);
  const [priorScoreChecked, setPriorScoreChecked] = useState(false);
  const isRetake = !isPracticeMode && !!priorScore;
  const effectivePracticeMode = isPracticeMode || isRetake;

  const quizJsonPath =
    props?.quizPath ??
    (program_name
      ? `/mcqs/${program_name}/${course_name}/${quiz_file_name}.json`
      : "/questions.json");

  useEffect(() => {
    if (!referenceModalUrl) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setReferenceModalUrl(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [referenceModalUrl]);

  useEffect(() => {
    if (!id) return;
    fetch(quizJsonPath)
      .then((r) => r.json())
      .then((data) => {
        let mod = null;
        const mid = parseInt(id, 10);
        if (Array.isArray(data.modules)) {
          // Accept either the module's explicit ID or its 1-based position in the JSON.
          mod = data.modules.find((m) => Number(m.id) === mid) || data.modules[mid - 1] || null;
          if (mod) {
            mod = {
              ...mod,
              questions: (mod.questions || []).map((question) => {
                const options = Array.isArray(question.options)
                  ? question.options.map((option) => typeof option === "object" ? String(option.text ?? option.id ?? "") : String(option))
                  : [];
                const answerIds = question.correctAnswers ?? question.answer ?? [];
                const answerValues = (Array.isArray(answerIds) ? answerIds : [answerIds]).map((answer) => {
                  const matched = (question.options || []).find((option) => typeof option === "object" && String(option.id) === String(answer));
                  return matched ? String(matched.text ?? matched.id) : answer;
                });
                return {
                  ...question,
                  options,
                  answer: Array.isArray(question.correctAnswers) || question.type === "multiple_choice"
                    ? answerValues
                    : (answerValues.length === 1 ? answerValues[0] : answerValues),
                  points: question.points ?? question.marks ?? 1,
                };
              }),
            };
          }
        } else if (Array.isArray(data)) {
          mod = { id: mid, title: "Quiz", duration: data.duration, questions: data };
        } else if (data.questions) {
          mod = { id: mid, title: data.title || "Quiz", duration: data.duration, questions: data.questions };
        }
        setModule(mod);
        setTotalTime(mod?.duration || 600);
        setTimeLeft(mod?.duration || 600);
      })
      .catch(() => setModule(null));
  }, [quizJsonPath, id]);

  // Initialize stable drag chip pools once per loaded module so navigating never reshuffles
  useEffect(() => {
    if (!module) return;
    const pools = {};
    (module.questions || []).forEach((question, idx) => {
      if (question?.type === "drag-fill-blank") {
        pools[idx] = shuffleArray(
          (Array.isArray(question.options) ? question.options : []).map((text, chipId) => ({
            id: chipId,
            text: String(text),
          }))
        );
      }
    });
    setQuizStarted(false);
    setCurrentQ(0);
    setDraftResponses({});
    setDragPoolsByQ(pools);
    setMarkedSet(new Set());
    setVisitedSet(new Set([0]));
    setPracticeResultsMap({});
    setIsReview(false);
    setActiveFilter("all");
    setShowConfirm(false);
    setPaletteOpen(false);
    setTimeWarning(null);
    setShownWarnings(new Set());
    setReferenceModalUrl(null);
  }, [module]);

  // Check Firestore for an already-graded score (Non-Graded Retake flow)
  useEffect(() => {
    if (!module || isPracticeMode) {
      setPriorScoreChecked(true);
      return undefined;
    }
    let cancelled = false;
    setPriorScoreChecked(false);
    (async () => {
      try {
        const orgCode = localStorage.getItem("orgCode");
        const studentId = localStorage.getItem("studentId");
        if (!orgCode || !studentId || !module.courseName || !module.moduleId) {
          if (!cancelled) {
            setPriorScore(null);
            setPriorScoreChecked(true);
          }
          return;
        }
        const studentRef = doc(db, "CorporateClients", orgCode, "studentInfo", String(studentId));
        const snap = await getDoc(studentRef);
        const moduleMarks = snap.exists()
          ? snap.data()?.marks?.[module.courseName]?.[module.moduleId]
          : null;
        if (!cancelled) {
          if (moduleMarks && moduleMarks.quiz !== undefined && moduleMarks.quiz !== null) {
            setPriorScore({
              score: moduleMarks.quiz,
              percent: moduleMarks.quizPercentage,
              completedOn: moduleMarks.quizCompletedOn,
            });
          } else {
            setPriorScore(null);
          }
          setPriorScoreChecked(true);
        }
      } catch (e) {
        console.error("Error checking prior quiz score:", e);
        if (!cancelled) {
          setPriorScore(null);
          setPriorScoreChecked(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [module, isPracticeMode]);

  const questions = useMemo(() => (Array.isArray(module?.questions) ? module.questions : []), [module]);
  const defaultPoints = parseFloat(module?.points ?? 1) || 1;
  const passThreshold = module?.passThreshold ?? 75;

  const evaluations = useMemo(
    () =>
      questions.map((question, idx) =>
        evaluateQuestion(question, idx, draftResponses[idx], dragPoolsByQ[idx] || [], defaultPoints)
      ),
    [questions, draftResponses, dragPoolsByQ, defaultPoints]
  );

  const maxPoints = useMemo(
    () => evaluations.reduce((sum, ev) => sum + ev.points, 0),
    [evaluations]
  );
  const totalScore = useMemo(
    () =>
      Math.round(
        evaluations.reduce((sum, ev) => sum + (ev.isAnswered ? ev.earnedPoints : 0), 0) * 1000
      ) / 1000,
    [evaluations]
  );

  const saveQuizScore = useCallback(
    async (finalScore) => {
      if (effectivePracticeMode) return;
      try {
        const orgCode = localStorage.getItem("orgCode");
        const studentId = localStorage.getItem("studentId");
        if (!orgCode || !studentId || !module) return;
        const studentRef = doc(db, "CorporateClients", orgCode, "studentInfo", String(studentId));
        const pct = maxPoints > 0 ? Math.round((finalScore / maxPoints) * 100) : 0;
        await updateDoc(studentRef, {
          [`marks.${module.courseName}.${module.moduleId}.quiz`]: finalScore,
          [`marks.${module.courseName}.${module.moduleId}.quizPercentage`]: pct,
          [`marks.${module.courseName}.${module.moduleId}.quizCompletedOn`]: new Date().toISOString(),
        });
      } catch (e) {
        console.error("Error saving quiz score:", e);
      }
    },
    [effectivePracticeMode, maxPoints, module]
  );

  const finishQuiz = useCallback(async () => {
    setShowConfirm(false);
    setPaletteOpen(false);
    await saveQuizScore(totalScore);
    setIsReview(true);
  }, [saveQuizScore, totalScore]);

  // Timer (assessment mode only, starts after Intro)
  useEffect(() => {
    if (!module || !quizStarted || timeLeft <= 0 || isReview || effectivePracticeMode) {
      return undefined;
    }
    const timer = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timer);
          finishQuiz();
          return 0;
        }
        if (t === 300 && totalTime > 300 && !shownWarnings.has("5min")) {
          setShownWarnings((prev) => new Set([...prev, "5min"]));
          setTimeWarning("5min");
          setTimeout(() => setTimeWarning(null), 4000);
        }
        if (t === 60 && !shownWarnings.has("1min")) {
          setShownWarnings((prev) => new Set([...prev, "1min"]));
          setTimeWarning("1min");
          setTimeout(() => setTimeWarning(null), 4000);
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [module, quizStarted, timeLeft, isReview, effectivePracticeMode, totalTime, shownWarnings, finishQuiz]);

  const goToQuestion = useCallback(
    (idx) => {
      if (!questions.length) return;
      const clamped = Math.max(0, Math.min(questions.length - 1, idx));
      setCurrentQ(clamped);
      setVisitedSet((prev) => (prev.has(clamped) ? prev : new Set([...prev, clamped])));
    },
    [questions.length]
  );

  const toggleMarkCurrent = useCallback(() => {
    setMarkedSet((prev) => {
      const next = new Set(prev);
      if (next.has(currentQ)) next.delete(currentQ);
      else next.add(currentQ);
      return next;
    });
  }, [currentQ]);

  // Keyboard shortcuts matching ExamPage (Alt+N / Alt+P / Alt+M / Alt+S)
  useEffect(() => {
    if (!quizStarted && !isPracticeMode) return undefined;
    if (isReview) return undefined;
    const onKey = (e) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        goToQuestion(currentQ + 1);
      } else if (key === "p") {
        e.preventDefault();
        goToQuestion(currentQ - 1);
      } else if (key === "m") {
        e.preventDefault();
        toggleMarkCurrent();
      } else if (key === "s") {
        e.preventDefault();
        setShowConfirm(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quizStarted, isPracticeMode, isReview, currentQ, goToQuestion, toggleMarkCurrent]);

  if (!module || (!isPracticeMode && !priorScoreChecked)) {
    return (
      <div className="ep-page">
        <style>{EXAM_PAGE_CSS}</style>
        <div className="ep-center">Loading examination…</div>
      </div>
    );
  }

  const totalQuestions = questions.length;
  const q = questions[currentQ] || {};
  const qDraft = draftResponses[currentQ] || {};
  const qEval = evaluations[currentQ] || { isAnswered: false, points: defaultPoints };
  const qDragPool = dragPoolsByQ[currentQ] || [];
  const qPracticeResult = practiceResultsMap[currentQ] || null;
  const isLocked = effectivePracticeMode && Boolean(qPracticeResult);
  const dragEnabled = isDragModeEnabled(q);
  const fillTemplate = getFillTemplate(q);
  const qBlankCount = getBlankCount(q);

  const getQuestionState = (idx) => {
    const isAnswered = Boolean(evaluations[idx]?.isAnswered);
    const isMarked = markedSet.has(idx);
    if (isAnswered && isMarked) return "answered_marked";
    if (isMarked) return "marked";
    if (isAnswered) return "answered";
    if (visitedSet.has(idx)) return "not_answered";
    return "not_visited";
  };

  const summaryCounts = evaluations.reduce(
    (acc, ev, idx) => {
      if (ev.isAnswered && markedSet.has(idx)) acc.answered_marked += 1;
      else if (markedSet.has(idx)) acc.marked += 1;
      else if (ev.isAnswered) acc.answered += 1;
      else acc.unanswered += 1;
      return acc;
    },
    { answered: 0, answered_marked: 0, marked: 0, unanswered: 0 }
  );

  const totalAnsweredCount = summaryCounts.answered + summaryCounts.answered_marked;
  const progressPct = totalQuestions > 0 ? Math.round((totalAnsweredCount / totalQuestions) * 100) : 0;

  const updateDraft = (patch) => {
    if (isLocked) return;
    setDraftResponses((prev) => ({
      ...prev,
      [currentQ]: { ...(prev[currentQ] || {}), ...patch },
    }));
  };

  const updateBlankAt = (slotIdx, value) => {
    if (isLocked) return;
    const base = Array.isArray(qDraft.blankInputs) ? [...qDraft.blankInputs] : Array(qBlankCount).fill("");
    base[slotIdx] = value;
    updateDraft({ blankInputs: base });
  };

  const placeChipAt = (slotIdx, chipId) => {
    if (isLocked) return;
    const base = Array.isArray(qDraft.dropSlots) ? [...qDraft.dropSlots] : Array(qBlankCount).fill(null);
    const next = base.map((v) => (v === chipId ? null : v));
    next[slotIdx] = chipId;
    updateDraft({ dropSlots: next });
  };

  const clearSlotAt = (slotIdx) => {
    if (isLocked) return;
    const base = Array.isArray(qDraft.dropSlots) ? [...qDraft.dropSlots] : Array(qBlankCount).fill(null);
    base[slotIdx] = null;
    updateDraft({ dropSlots: base });
  };

  const clearCurrentResponse = () => {
    if (isLocked) return;
    setDraftResponses((prev) => {
      const next = { ...prev };
      delete next[currentQ];
      return next;
    });
  };

  const handleCheckPracticeAnswer = () => {
    if (!effectivePracticeMode || !qEval.isAnswered || qPracticeResult) return;
    setPracticeResultsMap((prev) => ({
      ...prev,
      [currentQ]: {
        isCorrect: qEval.isCorrect,
        correct: qEval.correctText,
        selected: qEval.selectedText,
        explanation: qEval.explanation,
        referenceLink: qEval.referenceLink,
        isCoding: qEval.isCoding,
      },
    }));
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const timerClass =
    timeLeft <= 60 ? "ep-timer ep-timer--danger" : timeLeft <= 300 ? "ep-timer ep-timer--warn" : "ep-timer";

  /* ═══════════════════ INTRO SCREEN ════════════════════ */
  if (!quizStarted && !isPracticeMode) {
    const durationMins = Math.round((module.duration || 600) / 60);
    return (
      <div className="ep-page">
        <style>{EXAM_PAGE_CSS}</style>
        <ReferenceModal url={referenceModalUrl} onClose={() => setReferenceModalUrl(null)} />

        <header className="ep-header">
          <div className="ep-container ep-header-inner">
            <h1 className="ep-title">{module.title}</h1>
            <span className="ep-badge ep-badge--primary">{totalQuestions} Questions</span>
          </div>
        </header>

        <main className="ep-container">
          <div className="ep-card ep-card--intro">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <span className="ep-badge ep-badge--info">{durationMins} min</span>
              <span className="ep-badge ep-badge--success">Pass: {passThreshold}%</span>
              <span className="ep-badge ep-badge--neutral">{maxPoints} total points</span>
            </div>

            <h2 style={{ margin: "0 0 6px", fontSize: 26, fontWeight: 800, color: "#0f172a" }}>
              {module.title}
            </h2>
            {module.subtitle && (
              <p style={{ margin: "0 0 14px", fontSize: 14, color: "#475569" }}>{module.subtitle}</p>
            )}

            {isRetake && (
              <div className="ep-feedback ep-feedback--incorrect" style={{ background: "#eef2ff", borderColor: "#c7d2fe", color: "#312e81", marginBottom: 14 }}>
                <strong>Non-Graded Retake</strong> — You already completed this quiz
                {priorScore?.percent != null ? ` and scored ${priorScore.percent}%` : ""}.
                This attempt is for practice only and will not overwrite your recorded score.
              </div>
            )}

            {module.description && (
              <div style={{ marginBottom: 16 }}>
                <p className="ep-field-label">Description</p>
                <p style={{ margin: 0, fontSize: 14, color: "#334155" }}>{module.description}</p>
              </div>
            )}

            {module.topics && module.topics.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <p className="ep-field-label">Topics Covered</p>
                <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: "#334155" }}>
                  {module.topics.map((t, i) => (
                    <li key={i} style={{ margin: "4px 0" }}>{t}</li>
                  ))}
                </ol>
              </div>
            )}

            <button
              type="button"
              className="ep-btn ep-btn--primary ep-btn--lg ep-btn--full"
              onClick={() => setQuizStarted(true)}
            >
              {isRetake ? "Retake Quiz (Non-Graded)" : "Start Quiz"}
              <Icon name="right" />
            </button>
          </div>
        </main>
      </div>
    );
  }

  /* ═══════════════════ REVIEW SCREEN ═══════════════════ */
  if (isReview) {
    const percent = maxPoints > 0 ? Math.round((totalScore / maxPoints) * 100) : 0;
    const correctCount = evaluations.filter((ev) => ev.isAnswered && ev.isCorrect).length;
    const wrongCount = evaluations.filter((ev) => ev.isAnswered && !ev.isCorrect).length;
    const skippedCount = evaluations.filter((ev) => !ev.isAnswered).length;
    const passed = percent >= passThreshold;

    const visibleEntries = evaluations.filter((ev) => {
      if (activeFilter === "wrong") return ev.isAnswered && !ev.isCorrect;
      if (activeFilter === "skipped") return !ev.isAnswered;
      return true;
    });

    return (
      <div className="ep-page">
        <style>{EXAM_PAGE_CSS}</style>
        <ReferenceModal url={referenceModalUrl} onClose={() => setReferenceModalUrl(null)} />

        <header className="ep-header">
          <div className="ep-container ep-header-inner">
            <div className="ep-header-left">
              <h1 className="ep-title">{module.title}</h1>
              <p className="ep-subtitle">
                {effectivePracticeMode
                  ? isPracticeMode
                    ? "Practice Summary"
                    : "Non-Graded Retake Summary"
                  : "Examination Result & Answer Review"}
              </p>
            </div>
            <button
              type="button"
              className="ep-btn ep-btn--secondary ep-btn--sm"
              onClick={() => window.location.reload()}
            >
              Restart Quiz
            </button>
          </div>
        </header>

        <main className="ep-container">
          <div className="ep-review-stack">
            <div className="ep-card ep-card--review-hero">
              <span className={`ep-badge ${effectivePracticeMode ? "ep-badge--primary" : passed ? "ep-badge--success" : "ep-badge--danger"}`}>
                {effectivePracticeMode
                  ? isPracticeMode
                    ? "Practice Mode"
                    : "Non-Graded Retake"
                  : passed
                  ? `Passed · ${passThreshold}% required`
                  : `Not Passed · ${passThreshold}% required`}
              </span>
              <h2 style={{ margin: "10px 0 4px", fontSize: 24, fontWeight: 800 }}>
                {effectivePracticeMode
                  ? isPracticeMode
                    ? "Practice Complete!"
                    : "Retake Complete!"
                  : passed
                  ? "Well done!"
                  : "Keep Practicing"}
              </h2>

              {!effectivePracticeMode && (
                <div
                  className="ep-review-ring"
                  style={{
                    background: `conic-gradient(${passed ? "#16a34a" : "#dc2626"} ${percent * 3.6}deg, #e2e8f0 0deg)`,
                  }}
                >
                  <span style={{ color: passed ? "#166534" : "#991b1b" }}>{percent}%</span>
                </div>
              )}

              <div className="ep-review-stats">
                {!effectivePracticeMode && (
                  <div>
                    <p className="ep-review-stat-val" style={{ color: "#16a34a" }}>
                      {totalScore}/{maxPoints}
                    </p>
                    <p className="ep-review-stat-lbl">Points</p>
                  </div>
                )}
                <div>
                  <p className="ep-review-stat-val" style={{ color: "#16a34a" }}>{correctCount}</p>
                  <p className="ep-review-stat-lbl">Correct</p>
                </div>
                <div>
                  <p className="ep-review-stat-val" style={{ color: "#dc2626" }}>{wrongCount}</p>
                  <p className="ep-review-stat-lbl">Wrong</p>
                </div>
                <div>
                  <p className="ep-review-stat-val" style={{ color: "#d97706" }}>{skippedCount}</p>
                  <p className="ep-review-stat-lbl">Unanswered</p>
                </div>
                <div>
                  <p className="ep-review-stat-val">{totalQuestions}</p>
                  <p className="ep-review-stat-lbl">Total</p>
                </div>
              </div>

              {effectivePracticeMode && (
                <p style={{ margin: "12px 0 0", fontSize: 12, color: "#64748b" }}>
                  {isPracticeMode
                    ? "Practice scores are not saved. Review your answers below."
                    : `This retake scored ${percent}% and was not saved.${priorScore?.percent != null ? ` Your recorded score remains ${priorScore.percent}%.` : ""}`}
                </p>
              )}

              <div style={{ marginTop: 18, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
                {[
                  { id: "all", label: `All (${totalQuestions})` },
                  { id: "wrong", label: `Wrong (${wrongCount})` },
                  { id: "skipped", label: `Unanswered (${skippedCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`ep-btn ep-btn--sm ${activeFilter === f.id ? "ep-btn--primary" : "ep-btn--secondary"}`}
                    onClick={() => setActiveFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleEntries.map((ev) => (
              <div
                key={ev.questionNumber}
                className="ep-card"
                style={{
                  borderLeft: `4px solid ${!ev.isAnswered ? "#cbd5e1" : ev.isCorrect ? "#16a34a" : "#dc2626"}`,
                }}
              >
                <div className="ep-q-header">
                  <div className="ep-q-header-left">
                    <span className="ep-q-number">Q{ev.questionNumber}</span>
                    <span className={`ep-badge ${!ev.isAnswered ? "ep-badge--neutral" : ev.isCorrect ? "ep-badge--success" : "ep-badge--danger"}`}>
                      {!ev.isAnswered ? "Unanswered" : ev.isCorrect ? `Correct (+${ev.points})` : "Incorrect (0)"}
                    </span>
                  </div>
                  <span className="ep-q-marks">
                    {ev.isCorrect ? ev.points : 0} / {ev.points} pt{ev.points !== 1 ? "s" : ""}
                  </span>
                </div>

                {ev.questionType === "google-doc-mcq" ? (
                  <GoogleDocQuestionEmbed url={ev.question} questionNumber={ev.questionNumber} />
                ) : (
                  <FormattedQuestionPrompt text={ev.question} />
                )}

                {ev.code && <pre className="ep-code-pre">{ev.code}</pre>}

                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                  {ev.isAnswered && (
                    <div>
                      <strong style={{ color: "#475569", marginRight: 8 }}>Your answer:</strong>
                      <span
                        className="ep-feedback-answer"
                        style={{
                          borderColor: ev.isCorrect ? "#a7f3d0" : "#fecaca",
                          color: ev.isCorrect ? "#065f46" : "#991b1b",
                          background: ev.isCorrect ? "#ecfdf5" : "#fef2f2",
                        }}
                      >
                        {ev.selectedText.replace(/\\n/g, "\n")}
                      </span>
                    </div>
                  )}
                  {(!ev.isAnswered || !ev.isCorrect) && (
                    <div>
                      <strong style={{ color: "#475569", marginRight: 8 }}>Correct answer:</strong>
                      <span className="ep-feedback-answer">
                        {ev.correctText.replace(/\\n/g, "\n")}
                      </span>
                    </div>
                  )}
                </div>

                {ev.explanation && (
                  <div className="ep-feedback-exp" style={{ fontSize: 13 }}>
                    <strong>Explanation: </strong>{ev.explanation}
                  </div>
                )}

                {ev.referenceLink && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="ep-btn ep-btn--secondary ep-btn--sm"
                      onClick={() => setReferenceModalUrl(ev.referenceLink)}
                    >
                      Reference
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  /* ═══════════════════ QUIZ SCREEN (ExamPage Layout) ════════════════════ */
  const currentMarked = markedSet.has(currentQ);
  const currentSlots = Array.isArray(qDraft.dropSlots) ? qDraft.dropSlots : Array(qBlankCount).fill(null);
  const currentBlanks = Array.isArray(qDraft.blankInputs) ? qDraft.blankInputs : Array(qBlankCount).fill("");
  const currentOptions = Array.isArray(q.options) ? q.options : [];
  const questionTypeBadge =
    q.type === "drag-fill-blank"
      ? dragEnabled
        ? "Drag & Drop Blanks"
        : "Dropdown Blanks"
      : q.type === "fill-in-blank"
      ? "Fill in the Blank"
      : q.type === "google-doc-mcq"
      ? "Document MCQ"
      : q.type === "coding"
      ? "Code Output"
      : null;

  return (
    <div className="ep-page">
      <style>{EXAM_PAGE_CSS}</style>
      <ReferenceModal url={referenceModalUrl} onClose={() => setReferenceModalUrl(null)} />

      {timeWarning && (
        <div className={`ep-toast ${timeWarning === "1min" ? "ep-toast--urgent" : ""}`} role="alert">
          {timeWarning === "5min"
            ? "5 minutes remaining — review flagged or unanswered questions."
            : "1 minute remaining — quiz will auto-submit when time expires."}
        </div>
      )}

      {/* Top Sticky White Exam Bar */}
      <header className="ep-header">
        <div className="ep-container ep-header-inner">
          <div className="ep-header-left">
            <h1 className="ep-title">{module.title}</h1>
            <p className="ep-subtitle">
              {totalAnsweredCount} of {totalQuestions} answered ({progressPct}%)
            </p>
          </div>

          <div className="ep-header-right">
            {effectivePracticeMode ? (
              <span className="ep-badge ep-badge--primary">
                {isPracticeMode ? "Practice Mode" : "Non-Graded Retake"}
              </span>
            ) : (
              <div className={timerClass}>
                <Icon name="clock" />
                <span>
                  {minutes}:{seconds.toString().padStart(2, "0")}
                </span>
              </div>
            )}

            <button
              type="button"
              className="ep-btn ep-btn--secondary ep-btn--sm ep-btn--icon ep-mobile-only"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open question palette"
            >
              <Icon name="grid" />
            </button>

            <button
              type="button"
              className="ep-btn ep-btn--success ep-btn--sm ep-desktop-submit"
              onClick={() => setShowConfirm(true)}
            >
              <Icon name="send" />
              Submit Test
            </button>
          </div>
        </div>
        <div className="ep-progress-track" aria-hidden="true">
          <div className="ep-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </header>

      {/* Main 2-Column Content + Desktop Sticky Question Palette */}
      <div className="ep-container ep-main">
        <div className="ep-content-col">
          <div className="ep-card">
            {/* Question Header Bar */}
            <div className="ep-q-header">
              <div className="ep-q-header-left">
                <span className="ep-q-number">
                  Question {currentQ + 1} of {totalQuestions}
                </span>
                {questionTypeBadge && (
                  <span className="ep-badge ep-badge--primary">{questionTypeBadge}</span>
                )}
                {isLocked && <span className="ep-badge ep-badge--warning">Locked</span>}
              </div>
              <span className="ep-q-marks">
                {qEval.points} {qEval.points === 1 ? "Mark" : "Marks"}
              </span>
            </div>

            {q.type === "passage_based" && q.passage && (
              <div className="ep-feedback" style={{ marginBottom: 16 }}>
                <strong>Passage</strong>
                <div style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{q.passage}</div>
              </div>
            )}
            {q.type === "google-doc-mcq" ? (
              <GoogleDocQuestionEmbed url={q.question} questionNumber={currentQ + 1} />
            ) : (
              <FormattedQuestionPrompt text={q.question} highlightCode={q.type === "code_mcq"} />
            )}
            {q.type === "image_based" && q.imageUrl && (
              <div style={{ margin: "16px 0", textAlign: "center" }}>
                <img src={q.imageUrl} alt="Question illustration" style={{ maxWidth: "100%", maxHeight: 420, objectFit: "contain", borderRadius: 8 }} />
              </div>
            )}

            {q.code && !CODE_LIKE_TYPES.includes(q.type) && (
              <pre className="ep-code-pre">{q.code}</pre>
            )}

            {/* ── Question Controls by Type ── */}
            {q.type === "coding" ? (
              <div>
                <pre className="ep-code-pre">{q.code}</pre>
                <label className="ep-field-label" htmlFor={`ep-coding-${currentQ}`}>
                  Your Output / Code Answer
                </label>
                <textarea
                  id={`ep-coding-${currentQ}`}
                  className="ep-coding-editor"
                  value={qDraft.codeInput || ""}
                  disabled={isLocked}
                  onChange={(e) => updateDraft({ codeInput: e.target.value })}
                  placeholder="Type the expected output here…"
                  spellCheck={false}
                  autoComplete="off"
                  rows={4}
                />
              </div>
            ) : q.type === "fill-in-blank" ? (
              <div>
                <p className="ep-field-label">Complete the code</p>
                <pre className="ep-code-pre ep-code-pre--wrap">
                  {fillTemplate.split("___").map((part, i, arr) => (
                    <span key={i}>
                      {part}
                      {i < arr.length - 1 && (
                        <input
                          className="ep-blank-input"
                          value={currentBlanks[i] ?? ""}
                          disabled={isLocked}
                          onChange={(e) => updateBlankAt(i, e.target.value)}
                          placeholder="type here"
                          spellCheck={false}
                          autoComplete="off"
                        />
                      )}
                    </span>
                  ))}
                </pre>
              </div>
            ) : q.type === "drag-fill-blank" ? (
              <div>
                <p className="ep-field-label">
                  {dragEnabled
                    ? "Drag options into the gaps (or click a chip to place)"
                    : "Select the correct option for each gap"}
                </p>
                <pre className="ep-code-pre ep-code-pre--wrap">
                  {fillTemplate.split("___").map((part, i, arr) => {
                    const slotChip =
                      currentSlots[i] != null
                        ? qDragPool.find((c) => c.id === currentSlots[i])
                        : null;
                    return (
                      <span key={i}>
                        {part}
                        {i < arr.length - 1 &&
                          (dragEnabled ? (
                            <span
                              className={`ep-drop-slot ${slotChip ? "ep-drop-slot--filled" : ""}`}
                              draggable={Boolean(slotChip) && !isLocked}
                              onDragOver={(e) => !isLocked && e.preventDefault()}
                              onDrop={(e) => {
                                if (isLocked) return;
                                e.preventDefault();
                                const raw = e.dataTransfer.getData("text/plain");
                                if (raw !== "") placeChipAt(i, Number(raw));
                              }}
                              onDragStart={(e) => {
                                if (!slotChip || isLocked) return;
                                e.dataTransfer.setData("text/plain", String(slotChip.id));
                                e.dataTransfer.setData("application/x-slot", String(i));
                              }}
                              onClick={() => slotChip && !isLocked && clearSlotAt(i)}
                              title={slotChip && !isLocked ? "Click to remove" : undefined}
                            >
                              {slotChip ? slotChip.text : "drop here"}
                            </span>
                          ) : (
                            <select
                              className="ep-drop-select"
                              aria-label={`Blank ${i + 1}`}
                              value={currentSlots[i] ?? ""}
                              disabled={isLocked}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (v === "") clearSlotAt(i);
                                else placeChipAt(i, Number(v));
                              }}
                            >
                              <option value="">Select…</option>
                              {qDragPool.map((chip) => (
                                <option
                                  key={chip.id}
                                  value={chip.id}
                                  disabled={currentSlots.includes(chip.id) && currentSlots[i] !== chip.id}
                                >
                                  {chip.text}
                                </option>
                              ))}
                            </select>
                          ))}
                      </span>
                    );
                  })}
                </pre>

                {dragEnabled && (
                  <div
                    className="ep-drag-bank"
                    onDragOver={(e) => !isLocked && e.preventDefault()}
                    onDrop={(e) => {
                      if (isLocked) return;
                      e.preventDefault();
                      const fromSlot = e.dataTransfer.getData("application/x-slot");
                      if (fromSlot !== "") clearSlotAt(Number(fromSlot));
                    }}
                  >
                    <p className="ep-field-label" style={{ margin: 0 }}>Word Bank</p>
                    <div className="ep-drag-chips">
                      {qDragPool
                        .filter((chip) => !currentSlots.includes(chip.id))
                        .map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            className="ep-drag-chip"
                            draggable={!isLocked}
                            disabled={isLocked}
                            onDragStart={(e) => e.dataTransfer.setData("text/plain", String(chip.id))}
                            onClick={() => {
                              const firstEmpty = currentSlots.indexOf(null);
                              if (firstEmpty !== -1) placeChipAt(firstEmpty, chip.id);
                            }}
                          >
                            {chip.text}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            ) : q.type === "matching" ? (
              <div className="ep-options" aria-label="Matching answers">
                {(q.leftItems || []).map((leftItem) => (
                  <div key={leftItem.id} className="ep-option" style={{ display: "flex", alignItems: "center", gap: 12, cursor: "default" }}>
                    <span className="ep-option-text" style={{ flex: 1 }}>{leftItem.text}</span>
                    <select
                      className="ep-drop-select"
                      aria-label={`Match for ${leftItem.text}`}
                      value={(qDraft.matching || {})[leftItem.id] || ""}
                      disabled={isLocked}
                      onChange={(e) => updateDraft({ matching: { ...(qDraft.matching || {}), [leftItem.id]: e.target.value } })}
                    >
                      <option value="">Select match…</option>
                      {(q.rightItems || []).map((rightItem) => (
                        <option key={rightItem.id} value={rightItem.id}>{rightItem.text}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ep-options" role="radiogroup" aria-label="Answer options">
                {currentOptions.map((opt, idx) => {
                  const optText = String(opt);
                  const isMultiChoice = q.type === "multiple_choice";
                  const selectedValues = Array.isArray(qDraft.selected) ? qDraft.selected : [];
                  const isSelected = isMultiChoice ? selectedValues.includes(optText) : qDraft.selected === optText;
                  const isCorrectOpt = Array.isArray(q.answer) ? q.answer.includes(optText) : optText === q.answer;
                  const letter = String.fromCharCode(65 + idx);
                  let cls = "ep-option";
                  if (qPracticeResult) {
                    if (isCorrectOpt) cls += " ep-option--correct";
                    else if (isSelected && !isCorrectOpt) cls += " ep-option--incorrect";
                  } else if (isSelected) {
                    cls += " ep-option--selected";
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isLocked}
                      onClick={() => updateDraft({
                        selected: isMultiChoice
                          ? (isSelected ? selectedValues.filter((value) => value !== optText) : [...selectedValues, optText])
                          : optText,
                      })}
                      className={cls}
                    >
                      <input
                        type={isMultiChoice ? "checkbox" : "radio"}
                        checked={isSelected}
                        readOnly
                        tabIndex={-1}
                        className="ep-option-radio"
                      />
                      <span className="ep-option-letter" aria-hidden="true">{letter}</span>
                      <span className="ep-option-text">{optText.replace(/\\n/g, "\n")}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {q.hint && <p className="ep-hint"><strong>Hint:</strong> {q.hint}</p>}

            {/* Practice / Retake Inline Feedback */}
            {effectivePracticeMode && !qPracticeResult && (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="ep-btn ep-btn--secondary ep-btn--sm"
                  disabled={!qEval.isAnswered}
                  onClick={handleCheckPracticeAnswer}
                >
                  <Icon name="check" />
                  Check Answer &amp; Lock
                </button>
              </div>
            )}

            {effectivePracticeMode && qPracticeResult && (
              <div className={`ep-feedback ${qPracticeResult.isCorrect ? "ep-feedback--correct" : "ep-feedback--incorrect"}`}>
                <p className="ep-feedback-title">
                  {qPracticeResult.isCorrect ? "Correct Answer!" : "Incorrect"}
                </p>
                {!qPracticeResult.isCorrect && (
                  <div style={{ marginBottom: 6 }}>
                    <span style={{ marginRight: 6 }}>Correct answer:</span>
                    <span className="ep-feedback-answer">
                      {String(qPracticeResult.correct).replace(/\\n/g, "\n")}
                    </span>
                  </div>
                )}
                {qPracticeResult.explanation && (
                  <div className="ep-feedback-exp">
                    <strong>Explanation: </strong>{qPracticeResult.explanation}
                  </div>
                )}
                {qPracticeResult.referenceLink && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="ep-btn ep-btn--secondary ep-btn--sm"
                      onClick={() => setReferenceModalUrl(qPracticeResult.referenceLink)}
                    >
                      Reference
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Desktop Action Controls */}
          <div className="ep-desktop-actions">
            <div className="ep-action-group">
              <button
                type="button"
                className="ep-btn ep-btn--secondary"
                disabled={currentQ === 0}
                onClick={() => goToQuestion(currentQ - 1)}
              >
                <Icon name="left" />
                Previous
              </button>
              <button
                type="button"
                className="ep-btn ep-btn--secondary"
                disabled={isLocked}
                onClick={clearCurrentResponse}
              >
                <Icon name="eraser" />
                Clear Response
              </button>
              <button
                type="button"
                className={`ep-btn ${currentMarked ? "ep-btn--primary" : "ep-btn--secondary"}`}
                onClick={toggleMarkCurrent}
              >
                <Icon name="flag" />
                {currentMarked ? "Marked" : "Mark for Review"}
              </button>
            </div>

            <div className="ep-action-group">
              {currentQ < totalQuestions - 1 ? (
                <button
                  type="button"
                  className="ep-btn ep-btn--primary"
                  onClick={() => goToQuestion(currentQ + 1)}
                >
                  Save &amp; Next
                  <Icon name="right" />
                </button>
              ) : (
                <button
                  type="button"
                  className="ep-btn ep-btn--success"
                  onClick={() => setShowConfirm(true)}
                >
                  <Icon name="send" />
                  Review &amp; Submit
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Sticky Right Question Palette */}
        <aside className="ep-aside">
          <div className="ep-card ep-palette-card">
            <h2 className="ep-palette-heading">Question Palette</h2>
            <ExamPalettePanel
              questions={questions}
              currentQ={currentQ}
              getQuestionState={getQuestionState}
              onSelect={goToQuestion}
              onSubmit={() => setShowConfirm(true)}
            />
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Controls */}
      <div className="ep-mobile-bar">
        <button
          type="button"
          className="ep-btn ep-btn--secondary ep-btn--sm"
          disabled={currentQ === 0}
          onClick={() => goToQuestion(currentQ - 1)}
        >
          <Icon name="left" />
          Prev
        </button>
        <button
          type="button"
          className={`ep-btn ep-btn--sm ${currentMarked ? "ep-btn--primary" : "ep-btn--secondary"}`}
          onClick={toggleMarkCurrent}
          aria-label="Mark for review"
        >
          <Icon name="flag" />
        </button>
        <button
          type="button"
          className="ep-btn ep-btn--secondary ep-btn--sm"
          disabled={isLocked}
          onClick={clearCurrentResponse}
          aria-label="Clear response"
        >
          <Icon name="eraser" />
        </button>
        {currentQ < totalQuestions - 1 ? (
          <button
            type="button"
            className="ep-btn ep-btn--primary ep-btn--sm"
            onClick={() => goToQuestion(currentQ + 1)}
          >
            Next
            <Icon name="right" />
          </button>
        ) : (
          <button
            type="button"
            className="ep-btn ep-btn--success ep-btn--sm"
            onClick={() => setShowConfirm(true)}
          >
            Submit
          </button>
        )}
      </div>

      {/* Mobile Palette Slide-Over Drawer */}
      {paletteOpen && (
        <div
          className="ep-drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Question Palette"
          onClick={() => setPaletteOpen(false)}
        >
          <div className="ep-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ep-drawer-header">
              <span>Question Palette</span>
              <button
                type="button"
                className="ep-btn ep-btn--secondary ep-btn--sm"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close drawer"
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="ep-drawer-body">
              <ExamPalettePanel
                questions={questions}
                currentQ={currentQ}
                getQuestionState={getQuestionState}
                onSelect={(idx) => {
                  goToQuestion(idx);
                  setPaletteOpen(false);
                }}
                onSubmit={() => {
                  setPaletteOpen(false);
                  setShowConfirm(true);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirm && (
        <div className="ep-overlay" role="dialog" aria-modal="true" aria-label="Submit Examination">
          <div className="ep-modal">
            <div className="ep-modal-header">
              <h3 className="ep-modal-title">
                {isPracticeMode ? "Finish Practice?" : isRetake ? "Finish Retake?" : "Submit Examination?"}
              </h3>
              <p className="ep-modal-desc">
                Once submitted, your responses will be finalized and graded.
              </p>
            </div>
            <div className="ep-modal-body">
              <div className="ep-summary-grid">
                <div className="ep-summary-cell" style={{ background: "#ecfdf5", borderColor: "#a7f3d0", color: "#065f46" }}>
                  <strong>{totalAnsweredCount}</strong>
                  <span>Answered</span>
                </div>
                <div className="ep-summary-cell" style={{ background: "#fef2f2", borderColor: "#fecaca", color: "#991b1b" }}>
                  <strong>{summaryCounts.unanswered}</strong>
                  <span>Not Answered</span>
                </div>
                <div className="ep-summary-cell" style={{ background: "#fffbeb", borderColor: "#fde68a", color: "#92400e" }}>
                  <strong>{summaryCounts.marked + summaryCounts.answered_marked}</strong>
                  <span>Marked</span>
                </div>
              </div>
            </div>
            <div className="ep-modal-footer">
              <button type="button" className="ep-btn ep-btn--secondary" onClick={() => setShowConfirm(false)}>
                Go Back
              </button>
              <button type="button" className="ep-btn ep-btn--success" onClick={finishQuiz}>
                <Icon name="send" />
                Submit Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

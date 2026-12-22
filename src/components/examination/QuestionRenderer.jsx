import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Lock,
  Sparkles,
  FileText,
  GripVertical,
  X,
  RotateCcw,
  Lightbulb,
  Eye,
} from 'lucide-react';
import { MarkdownRenderer } from '@/components/common/MarkdownRenderer';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Select } from '@/components/common/Select';
import {
  GoogleDocEmbed,
  QuestionImage,
  ReferenceLinksBar,
  ReferenceModal,
} from '@/components/examination/QuestionMedia';
import { collectQuestionImages, extractGoogleDocFromQuestion } from '@/utils/mediaUrls';

function normalizeWordBank(question) {
  const raw = question.options?.length ? question.options : question.wordBank || [];
  return raw.map((item) => (typeof item === 'string' ? { id: item, text: item } : item));
}

function extractQuestionBlanks(question) {
  if (Array.isArray(question.blanks) && question.blanks.length > 0) {
    return question.blanks;
  }
  const matches = [...String(question.question || '').matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/g)];
  const seen = new Set();
  const derived = [];
  for (const m of matches) {
    const id = m[1];
    if (!seen.has(id)) {
      seen.add(id);
      derived.push({ id, label: `Blank ${derived.length + 1}` });
    }
  }
  return derived;
}

function splitPromptTemplate(prompt = '') {
  const parts = String(prompt).split(/(\{\{[a-zA-Z0-9_-]+\}\})/g);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const m = part.match(/^\{\{([a-zA-Z0-9_-]+)\}\}$/);
      return m ? { type: 'blank', id: m[1] } : { type: 'text', value: part };
    });
}

function hasProvidedAnswer(answer) {
  if (answer === null || answer === undefined) return false;
  if (Array.isArray(answer)) return answer.length > 0;
  if (typeof answer === 'object') {
    return Object.values(answer).some((v) => String(v || '').trim().length > 0);
  }
  return String(answer).trim().length > 0;
}

const TYPE_LABELS = {
  'google-doc-mcq': 'Document MCQ',
  'fill-in-blank': 'Fill in the Blank',
  fill_in_blank: 'Fill in the Blank',
  'drag-fill-blank': 'Drag & Drop Blanks',
  coding: 'Code Output',
};

export function QuestionRenderer({
  question,
  questionNumber,
  totalQuestions,
  response,
  onChangeAnswer,
  isInstantFeedback = false,
  instantFeedback = null,
  onCheckInstantFeedback,
  checkingFeedback = false,
}) {
  const [selectedChipId, setSelectedChipId] = useState(null);
  const [activeBlankId, setActiveBlankId] = useState(null);
  const [dragOverBlankId, setDragOverBlankId] = useState(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [activeRef, setActiveRef] = useState(null);

  useEffect(() => {
    setSelectedChipId(null);
    setActiveBlankId(null);
    setDragOverBlankId(null);
    setHintOpen(false);
    setActiveRef(null);
  }, [question?.id]);

  if (!question) return null;

  const isLocked = Boolean(response?.locked);
  const currentAnswer = response?.answer ?? null;
  const qType = question.type;

  const isMultiChoice =
    qType === 'multiple_choice' ||
    (qType === 'google-doc-mcq' &&
      (Boolean(question.isMultiSelect) ||
        Boolean(question.multiSelect) ||
        (question.expectedAnswerCount || 1) > 1));

  const isBlankType = qType === 'fill_in_blank' || qType === 'fill-in-blank';
  const isDragMode =
    typeof question.dragisEnabled === 'boolean'
      ? question.dragisEnabled
      : question.isDragEnabled === true;
  const { doc: googleDoc, remainingPrompt } = extractGoogleDocFromQuestion(question);

  const rawCodeTemplate =
    question.codeTemplate ||
    ((isBlankType || qType === 'drag-fill-blank') && typeof question.code === 'string'
      ? question.code
      : '');
  const codeTemplate = rawCodeTemplate ? rawCodeTemplate.replace(/______/g, '___') : '';
  const hasCodeTemplateBlanks = Boolean(codeTemplate) && codeTemplate.includes('___');

  const extractedBlanks = extractQuestionBlanks(question);
  const templateBlankCount = hasCodeTemplateBlanks ? (codeTemplate.match(/___/g) || []).length : 0;
  const blanks =
    extractedBlanks.length > 0
      ? extractedBlanks
      : Array.from({ length: templateBlankCount }, (_, idx) => ({
          id: `b${idx + 1}`,
          label: `Blank ${idx + 1}`,
        }));

  const wordBank = normalizeWordBank(question);
  const questionImages = collectQuestionImages(question);
  const hasInlineBlankTokens = /\{\{[a-zA-Z0-9_-]+\}\}/.test(remainingPrompt);
  const promptSegments = splitPromptTemplate(remainingPrompt);
  const displayCodeSnippet =
    question.codeSnippet || (qType === 'coding' && typeof question.code === 'string' ? question.code : '');

  const handleToggleMulti = (optionId) => {
    if (isLocked) return;
    const prev = Array.isArray(currentAnswer) ? currentAnswer : [];
    const next = prev.includes(optionId)
      ? prev.filter((id) => id !== optionId)
      : [...prev, optionId];
    onChangeAnswer(question.id, next);
  };

  const handleMatchingChange = (leftId, rightId) => {
    if (isLocked) return;
    const prev =
      currentAnswer && typeof currentAnswer === 'object' && !Array.isArray(currentAnswer)
        ? currentAnswer
        : {};
    onChangeAnswer(question.id, { ...prev, [leftId]: rightId });
  };

  const handleMultiBlankInput = (blankId, value) => {
    if (isLocked) return;
    const prev =
      currentAnswer && typeof currentAnswer === 'object' && !Array.isArray(currentAnswer)
        ? currentAnswer
        : {};
    onChangeAnswer(question.id, { ...prev, [blankId]: value });
  };

  const dragMap =
    currentAnswer && typeof currentAnswer === 'object' && !Array.isArray(currentAnswer)
      ? currentAnswer
      : {};

  const assignChipToBlank = (blankId, chipId) => {
    if (isLocked || !blankId || !chipId) return;
    const next = { ...dragMap };
    if (!question.allowReuse) {
      // Remove chip from any previous blank so unique chips move cleanly between slots
      for (const [k, v] of Object.entries(next)) {
        if (v === chipId) delete next[k];
      }
    }
    next[blankId] = chipId;
    onChangeAnswer(question.id, next);
    setSelectedChipId(null);
    setActiveBlankId(null);
  };

  const clearDragBlank = (blankId) => {
    if (isLocked) return;
    const next = { ...dragMap };
    delete next[blankId];
    onChangeAnswer(question.id, Object.keys(next).length ? next : null);
  };

  const clearAllDragBlanks = () => {
    if (isLocked) return;
    onChangeAnswer(question.id, null);
    setSelectedChipId(null);
    setActiveBlankId(null);
  };

  const handleBlankSlotClick = (blankId) => {
    if (isLocked) return;
    if (selectedChipId) {
      assignChipToBlank(blankId, selectedChipId);
      return;
    }
    setActiveBlankId((prev) => (prev === blankId ? null : blankId));
  };

  const handleWordChipClick = (chipId) => {
    if (isLocked) return;
    if (activeBlankId) {
      assignChipToBlank(activeBlankId, chipId);
      return;
    }
    const firstEmpty = blanks.find((b) => !dragMap[b.id]);
    if (firstEmpty) {
      assignChipToBlank(firstEmpty.id, chipId);
      return;
    }
    setSelectedChipId((prev) => (prev === chipId ? null : chipId));
  };

  const placedChipIds = new Set(Object.values(dragMap).filter(Boolean));
  const wordBankMap = Object.fromEntries(wordBank.map((w) => [w.id, w.text]));

  const renderBlankDropSlot = (blank, idx, inline = false) => {
    const placedId = dragMap[blank.id] || '';
    const placedText = placedId ? wordBankMap[placedId] || placedId : '';
    const isTarget = activeBlankId === blank.id;
    const isDragOver = dragOverBlankId === blank.id;
    const slotLabel = blank.label || `Blank ${idx + 1}`;

    if (!isDragMode) {
      return (
        <select
          key={blank.id}
          aria-label={slotLabel}
          value={placedId}
          disabled={isLocked}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) clearDragBlank(blank.id);
            else assignChipToBlank(blank.id, val);
          }}
          className={`${
            inline ? 'mx-1 my-0.5 inline-block max-w-full align-middle' : 'block w-full'
          } rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus-ring disabled:opacity-60 sm:text-sm`}
        >
          <option value="">Select…</option>
          {wordBank.map((chip) => {
            const usedElsewhere =
              !question.allowReuse && placedChipIds.has(chip.id) && placedId !== chip.id;
            return (
              <option key={chip.id} value={chip.id} disabled={usedElsewhere}>
                {chip.text}
              </option>
            );
          })}
        </select>
      );
    }

    return (
      <span
        key={blank.id}
        data-blank-id={blank.id}
        onDragOver={(e) => {
          if (isLocked) return;
          e.preventDefault();
          setDragOverBlankId(blank.id);
        }}
        onDragLeave={() => {
          if (dragOverBlankId === blank.id) setDragOverBlankId(null);
        }}
        onDrop={(e) => {
          if (isLocked) return;
          e.preventDefault();
          setDragOverBlankId(null);
          const droppedChipId = e.dataTransfer.getData('text/plain');
          if (droppedChipId) {
            assignChipToBlank(blank.id, droppedChipId);
          }
        }}
        className={`${
          inline ? 'mx-1 my-1 inline-flex align-middle' : 'flex w-full sm:w-auto sm:min-w-[200px]'
        } items-center gap-1.5 rounded-xl border-2 border-dashed px-3 py-1.5 text-sm transition-all ${
          isDragOver || isTarget
            ? 'border-primary-600 bg-primary-50/80'
            : placedId
            ? 'border-solid border-primary-300 bg-primary-50/60 text-primary-900'
            : 'border-slate-300 bg-slate-50 text-slate-500'
        }`}
      >
        <button
          type="button"
          disabled={isLocked}
          onClick={() => handleBlankSlotClick(blank.id)}
          aria-label={placedText ? `${slotLabel}: ${placedText}` : `Empty ${slotLabel}`}
          className="min-h-[28px] flex-1 text-left text-xs font-semibold focus-ring rounded sm:text-sm"
        >
          {placedText || (isTarget ? `Select word for ${slotLabel}...` : `Drop: ${slotLabel}`)}
        </button>
        {placedId && !isLocked && (
          <button
            type="button"
            onClick={() => clearDragBlank(blank.id)}
            aria-label={`Clear ${slotLabel}`}
            className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-danger focus-ring"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </span>
    );
  };

  const renderCodeBlankSlot = (blank, idx) => {
    const placedId = dragMap[blank.id] || '';
    const placedText = placedId ? wordBankMap[placedId] || placedId : '';
    const isTarget = activeBlankId === blank.id;
    const isDragOver = dragOverBlankId === blank.id;
    const slotLabel = blank.label || `Blank ${idx + 1}`;

    if (!isDragMode) {
      return (
        <select
          key={blank.id}
          aria-label={slotLabel}
          value={placedId}
          disabled={isLocked}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) clearDragBlank(blank.id);
            else assignChipToBlank(blank.id, val);
          }}
          className="mx-1 my-0.5 inline-block max-w-full rounded-md border border-slate-500 bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-200 focus:border-primary-400 focus:outline-none disabled:opacity-60 sm:text-sm"
        >
          <option value="">Select…</option>
          {wordBank.map((chip) => {
            const usedElsewhere =
              !question.allowReuse && placedChipIds.has(chip.id) && placedId !== chip.id;
            return (
              <option key={chip.id} value={chip.id} disabled={usedElsewhere}>
                {chip.text}
              </option>
            );
          })}
        </select>
      );
    }

    return (
      <span
        key={blank.id}
        data-blank-id={blank.id}
        draggable={Boolean(placedId) && !isLocked}
        onDragStart={(e) => {
          if (!placedId || isLocked) return;
          e.dataTransfer.setData('text/plain', placedId);
          e.dataTransfer.setData('application/x-slot', blank.id);
        }}
        onDragOver={(e) => {
          if (isLocked) return;
          e.preventDefault();
          setDragOverBlankId(blank.id);
        }}
        onDragLeave={() => {
          if (dragOverBlankId === blank.id) setDragOverBlankId(null);
        }}
        onDrop={(e) => {
          if (isLocked) return;
          e.preventDefault();
          setDragOverBlankId(null);
          const droppedChipId = e.dataTransfer.getData('text/plain');
          if (droppedChipId) assignChipToBlank(blank.id, droppedChipId);
        }}
        className={`mx-1 my-0.5 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 align-middle text-xs font-semibold transition-all sm:text-sm ${
          isDragOver || isTarget
            ? 'border-amber-300 bg-amber-950/80 text-amber-100'
            : placedId
            ? 'border-solid border-primary-400 bg-primary-600 text-white'
            : 'border-dashed border-amber-400/70 bg-amber-950/40 text-amber-200'
        }`}
      >
        <button
          type="button"
          disabled={isLocked}
          onClick={() => handleBlankSlotClick(blank.id)}
          aria-label={placedText ? `${slotLabel}: ${placedText}` : `Empty ${slotLabel}`}
          className="min-h-[24px] px-1 text-left focus:outline-none"
        >
          {placedText || (isTarget ? 'select chip…' : `drop: ${slotLabel}`)}
        </button>
        {placedId && !isLocked && (
          <button
            type="button"
            onClick={() => clearDragBlank(blank.id)}
            aria-label={`Clear ${slotLabel}`}
            className="rounded p-0.5 text-white/80 hover:bg-white/20 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </span>
    );
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">
            Question {questionNumber} of {totalQuestions}
          </span>
          {qType === 'drag-fill-blank' ? (
            <Badge tone="primary">{isDragMode ? 'Drag & Drop Blanks' : 'Dropdown Blanks'}</Badge>
          ) : (
            TYPE_LABELS[qType] && <Badge tone="primary">{TYPE_LABELS[qType]}</Badge>
          )}
          <Badge tone="info">{question.topic}</Badge>
          <Badge tone="neutral">{question.difficulty}</Badge>
          {isLocked && (
            <Badge tone="warning">
              <Lock className="h-3 w-3" />
              Locked
            </Badge>
          )}
        </div>
        <span className="text-xs font-medium tabular-nums text-slate-600">
          {question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
          {question.negativeMarks > 0 ? ` (−${question.negativeMarks} penalty)` : ''}
        </span>
      </div>

      {question.passage && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Reference Passage
          </p>
          <MarkdownRenderer content={question.passage} />
        </div>
      )}

      {googleDoc && (
        <GoogleDocEmbed
          embedUrl={googleDoc.embedUrl}
          openUrl={googleDoc.openUrl}
          title={`Question ${questionNumber} Document`}
        />
      )}

      {question.documentContent && (
        <div className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-2.5">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-800">
              <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Reference Document
            </span>
            {question.docUrl && !googleDoc && (
              <a
                href={question.docUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Open Source Doc
              </a>
            )}
          </div>
          <div className="p-4 sm:p-5">
            <MarkdownRenderer content={question.documentContent} />
          </div>
        </div>
      )}

      {questionImages.map((imgUrl, idx) => (
        <QuestionImage
          key={imgUrl}
          src={imgUrl}
          alt={questionImages.length > 1 ? `Question visual ${idx + 1}` : 'Question diagram'}
        />
      ))}

      {/* Prompt display: inline blank rendering when {{blankId}} tokens exist on blank types */}
      {qType === 'drag-fill-blank' && hasInlineBlankTokens ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-base leading-relaxed text-slate-900">
          {promptSegments.map((seg, i) => {
            if (seg.type === 'text') {
              return <span key={i}>{seg.value}</span>;
            }
            const blankIdx = blanks.findIndex((b) => b.id === seg.id);
            const blankObj = blanks[blankIdx] || { id: seg.id, label: `Blank ${blankIdx + 1}` };
            return renderBlankDropSlot(blankObj, blankIdx >= 0 ? blankIdx : i, true);
          })}
        </div>
      ) : isBlankType && blanks.length > 0 && hasInlineBlankTokens ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-base leading-loose text-slate-900">
          {promptSegments.map((seg, i) => {
            if (seg.type === 'text') {
              return <span key={i}>{seg.value}</span>;
            }
            const blankIdx = blanks.findIndex((b) => b.id === seg.id);
            const blankObj = blanks[blankIdx] || { id: seg.id, label: `Blank ${blankIdx + 1}` };
            const val =
              currentAnswer && typeof currentAnswer === 'object' && !Array.isArray(currentAnswer)
                ? currentAnswer[blankObj.id] || ''
                : '';
            return (
              <input
                key={blankObj.id}
                type="text"
                aria-label={blankObj.label || `Blank ${blankIdx + 1}`}
                value={val}
                disabled={isLocked}
                placeholder={blankObj.placeholder || blankObj.label || 'Type answer...'}
                onChange={(e) => handleMultiBlankInput(blankObj.id, e.target.value)}
                className="mx-1.5 my-1 inline-block w-40 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus-ring disabled:opacity-60"
              />
            );
          })}
        </div>
      ) : remainingPrompt ? (
        <div className="text-[15px] text-slate-900">
          <MarkdownRenderer content={remainingPrompt} className="text-[15px] text-slate-900" />
        </div>
      ) : null}

      {displayCodeSnippet && (
        <MarkdownRenderer
          content={`\`\`\`${question.codeLanguage || ''}\n${displayCodeSnippet}\n\`\`\``}
        />
      )}

      {/* Answer Controls */}
      {qType === 'coding' ? (
        <div className="space-y-2">
          <label
            htmlFor={`coding-${question.id}`}
            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Your Output / Code Answer
          </label>
          <textarea
            id={`coding-${question.id}`}
            rows={5}
            spellCheck={false}
            autoComplete="off"
            disabled={isLocked}
            value={typeof currentAnswer === 'string' ? currentAnswer : ''}
            onChange={(e) => onChangeAnswer(question.id, e.target.value)}
            placeholder="Type the exact output or code snippet here..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none disabled:opacity-60 sm:text-sm"
          />
        </div>
      ) : isBlankType && hasCodeTemplateBlanks ? (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Complete the Code Blanks
          </p>
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 font-mono text-xs leading-loose text-slate-100 sm:text-sm">
            <pre className="whitespace-pre font-mono">
              {codeTemplate.split('___').map((part, idx, arr) => {
                const blankObj = blanks[idx] || { id: `b${idx + 1}`, label: `Blank ${idx + 1}` };
                const val =
                  currentAnswer && typeof currentAnswer === 'object' && !Array.isArray(currentAnswer)
                    ? currentAnswer[blankObj.id] || ''
                    : '';
                return (
                  <span key={idx}>
                    {part}
                    {idx < arr.length - 1 && (
                      <input
                        type="text"
                        aria-label={blankObj.label || `Blank ${idx + 1}`}
                        value={val}
                        disabled={isLocked}
                        spellCheck={false}
                        autoComplete="off"
                        placeholder={blankObj.placeholder || `Blank ${idx + 1}`}
                        onChange={(e) => handleMultiBlankInput(blankObj.id, e.target.value)}
                        className="mx-1.5 my-0.5 inline-block w-36 max-w-full rounded-md border border-primary-400/70 bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-200 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none disabled:opacity-60 sm:text-sm"
                      />
                    )}
                  </span>
                );
              })}
            </pre>
          </div>
        </div>
      ) : isBlankType ? (
        blanks.length > 0 && hasInlineBlankTokens ? null : blanks.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {blanks.map((b, idx) => {
              const val =
                currentAnswer && typeof currentAnswer === 'object' && !Array.isArray(currentAnswer)
                  ? currentAnswer[b.id] || ''
                  : '';
              return (
                <div key={b.id}>
                  <label
                    htmlFor={`blank-${question.id}-${b.id}`}
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    {b.label || `Blank ${idx + 1}`}
                  </label>
                  <input
                    id={`blank-${question.id}-${b.id}`}
                    type="text"
                    value={val}
                    disabled={isLocked}
                    onChange={(e) => handleMultiBlankInput(b.id, e.target.value)}
                    placeholder={b.placeholder || 'Type your answer here...'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus-ring disabled:opacity-60"
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            <label
              htmlFor={`blank-${question.id}`}
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Your Answer
            </label>
            <input
              id={`blank-${question.id}`}
              type="text"
              value={typeof currentAnswer === 'string' ? currentAnswer : ''}
              disabled={isLocked}
              onChange={(e) => onChangeAnswer(question.id, e.target.value)}
              placeholder="Type your answer here..."
              className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus-ring disabled:opacity-60"
            />
          </div>
        )
      ) : qType === 'drag-fill-blank' ? (
        <div className="space-y-4">
          {hasCodeTemplateBlanks ? (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {isDragMode
                  ? 'Drag options into the code gaps (or click a chip to place)'
                  : 'Select the correct option for each code gap'}
              </p>
              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 font-mono text-xs leading-loose text-slate-100 sm:text-sm">
                <pre className="whitespace-pre font-mono">
                  {codeTemplate.split('___').map((part, idx, arr) => {
                    const blankObj = blanks[idx] || {
                      id: `b${idx + 1}`,
                      label: `Blank ${idx + 1}`,
                    };
                    return (
                      <span key={idx}>
                        {part}
                        {idx < arr.length - 1 && renderCodeBlankSlot(blankObj, idx)}
                      </span>
                    );
                  })}
                </pre>
              </div>
            </div>
          ) : !hasInlineBlankTokens && blanks.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {blanks.map((blank, idx) => (
                <div key={blank.id} className="space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {blank.label || `Blank ${idx + 1}`}
                  </span>
                  {isDragMode ? (
                    renderBlankDropSlot(blank, idx, false)
                  ) : (
                    <Select
                      aria-label={blank.label || `Blank ${idx + 1}`}
                      value={dragMap[blank.id] || ''}
                      disabled={isLocked}
                      placeholder="Select option..."
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) clearDragBlank(blank.id);
                        else assignChipToBlank(blank.id, val);
                      }}
                      options={wordBank.map((chip) => ({
                        value: chip.id,
                        label: chip.text,
                      }))}
                    />
                  )}
                </div>
              ))}
            </div>
          ) : null}

          {/* Word Bank Tray (Drag Mode Only) */}
          {isDragMode && (
            <div
              onDragOver={(e) => {
                if (isLocked) return;
                e.preventDefault();
              }}
              onDrop={(e) => {
                if (isLocked) return;
                e.preventDefault();
                const fromSlot = e.dataTransfer.getData('application/x-slot');
                if (fromSlot) clearDragBlank(fromSlot);
              }}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Word Bank — Drag into blanks or click a chip to place
                </p>
                {Object.keys(dragMap).length > 0 && !isLocked && (
                  <button
                    type="button"
                    onClick={clearAllDragBlanks}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-ring"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Blanks
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {wordBank.map((chip) => {
                  const isPlaced = !question.allowReuse && placedChipIds.has(chip.id);
                  const isSelected = selectedChipId === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      draggable={!isLocked}
                      disabled={isLocked}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', chip.id);
                        setSelectedChipId(chip.id);
                      }}
                      onClick={() => handleWordChipClick(chip.id)}
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all focus-ring sm:text-sm ${
                        isSelected
                          ? 'border-primary-600 bg-primary-600 text-white shadow-sm'
                          : isPlaced
                          ? 'border-slate-200 bg-slate-100 text-slate-400'
                          : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-primary-400 hover:bg-primary-50/70'
                      } ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-grab active:cursor-grabbing'}`}
                    >
                      <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                      <span>{chip.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : qType === 'matching' ? (
        <div className="space-y-3">
          {(question.leftItems || []).map((left) => {
            const selectedRight =
              currentAnswer && typeof currentAnswer === 'object' ? currentAnswer[left.id] || '' : '';
            return (
              <div
                key={left.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm font-medium text-slate-900">{left.text}</span>
                <div className="w-full sm:w-72">
                  <Select
                    value={selectedRight}
                    disabled={isLocked}
                    placeholder="Select match..."
                    onChange={(e) => handleMatchingChange(left.id, e.target.value)}
                    options={(question.rightItems || []).map((r) => ({
                      value: r.id,
                      label: r.text,
                    }))}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : isMultiChoice ? (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Select all that apply
          </legend>
          {(question.options || []).map((opt, idx) => {
            const selectedArr = Array.isArray(currentAnswer) ? currentAnswer : [];
            const checked = selectedArr.includes(opt.id);
            const letter = String.fromCharCode(65 + idx);
            return (
              <label
                key={opt.id}
                className={`flex min-h-[42px] cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                  checked
                    ? 'border-primary-600 bg-primary-50/70 ring-1 ring-primary-600 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                } ${isLocked ? 'cursor-not-allowed opacity-75' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={isLocked}
                  onChange={() => handleToggleMulti(opt.id)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus-ring"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    checked ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {letter}
                </span>
                <div className="min-w-0 flex-1 text-sm text-slate-800">
                  <MarkdownRenderer
                    content={opt.text}
                    enableImageZoom={false}
                    className="prose-p:my-0 prose-p:leading-snug text-sm text-slate-800"
                  />
                </div>
              </label>
            );
          })}
        </fieldset>
      ) : (
        <fieldset className="space-y-2">
          <legend className="sr-only">Choose one option</legend>
          {(question.options || []).map((opt, idx) => {
            const checked = currentAnswer === opt.id;
            const letter = String.fromCharCode(65 + idx);
            return (
              <label
                key={opt.id}
                className={`flex min-h-[42px] cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                  checked
                    ? 'border-primary-600 bg-primary-50/70 ring-1 ring-primary-600 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                } ${isLocked ? 'cursor-not-allowed opacity-75' : ''}`}
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  checked={checked}
                  disabled={isLocked}
                  onChange={() => !isLocked && onChangeAnswer(question.id, opt.id)}
                  className="mt-0.5 h-4 w-4 border-slate-300 text-primary-600 focus-ring"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    checked ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {letter}
                </span>
                <div className="min-w-0 flex-1 text-sm text-slate-800">
                  <MarkdownRenderer
                    content={opt.text}
                    enableImageZoom={false}
                    className="prose-p:my-0 prose-p:leading-snug text-sm text-slate-800"
                  />
                </div>
              </label>
            );
          })}
        </fieldset>
      )}

      {/* Optional Collapsible Hint */}
      {question.hint && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setHintOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus-ring"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>{hintOpen ? 'Hide Hint' : 'Show Hint'}</span>
          </button>
          {hintOpen && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-sm text-amber-950">
              <MarkdownRenderer content={question.hint} />
            </div>
          )}
        </div>
      )}

      {/* Instant Feedback Flow for Practice Drills */}
      {isInstantFeedback && !instantFeedback && (
        <div className="pt-2">
          <Button
            variant="secondary"
            size="sm"
            loading={checkingFeedback}
            disabled={!hasProvidedAnswer(currentAnswer)}
            onClick={() => onCheckInstantFeedback?.(question.id)}
          >
            <Sparkles className="h-4 w-4" />
            Check Answer &amp; Lock
          </Button>
        </div>
      )}

      {instantFeedback && (
        <div
          className={`space-y-2 rounded-xl border p-3.5 text-sm ${
            instantFeedback.revealedOnly
              ? 'border-primary-200 bg-primary-50/70 text-slate-900'
              : instantFeedback.isCorrect
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          <div className="flex items-start gap-2 font-semibold">
            {instantFeedback.revealedOnly ? (
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 text-primary-900">
                  <Eye className="h-5 w-5 shrink-0 text-primary-600" />
                  <span>
                    {qType === 'coding'
                      ? 'Expected output:'
                      : `Answer: ${
                          instantFeedback.formattedCorrectAnswers ||
                          (instantFeedback.correctAnswers || []).join(', ')
                        }`}
                  </span>
                </div>
                {qType === 'coding' && (instantFeedback.correctAnswers || []).length > 0 && (
                  <pre className="overflow-x-auto rounded-lg border border-primary-200 bg-white p-3 font-mono text-xs text-slate-900">
                    {(instantFeedback.correctAnswers || []).join('\n')}
                  </pre>
                )}
              </div>
            ) : instantFeedback.isCorrect ? (
              <>
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                <span>Correct Answer!</span>
              </>
            ) : (
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 shrink-0 text-danger" />
                  <span>
                    {qType === 'coding'
                      ? 'Incorrect — Expected output:'
                      : `Incorrect — Correct answer: ${
                          instantFeedback.formattedCorrectAnswers ||
                          (instantFeedback.correctAnswers || []).join(', ')
                        }`}
                  </span>
                </div>
                {qType === 'coding' && (instantFeedback.correctAnswers || []).length > 0 && (
                  <pre className="overflow-x-auto rounded-lg border border-emerald-200 bg-white p-3 font-mono text-xs text-emerald-950">
                    {(instantFeedback.correctAnswers || []).join('\n')}
                  </pre>
                )}
              </div>
            )}
          </div>
          {instantFeedback.explanation && (
            <div className="pt-1">
              <MarkdownRenderer content={instantFeedback.explanation} />
            </div>
          )}
          <ReferenceLinksBar
            references={instantFeedback.references}
            referenceLink={instantFeedback.referenceLink}
            onOpenReference={(ref) => setActiveRef(ref)}
          />
        </div>
      )}

      <ReferenceModal
        open={Boolean(activeRef)}
        url={activeRef?.url}
        title={activeRef?.label || 'Reference Document'}
        onClose={() => setActiveRef(null)}
      />
    </div>
  );
}

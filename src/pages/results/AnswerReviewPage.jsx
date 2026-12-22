import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { getAnswerReview } from '@/services/examService';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { MarkdownRenderer } from '@/components/common/MarkdownRenderer';
import {
  GoogleDocEmbed,
  QuestionImage,
  ReferenceLinksBar,
  ReferenceModal,
} from '@/components/examination/QuestionMedia';
import { collectQuestionImages, extractGoogleDocFromQuestion } from '@/utils/mediaUrls';

function formatAnswerDisplay(ans, item) {
  if (ans === null || ans === undefined || ans === '') return 'Not answered';

  const normalizedBank = (item.options || item.wordBank || []).map((o) =>
    typeof o === 'string' ? { id: o, text: o } : o
  );
  const optMap = Object.fromEntries(normalizedBank.map((o) => [o.id, o.text]));
  const blankMap = Object.fromEntries(
    (item.blanks || []).map((b, i) => [b.id, b.label || `Blank ${i + 1}`])
  );

  if (item.type === 'drag-fill-blank') {
    if (Array.isArray(ans)) {
      return ans
        .map((entry, idx) => {
          const s = String(entry);
          if (s.includes(':')) {
            const [bId, oId] = s.split(':');
            return `${blankMap[bId] || bId}: ${optMap[oId] || oId}`;
          }
          const bLabel = item.blanks?.[idx]?.label || `Blank ${idx + 1}`;
          return `${bLabel}: ${optMap[s] || s}`;
        })
        .join('; ');
    }
    if (typeof ans === 'object') {
      const entries = Object.entries(ans).filter(([, v]) => Boolean(v));
      if (!entries.length) return 'Not answered';
      return entries
        .map(([bId, oId]) => `${blankMap[bId] || bId}: ${optMap[oId] || oId}`)
        .join('; ');
    }
  }

  if (item.type === 'fill-in-blank' || item.type === 'fill_in_blank') {
    if (Array.isArray(ans)) {
      return ans
        .map((entry, idx) => {
          const s = String(entry);
          if (s.includes(':')) {
            const idxColon = s.indexOf(':');
            const bId = s.slice(0, idxColon);
            const val = s.slice(idxColon + 1);
            return `${blankMap[bId] || bId}: ${val}`;
          }
          const bLabel = item.blanks?.[idx]?.label || `Blank ${idx + 1}`;
          return item.blanks?.length ? `${bLabel}: ${s}` : s;
        })
        .join('; ');
    }
    if (typeof ans === 'object') {
      const entries = Object.entries(ans).filter(([, v]) => String(v || '').trim().length > 0);
      if (!entries.length) return 'Not answered';
      return entries
        .map(([bId, val]) => `${blankMap[bId] || bId}: ${val}`)
        .join('; ');
    }
  }

  if (item.type === 'matching' && typeof ans === 'object' && !Array.isArray(ans)) {
    const leftMap = Object.fromEntries((item.leftItems || []).map((l) => [l.id, l.text]));
    const rightMap = Object.fromEntries((item.rightItems || []).map((r) => [r.id, r.text]));
    return Object.entries(ans)
      .map(([l, r]) => `${leftMap[l] || l} → ${rightMap[r] || r}`)
      .join('; ');
  }
  if (Array.isArray(ans)) {
    if (item.type === 'matching') {
      return ans.join('; ');
    }
    return ans.map((id) => optMap[id] || id).join(', ');
  }
  if (normalizedBank.length) {
    return optMap[ans] || String(ans);
  }
  return String(ans);
}

export function AnswerReviewPage() {
  const { attemptId } = useParams();
  const [filter, setFilter] = useState('all');
  const [activeRef, setActiveRef] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['student', 'answerReview', attemptId],
    enabled: Boolean(attemptId),
    queryFn: () => getAnswerReview({ attemptId }),
  });

  const allItems = useMemo(() => data?.items || [], [data]);
  const counts = useMemo(
    () => ({
      all: allItems.length,
      correct: allItems.filter((i) => i.status === 'correct').length,
      incorrect: allItems.filter((i) => i.status === 'incorrect').length,
      unanswered: allItems.filter((i) => i.status === 'unanswered').length,
    }),
    [allItems]
  );

  const filteredItems = useMemo(() => {
    if (filter === 'correct') return allItems.filter((i) => i.status === 'correct');
    if (filter === 'incorrect') return allItems.filter((i) => i.status === 'incorrect');
    if (filter === 'unanswered') return allItems.filter((i) => i.status === 'unanswered');
    return allItems;
  }, [allItems, filter]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-52 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data?.result) {
    return (
      <div className="py-10">
        <EmptyState
          title="Answer review unavailable"
          description={error?.message || 'Review is disabled or unavailable for this attempt.'}
          action={
            <Link to={`/student/results/${attemptId}`}>
              <Button>Back to Result</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/student/results/${attemptId}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Result Summary
        </Link>
        <Badge tone={data.result.passed ? 'success' : 'danger'}>
          Score: {data.result.percentage}% ({data.result.passed ? 'Passed' : 'Not Passed'})
        </Badge>
      </div>

      <Card className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Answer Review — {data.result.testTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect every question and compare your selection with the verified answer key and
            explanations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'correct', label: `Correct (${counts.correct})` },
            { id: 'incorrect', label: `Incorrect (${counts.incorrect})` },
            { id: 'unanswered', label: `Unanswered (${counts.unanswered})` },
          ].map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant={filter === f.id ? 'primary' : 'secondary'}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </Card>

      {filteredItems.length === 0 ? (
        <EmptyState title="No questions match this filter" />
      ) : (
        <div className="space-y-5">
          {filteredItems.map((item) => {
            const { doc: googleDoc, remainingPrompt } = extractGoogleDocFromQuestion(item);
            const itemImages = collectQuestionImages(item);
            const borderAccent =
              item.status === 'correct'
                ? 'border-l-4 border-l-emerald-500'
                : item.status === 'incorrect'
                ? 'border-l-4 border-l-red-500'
                : 'border-l-4 border-l-slate-300';

            return (
              <Card key={item.questionId} className={`space-y-4 ${borderAccent}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                      Q{item.number}
                    </span>
                    {item.status === 'correct' && (
                      <Badge tone="success">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct (+{item.marksEarned})
                      </Badge>
                    )}
                    {item.status === 'incorrect' && (
                      <Badge tone="danger">
                        <XCircle className="h-3.5 w-3.5" /> Incorrect ({item.marksEarned})
                      </Badge>
                    )}
                    {item.status === 'unanswered' && (
                      <Badge tone="neutral">
                        <MinusCircle className="h-3.5 w-3.5" /> Unanswered (0)
                      </Badge>
                    )}
                    <Badge tone="info">{item.topic}</Badge>
                  </div>
                </div>

                {item.passage && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                    <MarkdownRenderer content={item.passage} />
                  </div>
                )}

                {googleDoc && (
                  <GoogleDocEmbed
                    embedUrl={googleDoc.embedUrl}
                    openUrl={googleDoc.openUrl}
                    title={`Question ${item.number} Document`}
                  />
                )}

                {item.documentContent && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 text-sm">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-blue-700">
                      Reference Document
                    </p>
                    <MarkdownRenderer content={item.documentContent} />
                  </div>
                )}

                {itemImages.map((imgUrl, idx) => (
                  <QuestionImage
                    key={imgUrl}
                    src={imgUrl}
                    alt={itemImages.length > 1 ? `Diagram ${idx + 1}` : 'Question diagram'}
                  />
                ))}
                {item.codeSnippet && (
                  <MarkdownRenderer
                    content={`\`\`\`${item.codeLanguage || ''}\n${item.codeSnippet}\n\`\`\``}
                  />
                )}
                {item.codeTemplate && !item.codeSnippet && (
                  <MarkdownRenderer
                    content={`\`\`\`${item.codeLanguage || ''}\n${item.codeTemplate}\n\`\`\``}
                  />
                )}
                {remainingPrompt && <MarkdownRenderer content={remainingPrompt} />}

                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Your Response
                    </p>
                    {item.type === 'coding' ? (
                      <pre className="mt-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-900">
                        {formatAnswerDisplay(item.studentAnswer, item)}
                      </pre>
                    ) : (
                      <p className="mt-1 font-medium text-slate-900">
                        {formatAnswerDisplay(item.studentAnswer, item)}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Correct Answer
                    </p>
                    {item.type === 'coding' ? (
                      <pre className="mt-1 overflow-x-auto rounded-lg border border-emerald-200 bg-white p-2.5 font-mono text-xs text-emerald-950">
                        {formatAnswerDisplay(item.correctAnswers, item)}
                      </pre>
                    ) : (
                      <p className="mt-1 font-medium text-slate-900">
                        {formatAnswerDisplay(item.correctAnswers, item)}
                      </p>
                    )}
                  </div>
                </div>

                {item.explanation && (
                  <div className="rounded-xl border border-primary-100 bg-primary-50/50 p-4 text-sm">
                    <p className="mb-1 text-xs font-bold uppercase tracking-wider text-primary-700">
                      Explanation
                    </p>
                    <MarkdownRenderer content={item.explanation} />
                  </div>
                )}

                <ReferenceLinksBar
                  references={item.references}
                  referenceLink={item.referenceLink}
                  onOpenReference={(ref) => setActiveRef(ref)}
                />
              </Card>
            );
          })}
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

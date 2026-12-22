import { Link } from 'react-router-dom';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { formatDifficulty } from '@/utils/format';
import { formatInr, getCoursePricing } from '@/services/subscriptionService';

const DIFFICULTY_TONE = {
  beginner: 'success',
  intermediate: 'primary',
  advanced: 'warning',
};

function pluralize(count, singular, plural) {
  const num = Number(count ?? 0);
  return `${num} ${num === 1 ? singular : plural}`;
}

function getAccentBarClass(course) {
  const key = `${course?.id || ''} ${course?.slug || ''}`.toLowerCase();
  if (key.includes('databricks')) return 'bg-rose-500';
  if (key.includes('aws')) return 'bg-amber-500';
  if (key.includes('gcp')) return 'bg-blue-600';
  if (key.includes('azure')) return 'bg-sky-500';
  return 'bg-primary-600';
}

export function CourseCard({ course, categoryName }) {
  const { sixMonthPrice, oneYearPrice, savingsPct } = getCoursePricing(course);

  return (
    <Card
      data-testid="certificate-card"
      interactive
      padding="p-0"
      className="flex h-full flex-col overflow-hidden"
    >
      <div className={`h-1.5 w-full ${getAccentBarClass(course)}`} aria-hidden="true" />
      <div className="flex flex-1 flex-col p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {categoryName && <Badge tone="info">{categoryName}</Badge>}
          <Badge tone={DIFFICULTY_TONE[course.difficulty] || 'neutral'}>
            {formatDifficulty(course.difficulty)}
          </Badge>
        </div>

        <h3 className="mt-4 font-display text-lg font-bold leading-snug text-slate-900">
          <Link to={`/certificates/${course.slug}`} className="rounded hover:text-primary-600 focus-ring">
            {course.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {course.shortDescription}
        </p>

        <div className="mt-auto pt-5">
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-700">
            <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 tabular-nums">
              {pluralize(course.practiceTestCount, 'Practice Test', 'Practice Tests')}
            </span>
            <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 tabular-nums">
              {pluralize(course.mockTestCount, 'Mock Test', 'Mock Tests')}
            </span>
            <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 tabular-nums">
              {pluralize(course.moduleCount, 'Module', 'Modules')}
            </span>
            <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 tabular-nums">
              {pluralize(course.totalQuestions, 'Question', 'Questions')}
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs text-slate-700">
            <div className="tabular-nums">
              <span className="font-bold text-slate-900">{formatInr(sixMonthPrice)}</span>
              <span className="text-slate-500"> / 6 mo</span>
            </div>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <div className="tabular-nums">
              <span className="font-bold text-primary-700">{formatInr(oneYearPrice)}</span>
              <span className="text-slate-500"> / 1 yr</span>
              {savingsPct > 0 && (
                <span className="ml-1.5 rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-bold text-primary-700">
                  -{savingsPct}%
                </span>
              )}
            </div>
          </div>

          <div className="mt-4">
            <Link to={`/certificates/${course.slug}`} className="block">
              <Button variant="secondary" className="w-full justify-center">
                View Practice Tests
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}

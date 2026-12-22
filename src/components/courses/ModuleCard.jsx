import { Link } from 'react-router-dom';
import { ChevronRight, FileText, HelpCircle } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';

export function ModuleCard({ module, courseSlug }) {
  const practiceCount = module.practiceTestCount ?? 0;
  const questionCount = module.questionCount ?? 0;

  return (
    <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary-600">
          Domain {module.sortOrder}
        </span>
        <h3 className="mt-0.5 text-base font-semibold text-slate-900">
          {module.title}
        </h3>
        <p className="mt-1 text-sm text-slate-600">{module.description}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3.5 w-3.5" />
            {practiceCount} {practiceCount === 1 ? 'Practice Test' : 'Practice Tests'}
          </span>
          <span className="inline-flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5" />
            {questionCount} {questionCount === 1 ? 'Question' : 'Questions'}
          </span>
        </div>
      </div>
      <div className="shrink-0">
        <Link to={`/certificates/${courseSlug}/modules/${module.slug}`}>
          <Button variant="secondary" size="sm">
            View Tests
            <ChevronRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </Card>
  );
}

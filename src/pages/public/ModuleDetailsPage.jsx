import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useModuleBySlugs, useTests } from '@/hooks/useCatalog';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { TestCard } from '@/components/tests/TestCard';

export function ModuleDetailsPage() {
  const { courseSlug, moduleSlug } = useParams();
  const { data, isLoading } = useModuleBySlugs(courseSlug, moduleSlug);
  const course = data?.course;
  const module = data?.module;

  const { data: tests = [], isLoading: testsLoading } = useTests(
    course && module ? { courseId: course.id, moduleId: module.id } : {}
  );

  if (isLoading) {
    return (
      <div className="container-page space-y-4 py-10">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!course || !module) {
    return (
      <div className="container-page py-16">
        <EmptyState
          title="Domain not found"
          description="The requested domain does not exist or is not published."
          action={
            <Link to="/certificates" className="text-sm font-medium text-primary-600 hover:underline">
              Browse Certificates
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="container-page space-y-6 py-10">
      <Link
        to={`/certificates/${course.slug}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-primary-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {course.title}
      </Link>

      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-primary-600">
          Domain {module.sortOrder}
        </span>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">{module.title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          {module.description}
        </p>
      </div>

      <div className="pt-2">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">
          Practice Tests in this Domain ({tests.length})
        </h2>
        {testsLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : tests.length === 0 ? (
          <EmptyState title="No published tests in this domain yet" />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tests.map((test) => (
              <TestCard key={test.id} test={test} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

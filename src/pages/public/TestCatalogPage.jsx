import { useMemo, useState } from 'react';
import { useCourses, useTests } from '@/hooks/useCatalog';
import { useDebounce } from '@/hooks/useDebounce';
import { SearchInput } from '@/components/common/SearchInput';
import { Select } from '@/components/common/Select';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { CardSkeletonGrid } from '@/components/common/Skeleton';
import { TestCard } from '@/components/tests/TestCard';

const PAGE_SIZE = 9;

export function TestCatalogPage({ type, title, subtitle }) {
  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 250);
  const { data: courses = [] } = useCourses();
  const { data: tests = [], isLoading } = useTests({ type });

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return tests.filter((t) => {
      if (courseId && t.courseId !== courseId) return false;
      if (difficulty && t.difficulty !== difficulty) return false;
      if (q) {
        const hay = `${t.title} ${t.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tests, courseId, difficulty, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
      <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder={`Search ${type === 'mock' ? 'mock exams' : 'practice tests'}...`}
        />
        <Select
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            setPage(1);
          }}
          placeholder="All Certificates"
          options={courses.map((c) => ({ value: c.id, label: c.title }))}
        />
        <Select
          value={difficulty}
          onChange={(e) => {
            setDifficulty(e.target.value);
            setPage(1);
          }}
          placeholder="All Difficulties"
          options={[
            { value: 'beginner', label: 'Beginner' },
            { value: 'intermediate', label: 'Intermediate' },
            { value: 'advanced', label: 'Advanced' },
          ]}
        />
      </div>

      <div className="mt-8">
        {isLoading ? (
          <CardSkeletonGrid count={6} />
        ) : paginated.length === 0 ? (
          <EmptyState
            title={`No ${type === 'mock' ? 'mock examinations' : 'practice tests'} found`}
            description="Try adjusting your filters or publish tests from the JSON content pipeline."
          />
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {paginated.map((test) => (
                <TestCard key={test.id} test={test} />
              ))}
            </div>
            <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

export function PracticeTestsPage() {
  return (
    <TestCatalogPage
      type="practice"
      title="Practice Tests"
      subtitle="Focused module-level drills with configurable timing and detailed explanations."
    />
  );
}

export function MockTestsPage() {
  return (
    <TestCatalogPage
      type="mock"
      title="Mock Examinations"
      subtitle="Realistic timed certification simulations with multi-module coverage and server-side scoring."
    />
  );
}

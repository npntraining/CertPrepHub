import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { useCategories, useCourses } from '@/hooks/useCatalog';
import { useDebounce } from '@/hooks/useDebounce';
import { SearchInput } from '@/components/common/SearchInput';
import { Select } from '@/components/common/Select';
import { Pagination } from '@/components/common/Pagination';
import { EmptyState } from '@/components/common/EmptyState';
import { CardSkeletonGrid } from '@/components/common/Skeleton';
import { CourseCard } from '@/components/courses/CourseCard';

const PAGE_SIZE = 9;

export function CoursesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('category') || '');
  const [difficulty, setDifficulty] = useState('');
  const [sortBy, setSortBy] = useState('sortOrder');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 250);
  const { data: categories = [] } = useCategories();
  const { data: courses = [], isLoading } = useCourses();

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.title])),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = courses.filter((course) => {
      if (categoryId && course.categoryId !== categoryId) return false;
      if (difficulty && course.difficulty !== difficulty) return false;
      if (q) {
        const haystack = [
          course.title,
          course.shortDescription,
          ...(course.tags || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'questions') return (b.totalQuestions || 0) - (a.totalQuestions || 0);
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
  }, [courses, categoryId, difficulty, debouncedSearch, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleCategoryChange = (value) => {
    setCategoryId(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('category', value);
    else next.delete('category');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Certificates</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Browse published certification tracks with multiple practice tests and mock examinations.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold tabular-nums text-slate-700">
          Showing {filtered.length} {filtered.length === 1 ? 'certificate' : 'certificates'}
        </span>
      </div>

      {/* Category Quick Filter Pills */}
      {categories.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleCategoryChange('')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-ring ${
              !categoryId
                ? 'bg-primary-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-slate-50'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryChange(cat.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-ring ${
                categoryId === cat.id
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-slate-50'
              }`}
            >
              {cat.title}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search certificates (AWS, GCP, Databricks, Azure)..."
        />
        <Select
          value={categoryId}
          onChange={(e) => handleCategoryChange(e.target.value)}
          placeholder="All Categories"
          aria-label="Filter by category"
          options={categories.map((c) => ({ value: c.id, label: c.title }))}
        />
        <Select
          value={difficulty}
          onChange={(e) => {
            setDifficulty(e.target.value);
            setPage(1);
          }}
          placeholder="All Difficulties"
          aria-label="Filter by difficulty"
          options={[
            { value: 'beginner', label: 'Beginner' },
            { value: 'intermediate', label: 'Intermediate' },
            { value: 'advanced', label: 'Advanced' },
          ]}
        />
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort certificates"
          options={[
            { value: 'sortOrder', label: 'Recommended Order' },
            { value: 'title', label: 'Title (A–Z)' },
            { value: 'questions', label: 'Most Questions' },
          ]}
        />
      </div>

      <div className="mt-8">
        {isLoading ? (
          <CardSkeletonGrid count={6} />
        ) : paginated.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No matching certificates found"
            description="Try clearing your search filter or selecting another category."
          />
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {paginated.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  categoryName={categoryMap[course.categoryId]}
                />
              ))}
            </div>
            <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

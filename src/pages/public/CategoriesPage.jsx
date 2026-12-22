import { Link } from 'react-router-dom';
import { FolderTree, ArrowRight } from 'lucide-react';
import { useCategories } from '@/hooks/useCatalog';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { CardSkeletonGrid } from '@/components/common/Skeleton';

export function CategoriesPage() {
  const { data: categories = [], isLoading } = useCategories();

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold text-slate-900">Categories</h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Explore certification tracks and question banks organized by technical domain.
      </p>

      <div className="mt-8">
        {isLoading ? (
          <CardSkeletonGrid count={4} />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={FolderTree}
            title="No categories published"
            description="Categories imported into Firestore will display here."
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <Link key={cat.id} to={`/certificates?category=${encodeURIComponent(cat.id)}`}>
                <Card className="flex h-full flex-col justify-between transition-shadow hover:border-primary-400 hover:shadow-md">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg bg-primary-50 p-2.5 text-primary-600">
                        <FolderTree className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {cat.courseCount ?? 0} Certificates
                      </span>
                    </div>
                    <h2 className="mt-4 text-lg font-semibold text-slate-900">
                      {cat.title}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600">
                      {cat.description}
                    </p>
                  </div>
                  <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary-600">
                    Browse Certificates <ArrowRight className="h-4 w-4" />
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

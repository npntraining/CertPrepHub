import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Sparkles,
  Target,
} from 'lucide-react';
import { useCategories, useCourses, useTests } from '@/hooks/useCatalog';
import { formatInr, getCoursePricing } from '@/services/subscriptionService';
import { SearchInput } from '@/components/common/SearchInput';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/EmptyState';
import { CardSkeletonGrid } from '@/components/common/Skeleton';
import { CourseCard } from '@/components/courses/CourseCard';
import { TestCard } from '@/components/tests/TestCard';

const SAMPLE_PREVIEW_QUESTION = {
  topic: 'Delta Lake • Databricks Associate',
  prompt: 'Which feature guarantees reliable multi-table updates and prevents partial writes in Delta Lake?',
  options: [
    { id: 'a', label: 'A', text: 'ACID transactions backed by a transaction log' },
    { id: 'b', label: 'B', text: 'Manual CSV snapshot folders' },
    { id: 'c', label: 'C', text: 'Client-side browser caching' },
    { id: 'd', label: 'D', text: 'Unstructured text indexing' },
  ],
  correctId: 'a',
  explanation: 'Delta Lake maintains an ordered transaction log (_delta_log) providing ACID atomicity and isolation.',
};

const FAQS = [
  {
    q: 'How do 6-Month and 1-Year certificate subscriptions work?',
    a: 'Pick any certification track (such as AWS, GCP, Databricks, Azure, or Python), subscribe for 6 Months or 1 Year, and instantly unlock every practice test and mock exam in that certificate.',
  },
  {
    q: 'Can I retake practice tests to improve my weak topics?',
    a: 'Yes! Practice tests support retakes so you can drill specific modules, review explanations, and track accuracy gains across every topic.',
  },
  {
    q: 'When do I see correct answers and explanations?',
    a: 'Mock examinations release full explanations and topic breakdowns right after submission so they feel like exam day. Practice tests support review after submission or instant per-question checks.',
  },
  {
    q: 'Can I study and take practice tests from my phone or laptop?',
    a: 'Yes. Every certificate page, exam simulator, question palette, and analytics chart is built to work cleanly on phones, tablets, and desktops.',
  },
];

export function HomePage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [previewAnswer, setPreviewAnswer] = useState(null);
  const [openFaq, setOpenFaq] = useState(0);
  const navigate = useNavigate();

  const { data: categories = [] } = useCategories();
  const { data: courses = [], isLoading: courseLoading } = useCourses();
  const { data: practiceTests = [], isLoading: practiceLoading } = useTests({ type: 'practice' });
  const { data: mockTests = [], isLoading: mockLoading } = useTests({ type: 'mock' });

  const categoryMap = Object.fromEntries(categories.map((c) => [c.id, c.title]));
  const featuredCourses = courses.filter((c) => c.isFeatured);
  const baseCourses = featuredCourses.length > 0 ? featuredCourses : courses;
  const visibleCertificates = (
    selectedCategory === 'all'
      ? baseCourses
      : courses.filter((c) => c.categoryId === selectedCategory)
  ).slice(0, 6);

  const totalQuestions = courses.reduce((sum, c) => sum + Number(c.totalQuestions || 0), 0);
  const lowestSixMonthPrice = courses.length
    ? Math.min(...courses.map((c) => getCoursePricing(c).sixMonthPrice))
    : 799;

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/certificates?q=${encodeURIComponent(q)}` : '/certificates');
  };

  return (
    <div className="pb-12">
      {/* Split Hero with Interactive Mini Exam Simulator */}
      <section className="bg-hero-grid border-b border-slate-200/80 py-12 sm:py-16 lg:py-20">
        <div className="container-page grid gap-10 lg:grid-cols-12 lg:items-center">
          {/* Left Column: Value Prop + Search + CTAs */}
          <div className="min-w-0 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-white/95 px-3.5 py-1 text-xs font-semibold text-primary-700 shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
              Cloud, Data &amp; Programming Exam Simulator
            </span>

            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1]">
              Pass Your AWS, GCP, Databricks &amp; Azure Exams on the{' '}
              <span className="text-primary-600">First Try</span>
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Build exam-day speed with module-wise practice drills, realistic timed mock exams,
              clear answer explanations, and weak-topic analytics.
            </p>

            <form
              onSubmit={handleSearchSubmit}
              className="mt-7 flex max-w-xl flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-card sm:flex-row"
            >
              <SearchInput
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Search certificates (AWS, GCP, Databricks, Azure)..."
                ariaLabel="Search certificates and practice tests"
                className="flex-1"
              />
              <Button type="submit" size="lg" className="shrink-0">
                Search
              </Button>
            </form>

            {/* Quick Provider Chips */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">Quick tracks:</span>
              {['AWS', 'GCP', 'Databricks', 'Azure', 'Python'].map((track) => (
                <Link
                  key={track}
                  to={`/certificates?q=${encodeURIComponent(track)}`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                >
                  {track}
                </Link>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/certificates">
                <Button size="lg">
                  Start Practicing
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/pricing">
                <Button variant="secondary" size="lg">
                  View 6M &amp; 1Y Plans
                </Button>
              </Link>
            </div>

          </div>

          {/* Right Column: Interactive Mini Exam Experience Preview */}
          <div className="min-w-0 lg:col-span-5">
            <Card padding="p-0" className="overflow-hidden border-slate-200/90 shadow-elevated">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-primary-600">
                    Try a Live Question
                  </p>
                  <p className="truncate text-xs font-semibold text-slate-700">
                    {SAMPLE_PREVIEW_QUESTION.topic}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-slate-800">
                  <Clock className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  30:00
                </span>
              </div>

              <div className="space-y-3.5 p-5">
                <p className="text-sm font-semibold leading-snug text-slate-900">
                  {SAMPLE_PREVIEW_QUESTION.prompt}
                </p>

                <div className="space-y-2">
                  {SAMPLE_PREVIEW_QUESTION.options.map((opt) => {
                    const isSelected = previewAnswer === opt.id;
                    const isRight = opt.id === SAMPLE_PREVIEW_QUESTION.correctId;
                    let optionStyle =
                      'border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-slate-50';
                    let pillStyle = 'bg-slate-100 text-slate-700';

                    if (previewAnswer) {
                      if (isRight) {
                        optionStyle = 'border-emerald-400 bg-emerald-50/80 text-emerald-950';
                        pillStyle = 'bg-emerald-600 text-white';
                      } else if (isSelected) {
                        optionStyle = 'border-amber-400 bg-amber-50/80 text-amber-950';
                        pillStyle = 'bg-amber-600 text-white';
                      }
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPreviewAnswer(opt.id)}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all focus-ring ${optionStyle}`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${pillStyle}`}
                        >
                          {opt.label}
                        </span>
                        <span className="min-w-0 flex-1">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>

                {previewAnswer && (
                  <div className="rounded-xl border border-primary-100 bg-primary-50/60 p-3 text-xs leading-relaxed text-slate-700">
                    <span className="font-semibold text-primary-800">
                      {previewAnswer === SAMPLE_PREVIEW_QUESTION.correctId
                        ? 'Correct! '
                        : 'Good try — '}
                    </span>
                    {SAMPLE_PREVIEW_QUESTION.explanation}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500">
                  <span>Instant Explanations • Topic Accuracy • Answer Review</span>
                  <Link
                    to="/certificates"
                    className="font-semibold text-primary-600 hover:underline"
                  >
                    Full Simulator →
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Featured Certificates with Interactive Category Tabs */}
      <section className="container-page py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary-600">
              Choose Your Certification Track
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Featured Certificates
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Multiple practice tests and timed mock examinations per certificate.
            </p>
          </div>
          <Link to="/certificates">
            <Button variant="secondary" size="sm">
              Explore all certificates
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>

        {categories.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-ring ${selectedCategory === 'all'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-slate-50'
                }`}
            >
              All Tracks
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-ring ${selectedCategory === cat.id
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-slate-50'
                  }`}
              >
                {cat.title}
              </button>
            ))}
          </div>
        )}

        <div className="mt-7">
          {courseLoading ? (
            <CardSkeletonGrid count={3} />
          ) : visibleCertificates.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No published certificates in this category"
              description="Switch back to All Tracks or browse the full catalog."
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleCertificates.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  categoryName={categoryMap[course.categoryId]}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Student-Friendly 4-Step Study Path */}
      <section className="border-y border-slate-200/80 bg-white py-12 sm:py-14">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-600">
              Simple Exam Readiness
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              How You Get Exam-Ready
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01',
                icon: BookOpen,
                title: 'Pick Your Certificate',
                desc: 'Explore AWS, GCP, Databricks, Azure, or Python practice tracks.',
              },
              {
                num: '02',
                icon: ClipboardCheck,
                title: 'Quick Free Sign Up',
                desc: 'Sign in with Google or Email & complete your student profile once.',
              },
              {
                num: '03',
                icon: Clock,
                title: 'Unlock 6M or 1Y Pass',
                desc: 'Get full access to all module practice tests and timed mock exams.',
              },
              {
                num: '04',
                icon: BarChart3,
                title: 'Practice, Review & Pass',
                desc: 'Spot weak domains with accuracy charts and detailed answer reviews.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.num} className="relative">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex rounded-xl bg-primary-50 p-2.5 text-primary-600 ring-1 ring-inset ring-primary-100">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-display text-sm font-extrabold tabular-nums text-slate-300">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{step.desc}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Practice Tests & Mock Examinations Preview */}
      <section className="container-page py-12 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Practice Tests</h2>
                <p className="text-xs text-slate-500">Focused drills by module</p>
              </div>
              <Link to="/practice-tests" className="text-sm font-semibold text-primary-600 hover:underline">
                See all →
              </Link>
            </div>
            <div className="mt-4 space-y-4">
              {practiceLoading ? (
                <CardSkeletonGrid count={2} />
              ) : practiceTests.length === 0 ? (
                <EmptyState title="No published practice tests" description="Check back soon." />
              ) : (
                practiceTests.slice(0, 2).map((test) => <TestCard key={test.id} test={test} />)
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Mock Examinations</h2>
                <p className="text-xs text-slate-500">Realistic timed simulations</p>
              </div>
              <Link to="/mock-tests" className="text-sm font-semibold text-primary-600 hover:underline">
                See all →
              </Link>
            </div>
            <div className="mt-4 space-y-4">
              {mockLoading ? (
                <CardSkeletonGrid count={2} />
              ) : mockTests.length === 0 ? (
                <EmptyState title="No published mock tests" description="Check back soon." />
              ) : (
                mockTests.slice(0, 2).map((test) => <TestCard key={test.id} test={test} />)
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Why Students Love CertPrepHub + Pricing CTA */}
      <section className="container-page py-6">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Clock,
              title: 'Realistic Exam Pacing',
              desc: 'Timed exam interface with a live countdown, mark-for-review, and question palette.',
            },
            {
              icon: CheckCircle2,
              title: 'Clear Answer Explanations',
              desc: 'Understand the reasoning behind every right and wrong choice after you submit.',
            },
            {
              icon: Target,
              title: 'Weak-Topic Radar & Reviews',
              desc: 'Monitor your module accuracy, focus on weak domains, and review every explanation.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} interactive>
                <span className="inline-flex rounded-xl bg-primary-50 p-2.5 text-primary-600 ring-1 ring-inset ring-primary-100">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </Card>
            );
          })}
        </div>

        <Card className="mt-8 flex flex-col items-start justify-between gap-6 border-primary-200 bg-primary-50/70 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <Badge tone="primary">
              <Award className="h-3 w-3" />
              Starting from {formatInr(lowestSixMonthPrice)} for 6 Months
            </Badge>
            <h3 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Ready to Unlock Your Certification Practice Bank?
            </h3>
            <p className="text-sm text-slate-600">
              Choose a 6-Month or 1-Year pass per certificate and start practicing in under two minutes.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link to="/pricing">
              <Button size="lg">
                Compare Plans
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/certificates">
              <Button variant="secondary" size="lg">
                Browse Certificates
              </Button>
            </Link>
          </div>
        </Card>
      </section>

      {/* Compact Student FAQ */}
      <section className="container-page max-w-3xl pt-10">
        <h2 className="text-2xl font-bold text-slate-900">Frequently Asked Questions</h2>
        <div className="mt-5 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <Card key={item.q} padding="p-0" className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-ring sm:text-base"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''
                      }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-5 py-3.5 text-sm leading-relaxed text-slate-600">
                    {item.a}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}

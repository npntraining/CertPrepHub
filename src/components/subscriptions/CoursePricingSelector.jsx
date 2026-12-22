import { CheckCircle2, Sparkles } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { formatInr, getCoursePricing } from '@/services/subscriptionService';

export function CoursePricingSelector({
  course,
  activeSubscription = null,
  onSelectPlan,
  busyPlanId = null,
}) {
  if (!course) return null;

  const { sixMonthPrice, oneYearPrice, savingsPct } = getCoursePricing(course);
  const sixMonthly = Math.round(sixMonthPrice / 6);
  const yearMonthly = Math.round(oneYearPrice / 12);

  const plans = [
    {
      id: '6_months',
      name: '6 Months Access',
      badge: 'Standard',
      price: sixMonthPrice,
      perMonth: sixMonthly,
      durationText: '180 days full certificate access',
      highlight: false,
      features: [
        `All ${course.practiceTestCount ?? 0} module practice tests`,
        `All ${course.mockTestCount ?? 0} timed full-length mock exams`,
        'Detailed explanations & full answer reviews',
        'Instant activation upon payment',
      ],
    },
    {
      id: '1_year',
      name: '1 Year Access',
      badge: savingsPct > 0 ? `Best Value • Save ${savingsPct}%` : 'Best Value',
      price: oneYearPrice,
      perMonth: yearMonthly,
      durationText: '365 days full certificate access',
      highlight: true,
      features: [
        `All ${course.practiceTestCount ?? 0} module practice tests`,
        `All ${course.mockTestCount ?? 0} timed full-length mock exams`,
        'All new question bank version updates included',
        'Topic weakness tracking & unlimited practice retakes',
      ],
    },
  ];

  const isAlreadyActive =
    activeSubscription?.status === 'active' &&
    activeSubscription?.expiresAt &&
    new Date(activeSubscription.expiresAt).getTime() > Date.now();

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {plans.map((plan) => (
        <Card
          key={plan.id}
          interactive
          padding="p-0"
          className={`flex flex-col overflow-hidden ${
            plan.highlight
              ? 'border-primary-600 shadow-elevated ring-1 ring-primary-600'
              : ''
          }`}
        >
          <div
            className={`h-1.5 w-full ${plan.highlight ? 'bg-primary-600' : 'bg-slate-200'}`}
            aria-hidden="true"
          />
          <div className="flex flex-1 flex-col p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">{plan.name}</h3>
              <Badge tone={plan.highlight ? 'primary' : 'neutral'}>
                {plan.highlight && <Sparkles className="h-3 w-3" />}
                {plan.badge}
              </Badge>
            </div>

            <div className="mt-5 flex items-baseline gap-2">
              <span className="font-display text-4xl font-extrabold tracking-tight tabular-nums text-slate-900">
                {formatInr(plan.price)}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
                ~{formatInr(plan.perMonth)}/mo
              </span>
            </div>
            <p className="mt-1.5 text-xs font-medium text-slate-500">{plan.durationText}</p>

            <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm text-slate-700">
              {plan.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-7">
              <Button
                variant={plan.highlight ? 'primary' : 'secondary'}
                size="lg"
                className="w-full"
                loading={busyPlanId === plan.id}
                disabled={Boolean(busyPlanId && busyPlanId !== plan.id)}
                onClick={() => onSelectPlan(plan.id)}
              >
                {isAlreadyActive ? `Extend by ${plan.id === '1_year' ? '1 Year' : '6 Months'}` : `Choose ${plan.name}`}
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

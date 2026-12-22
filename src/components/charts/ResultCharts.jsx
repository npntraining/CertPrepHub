import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: '0.75rem',
  boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)',
  fontSize: '12px',
  color: '#0F172A',
};

function truncateLabel(value, max = 14) {
  const s = String(value || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function ScoreRingChart({ percentage = 0, passed = false }) {
  const pct = Math.max(0, Math.min(100, Number(percentage) || 0));
  const data = [
    { name: 'Score', value: pct },
    { name: 'Remaining', value: Math.max(0, 100 - pct) },
  ];
  const color = passed ? '#16A34A' : '#DC2626';

  return (
    <div className="relative mx-auto h-44 w-44 min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            innerRadius={56}
            outerRadius={76}
            startAngle={90}
            endAngle={-270}
            stroke="none"
          >
            <Cell fill={color} />
            <Cell fill="#E2E8F0" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-extrabold tabular-nums text-slate-900">
          {pct}%
        </span>
        <span
          className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            passed ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
          }`}
        >
          {passed ? 'Passed' : 'Needs Review'}
        </span>
      </div>
    </div>
  );
}

export function DistributionPieChart({ correct = 0, incorrect = 0, unanswered = 0 }) {
  const allItems = [
    { name: 'Correct', value: Number(correct || 0), color: '#16A34A', pill: 'bg-emerald-500' },
    { name: 'Incorrect', value: Number(incorrect || 0), color: '#DC2626', pill: 'bg-red-500' },
    { name: 'Unanswered', value: Number(unanswered || 0), color: '#CBD5E1', pill: 'bg-slate-300' },
  ];
  const chartData = allItems.filter((d) => d.value > 0);

  if (!chartData.length) {
    return <p className="py-12 text-center text-sm text-slate-500">No question data available.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="h-48 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius={46}
              outerRadius={74}
              paddingAngle={chartData.length > 1 ? 2 : 0}
              stroke="none"
            >
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-xs">
        {allItems.map((item) => (
          <div key={item.name} className="rounded-lg bg-slate-50 px-2 py-1.5">
            <div className="flex items-center justify-center gap-1.5 text-slate-600">
              <span className={`h-2 w-2 rounded-full ${item.pill}`} aria-hidden="true" />
              <span>{item.name}</span>
            </div>
            <p className="mt-0.5 font-display text-sm font-bold tabular-nums text-slate-900">
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PerformanceBarChart({ data = [], dataKey = 'accuracyPercentage', nameKey = 'name' }) {
  if (!data.length) {
    return <p className="py-12 text-center text-sm text-slate-500">No breakdown data available.</p>;
  }

  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey={nameKey}
            tick={{ fontSize: 11, fill: '#475569' }}
            tickFormatter={(v) => truncateLabel(v, 14)}
            interval={0}
            height={36}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: '#64748B' }}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(val) => [`${val}%`, 'Score']}
          />
          <Bar dataKey={dataKey} fill="#4F46E5" radius={[8, 8, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendLineChart({ data = [], xKey = 'date', yKey = 'percentage' }) {
  if (!data.length) {
    return <p className="py-12 text-center text-sm text-slate-500">No trend data recorded yet.</p>;
  }

  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: '#64748B' }}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(val) => [`${val}%`, 'Score']}
          />
          <Line
            type="monotone"
            dataKey={yKey}
            stroke="#4F46E5"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#4F46E5', strokeWidth: 2, stroke: '#FFFFFF' }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

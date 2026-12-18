import { Component, ReactNode } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export interface AnalyticsChartsPayload {
  eventParticipation: Array<{
    event_id: string;
    event_name: string;
    institution_name: string;
    students: number;
    submissions: number;
  }>;
  courseInterest: Array<{ course: string; count: number }>;
  scoreBands: {
    band90?: number;
    band75?: number;
    band60?: number;
    band40?: number;
    bandBelow40?: number;
  };
  registrationTrends: Array<{ day: string; count: number }>;
  institutionPerformance: Array<{ institution: string; avgPercentage: number; submissions: number }>;
  leadStatuses: Array<{ status: string; count: number }>;
}

class AnalyticsErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unable to render analytics charts.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm font-bold text-[#101014] dark:text-white">
            Analytics charts could not be displayed right now.
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
          >
            Retry Analytics View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function EmptyChartNotice({ text }: { text: string }) {
  return (
    <div className="h-full w-full flex items-center justify-center text-center px-4">
      <p className="text-xs text-slate-500 dark:text-zinc-400">{text}</p>
    </div>
  );
}

function AnalyticsChartsInner({ charts }: { charts?: Partial<AnalyticsChartsPayload> | null }) {
  const palette = ['#DC2626', '#101014', '#D4AF37', '#2563EB', '#16A34A', '#9333EA', '#EA580C', '#0891B2'];

  const eventParticipation = Array.isArray(charts?.eventParticipation) ? charts.eventParticipation : [];
  const courseInterest = Array.isArray(charts?.courseInterest) ? charts.courseInterest : [];
  const scoreBands = charts?.scoreBands || {};
  const registrationTrends = Array.isArray(charts?.registrationTrends) ? charts.registrationTrends : [];
  const institutionPerformance = Array.isArray(charts?.institutionPerformance) ? charts.institutionPerformance : [];
  const leadStatuses = Array.isArray(charts?.leadStatuses) ? charts.leadStatuses : [];

  const scoreValues = [
    Number(scoreBands.band90 || 0),
    Number(scoreBands.band75 || 0),
    Number(scoreBands.band60 || 0),
    Number(scoreBands.band40 || 0),
    Number(scoreBands.bandBelow40 || 0),
  ];
  const totalScored = scoreValues.reduce((sum, v) => sum + v, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Event-wise Participation */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#101014] dark:text-white mb-4">
          Event-Wise Participation &amp; Submissions
        </h3>
        <div className="h-64">
          {eventParticipation.length === 0 ? (
            <EmptyChartNotice text="No workshop events created yet. Create an event to track registrations and quiz submissions here." />
          ) : (
            <Bar
              data={{
                labels: eventParticipation.map((e) => String(e.event_id || 'Event')),
                datasets: [
                  {
                    label: 'Registered',
                    data: eventParticipation.map((e) => Number(e.students || 0)),
                    backgroundColor: '#101014',
                    borderRadius: 6,
                  },
                  {
                    label: 'Quiz Submitted',
                    data: eventParticipation.map((e) => Number(e.submissions || 0)),
                    backgroundColor: '#DC2626',
                    borderRadius: 6,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          )}
        </div>
      </div>

      {/* 2. Course Interest */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#101014] dark:text-white mb-4">
          Student Course Interest Breakdown
        </h3>
        <div className="h-64 flex items-center justify-center">
          {courseInterest.length === 0 ? (
            <EmptyChartNotice text="No registration course preferences recorded yet." />
          ) : (
            <Doughnut
              data={{
                labels: courseInterest.map((c) => String(c.course || 'Not Decided')),
                datasets: [
                  {
                    data: courseInterest.map((c) => Number(c.count || 0)),
                    backgroundColor: palette,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          )}
        </div>
      </div>

      {/* 3. Score Distribution */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#101014] dark:text-white mb-4">Quiz Score Distribution</h3>
        <div className="h-64">
          {totalScored === 0 ? (
            <EmptyChartNotice text="No quiz submissions yet. Score bands will appear once students complete a quiz." />
          ) : (
            <Bar
              data={{
                labels: ['90–100%', '75–89%', '60–74%', '40–59%', 'Below 40%'],
                datasets: [
                  {
                    label: 'Participants',
                    data: scoreValues,
                    backgroundColor: ['#16A34A', '#2563EB', '#D4AF37', '#EA580C', '#DC2626'],
                    borderRadius: 6,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
            />
          )}
        </div>
      </div>

      {/* 4. Registration Trends */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#101014] dark:text-white mb-4">Daily Registration Trends</h3>
        <div className="h-64">
          {registrationTrends.length === 0 ? (
            <EmptyChartNotice text="No student registrations recorded yet." />
          ) : (
            <Line
              data={{
                labels: registrationTrends.map((r) => String(r.day || '')),
                datasets: [
                  {
                    label: 'Registrations',
                    data: registrationTrends.map((r) => Number(r.count || 0)),
                    borderColor: '#DC2626',
                    backgroundColor: 'rgba(220, 38, 38, 0.12)',
                    fill: true,
                    tension: 0.3,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          )}
        </div>
      </div>

      {/* 5. Institution-wise Performance */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#101014] dark:text-white mb-4">
          Institution-Wise Average Score (%)
        </h3>
        <div className="h-64">
          {institutionPerformance.length === 0 ? (
            <EmptyChartNotice text="No institution performance data available yet." />
          ) : (
            <Bar
              data={{
                labels: institutionPerformance.map((i) => {
                  const label = String(i.institution || 'MECI Workshop');
                  return label.length > 26 ? `${label.slice(0, 26)}…` : label;
                }),
                datasets: [
                  {
                    label: 'Average %',
                    data: institutionPerformance.map((i) => Number(i.avgPercentage || 0)),
                    backgroundColor: '#D4AF37',
                    borderRadius: 6,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { max: 100, beginAtZero: true } },
              }}
            />
          )}
        </div>
      </div>

      {/* 6. Admission Conversion */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#101014] dark:text-white mb-4">
          Admission Lead Conversion Funnel
        </h3>
        <div className="h-64 flex items-center justify-center">
          {leadStatuses.length === 0 ? (
            <EmptyChartNotice text="No admission enquiries submitted yet." />
          ) : (
            <Doughnut
              data={{
                labels: leadStatuses.map((l) => String(l.status || 'NEW')),
                datasets: [
                  {
                    data: leadStatuses.map((l) => Number(l.count || 0)),
                    backgroundColor: ['#2563EB', '#D4AF37', '#EA580C', '#16A34A', '#64748B'],
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminAnalyticsCharts({ charts }: { charts?: Partial<AnalyticsChartsPayload> | null }) {
  return (
    <AnalyticsErrorBoundary>
      <AnalyticsChartsInner charts={charts} />
    </AnalyticsErrorBoundary>
  );
}

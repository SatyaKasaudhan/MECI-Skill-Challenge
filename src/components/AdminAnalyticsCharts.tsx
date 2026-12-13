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

export function AdminAnalyticsCharts({ charts }: { charts: AnalyticsChartsPayload }) {
  const palette = ['#DC2626', '#101014', '#D4AF37', '#2563EB', '#16A34A', '#9333EA', '#EA580C', '#0891B2'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Event-wise Participation */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-4">Event-Wise Participation &amp; Submissions</h3>
        <div className="h-64">
          <Bar
            data={{
              labels: charts.eventParticipation.map((e) => e.event_id),
              datasets: [
                {
                  label: 'Registered',
                  data: charts.eventParticipation.map((e) => e.students),
                  backgroundColor: '#101014',
                  borderRadius: 6,
                },
                {
                  label: 'Quiz Submitted',
                  data: charts.eventParticipation.map((e) => e.submissions),
                  backgroundColor: '#DC2626',
                  borderRadius: 6,
                },
              ],
            }}
            options={{ responsive: true, maintainAspectRatio: false }}
          />
        </div>
      </div>

      {/* 2. Course Interest */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-4">Student Course Interest Breakdown</h3>
        <div className="h-64 flex items-center justify-center">
          {charts.courseInterest.length === 0 ? (
            <p className="text-xs text-slate-500">No registration course preferences recorded yet.</p>
          ) : (
            <Doughnut
              data={{
                labels: charts.courseInterest.map((c) => c.course || 'Not Decided'),
                datasets: [
                  {
                    data: charts.courseInterest.map((c) => c.count),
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
        <h3 className="text-sm font-bold mb-4">Quiz Score Distribution</h3>
        <div className="h-64">
          <Bar
            data={{
              labels: ['90–100%', '75–89%', '60–74%', '40–59%', 'Below 40%'],
              datasets: [
                {
                  label: 'Participants',
                  data: [
                    charts.scoreBands?.band90 || 0,
                    charts.scoreBands?.band75 || 0,
                    charts.scoreBands?.band60 || 0,
                    charts.scoreBands?.band40 || 0,
                    charts.scoreBands?.bandBelow40 || 0,
                  ],
                  backgroundColor: ['#16A34A', '#2563EB', '#D4AF37', '#EA580C', '#DC2626'],
                  borderRadius: 6,
                },
              ],
            }}
            options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
          />
        </div>
      </div>

      {/* 4. Registration Trends */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-4">Daily Registration Trends</h3>
        <div className="h-64">
          <Line
            data={{
              labels: charts.registrationTrends.map((r) => r.day),
              datasets: [
                {
                  label: 'Registrations',
                  data: charts.registrationTrends.map((r) => r.count),
                  borderColor: '#DC2626',
                  backgroundColor: 'rgba(220, 38, 38, 0.12)',
                  fill: true,
                  tension: 0.3,
                },
              ],
            }}
            options={{ responsive: true, maintainAspectRatio: false }}
          />
        </div>
      </div>

      {/* 5. Institution-wise Performance */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-4">Institution-Wise Average Score (%)</h3>
        <div className="h-64">
          <Bar
            data={{
              labels: charts.institutionPerformance.map((i) =>
                i.institution.length > 26 ? `${i.institution.slice(0, 26)}…` : i.institution
              ),
              datasets: [
                {
                  label: 'Average %',
                  data: charts.institutionPerformance.map((i) => i.avgPercentage),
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
        </div>
      </div>

      {/* 6. Admission Conversion */}
      <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
        <h3 className="text-sm font-bold mb-4">Admission Lead Conversion Funnel</h3>
        <div className="h-64 flex items-center justify-center">
          {charts.leadStatuses.length === 0 ? (
            <p className="text-xs text-slate-500">No admission enquiries submitted yet.</p>
          ) : (
            <Doughnut
              data={{
                labels: charts.leadStatuses.map((l) => l.status),
                datasets: [
                  {
                    data: charts.leadStatuses.map((l) => l.count),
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

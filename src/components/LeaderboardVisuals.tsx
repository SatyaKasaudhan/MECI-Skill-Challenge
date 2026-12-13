import { useMemo, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut, Scatter } from 'react-chartjs-2';
import { motion } from 'motion/react';
import {
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  Crosshair,
  Gauge,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { Lang, LeaderboardEntry, PublicLeaderboardResponse } from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

export type LeaderboardQuickFilter = 'ALL' | 'TOP3' | 'EXCELLENCE' | 'OUTSTANDING';

interface LeaderboardVisualsProps {
  lang: Lang;
  darkMode: boolean;
  scopeId: string;
  data: PublicLeaderboardResponse;
  entries: LeaderboardEntry[];
  activeFilter: LeaderboardQuickFilter;
  onSelectFilter: (filter: LeaderboardQuickFilter) => void;
}

type MainChartMode = 'scores' | 'speed' | 'institutions';

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function LeaderboardVisuals({
  lang,
  darkMode,
  scopeId,
  data,
  entries,
  activeFilter,
  onSelectFilter,
}: LeaderboardVisualsProps) {
  const [chartMode, setChartMode] = useState<MainChartMode>('scores');

  // If user switches from ALL to single event while on institutions tab, snap back to scores
  const effectiveChartMode: MainChartMode =
    scopeId !== 'ALL' && chartMode === 'institutions' ? 'scores' : chartMode;

  const textColor = darkMode ? '#D4D4D8' : '#334155';
  const mutedTextColor = darkMode ? '#A1A1AA' : '#64748B';
  const gridColor = darkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)';
  const tooltipBg = darkMode ? '#18181B' : '#0F172A';

  // Performance distribution counts
  const bandStats = useMemo(() => {
    let outstanding = 0; // >= 90%
    let excellent = 0; // 75 - 89.9%
    let veryGood = 0; // 60 - 74.9%
    let good = 0; // < 60%
    let excellenceCertEligible = 0; // >= 80%
    let sumTime = 0;

    for (const row of entries) {
      sumTime += row.timeTakenSeconds || 0;
      if (row.percentage >= 80) excellenceCertEligible += 1;
      if (row.percentage >= 90) outstanding += 1;
      else if (row.percentage >= 75) excellent += 1;
      else if (row.percentage >= 60) veryGood += 1;
      else good += 1;
    }

    return {
      outstanding,
      excellent,
      veryGood,
      good,
      excellenceCertEligible,
      avgTimeSeconds: entries.length > 0 ? Math.round(sumTime / entries.length) : 0,
    };
  }, [entries]);

  // Top 10 bar chart data
  const top10Entries = useMemo(() => entries.slice(0, 10), [entries]);
  const topScoresBarData = useMemo(() => {
    return {
      labels: top10Entries.map((e) => `#${e.rank} ${e.alias}`),
      datasets: [
        {
          label: lang === 'hi' ? 'सटीकता (%)' : 'Accuracy (%)',
          data: top10Entries.map((e) => e.percentage),
          backgroundColor: top10Entries.map((e) =>
            e.rank === 1
              ? '#D4AF37'
              : e.rank === 2
              ? '#94A3B8'
              : e.rank === 3
              ? '#D97706'
              : 'rgba(220, 38, 38, 0.84)'
          ),
          hoverBackgroundColor: top10Entries.map((e) =>
            e.rank === 1
              ? '#EAB308'
              : e.rank === 2
              ? '#CBD5E1'
              : e.rank === 3
              ? '#F59E0B'
              : '#DC2626'
          ),
          borderRadius: 8,
          maxBarThickness: 38,
        },
      ],
    };
  }, [top10Entries, lang]);

  const topScoresBarOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 650, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const entry = top10Entries[ctx.dataIndex];
              if (!entry) return `${ctx.parsed.y}%`;
              return [
                `Accuracy: ${entry.percentage}% (${entry.score}/${entry.totalMarks})`,
                `Time: ${formatSec(entry.timeTakenSeconds)}`,
                ...(entry.institutionName ? [`College: ${entry.institutionName}`] : []),
              ];
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: mutedTextColor,
            font: { size: 11, family: 'Plus Jakarta Sans, sans-serif' },
            maxRotation: 28,
            minRotation: 0,
          },
        },
        y: {
          min: 0,
          max: 100,
          grid: { color: gridColor },
          ticks: {
            color: mutedTextColor,
            stepSize: 20,
            font: { size: 11, family: 'JetBrains Mono, monospace' },
            callback: (val) => `${val}%`,
          },
        },
      },
    }),
    [top10Entries, tooltipBg, mutedTextColor, gridColor]
  );

  // Speed vs Accuracy scatter graph
  const scatterData = useMemo(() => {
    const elitePoints = entries
      .filter((e) => e.rank <= 3)
      .map((e) => ({ x: e.timeTakenSeconds, y: e.percentage, entry: e }));
    const otherPoints = entries
      .filter((e) => e.rank > 3)
      .map((e) => ({ x: e.timeTakenSeconds, y: e.percentage, entry: e }));

    return {
      datasets: [
        {
          label: lang === 'hi' ? 'शीर्ष 3 विजेता' : 'Top 3 Champions',
          data: elitePoints,
          backgroundColor: '#D4AF37',
          borderColor: '#9A6B12',
          borderWidth: 2,
          pointRadius: 8,
          pointHoverRadius: 10,
        },
        {
          label: lang === 'hi' ? 'अन्य शीर्ष स्कोरर' : 'Other Top Scorers',
          data: otherPoints,
          backgroundColor: 'rgba(220, 38, 38, 0.78)',
          borderColor: '#DC2626',
          borderWidth: 1.5,
          pointRadius: 6,
          pointHoverRadius: 8,
        },
      ],
    };
  }, [entries, lang]);

  const scatterOptions = useMemo<ChartOptions<'scatter'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 650, easing: 'easeOutQuart' },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            color: textColor,
            boxWidth: 10,
            usePointStyle: true,
            font: { size: 11, family: 'Plus Jakarta Sans, sans-serif' },
          },
        },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const raw = ctx.raw as { x: number; y: number; entry?: LeaderboardEntry };
              if (!raw?.entry) return `${raw.y}% in ${formatSec(raw.x)}`;
              return [
                `#${raw.entry.rank} ${raw.entry.alias}`,
                `Score: ${raw.entry.score}/${raw.entry.totalMarks} (${raw.entry.percentage}%)`,
                `Time: ${formatSec(raw.entry.timeTakenSeconds)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: lang === 'hi' ? 'पूर्ण समय (कम = तेज़)' : 'Completion Time (Faster ← Left)',
            color: mutedTextColor,
            font: { size: 11, weight: 'bold' },
          },
          grid: { color: gridColor },
          ticks: {
            color: mutedTextColor,
            font: { size: 11, family: 'JetBrains Mono, monospace' },
            callback: (val) => formatSec(Number(val)),
          },
        },
        y: {
          min: 0,
          max: 105,
          title: {
            display: true,
            text: lang === 'hi' ? 'सटीकता (%)' : 'Accuracy (%)',
            color: mutedTextColor,
            font: { size: 11, weight: 'bold' },
          },
          grid: { color: gridColor },
          ticks: {
            color: mutedTextColor,
            stepSize: 20,
            font: { size: 11, family: 'JetBrains Mono, monospace' },
            callback: (val) => (Number(val) <= 100 ? `${val}%` : ''),
          },
        },
      },
    }),
    [lang, textColor, mutedTextColor, gridColor, tooltipBg]
  );

  // Institution comparison chart (for ALL scope)
  const institutionStats = useMemo(() => {
    const map = new Map<string, { name: string; count: number; totalPct: number; bestPct: number }>();
    for (const row of entries) {
      const inst = row.institutionName || 'MECI Workshop';
      const prev = map.get(inst) || { name: inst, count: 0, totalPct: 0, bestPct: 0 };
      prev.count += 1;
      prev.totalPct += row.percentage;
      prev.bestPct = Math.max(prev.bestPct, row.percentage);
      map.set(inst, prev);
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        shortName: item.name.length > 26 ? `${item.name.slice(0, 24)}…` : item.name,
        avgPct: Number((item.totalPct / item.count).toFixed(1)),
      }))
      .sort((a, b) => b.avgPct - a.avgPct);
  }, [entries]);

  const institutionBarData = useMemo(
    () => ({
      labels: institutionStats.map((i) => i.shortName),
      datasets: [
        {
          label: lang === 'hi' ? 'औसत सटीकता (%)' : 'Average Accuracy (%)',
          data: institutionStats.map((i) => i.avgPct),
          backgroundColor: '#DC2626',
          borderRadius: 6,
          barThickness: 16,
        },
        {
          label: lang === 'hi' ? 'उच्चतम स्कोर (%)' : 'Top Score (%)',
          data: institutionStats.map((i) => i.bestPct),
          backgroundColor: '#D4AF37',
          borderRadius: 6,
          barThickness: 16,
        },
      ],
    }),
    [institutionStats, lang]
  );

  const institutionBarOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 650, easing: 'easeOutQuart' },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            color: textColor,
            boxWidth: 10,
            font: { size: 11, family: 'Plus Jakarta Sans, sans-serif' },
          },
        },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 12,
          cornerRadius: 8,
        },
      },
      scales: {
        x: {
          min: 0,
          max: 100,
          grid: { color: gridColor },
          ticks: {
            color: mutedTextColor,
            font: { size: 11, family: 'JetBrains Mono, monospace' },
            callback: (val) => `${val}%`,
          },
        },
        y: {
          grid: { display: false },
          ticks: {
            color: textColor,
            font: { size: 11, family: 'Plus Jakarta Sans, sans-serif' },
          },
        },
      },
    }),
    [textColor, mutedTextColor, gridColor, tooltipBg]
  );

  // Performance Bands Doughnut Chart
  const doughnutData = useMemo(
    () => ({
      labels: [
        lang === 'hi' ? 'उत्कृष्ट (90%+)' : 'Outstanding (90%+)',
        lang === 'hi' ? 'बहुत अच्छा (75–89%)' : 'Excellent (75–89%)',
        lang === 'hi' ? 'अच्छा (60–74%)' : 'Very Good (60–74%)',
        lang === 'hi' ? 'सुधार योग्य (<60%)' : 'Developing (<60%)',
      ],
      datasets: [
        {
          data: [bandStats.outstanding, bandStats.excellent, bandStats.veryGood, bandStats.good],
          backgroundColor: ['#16A34A', '#2563EB', '#D4AF37', '#64748B'],
          borderColor: darkMode ? '#18181E' : '#FFFFFF',
          borderWidth: 3,
          hoverOffset: 6,
        },
      ],
    }),
    [bandStats, lang, darkMode]
  );

  const doughnutOptions = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      animation: { duration: 700, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 10,
          cornerRadius: 8,
        },
      },
    }),
    [tooltipBg]
  );

  // SmartArt 4-stage Achievement Funnel data
  const totalReg = Math.max(data.totalParticipants, entries.length, 1);
  const submissionRate = Math.min(100, Math.round((data.totalSubmissions / totalReg) * 100));
  const excellenceRate =
    entries.length > 0 ? Math.round((bandStats.excellenceCertEligible / entries.length) * 100) : 0;
  const top3Count = Math.min(3, entries.length);

  const smartArtStages: Array<{
    step: string;
    title: string;
    subtitle: string;
    count: number;
    metric: string;
    accent: string;
    ringBg: string;
    filterKey: LeaderboardQuickFilter;
    icon: typeof Users;
  }> = [
    {
      step: '01',
      title: lang === 'hi' ? 'पंजीकृत छात्र' : 'Registered',
      subtitle: lang === 'hi' ? 'वर्कशॉप प्रतिभागी' : 'Workshop Cohort',
      count: data.totalParticipants,
      metric: '100% Base',
      accent: 'text-slate-700 dark:text-zinc-200',
      ringBg: 'bg-slate-100 dark:bg-zinc-900',
      filterKey: 'ALL',
      icon: Users,
    },
    {
      step: '02',
      title: lang === 'hi' ? 'क्विज पूर्ण' : 'Participation',
      subtitle: lang === 'hi' ? 'पार्टिसिपेशन सर्टिफिकेट' : 'Scored & Certified',
      count: data.totalSubmissions,
      metric: `${submissionRate}% Completed`,
      accent: 'text-emerald-700 dark:text-emerald-400',
      ringBg: 'bg-emerald-50 dark:bg-emerald-950/40',
      filterKey: 'ALL',
      icon: CheckCircle2,
    },
    {
      step: '03',
      title: lang === 'hi' ? 'एक्सीलेंस (80%+)' : 'Excellence 80%+',
      subtitle: lang === 'hi' ? 'विशिष्टता प्रमाणपत्र' : 'Distinction Honor',
      count: bandStats.excellenceCertEligible,
      metric: `${excellenceRate}% of Ranked`,
      accent: 'text-[#DC2626] dark:text-red-400',
      ringBg: 'bg-red-50 dark:bg-red-950/40',
      filterKey: 'EXCELLENCE',
      icon: Award,
    },
    {
      step: '04',
      title: lang === 'hi' ? 'शीर्ष 3 विजेता' : 'Top 3 Podium',
      subtitle: lang === 'hi' ? 'अचीवमेंट सम्मान' : 'Achievement Medal',
      count: top3Count,
      metric: lang === 'hi' ? 'चैंपियन टियर' : 'Champion Tier',
      accent: 'text-[#B48A1E] dark:text-[#D4AF37]',
      ringBg: 'bg-amber-50 dark:bg-amber-950/40',
      filterKey: 'TOP3',
      icon: Trophy,
    },
  ];

  // Radial SmartArt benchmark calculations
  const topPct = Math.min(100, Math.max(0, data.highestPercentage || 0));
  const avgPct = Math.min(100, Math.max(0, data.averagePercentage || 0));
  const outerR = 56;
  const innerR = 42;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;
  const fastestSec = data.fastestTimeSeconds ?? entries[0]?.timeTakenSeconds ?? 0;
  const avgSec = bandStats.avgTimeSeconds;
  const speedRatio = avgSec > 0 ? Math.min(100, Math.round((fastestSec / avgSec) * 100)) : 0;

  return (
    <div className="space-y-8">
      {/* SMARTART 1: Interactive 4-Stage Achievement Pathway Diagram */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#101014] dark:text-white">
              {lang === 'hi'
                ? 'MECI उपलब्धि स्मार्टआर्ट पाथवे'
                : 'MECI Achievement Pathway SmartArt'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              {lang === 'hi'
                ? 'किसी भी चरण पर क्लिक करें और नीचे रैंकिंग तालिका को तुरंत फ़िल्टर करें।'
                : 'Click any achievement tier below to filter the live rankings table by qualification milestone.'}
            </p>
          </div>
          {activeFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectFilter('ALL')}
              className="self-start sm:self-auto px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] whitespace-nowrap"
            >
              {lang === 'hi' ? 'फ़िल्टर हटाएं' : 'Show All Ranked'}
            </button>
          )}
        </div>

        {/* Connected Chevron Step Diagram */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 relative">
          {smartArtStages.map((stage, index) => {
            const Icon = stage.icon;
            const isSelected =
              (stage.filterKey !== 'ALL' && activeFilter === stage.filterKey) ||
              (stage.filterKey === 'ALL' && index === 1 && activeFilter === 'ALL');

            return (
              <div key={stage.step} className="relative flex items-stretch">
                <motion.button
                  type="button"
                  onClick={() =>
                    onSelectFilter(
                      activeFilter === stage.filterKey && stage.filterKey !== 'ALL'
                        ? 'ALL'
                        : stage.filterKey
                    )
                  }
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ duration: 0.16 }}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-[#DC2626] bg-red-50/40 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#131318] hover:border-slate-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`w-9 h-9 rounded-lg ${stage.ringBg} flex items-center justify-center shrink-0`}>
                      <Icon className={`w-4 h-4 ${stage.accent}`} />
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums text-slate-400 dark:text-zinc-500">
                      {stage.step}
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-[#101014] dark:text-white leading-snug">
                      {stage.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {stage.subtitle}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/80 dark:border-zinc-800 flex items-baseline justify-between gap-2">
                    <span className={`font-mono text-2xl font-extrabold tabular-nums ${stage.accent}`}>
                      {stage.count}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                      {stage.metric}
                    </span>
                  </div>
                </motion.button>

                {/* Animated Directional Flow Arrow between SmartArt nodes on desktop */}
                {index < smartArtStages.length - 1 && (
                  <motion.div
                    aria-hidden="true"
                    animate={{ x: [0, 2.5, 0] }}
                    transition={{ duration: 2.2, delay: index * 0.25, repeat: Infinity, ease: 'easeInOut' }}
                    className="hidden lg:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-700 text-[#DC2626]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </motion.div>
                )}
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* INTERACTIVE ANALYTICS CHARTS + RADIAL SMARTART BENCHMARK */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Columns: Switchable Main Live Graph (Top 10 Bar / Speed vs Accuracy Scatter / Institution Comparison) */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#101014] dark:text-white">
                {effectiveChartMode === 'scores'
                  ? lang === 'hi'
                    ? 'शीर्ष 10 स्कोर ग्राफ़'
                    : 'Top 10 Scorers Graph'
                  : effectiveChartMode === 'speed'
                  ? lang === 'hi'
                    ? 'गति बनाम सटीकता विश्लेषण'
                    : 'Speed vs. Accuracy Graph'
                  : lang === 'hi'
                  ? 'संस्थान प्रदर्शन तुलना'
                  : 'Institution Performance Chart'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {effectiveChartMode === 'scores'
                  ? lang === 'hi'
                    ? 'शीर्ष 10 प्रतिभागियों का प्रतिशत स्कोर — विवरण देखने के लिए बार पर होवर करें।'
                    : 'Hover any bar for marks, completion speed, and institution details.'
                  : effectiveChartMode === 'speed'
                  ? lang === 'hi'
                    ? 'ऊपर-बाएँ क्षेत्र के छात्र सबसे तेज़ और सबसे सटीक हैं।'
                    : 'Top-left quadrant highlights the fastest and most accurate finishers.'
                  : lang === 'hi'
                  ? 'सभी सक्रिय कॉलेजों का औसत और उच्चतम क्विज प्रतिशत।'
                  : 'Average accuracy vs. top score across participating institutions.'}
              </p>
            </div>

            {/* Clean Segmented Chart Switcher */}
            <div
              role="tablist"
              aria-label="Leaderboard chart type"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 self-start sm:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveChartMode === 'scores'}
                onClick={() => setChartMode('scores')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  effectiveChartMode === 'scores'
                    ? 'bg-white dark:bg-zinc-800 text-[#101014] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-[#101014] dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'स्कोर' : 'Scores'}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={effectiveChartMode === 'speed'}
                onClick={() => setChartMode('speed')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  effectiveChartMode === 'speed'
                    ? 'bg-white dark:bg-zinc-800 text-[#101014] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-[#101014] dark:hover:text-white'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'गति बनाम स्कोर' : 'Speed vs Score'}</span>
              </button>

              {scopeId === 'ALL' && institutionStats.length > 1 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveChartMode === 'institutions'}
                  onClick={() => setChartMode('institutions')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    effectiveChartMode === 'institutions'
                      ? 'bg-white dark:bg-zinc-800 text-[#101014] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-[#101014] dark:hover:text-white'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'संस्थान' : 'Colleges'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="h-[290px] w-full">
            {effectiveChartMode === 'scores' && (
              <Bar data={topScoresBarData} options={topScoresBarOptions} />
            )}
            {effectiveChartMode === 'speed' && (
              <Scatter data={scatterData} options={scatterOptions} />
            )}
            {effectiveChartMode === 'institutions' && (
              <Bar data={institutionBarData} options={institutionBarOptions} />
            )}
          </div>
        </motion.section>

        {/* Right 5 Columns: Performance Bands Doughnut + Radial SmartArt Benchmark */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6"
        >
          {/* Part A: Performance Tier Doughnut Chart */}
          <div className="space-y-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#101014] dark:text-white">
                {lang === 'hi' ? 'प्रदर्शन श्रेणी चार्ट' : 'Performance Distribution Chart'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {lang === 'hi'
                  ? `रैंक किए गए ${entries.length} छात्रों का स्कोर बैंड विभाजन`
                  : `Live score band breakdown across ${entries.length} ranked entries`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 relative h-[156px] flex items-center justify-center">
                <Doughnut data={doughnutData} options={doughnutOptions} />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-mono text-2xl font-extrabold tabular-nums text-[#101014] dark:text-white">
                    {data.averagePercentage}%
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {lang === 'hi' ? 'औसत' : 'Avg Score'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2.5 text-xs">
                {[
                  {
                    label: lang === 'hi' ? 'उत्कृष्ट (90%+)' : 'Outstanding (90%+)',
                    count: bandStats.outstanding,
                    swatch: 'bg-emerald-600',
                    clickable: true,
                    filter: 'OUTSTANDING' as LeaderboardQuickFilter,
                  },
                  {
                    label: lang === 'hi' ? 'बहुत अच्छा (75–89%)' : 'Excellent (75–89%)',
                    count: bandStats.excellent,
                    swatch: 'bg-blue-600',
                    clickable: false,
                    filter: 'ALL' as LeaderboardQuickFilter,
                  },
                  {
                    label: lang === 'hi' ? 'अच्छा (60–74%)' : 'Very Good (60–74%)',
                    count: bandStats.veryGood,
                    swatch: 'bg-[#D4AF37]',
                    clickable: false,
                    filter: 'ALL' as LeaderboardQuickFilter,
                  },
                  {
                    label: lang === 'hi' ? 'सुधार योग्य (<60%)' : 'Developing (<60%)',
                    count: bandStats.good,
                    swatch: 'bg-slate-500',
                    clickable: false,
                    filter: 'ALL' as LeaderboardQuickFilter,
                  },
                ].map((band) => {
                  const pct = entries.length > 0 ? Math.round((band.count / entries.length) * 100) : 0;
                  return (
                    <div key={band.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-slate-700 dark:text-zinc-300 font-medium">
                          <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${band.swatch}`} />
                          <span>{band.label}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-[#101014] dark:text-white">
                          {band.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: pct / 100 }}
                          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                          style={{ transformOrigin: 'left' }}
                          className={`h-full w-full ${band.swatch}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Part B: Radial SmartArt Benchmark (Leader vs Average & Speed Meter) */}
          <div className="pt-5 border-t border-slate-200 dark:border-zinc-800 flex items-center gap-4">
            <div className="relative w-28 h-28 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-hidden="true">
                {/* Outer Track & Leader Gold Ring */}
                <circle
                  cx="70"
                  cy="70"
                  r={outerR}
                  fill="none"
                  strokeWidth="9"
                  className="stroke-slate-100 dark:stroke-zinc-800"
                />
                <motion.circle
                  cx="70"
                  cy="70"
                  r={outerR}
                  fill="none"
                  stroke="#D4AF37"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={outerCirc}
                  initial={{ strokeDashoffset: outerCirc }}
                  animate={{ strokeDashoffset: outerCirc - (topPct / 100) * outerCirc }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                />

                {/* Inner Track & Cohort Avg Crimson Ring */}
                <circle
                  cx="70"
                  cy="70"
                  r={innerR}
                  fill="none"
                  strokeWidth="8"
                  className="stroke-slate-100 dark:stroke-zinc-800"
                />
                <motion.circle
                  cx="70"
                  cy="70"
                  r={innerR}
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={innerCirc}
                  initial={{ strokeDashoffset: innerCirc }}
                  animate={{ strokeDashoffset: innerCirc - (avgPct / 100) * innerCirc }}
                  transition={{ duration: 0.9, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <Gauge className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                <span className="font-mono text-xs font-extrabold tabular-nums text-[#101014] dark:text-white mt-0.5">
                  {topPct}%
                </span>
              </div>
            </div>

            <div className="space-y-2 flex-1 min-w-0 text-xs">
              <p className="font-bold text-sm text-[#101014] dark:text-white">
                {lang === 'hi' ? 'लीडर बनाम औसत बेंचमार्क' : 'Leader vs. Average SmartArt'}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-zinc-400">
                  {lang === 'hi' ? 'टॉप लीडर (गोल्ड रिंग)' : 'Top Leader (Gold Ring)'}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#B48A1E] dark:text-[#D4AF37]">
                  {topPct}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-zinc-400">
                  {lang === 'hi' ? 'क्विज औसत (रेड रिंग)' : 'Cohort Avg (Crimson Ring)'}
                </span>
                <span className="font-mono font-bold tabular-nums text-[#DC2626] dark:text-red-400">
                  {avgPct}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-zinc-800">
                <span className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-400">
                  <Zap className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{lang === 'hi' ? 'सबसे तेज़ समय' : 'Fastest Finish'}</span>
                </span>
                <span className="font-mono font-bold tabular-nums text-[#101014] dark:text-white">
                  {fastestSec > 0 ? formatSec(fastestSec) : '—'}
                  {avgSec > 0 && (
                    <span className="text-slate-400 font-normal">
                      {' '}
                      ({speedRatio}% of avg)
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}

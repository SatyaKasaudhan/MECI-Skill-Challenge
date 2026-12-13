import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { Lang } from '../types';

import aiSeminarImg from '../assets/images/meci_ai_seminar_1797179015989.jpg';
import computerLabImg from '../assets/images/meci_computer_lab_1797179021199.jpg';
import skillQuizImg from '../assets/images/meci_skill_quiz_1797179017352.jpg';
import certificateHonourImg from '../assets/images/meci_certificate_honour_1797179017651.jpg';
import workshopCampusImg from '../assets/images/workshop_hero_campus_1797053758922.jpg';

export interface ShowcaseSlideItem {
  id: string;
  image: string;
  alt: string;
  kickerEn: string;
  kickerHi: string;
  titleEn: string;
  titleHi: string;
  captionEn: string;
  captionHi: string;
}

export const MECI_SHOWCASE_SLIDES: ShowcaseSlideItem[] = [
  {
    id: 'ai-seminar',
    image: aiSeminarImg,
    alt: 'Live college auditorium digital skills and AI career workshop led by MECI',
    kickerEn: 'Campus Seminars',
    kickerHi: 'कॉलेज एवं कैंपस सेमिनार',
    titleEn: 'AI, Digital Skills & Career Workshops',
    titleHi: 'AI, डिजिटल स्किल्स और करियर कार्यशाला',
    captionEn:
      'Interactive college and school awareness sessions covering Artificial Intelligence tools, productivity workflows, and modern career paths.',
    captionHi:
      'कॉलेज और स्कूल विद्यार्थियों के लिए AI टूल्स, ऑफिस ऑटोमेशन और भविष्य के डिजिटल करियर पर लाइव प्रैक्टिकल सेमिनार।',
  },
  {
    id: 'computer-lab',
    image: computerLabImg,
    alt: 'Students practicing spreadsheets, coding, and digital skills in the modern MECI computer lab',
    kickerEn: 'Practical Lab Training',
    kickerHi: 'आधुनिक प्रैक्टिकल कंप्यूटर लैब',
    titleEn: '100% Practical Hands-On Computer Lab',
    titleHi: 'आधुनिक सिस्टम पर 100% प्रैक्टिकल प्रशिक्षण',
    captionEn:
      'Dedicated workstations for ADCA, DCA, CCC, Tally Prime with GST, Advanced Excel, Graphic Design, Video Editing, and Web Development.',
    captionHi:
      'ADCA, DCA, CCC, Tally Prime (GST), Advanced Excel, ग्राफिक डिजाइनिंग, वीडियो एडिटिंग और वेब डेवलपमेंट का प्रत्यक्ष अभ्यास।',
  },
  {
    id: 'skill-quiz',
    image: skillQuizImg,
    alt: 'College students competing together in the bilingual MECI Skill Challenge mobile quiz',
    kickerEn: 'Live Competition',
    kickerHi: 'लाइव मोबाइल क्विज प्रतियोगिता',
    titleEn: 'Bilingual MECI Skill Challenge Quiz',
    titleHi: 'हिंदी व अंग्रेजी लाइव स्किल चैलेंज क्विज',
    captionEn:
      'Fast, mobile-friendly quiz rounds in Hindi and English with instant evaluation, accuracy breakdown, and live campus rankings.',
    captionHi:
      'मोबाइल पर हिंदी और अंग्रेजी दोनों भाषाओं में लाइव क्विज, तुरंत परिणाम विश्लेषण और रियल-टाइम रैंकिंग।',
  },
  {
    id: 'certificate-honour',
    image: certificateHonourImg,
    alt: 'Students holding official academic achievement certificates at MECI honours ceremony',
    kickerEn: 'Verified Recognition',
    kickerHi: 'QR-सत्यापित प्रमाणपत्र सम्मान',
    titleEn: 'QR-Verified Digital & Merit Certificates',
    titleHi: 'तुरंत डाउनलोड योग्य QR-सत्यापित प्रमाणपत्र',
    captionEn:
      'Every participant earns a Participation Certificate, 80%+ scorers receive Excellence Honours, and Top-3 performers earn Achievement awards.',
    captionHi:
      'हर प्रतिभागी को भागीदारी प्रमाणपत्र, 80%+ स्कोर पर एक्सीलेंस सम्मान और शीर्ष 3 विजेताओं को अचीवमेंट प्रमाणपत्र।',
  },
  {
    id: 'campus-mentorship',
    image: workshopCampusImg,
    alt: 'Students participating in MECI guided technology training and career mentorship',
    kickerEn: 'Career Guidance',
    kickerHi: 'करियर एवं जॉब मार्गदर्शन',
    titleEn: 'Guided Digital Career Roadmaps at MECI',
    titleHi: 'सरकारी व प्राइवेट डिजिटल करियर का सही मार्गदर्शन',
    captionEn:
      'Personal mentorship in Birdpur, Siddharthnagar to prepare students for NIELIT CCC, office jobs, accounting, design, and tech careers.',
    captionHi:
      'बर्डपुर, सिद्धार्थनगर में व्यक्तिगत मार्गदर्शन द्वारा सरकारी परीक्षाओं, अकाउंटिंग, डिज़ाइन और टेक करियर की संपूर्ण तैयारी।',
  },
];

const SLIDE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const slideVariants = {
  enter: (direction: number) => ({
    x: direction >= 0 ? '6%' : '-6%',
    opacity: 0,
    scale: 1.03,
  }),
  center: {
    x: '0%',
    opacity: 1,
    scale: 1,
    transition: { duration: 0.55, ease: SLIDE_EASE },
  },
  exit: (direction: number) => ({
    x: direction >= 0 ? '-6%' : '6%',
    opacity: 0,
    scale: 0.99,
    transition: { duration: 0.38, ease: SLIDE_EASE },
  }),
};

interface HeroImageSliderProps {
  lang: Lang;
  instituteName: string;
  subtitle: string;
}

export function HeroImageSlider({ lang, instituteName, subtitle }: HeroImageSliderProps) {
  const prefersReduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  const total = MECI_SHOWCASE_SLIDES.length;

  const goTo = useCallback(
    (nextIdx: number, dir: number) => {
      setDirection(dir);
      setIndex((nextIdx + total) % total);
    },
    [total]
  );

  useEffect(() => {
    if (paused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setIndex((prev) => (prev + 1) % total);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [paused, prefersReduced, total]);

  const current = MECI_SHOWCASE_SLIDES[index];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full h-full min-h-[290px] sm:min-h-[360px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-[#101014] select-none group"
    >
      <AnimatePresence initial={false} custom={direction} mode="popLayout">
        <motion.div
          key={current.id}
          custom={direction}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="absolute inset-0"
        >
          {!brokenIds[current.id] ? (
            <img
              src={current.image}
              alt={current.alt}
              referrerPolicy="no-referrer"
              onError={() => setBrokenIds((prev) => ({ ...prev, [current.id]: true }))}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-white bg-gradient-to-br from-[#101014] to-zinc-800">
              <BookOpen className="w-12 h-12 text-[#D4AF37] mb-3" />
              <p className="font-serif text-xl font-bold text-center">{instituteName}</p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
        </motion.div>
      </AnimatePresence>

      {/* Top slide index + subtle nav arrows */}
      <div className="absolute top-4 inset-x-4 z-10 flex items-center justify-between gap-2">
        <span className="text-xs font-mono font-semibold tabular-nums text-white/90 tracking-wide drop-shadow-xs">
          {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')} ·{' '}
          {lang === 'hi' ? current.kickerHi : current.kickerEn}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => goTo(index - 1, -1)}
            className="w-9 h-9 rounded-lg bg-black/50 hover:bg-black/75 text-white border border-white/20 inline-flex items-center justify-center transition-colors backdrop-blur-xs"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => goTo(index + 1, 1)}
            className="w-9 h-9 rounded-lg bg-black/50 hover:bg-black/75 text-white border border-white/20 inline-flex items-center justify-center transition-colors backdrop-blur-xs"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Caption & Progress Indicators */}
      <div className="absolute bottom-0 inset-x-0 z-10 p-5 sm:p-6 space-y-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#D4AF37] tracking-wide">
            {instituteName} · {subtitle}
          </p>
          <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
            {lang === 'hi' ? current.titleHi : current.titleEn}
          </h2>
        </div>

        <div className="flex items-center gap-2 pt-1" role="tablist" aria-label="Hero showcase slides">
          {MECI_SHOWCASE_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === index}
              aria-label={`View slide ${idx + 1}: ${s.titleEn}`}
              onClick={() => goTo(idx, idx >= index ? 1 : -1)}
              className="flex-1 h-1.5 rounded-full overflow-hidden bg-white/25 hover:bg-white/45 transition-colors"
            >
              <span
                className={`block h-full rounded-full transition-all duration-300 ${
                  idx === index ? 'w-full bg-[#DC2626]' : idx < index ? 'w-full bg-white/70' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ShowcaseSliderProps {
  lang: Lang;
  instituteName: string;
}

export function ShowcaseSlider({ lang, instituteName }: ShowcaseSliderProps) {
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPlaying, setIsPlaying] = useState(true);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  const total = MECI_SHOWCASE_SLIDES.length;

  const stepTo = useCallback(
    (nextIdx: number, dir: number) => {
      setDirection(dir);
      setActiveIndex((nextIdx + total) % total);
    },
    [total]
  );

  useEffect(() => {
    if (!isPlaying || prefersReduced) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % total);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPlaying, prefersReduced, total]);

  const activeSlide = MECI_SHOWCASE_SLIDES[activeIndex];

  return (
    <section
      id="gallery"
      className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-14 sm:py-16"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold text-[#DC2626] tracking-wide">
              {lang === 'hi' ? 'संस्थान एवं कार्यशाला झलकियां' : 'Campus & Workshop Gallery'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white [text-wrap:balance]">
              {lang === 'hi'
                ? 'MECI प्रैक्टिकल लैब, सेमिनार और विद्यार्थियों की उपलब्धियां'
                : 'Inside MECI Practical Labs, Seminars & Student Achievements'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
              className="h-10 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#DC2626] text-xs font-semibold text-[#101014] dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? (lang === 'hi' ? 'रोकें' : 'Pause') : lang === 'hi' ? 'चलाएं' : 'Autoplay'}</span>
            </button>
            <button
              type="button"
              aria-label="Previous gallery image"
              onClick={() => stepTo(activeIndex - 1, -1)}
              className="h-10 w-10 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#DC2626] inline-flex items-center justify-center text-[#101014] dark:text-zinc-200 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next gallery image"
              onClick={() => stepTo(activeIndex + 1, 1)}
              className="h-10 w-10 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#DC2626] inline-flex items-center justify-center text-[#101014] dark:text-zinc-200 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 16:9 Animated Stage */}
        <div
          onMouseEnter={() => setIsPlaying(false)}
          onMouseLeave={() => setIsPlaying(true)}
          className="relative aspect-[16/10] sm:aspect-[16/9] lg:aspect-[21/9] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-[#101014]"
        >
          <AnimatePresence initial={false} custom={direction} mode="popLayout">
            <motion.div
              key={activeSlide.id}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.15}
              onDragEnd={(_e, info) => {
                if (info.offset.x < -50) stepTo(activeIndex + 1, 1);
                else if (info.offset.x > 50) stepTo(activeIndex - 1, -1);
              }}
              className="absolute inset-0 cursor-grab active:cursor-grabbing"
            >
              {!brokenIds[activeSlide.id] ? (
                <img
                  src={activeSlide.image}
                  alt={activeSlide.alt}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenIds((prev) => ({ ...prev, [activeSlide.id]: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-white bg-gradient-to-br from-[#101014] to-zinc-800">
                  <BookOpen className="w-12 h-12 text-[#D4AF37] mb-3" />
                  <p className="font-serif text-xl font-bold">{instituteName}</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
            </motion.div>
          </AnimatePresence>

          {/* Editorial Overlay Caption */}
          <div className="absolute bottom-0 inset-x-0 z-10 p-5 sm:p-8 lg:p-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-1.5">
              <p className="text-xs font-mono font-semibold tabular-nums text-[#D4AF37]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')} ·{' '}
                {lang === 'hi' ? activeSlide.kickerHi : activeSlide.kickerEn}
              </p>
              <h3 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-white tracking-tight leading-tight">
                {lang === 'hi' ? activeSlide.titleHi : activeSlide.titleEn}
              </h3>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-xl">
                {lang === 'hi' ? activeSlide.captionHi : activeSlide.captionEn}
              </p>
            </div>
          </div>

          {/* Animated Slide Progress Bar */}
          {isPlaying && !prefersReduced && (
            <motion.div
              key={`progress-${activeSlide.id}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 5.5, ease: 'linear' }}
              style={{ transformOrigin: 'left' }}
              className="absolute bottom-0 left-0 right-0 h-1 bg-[#DC2626] z-20"
            />
          )}
        </div>

        {/* Interactive 5-Slide Thumbnail Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {MECI_SHOWCASE_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => stepTo(idx, idx >= activeIndex ? 1 : -1)}
                className={`group text-left rounded-xl overflow-hidden border transition-all focus-visible:outline-2 focus-visible:outline-[#DC2626] ${
                  isActive
                    ? 'border-[#DC2626] ring-1 ring-[#DC2626] bg-white dark:bg-[#1B1B22]'
                    : 'border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] hover:border-slate-400 dark:hover:border-zinc-600 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#101014]">
                  {!brokenIds[slide.id] ? (
                    <img
                      src={slide.image}
                      alt={slide.alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-[#D4AF37]">
                      <BookOpen className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div className="p-2.5 sm:p-3">
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                    {String(idx + 1).padStart(2, '0')} · {lang === 'hi' ? slide.kickerHi : slide.kickerEn}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[#101014] dark:text-white truncate">
                    {lang === 'hi' ? slide.titleHi : slide.titleEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

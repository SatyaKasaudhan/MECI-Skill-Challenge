import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, MessageCircle, Phone } from 'lucide-react';
import { Lang, PublicSettings } from '../types';

type FaqCategory = 'all' | 'registration' | 'quiz' | 'certificates';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  categoryLabelEn: string;
  categoryLabelHi: string;
  questionEn: string;
  questionHi: string;
  answerEn: string;
  answerHi: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'reg-fee',
    category: 'registration',
    categoryLabelEn: 'Registration',
    categoryLabelHi: 'पंजीकरण',
    questionEn: 'Is there any fee to register for the MECI Skill Challenge workshop?',
    questionHi: 'क्या MECI स्किल चैलेंज वर्कशॉप में पंजीकरण के लिए कोई शुल्क लगता है?',
    answerEn:
      'No. Participation in the MECI Skill Challenge educational workshop, live mobile quiz, and digital certificate issuance is 100% free for all eligible students at the host institution.',
    answerHi:
      'नहीं। MECI स्किल चैलेंज शैक्षणिक कार्यशाला, लाइव मोबाइल क्विज और डिजिटल प्रमाणपत्र पूरी तरह निःशुल्क हैं। विद्यार्थियों से कोई भी पंजीकरण शुल्क नहीं लिया जाता।',
  },
  {
    id: 'reg-resume',
    category: 'registration',
    categoryLabelEn: 'Registration',
    categoryLabelHi: 'पंजीकरण',
    questionEn: 'What happens if my internet disconnects or I accidentally close the page?',
    questionHi: 'यदि मेरा इंटरनेट बंद हो जाए या पेज गलती से बंद हो जाए तो क्या होगा?',
    answerEn:
      'Your registration and quiz progress stay saved automatically. Click "Resume Participation" on the home page and enter your Participant ID (for example MECI-2026-00001), mobile number, and 6-digit recovery code (or exact registered full name) to reopen your session right where you left off.',
    answerHi:
      'आपका पंजीकरण और क्विज डेटा सुरक्षित रहता है। होम पेज पर "Resume Participation" पर क्लिक करें और अपनी प्रतिभागी आईडी, मोबाइल नंबर तथा 6-अंकीय रिकवरी कोड (या पूरा नाम) डालकर अपना डैशबोर्ड तुरंत पुनः खोलें।',
  },
  {
    id: 'reg-duplicate',
    category: 'registration',
    categoryLabelEn: 'Registration',
    categoryLabelHi: 'पंजीकरण',
    questionEn: 'Can I register twice with the same mobile number in one workshop?',
    questionHi: 'क्या मैं एक ही वर्कशॉप में एक ही मोबाइल नंबर से दो बार पंजीकरण कर सकता हूँ?',
    answerEn:
      'To keep quiz rankings fair, each 10-digit mobile number can register only once per workshop event. If you already registered and need to get back in, use the Resume Participation option instead of submitting a new form.',
    answerHi:
      'निष्पक्ष रैंकिंग के लिए एक वर्कशॉप इवेंट में एक 10-अंकीय मोबाइल नंबर से केवल एक बार पंजीकरण किया जा सकता है। यदि आप पहले से पंजीकृत हैं तो नया फॉर्म भरने के बजाय "Resume Participation" का उपयोग करें।',
  },
  {
    id: 'quiz-format',
    category: 'quiz',
    categoryLabelEn: 'Quiz Rules',
    categoryLabelHi: 'क्विज नियम',
    questionEn: 'How many questions are in the quiz, what is the time limit, and is there negative marking?',
    questionHi: 'क्विज में कितने प्रश्न होते हैं, समय सीमा क्या है और क्या निगेटिव मार्किंग है?',
    answerEn:
      'The standard MECI Skill Challenge quiz consists of 15 multiple-choice questions to be completed within 10 minutes. Each correct answer awards 1 mark, and there is zero negative marking for wrong or unattempted questions. You can switch between English and Hindi anytime during the quiz.',
    answerHi:
      'मानक MECI स्किल चैलेंज क्विज में 15 बहुविकल्पीय प्रश्न होते हैं जिन्हें 10 मिनट में हल करना होता है। प्रत्येक सही उत्तर पर 1 अंक मिलता है और गलत उत्तर पर कोई निगेटिव मार्किंग नहीं होती। आप क्विज के दौरान कभी भी अंग्रेजी और हिंदी भाषा बदल सकते हैं।',
  },
  {
    id: 'quiz-ranking',
    category: 'quiz',
    categoryLabelEn: 'Quiz Rules',
    categoryLabelHi: 'क्विज नियम',
    questionEn: 'How are ranks and tie-breakers decided on the Live Leaderboard?',
    questionHi: 'लाइव लीडरबोर्ड पर रैंक और टाई-ब्रेकर कैसे तय किए जाते हैं?',
    answerEn:
      'Participants are ranked first by highest obtained marks. When two or more students achieve the exact same score, the tie is broken automatically by faster completion time (fewer seconds taken) and then by earlier submission timestamp.',
    answerHi:
      'रैंकिंग सबसे पहले अधिकतम अंकों के आधार पर तय होती है। यदि दो या अधिक विद्यार्थियों के अंक बराबर हों, तो कम समय में क्विज पूरा करने वाले प्रतिभागी को उच्च रैंक दी जाती है, और उसके बाद पहले सबमिट करने के समय को प्राथमिकता मिलती है।',
  },
  {
    id: 'quiz-unlock',
    category: 'quiz',
    categoryLabelEn: 'Quiz Rules',
    categoryLabelHi: 'क्विज नियम',
    questionEn: 'When does the quiz unlock, and can I see the correct answers after submitting?',
    questionHi: 'क्विज कब शुरू होता है और सबमिट करने के बाद क्या मैं सही उत्तर देख सकता हूँ?',
    answerEn:
      'After registering, stay on your Participant Dashboard while the session is in progress. As soon as the instructor activates the quiz live, the Start Quiz button unlocks automatically. Once you submit, your score appears immediately, and bilingual answer explanations become visible when the instructor releases the answer review.',
    answerHi:
      'पंजीकरण के बाद अपने पार्टिसिपेंट डैशबोर्ड पर बने रहें। जैसे ही प्रशिक्षक लाइव क्विज सक्रिय करते हैं, "Start Quiz" बटन अपने आप खुल जाता है। सबमिट करते ही आपका स्कोर तुरंत दिखता है और प्रशिक्षक द्वारा रिव्यू जारी करने पर सभी प्रश्नों के सही उत्तर व व्याख्या दिखाई देते हैं।',
  },
  {
    id: 'cert-types',
    category: 'certificates',
    categoryLabelEn: 'Certificates',
    categoryLabelHi: 'प्रमाणपत्र',
    questionEn: 'Which types of certificates can I earn in the workshop?',
    questionHi: 'इस कार्यशाला में मैं कौन-कौन से प्रमाणपत्र प्राप्त कर सकता हूँ?',
    answerEn:
      'Three official certificates are awarded: (1) Certificate of Participation for every student who completes the quiz, (2) Certificate of Excellence automatically for scoring 80% or higher, and (3) Certificate of Achievement for the Top 3 ranked performers once the instructor finalizes the leaderboard.',
    answerHi:
      'तीन प्रकार के प्रमाणपत्र दिए जाते हैं: (1) क्विज पूरा करने वाले सभी विद्यार्थियों को "Certificate of Participation", (2) 80% या अधिक अंक लाने पर "Certificate of Excellence", तथा (3) लीडरबोर्ड फाइनल होने पर शीर्ष 3 विजेताओं को "Certificate of Achievement" प्रदान किया जाता है।',
  },
  {
    id: 'cert-download',
    category: 'certificates',
    categoryLabelEn: 'Certificates',
    categoryLabelHi: 'प्रमाणपत्र',
    questionEn: 'How do I download my PDF certificate and verify its authenticity?',
    questionHi: 'मैं अपना PDF प्रमाणपत्र कैसे डाउनलोड करूँ और उसकी सत्यता कैसे जांचूँ?',
    answerEn:
      'Open your Result screen right after completing the quiz (or later via Resume Participation) and click Download A4 PDF Certificate. Every certificate carries a unique Certificate ID and scannable QR code that anyone—colleges, recruiters, or parents—can verify anytime on the Verify Certificate page.',
    answerHi:
      'क्विज पूरा करने के तुरंत बाद रिजल्ट स्क्रीन पर (या बाद में Resume Participation के माध्यम से) "Download A4 PDF Certificate" बटन पर क्लिक करें। हर प्रमाणपत्र पर यूनिक Certificate ID और QR कोड होता है जिसे कोई भी "Verify Certificate" पेज पर ऑनलाइन सत्यापित कर सकता है।',
  },
  {
    id: 'reg-campus',
    category: 'registration',
    categoryLabelEn: 'Registration',
    categoryLabelHi: 'पंजीकरण',
    questionEn: 'Can our school or college host a free MECI Skill Challenge workshop?',
    questionHi: 'क्या हमारा स्कूल या कॉलेज अपने कैंपस में निःशुल्क MECI स्किल चैलेंज वर्कशॉप आयोजित कर सकता है?',
    answerEn:
      'Yes. Schools, degree colleges, and coaching institutions can contact MECI directly by phone or WhatsApp to schedule an on-campus AI & Digital Skills awareness workshop with live mobile quizzing and digital certification for students.',
    answerHi:
      'हाँ। स्कूल, डिग्री कॉलेज और शिक्षण संस्थान अपने कैंपस में विद्यार्थियों के लिए निःशुल्क AI एवं डिजिटल स्किल कार्यशाला आयोजित करने हेतु फोन या WhatsApp पर सीधे MECI से संपर्क कर सकते हैं।',
  },
];

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface LandingFaqSectionProps {
  lang: Lang;
  settings: PublicSettings;
  onNavigate: (path: string) => void;
}

export function LandingFaqSection({ lang, settings, onNavigate }: LandingFaqSectionProps) {
  const [category, setCategory] = useState<FaqCategory>('all');
  const [openIds, setOpenIds] = useState<string[]>(['reg-fee', 'quiz-format']);

  const filteredItems = useMemo(() => {
    if (category === 'all') return FAQ_ITEMS;
    return FAQ_ITEMS.filter((item) => item.category === category);
  }, [category]);

  const phoneNumbers = useMemo(
    () =>
      (settings.phone || '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((label) => ({ label, href: label.replace(/[^\d+]/g, '') }))
        .filter((p) => p.href.length >= 7),
    [settings.phone]
  );

  const cleanWa = useMemo(() => (settings.whatsapp || '').split(',')[0].replace(/\D/g, ''), [settings.whatsapp]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allExpanded = filteredItems.length > 0 && filteredItems.every((item) => openIds.includes(item.id));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setOpenIds((prev) => prev.filter((id) => !filteredItems.some((item) => item.id === id)));
    } else {
      setOpenIds((prev) => Array.from(new Set([...prev, ...filteredItems.map((item) => item.id)])));
    }
  };

  const filterTabs: Array<{ id: FaqCategory; en: string; hi: string }> = [
    { id: 'all', en: 'All Questions', hi: 'सभी प्रश्न' },
    { id: 'registration', en: 'Registration', hi: 'पंजीकरण' },
    { id: 'quiz', en: 'Quiz Rules', hi: 'क्विज नियम' },
    { id: 'certificates', en: 'Certificates', hi: 'प्रमाणपत्र' },
  ];

  return (
    <section
      id="faq"
      className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-14 sm:py-16"
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Editorial Column: Heading, Filters & Direct Help */}
          <div className="lg:col-span-4 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#DC2626] tracking-wide">
                {lang === 'hi' ? 'सामान्य प्रश्न (FAQ)' : 'Frequently Asked Questions'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white [text-wrap:balance]">
                {lang === 'hi'
                  ? 'पंजीकरण, क्विज और प्रमाणपत्र से जुड़े सवाल'
                  : 'Answers About Registration, Quiz Rules & Certificates'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                {lang === 'hi'
                  ? 'कार्यशाला में भाग लेने से पहले या बाद में विद्यार्थियों द्वारा पूछे जाने वाले सबसे सामान्य प्रश्नों के स्पष्ट उत्तर।'
                  : 'Everything participants and faculty coordinators need to know before joining a workshop, attempting the quiz, or verifying a certificate.'}
              </p>
            </div>

            {/* Interactive Category Filter Control */}
            <div
              role="tablist"
              aria-label={lang === 'hi' ? 'प्रश्न श्रेणी चुनें' : 'Filter FAQ by topic'}
              className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-[#101014] border border-slate-200 dark:border-zinc-800"
            >
              {filterTabs.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(tab.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                      active
                        ? 'bg-white dark:bg-[#1D1D24] text-[#101014] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-[#101014] dark:hover:text-white'
                    }`}
                  >
                    {lang === 'hi' ? tab.hi : tab.en}
                  </button>
                );
              })}
            </div>

            {/* Quick Help & Direct Verification Card */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] space-y-3">
              <h3 className="text-sm font-bold text-[#101014] dark:text-white">
                {lang === 'hi' ? 'अन्य कोई सवाल है?' : 'Still have a question?'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                {lang === 'hi'
                  ? 'कार्यशाला शेड्यूल, प्रवेश या प्रमाणपत्र सहायता के लिए सीधे MECI टीम से संपर्क करें।'
                  : 'Reach out to the MECI coordinator desk directly for workshop schedules, campus invitations, or certificate help.'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {cleanWa && (
                  <a
                    href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                      'Hello MECI, I have a question regarding the MECI Skill Challenge workshop.'
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 min-h-[40px] whitespace-nowrap transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'WhatsApp सहायता' : 'WhatsApp Help'}</span>
                  </a>
                )}
                {phoneNumbers[0] && (
                  <a
                    href={`tel:${phoneNumbers[0].href}`}
                    className="px-3.5 py-2 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] rounded-lg text-xs font-semibold text-[#101014] dark:text-zinc-200 inline-flex items-center gap-1.5 min-h-[40px] whitespace-nowrap transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{phoneNumbers[0].label}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/verify')}
                  className="px-3.5 py-2 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] rounded-lg text-xs font-semibold text-[#101014] dark:text-zinc-200 min-h-[40px] whitespace-nowrap transition-colors"
                >
                  {lang === 'hi' ? 'प्रमाणपत्र जांचें' : 'Verify Certificate'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Clean Hairline-Divided Expandable Accordion */}
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-zinc-800 text-xs">
              <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                {lang === 'hi'
                  ? `${filteredItems.length} प्रश्न दिखाए जा रहे हैं`
                  : `Showing ${filteredItems.length} questions`}
              </span>
              <button
                type="button"
                onClick={toggleExpandAll}
                className="font-semibold text-[#DC2626] hover:underline whitespace-nowrap"
              >
                {allExpanded
                  ? lang === 'hi'
                    ? 'सभी बंद करें'
                    : 'Collapse All'
                  : lang === 'hi'
                  ? 'सभी खोलें'
                  : 'Expand All'}
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-zinc-800 border-b border-slate-200 dark:border-zinc-800">
              {filteredItems.map((item, idx) => {
                const isOpen = openIds.includes(item.id);
                const panelId = `faq-panel-${item.id}`;
                return (
                  <div key={item.id} className="py-1">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleItem(item.id)}
                      className="w-full py-4 text-left flex items-start justify-between gap-4 group focus-visible:outline-2 focus-visible:outline-[#DC2626] rounded-lg min-h-[48px]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                          <span className="font-mono font-semibold tabular-nums text-[#DC2626]">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{lang === 'hi' ? item.categoryLabelHi : item.categoryLabelEn}</span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-[#101014] dark:text-white group-hover:text-[#DC2626] transition-colors leading-snug">
                          {lang === 'hi' ? item.questionHi : item.questionEn}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-500 dark:text-zinc-400 shrink-0 mt-1 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#DC2626]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          role="region"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className="overflow-hidden"
                        >
                          <p className="pb-5 pr-8 text-sm text-slate-600 dark:text-zinc-300 leading-relaxed max-w-3xl">
                            {lang === 'hi' ? item.answerHi : item.answerEn}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

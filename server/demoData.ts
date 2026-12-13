import type Database from 'better-sqlite3';
import crypto from 'crypto';

export const DEMO_EVENT_IDS = [
  'DEMO-SVC-2026',
  'DEMO-KDC-2026',
  'DEMO-SBP-2026',
  'DEMO-GPS-2026',
  'DEMO-MMC-2026',
] as const;

interface DemoStudentSeed {
  studentId: string;
  fullName: string;
  mobile: string;
  email: string;
  course: string;
  semester: string;
  city: string;
  interestedCourse: string;
  careerInterest: string;
  knowledgeLevel: string;
  guardianName?: string;
  marketingConsent: number;
  correctCount?: number; // undefined = registered but has not taken quiz yet
  timeTakenSeconds?: number;
  downloadCount?: number;
}

interface DemoEventSeed {
  eventId: string;
  eventName: string;
  institutionName: string;
  daysOffset: number; // relative to today
  duration: string;
  instructor: string;
  registrationStatus: 'OPEN' | 'CLOSED';
  workshopStatus: 'UPCOMING' | 'LIVE' | 'PAUSED' | 'ENDED';
  quizStatus: 'LOCKED' | 'ACTIVE' | 'CLOSED';
  reviewReleased: number;
  leaderboardFinalized: number;
  minorConsentRequired: number;
  questionIds: string[];
  poll: {
    pollId: string;
    question: string;
    options: string[];
    status: 'OPEN' | 'CLOSED';
  };
  students: DemoStudentSeed[];
  leads: Array<{
    leadId: string;
    studentId: string;
    studentName: string;
    mobile: string;
    interestedCourse: string;
    demoClassDateOffset: number;
    leadStatus: 'NEW' | 'CONTACTED' | 'DEMO_BOOKED' | 'ADMITTED' | 'NOT_INTERESTED';
    remarks: string;
  }>;
}

const DEMO_INSTITUTIONS: DemoEventSeed[] = [
  {
    eventId: 'DEMO-SVC-2026',
    eventName: 'AI, Digital Skills & Future Career Opportunities',
    institutionName: 'Swami Vivekananda Inter College, Bansi',
    daysOffset: 0,
    duration: '1 Hour',
    instructor: 'Satya Kasaudhan',
    registrationStatus: 'OPEN',
    workshopStatus: 'LIVE',
    quizStatus: 'ACTIVE',
    reviewReleased: 0,
    leaderboardFinalized: 0,
    minorConsentRequired: 1,
    questionIds: [
      'Q001', 'Q004', 'Q011', 'Q012', 'Q014',
      'Q021', 'Q022', 'Q023', 'Q033', 'Q042',
      'Q044', 'Q051', 'Q062', 'Q071', 'Q082',
    ],
    poll: {
      pollId: 'POLL-DEMO-SVC-01',
      question: 'Which digital skill are you most excited to learn after today’s workshop?',
      options: ['AI & ChatGPT Tools', 'Advanced Excel', 'Graphic Design & Video Editing', 'Web Development & Coding'],
      status: 'OPEN',
    },
    students: [
      {
        studentId: 'MECI-SVC-00001',
        fullName: 'Ananya Mishra',
        mobile: '9839110001',
        email: 'ananya.mishra@example.com',
        course: 'Class 12 (Science)',
        semester: '2025-26',
        city: 'Bansi',
        interestedCourse: 'ADCA',
        careerInterest: 'Software Engineering',
        knowledgeLevel: 'Intermediate',
        guardianName: 'Rajesh Mishra',
        marketingConsent: 1,
        correctCount: 14,
        timeTakenSeconds: 265,
        downloadCount: 2,
      },
      {
        studentId: 'MECI-SVC-00002',
        fullName: 'Rohan Yadav',
        mobile: '9839110002',
        email: 'rohan.yadav@example.com',
        course: 'Class 12 (Maths)',
        semester: '2025-26',
        city: 'Bansi',
        interestedCourse: 'Artificial Intelligence',
        careerInterest: 'Data Science & AI',
        knowledgeLevel: 'Basic Knowledge',
        guardianName: 'Suresh Yadav',
        marketingConsent: 1,
        correctCount: 13,
        timeTakenSeconds: 292,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-SVC-00003',
        fullName: 'Khushi Srivastava',
        mobile: '9839110003',
        email: 'khushi.s@example.com',
        course: 'Class 11 (Commerce)',
        semester: '2025-26',
        city: 'Khesraha',
        interestedCourse: 'Tally Prime with GST',
        careerInterest: 'Accounting & Banking',
        knowledgeLevel: 'Beginner',
        guardianName: 'Manoj Srivastava',
        marketingConsent: 1,
        correctCount: 12,
        timeTakenSeconds: 318,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-SVC-00004',
        fullName: 'Aditya Kumar Verma',
        mobile: '9839110004',
        email: '',
        course: 'Class 12 (Arts)',
        semester: '2025-26',
        city: 'Bansi',
        interestedCourse: 'CCC',
        careerInterest: 'Government Exams',
        knowledgeLevel: 'Beginner',
        guardianName: 'Ramesh Verma',
        marketingConsent: 0,
        correctCount: 10,
        timeTakenSeconds: 360,
        downloadCount: 0,
      },
      {
        studentId: 'MECI-SVC-00005',
        fullName: 'Shreya Tripathi',
        mobile: '9839110005',
        email: 'shreya.t@example.com',
        course: 'Class 11 (Science)',
        semester: '2025-26',
        city: 'Bansi',
        interestedCourse: 'Graphic Designing',
        careerInterest: 'Digital Media & Design',
        knowledgeLevel: 'Basic Knowledge',
        guardianName: 'Dinesh Tripathi',
        marketingConsent: 1,
        correctCount: 9,
        timeTakenSeconds: 410,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-SVC-00006',
        fullName: 'Harshvardhan Pandey',
        mobile: '9839110006',
        email: '',
        course: 'Class 12 (Science)',
        semester: '2025-26',
        city: 'Bansi',
        interestedCourse: 'Web Development',
        careerInterest: 'Full-Stack Developer',
        knowledgeLevel: 'Intermediate',
        guardianName: 'Vinod Pandey',
        marketingConsent: 1,
      },
    ],
    leads: [
      {
        leadId: 'LEAD-DEMO-SVC-1',
        studentId: 'MECI-SVC-00001',
        studentName: 'Ananya Mishra',
        mobile: '9839110001',
        interestedCourse: 'ADCA',
        demoClassDateOffset: 2,
        leadStatus: 'DEMO_BOOKED',
        remarks: 'Requested weekend ADCA demo session with parent.',
      },
      {
        leadId: 'LEAD-DEMO-SVC-2',
        studentId: 'MECI-SVC-00002',
        studentName: 'Rohan Yadav',
        mobile: '9839110002',
        interestedCourse: 'Artificial Intelligence',
        demoClassDateOffset: 3,
        leadStatus: 'NEW',
        remarks: 'Scored 86.7% in workshop quiz; interested in AI & Python.',
      },
      {
        leadId: 'LEAD-DEMO-SVC-3',
        studentId: 'MECI-SVC-00003',
        studentName: 'Khushi Srivastava',
        mobile: '9839110003',
        interestedCourse: 'Tally Prime with GST',
        demoClassDateOffset: 4,
        leadStatus: 'CONTACTED',
        remarks: 'Asked for morning batch timings after board exams.',
      },
    ],
  },
  {
    eventId: 'DEMO-KDC-2026',
    eventName: 'Practical MS Office, Excel & Workplace Productivity',
    institutionName: 'Kapilvastu Degree College, Naugarh',
    daysOffset: -2,
    duration: '1 Hour',
    instructor: 'Satya Kasaudhan',
    registrationStatus: 'OPEN',
    workshopStatus: 'LIVE',
    quizStatus: 'ACTIVE',
    reviewReleased: 1,
    leaderboardFinalized: 1,
    minorConsentRequired: 0,
    questionIds: [
      'Q002', 'Q005', 'Q011', 'Q013', 'Q015',
      'Q031', 'Q032', 'Q034', 'Q041', 'Q043',
      'Q052', 'Q061', 'Q072', 'Q081', 'Q091',
    ],
    poll: {
      pollId: 'POLL-DEMO-KDC-01',
      question: 'Which office productivity tool do you use least confidently right now?',
      options: ['MS Excel Formulas & PivotTables', 'PowerPoint Presentations', 'Professional Resume in Word', 'Cloud Storage & Email Etiquette'],
      status: 'OPEN',
    },
    students: [
      {
        studentId: 'MECI-KDC-00001',
        fullName: 'Vivek Chaudhary',
        mobile: '9839220001',
        email: 'vivek.c@example.com',
        course: 'B.Sc.',
        semester: '5th Semester',
        city: 'Naugarh',
        interestedCourse: 'Advanced Excel',
        careerInterest: 'Banking & Data Analytics',
        knowledgeLevel: 'Intermediate',
        marketingConsent: 1,
        correctCount: 15,
        timeTakenSeconds: 242,
        downloadCount: 3,
      },
      {
        studentId: 'MECI-KDC-00002',
        fullName: 'Priya Gupta',
        mobile: '9839220002',
        email: 'priya.gupta@example.com',
        course: 'B.Com',
        semester: '3rd Semester',
        city: 'Naugarh',
        interestedCourse: 'Tally Prime with GST',
        careerInterest: 'Chartered Accounting & GST',
        knowledgeLevel: 'Intermediate',
        marketingConsent: 1,
        correctCount: 14,
        timeTakenSeconds: 278,
        downloadCount: 2,
      },
      {
        studentId: 'MECI-KDC-00003',
        fullName: 'Saurabh Tiwari',
        mobile: '9839220003',
        email: 'saurabh.t@example.com',
        course: 'BCA',
        semester: '4th Semester',
        city: 'Birdpur',
        interestedCourse: 'Web Development',
        careerInterest: 'IT & Software Jobs',
        knowledgeLevel: 'Advanced',
        marketingConsent: 1,
        correctCount: 13,
        timeTakenSeconds: 255,
        downloadCount: 2,
      },
      {
        studentId: 'MECI-KDC-00004',
        fullName: 'Neha Singh',
        mobile: '9839220004',
        email: 'neha.singh@example.com',
        course: 'B.A.',
        semester: '2nd Year',
        city: 'Tetari Bazar',
        interestedCourse: 'ADCA',
        careerInterest: 'SSC & Office Admin',
        knowledgeLevel: 'Basic Knowledge',
        marketingConsent: 1,
        correctCount: 11,
        timeTakenSeconds: 334,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-KDC-00005',
        fullName: 'Mohd. Armaan Khan',
        mobile: '9839220005',
        email: '',
        course: 'B.Com',
        semester: '1st Year',
        city: 'Naugarh',
        interestedCourse: 'DCA',
        careerInterest: 'Business & E-Commerce',
        knowledgeLevel: 'Beginner',
        marketingConsent: 0,
        correctCount: 10,
        timeTakenSeconds: 388,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-KDC-00006',
        fullName: 'Ritu Maurya',
        mobile: '9839220006',
        email: 'ritu.m@example.com',
        course: 'B.Sc.',
        semester: '1st Semester',
        city: 'Usaka Bazar',
        interestedCourse: 'CCC',
        careerInterest: 'Teaching & Competitive Exams',
        knowledgeLevel: 'Beginner',
        marketingConsent: 1,
        correctCount: 8,
        timeTakenSeconds: 425,
        downloadCount: 0,
      },
    ],
    leads: [
      {
        leadId: 'LEAD-DEMO-KDC-1',
        studentId: 'MECI-KDC-00001',
        studentName: 'Vivek Chaudhary',
        mobile: '9839220001',
        interestedCourse: 'Advanced Excel',
        demoClassDateOffset: 1,
        leadStatus: 'ADMITTED',
        remarks: 'Rank #1 in workshop; enrolled in Advanced Excel + ADCA batch.',
      },
      {
        leadId: 'LEAD-DEMO-KDC-2',
        studentId: 'MECI-KDC-00002',
        studentName: 'Priya Gupta',
        mobile: '9839220002',
        interestedCourse: 'Tally Prime with GST',
        demoClassDateOffset: 2,
        leadStatus: 'DEMO_BOOKED',
        remarks: 'Booked practical Tally Prime GST billing demo class.',
      },
      {
        leadId: 'LEAD-DEMO-KDC-3',
        studentId: 'MECI-KDC-00004',
        studentName: 'Neha Singh',
        mobile: '9839220004',
        interestedCourse: 'ADCA',
        demoClassDateOffset: 3,
        leadStatus: 'CONTACTED',
        remarks: 'Shared ADCA 12-month fee details on WhatsApp.',
      },
    ],
  },
  {
    eventId: 'DEMO-SBP-2026',
    eventName: 'Cyber Safety, Web Development & AI Productivity Tools',
    institutionName: 'Shastri Polytechnic & Technical Institute, Shohratgarh',
    daysOffset: -7,
    duration: '1 Hour',
    instructor: 'Satya Kasaudhan',
    registrationStatus: 'CLOSED',
    workshopStatus: 'ENDED',
    quizStatus: 'CLOSED',
    reviewReleased: 1,
    leaderboardFinalized: 1,
    minorConsentRequired: 0,
    questionIds: [
      'Q003', 'Q021', 'Q024', 'Q025', 'Q041',
      'Q042', 'Q045', 'Q051', 'Q053', 'Q061',
      'Q063', 'Q071', 'Q073', 'Q083', 'Q092',
    ],
    poll: {
      pollId: 'POLL-DEMO-SBP-01',
      question: 'Have you built a live website or portfolio project before today?',
      options: ['Yes, using HTML/CSS', 'Only basic college assignments', 'No, want to build my first one', 'Prefer mobile/video editing'],
      status: 'CLOSED',
    },
    students: [
      {
        studentId: 'MECI-SBP-00001',
        fullName: 'Deepak Kumar Patel',
        mobile: '9839330001',
        email: 'deepak.patel@example.com',
        course: 'Diploma (CS & Engg)',
        semester: '4th Semester',
        city: 'Shohratgarh',
        interestedCourse: 'Web Development',
        careerInterest: 'Frontend Developer',
        knowledgeLevel: 'Advanced',
        marketingConsent: 1,
        correctCount: 14,
        timeTakenSeconds: 230,
        downloadCount: 2,
      },
      {
        studentId: 'MECI-SBP-00002',
        fullName: 'Arpita Jaiswal',
        mobile: '9839330002',
        email: 'arpita.j@example.com',
        course: 'Diploma (IT)',
        semester: '2nd Semester',
        city: 'Shohratgarh',
        interestedCourse: 'Artificial Intelligence',
        careerInterest: 'AI & Automation',
        knowledgeLevel: 'Intermediate',
        marketingConsent: 1,
        correctCount: 13,
        timeTakenSeconds: 270,
        downloadCount: 2,
      },
      {
        studentId: 'MECI-SBP-00003',
        fullName: 'Nikhil Kumar Shukla',
        mobile: '9839330003',
        email: 'nikhil.shukla@example.com',
        course: 'Diploma (Electronics)',
        semester: '6th Semester',
        city: 'Barhni',
        interestedCourse: 'ADCA',
        careerInterest: 'Technical Office & CAD',
        knowledgeLevel: 'Basic Knowledge',
        marketingConsent: 1,
        correctCount: 12,
        timeTakenSeconds: 305,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-SBP-00004',
        fullName: 'Komal Vishwakarma',
        mobile: '9839330004',
        email: '',
        course: 'Diploma (CS & Engg)',
        semester: '2nd Semester',
        city: 'Shohratgarh',
        interestedCourse: 'Graphic Designing',
        careerInterest: 'UI/UX & Graphics',
        knowledgeLevel: 'Basic Knowledge',
        marketingConsent: 1,
        correctCount: 11,
        timeTakenSeconds: 345,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-SBP-00005',
        fullName: 'Manish Kumar Gautam',
        mobile: '9839330005',
        email: '',
        course: 'Diploma (Electrical)',
        semester: '4th Semester',
        city: 'Shohratgarh',
        interestedCourse: 'DCA',
        careerInterest: 'Govt Technical Exams',
        knowledgeLevel: 'Beginner',
        marketingConsent: 0,
        correctCount: 9,
        timeTakenSeconds: 398,
        downloadCount: 1,
      },
    ],
    leads: [
      {
        leadId: 'LEAD-DEMO-SBP-1',
        studentId: 'MECI-SBP-00001',
        studentName: 'Deepak Kumar Patel',
        mobile: '9839330001',
        interestedCourse: 'Web Development',
        demoClassDateOffset: -3,
        leadStatus: 'ADMITTED',
        remarks: 'Completed demo and joined Web Development 4-month track.',
      },
      {
        leadId: 'LEAD-DEMO-SBP-2',
        studentId: 'MECI-SBP-00002',
        studentName: 'Arpita Jaiswal',
        mobile: '9839330002',
        interestedCourse: 'Artificial Intelligence',
        demoClassDateOffset: 1,
        leadStatus: 'DEMO_BOOKED',
        remarks: 'Scheduled for AI Productivity & Prompt Engineering trial class.',
      },
    ],
  },
  {
    eventId: 'DEMO-GPS-2026',
    eventName: 'Computer Fundamentals, Internet Literacy & Smart Study',
    institutionName: 'Gautam Buddha Public Senior Secondary School, Birdpur',
    daysOffset: -1,
    duration: '1 Hour',
    instructor: 'Satya Kasaudhan',
    registrationStatus: 'OPEN',
    workshopStatus: 'LIVE',
    quizStatus: 'ACTIVE',
    reviewReleased: 0,
    leaderboardFinalized: 0,
    minorConsentRequired: 1,
    questionIds: [
      'Q001', 'Q002', 'Q006', 'Q011', 'Q012',
      'Q016', 'Q021', 'Q031', 'Q041', 'Q051',
      'Q061', 'Q071', 'Q075', 'Q081', 'Q095',
    ],
    poll: {
      pollId: 'POLL-DEMO-GPS-01',
      question: 'How do you mostly use computers or smartphones for studying?',
      options: ['Watching educational videos', 'Practicing typing & MS Office', 'Using AI tools for doubts', 'I am just getting started'],
      status: 'OPEN',
    },
    students: [
      {
        studentId: 'MECI-GPS-00001',
        fullName: 'Aarav Kasaudhan',
        mobile: '9839440001',
        email: 'aarav.k@example.com',
        course: 'Class 12',
        semester: '2025-26',
        city: 'Birdpur',
        interestedCourse: 'ADCA',
        careerInterest: 'Computer Science',
        knowledgeLevel: 'Intermediate',
        guardianName: 'Prakash Kasaudhan',
        marketingConsent: 1,
        correctCount: 13,
        timeTakenSeconds: 280,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-GPS-00002',
        fullName: 'Sakshi Chaudhary',
        mobile: '9839440002',
        email: 'sakshi.c@example.com',
        course: 'Class 11',
        semester: '2025-26',
        city: 'Birdpur',
        interestedCourse: 'CCC',
        careerInterest: 'Banking & SSC',
        knowledgeLevel: 'Basic Knowledge',
        guardianName: 'Mahesh Chaudhary',
        marketingConsent: 1,
        correctCount: 12,
        timeTakenSeconds: 312,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-GPS-00003',
        fullName: 'Prashant Kumar',
        mobile: '9839440003',
        email: '',
        course: 'Class 10',
        semester: '2025-26',
        city: 'Birdpur',
        interestedCourse: 'DCA',
        careerInterest: 'Graphic Design & Video',
        knowledgeLevel: 'Beginner',
        guardianName: 'Santosh Kumar',
        marketingConsent: 1,
        correctCount: 10,
        timeTakenSeconds: 350,
        downloadCount: 0,
      },
      {
        studentId: 'MECI-GPS-00004',
        fullName: 'Divya Sharma',
        mobile: '9839440004',
        email: 'divya.s@example.com',
        course: 'Class 12',
        semester: '2025-26',
        city: 'Birdpur',
        interestedCourse: 'Video Editing',
        careerInterest: 'Content Creation',
        knowledgeLevel: 'Basic Knowledge',
        guardianName: 'Anil Sharma',
        marketingConsent: 1,
        correctCount: 9,
        timeTakenSeconds: 375,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-GPS-00005',
        fullName: 'Yashwant Maurya',
        mobile: '9839440005',
        email: '',
        course: 'Class 9',
        semester: '2025-26',
        city: 'Birdpur',
        interestedCourse: 'DCA',
        careerInterest: 'School Computer Foundation',
        knowledgeLevel: 'Beginner',
        guardianName: 'Rakesh Maurya',
        marketingConsent: 0,
      },
    ],
    leads: [
      {
        leadId: 'LEAD-DEMO-GPS-1',
        studentId: 'MECI-GPS-00001',
        studentName: 'Aarav Kasaudhan',
        mobile: '9839440001',
        interestedCourse: 'ADCA',
        demoClassDateOffset: 1,
        leadStatus: 'DEMO_BOOKED',
        remarks: 'Nearby Birdpur student; visiting MECI lab tomorrow evening.',
      },
      {
        leadId: 'LEAD-DEMO-GPS-2',
        studentId: 'MECI-GPS-00004',
        studentName: 'Divya Sharma',
        mobile: '9839440004',
        interestedCourse: 'Video Editing',
        demoClassDateOffset: 3,
        leadStatus: 'NEW',
        remarks: 'Interested in Reels & YouTube editing course.',
      },
    ],
  },
  {
    eventId: 'DEMO-MMC-2026',
    eventName: 'Digital Careers, Tally Prime & Office Automation Workshop',
    institutionName: 'Mahamaya Mahila Mahavidyalaya, Itwa',
    daysOffset: 1,
    duration: '1 Hour',
    instructor: 'Satya Kasaudhan',
    registrationStatus: 'OPEN',
    workshopStatus: 'LIVE',
    quizStatus: 'ACTIVE',
    reviewReleased: 0,
    leaderboardFinalized: 0,
    minorConsentRequired: 0,
    questionIds: [
      'Q001', 'Q003', 'Q012', 'Q014', 'Q022',
      'Q024', 'Q032', 'Q033', 'Q043', 'Q052',
      'Q062', 'Q072', 'Q082', 'Q091', 'Q094',
    ],
    poll: {
      pollId: 'POLL-DEMO-MMC-01',
      question: 'Which career pathway appeals most to you after graduation?',
      options: ['Government & Banking Exams', 'Accounting & GST (Tally Prime)', 'Digital Marketing & Graphic Design', 'Teaching & Office Administration'],
      status: 'OPEN',
    },
    students: [
      {
        studentId: 'MECI-MMC-00001',
        fullName: 'Pooja Verma',
        mobile: '9839550001',
        email: 'pooja.verma@example.com',
        course: 'B.Com',
        semester: '4th Semester',
        city: 'Itwa',
        interestedCourse: 'Tally Prime with GST',
        careerInterest: 'Accounts Executive',
        knowledgeLevel: 'Intermediate',
        marketingConsent: 1,
        correctCount: 14,
        timeTakenSeconds: 268,
        downloadCount: 2,
      },
      {
        studentId: 'MECI-MMC-00002',
        fullName: 'Aakanksha Pandey',
        mobile: '9839550002',
        email: 'aakanksha.p@example.com',
        course: 'B.A.',
        semester: '3rd Year',
        city: 'Itwa',
        interestedCourse: 'ADCA',
        careerInterest: 'UPSSSC & Office Jobs',
        knowledgeLevel: 'Basic Knowledge',
        marketingConsent: 1,
        correctCount: 12,
        timeTakenSeconds: 301,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-MMC-00003',
        fullName: 'Sonal Singh',
        mobile: '9839550003',
        email: 'sonal.singh@example.com',
        course: 'B.Sc.',
        semester: '2nd Year',
        city: 'Domariyaganj',
        interestedCourse: 'Advanced Excel',
        careerInterest: 'MIS & Data Operations',
        knowledgeLevel: 'Intermediate',
        marketingConsent: 1,
        correctCount: 11,
        timeTakenSeconds: 329,
        downloadCount: 1,
      },
      {
        studentId: 'MECI-MMC-00004',
        fullName: 'Nandini Dubey',
        mobile: '9839550004',
        email: '',
        course: 'B.A.',
        semester: '1st Year',
        city: 'Itwa',
        interestedCourse: 'CCC',
        careerInterest: 'Competitive Exams',
        knowledgeLevel: 'Beginner',
        marketingConsent: 1,
        correctCount: 8,
        timeTakenSeconds: 415,
        downloadCount: 0,
      },
      {
        studentId: 'MECI-MMC-00005',
        fullName: 'Roshni Khatoon',
        mobile: '9839550005',
        email: 'roshni.k@example.com',
        course: 'B.Com',
        semester: '2nd Semester',
        city: 'Itwa',
        interestedCourse: 'Graphic Designing',
        careerInterest: 'Freelance Design',
        knowledgeLevel: 'Beginner',
        marketingConsent: 1,
      },
    ],
    leads: [
      {
        leadId: 'LEAD-DEMO-MMC-1',
        studentId: 'MECI-MMC-00001',
        studentName: 'Pooja Verma',
        mobile: '9839550001',
        interestedCourse: 'Tally Prime with GST',
        demoClassDateOffset: 2,
        leadStatus: 'DEMO_BOOKED',
        remarks: 'Top scorer from Mahamaya Mahila Mahavidyalaya; booked Tally demo.',
      },
      {
        leadId: 'LEAD-DEMO-MMC-2',
        studentId: 'MECI-MMC-00002',
        studentName: 'Aakanksha Pandey',
        mobile: '9839550002',
        interestedCourse: 'ADCA',
        demoClassDateOffset: 4,
        leadStatus: 'NEW',
        remarks: 'Interested in ADCA + CCC combined preparation.',
      },
      {
        leadId: 'LEAD-DEMO-MMC-3',
        studentId: 'MECI-MMC-00003',
        studentName: 'Sonal Singh',
        mobile: '9839550003',
        interestedCourse: 'Advanced Excel',
        demoClassDateOffset: 5,
        leadStatus: 'CONTACTED',
        remarks: 'Asked for syllabus brochure and flexible batch schedule.',
      },
    ],
  },
];

function dateWithOffset(daysOffset: number): string {
  const d = new Date(Date.now() + daysOffset * 86400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export interface DemoSeedHelpers {
  istNow: () => string;
  sha256: (input: string) => string;
  calculatePerformanceCategory: (percentage: number) => { label: string };
  recomputeEventRanks: (eventId: string) => void;
}

export function seedDemoInstitutions(
  db: Database.Database,
  helpers: DemoSeedHelpers
): { eventsSeeded: number; studentsSeeded: number; submissionsSeeded: number; certificatesSeeded: number; leadsSeeded: number } {
  const now = helpers.istNow();
  let eventsSeeded = 0;
  let studentsSeeded = 0;
  let submissionsSeeded = 0;
  let certificatesSeeded = 0;
  let leadsSeeded = 0;

  // Lookup map of active questions for authentic student_answers rows
  const allQuestions = db
    .prepare('SELECT question_id, correct_option, marks FROM questions')
    .all() as Array<{ question_id: string; correct_option: string; marks: number }>;
  const qMap = new Map(allQuestions.map((q) => [q.question_id, q]));

  const insEvent = db.prepare(`
    INSERT OR REPLACE INTO events (
      event_id, event_name, institution_name, event_date, duration, instructor,
      registration_status, workshop_status, quiz_status, certificate_status,
      quiz_mode, total_questions, marks_per_question, negative_marking,
      passing_percentage, quiz_duration_minutes, question_timer_seconds,
      certificate_type, excellence_threshold, review_released, leaderboard_finalized,
      minor_consent_required, active_question_order, reveal_active_answer, presenter_slide, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'AUTO', 'INDEPENDENT', ?, 1, 0, 40, 10, 45, 'Participation', 80, ?, ?, ?, 0, 0, 'WELCOME', ?)
  `);

  const insEventQ = db.prepare(`
    INSERT OR IGNORE INTO event_questions (event_id, question_id, display_order, time_limit, release_status)
    VALUES (?, ?, ?, 45, 'LOCKED')
  `);

  const insStudent = db.prepare(`
    INSERT OR REPLACE INTO students (
      student_id, event_id, full_name, mobile_number, email, institution,
      course, semester, city, interested_course, career_interest, knowledge_level,
      registration_time, privacy_consent, marketing_consent, guardian_consent,
      guardian_name, recovery_code_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
  `);

  const insSub = db.prepare(`
    INSERT OR REPLACE INTO quiz_submissions (
      submission_id, student_id, event_id, total_questions, attempted, correct,
      incorrect, unattempted, obtained_marks, total_marks, percentage,
      start_time, submission_time, submitted_at_ms, time_taken_seconds, rank_num,
      performance, idempotency_key
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `);

  const insAns = db.prepare(`
    INSERT INTO student_answers (
      submission_id, student_id, event_id, question_id, selected_option,
      correct_option, is_correct, marks_awarded
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insCert = db.prepare(`
    INSERT OR REPLACE INTO certificates (
      certificate_id, student_id, event_id, student_name, certificate_type,
      issue_date, verification_token, pdf_file_id, download_request_count,
      last_download_request, certificate_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, 'VALID')
  `);

  const insPoll = db.prepare(`
    INSERT OR REPLACE INTO live_polls (
      poll_id, event_id, poll_question, options_json, status, start_time, end_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insPollResp = db.prepare(`
    INSERT OR IGNORE INTO poll_responses (poll_id, student_id, selected_option, response_time)
    VALUES (?, ?, ?, ?)
  `);

  const insLead = db.prepare(`
    INSERT OR REPLACE INTO admission_leads (
      lead_id, student_id, event_id, student_name, mobile, interested_course,
      demo_class_date, consent_status, lead_status, follow_up_date, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'EXPLICIT_ENQUIRY', ?, ?, ?, ?)
  `);

  const insLog = db.prepare(`
    INSERT OR IGNORE INTO activity_logs (log_id, event_id, action, actor_id, timestamp, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    let certSeq = 1;
    const year = new Date().getFullYear();

    for (let evIdx = 0; evIdx < DEMO_INSTITUTIONS.length; evIdx++) {
      const ev = DEMO_INSTITUTIONS[evIdx];
      const eventDate = dateWithOffset(ev.daysOffset);
      const validQIds = ev.questionIds.filter((id) => qMap.has(id));
      const totalQ = validQIds.length || 15;

      // Clean any previous answers/certs/subs for this demo event so re-seeding is cleanly idempotent
      db.prepare('DELETE FROM student_answers WHERE event_id = ?').run(ev.eventId);
      db.prepare('DELETE FROM quiz_submissions WHERE event_id = ?').run(ev.eventId);
      db.prepare('DELETE FROM certificates WHERE event_id = ?').run(ev.eventId);
      db.prepare('DELETE FROM poll_responses WHERE poll_id = ?').run(ev.poll.pollId);
      db.prepare('DELETE FROM event_questions WHERE event_id = ?').run(ev.eventId);

      insEvent.run(
        ev.eventId,
        ev.eventName,
        ev.institutionName,
        eventDate,
        ev.duration,
        ev.instructor,
        ev.registrationStatus,
        ev.workshopStatus,
        ev.quizStatus,
        totalQ,
        ev.reviewReleased,
        ev.leaderboardFinalized,
        ev.minorConsentRequired,
        now
      );
      eventsSeeded++;

      validQIds.forEach((qid, idx) => {
        insEventQ.run(ev.eventId, qid, idx + 1);
      });

      insPoll.run(
        ev.poll.pollId,
        ev.eventId,
        ev.poll.question,
        JSON.stringify(ev.poll.options),
        ev.poll.status,
        `${eventDate} 10:15:00 IST`,
        ev.poll.status === 'CLOSED' ? `${eventDate} 10:35:00 IST` : ''
      );

      const evCode = ev.eventId.split('-')[1] || 'DM';
      const submittedStudents: Array<{ studentId: string; fullName: string; percentage: number; downloadCount: number }> = [];

      ev.students.forEach((st, sIdx) => {
        const regTime = `${eventDate} 10:${String(10 + sIdx).padStart(2, '0')}:15 IST`;
        const recoveryCode = `${100000 + evIdx * 1000 + sIdx + 1}`;
        insStudent.run(
          st.studentId,
          ev.eventId,
          st.fullName,
          st.mobile,
          st.email,
          ev.institutionName,
          st.course,
          st.semester,
          st.city,
          st.interestedCourse,
          st.careerInterest,
          st.knowledgeLevel,
          regTime,
          st.marketingConsent,
          ev.minorConsentRequired ? 1 : 0,
          st.guardianName || '',
          helpers.sha256(`${st.studentId}:${recoveryCode}`)
        );
        studentsSeeded++;

        // Poll vote for each student
        const chosenOpt = ev.poll.options[sIdx % ev.poll.options.length];
        insPollResp.run(ev.poll.pollId, st.studentId, chosenOpt, `${eventDate} 10:${String(18 + sIdx).padStart(2, '0')}:00 IST`);

        if (typeof st.correctCount === 'number') {
          const correct = Math.min(totalQ, Math.max(0, st.correctCount));
          const unattempted = correct < totalQ - 2 ? 1 : 0;
          const incorrect = Math.max(0, totalQ - correct - unattempted);
          const attempted = correct + incorrect;
          const obtainedMarks = correct;
          const totalMarks = totalQ;
          const percentage = Number(((obtainedMarks / totalMarks) * 100).toFixed(1));
          const perf = helpers.calculatePerformanceCategory(percentage).label;
          const subId = `SUB-${ev.eventId}-${String(sIdx + 1).padStart(3, '0')}`;
          const timeTaken = st.timeTakenSeconds || 300;
          const submittedAtMs = Date.now() - (Math.abs(ev.daysOffset) * 86400_000) - (10 - sIdx) * 60_000;

          insSub.run(
            subId,
            st.studentId,
            ev.eventId,
            totalQ,
            attempted,
            correct,
            incorrect,
            unattempted,
            obtainedMarks,
            totalMarks,
            percentage,
            `${eventDate} 10:30:00 IST`,
            `${eventDate} 10:${String(35 + sIdx).padStart(2, '0')}:20 IST`,
            submittedAtMs,
            timeTaken,
            perf,
            `demo-idem-${subId}`
          );
          submissionsSeeded++;

          // Insert authentic per-question answers
          validQIds.forEach((qid, qIdx) => {
            const qInfo = qMap.get(qid);
            if (!qInfo) return;
            const correctOpt = qInfo.correct_option;
            const wrongOpt = ['A', 'B', 'C', 'D'].find((o) => o !== correctOpt) || 'B';
            let selected = '';
            let isCorrect = 0;
            let marksAwarded = 0;
            if (qIdx < correct) {
              selected = correctOpt;
              isCorrect = 1;
              marksAwarded = Number(qInfo.marks || 1);
            } else if (qIdx < correct + incorrect) {
              selected = wrongOpt;
            }
            insAns.run(subId, st.studentId, ev.eventId, qid, selected, correctOpt, isCorrect, marksAwarded);
          });

          submittedStudents.push({
            studentId: st.studentId,
            fullName: st.fullName,
            percentage,
            downloadCount: st.downloadCount ?? 0,
          });

          // Participation Certificate
          const partCertId = `MECI-${evCode}-${year}-${String(certSeq++).padStart(5, '0')}`;
          const partToken = crypto.createHash('sha256').update(`demo-cert-${partCertId}`).digest('hex').slice(0, 48);
          insCert.run(
            partCertId,
            st.studentId,
            ev.eventId,
            st.fullName,
            'Certificate of Participation',
            eventDate,
            partToken,
            st.downloadCount ?? 0,
            (st.downloadCount ?? 0) > 0 ? `${eventDate} 11:05:00 IST` : ''
          );
          certificatesSeeded++;

          // Excellence Certificate for 80%+
          if (percentage >= 80) {
            const excCertId = `MECI-${evCode}-${year}-${String(certSeq++).padStart(5, '0')}`;
            const excToken = crypto.createHash('sha256').update(`demo-cert-${excCertId}`).digest('hex').slice(0, 48);
            insCert.run(
              excCertId,
              st.studentId,
              ev.eventId,
              st.fullName,
              'Certificate of Excellence',
              eventDate,
              excToken,
              st.downloadCount ? 1 : 0,
              st.downloadCount ? `${eventDate} 11:08:00 IST` : ''
            );
            certificatesSeeded++;
          }
        }
      });

      helpers.recomputeEventRanks(ev.eventId);

      // Top-3 Achievement certificates for finalized events
      if (ev.leaderboardFinalized === 1) {
        const top3 = db
          .prepare(
            `SELECT qs.student_id, s.full_name
             FROM quiz_submissions qs
             JOIN students s ON s.student_id = qs.student_id
             WHERE qs.event_id = ?
             ORDER BY qs.rank_num ASC
             LIMIT 3`
          )
          .all(ev.eventId) as Array<{ student_id: string; full_name: string }>;

        top3.forEach((winner) => {
          const achCertId = `MECI-${evCode}-${year}-${String(certSeq++).padStart(5, '0')}`;
          const achToken = crypto.createHash('sha256').update(`demo-cert-${achCertId}`).digest('hex').slice(0, 48);
          insCert.run(
            achCertId,
            winner.student_id,
            ev.eventId,
            winner.full_name,
            'Certificate of Achievement',
            eventDate,
            achToken,
            1,
            `${eventDate} 11:15:00 IST`
          );
          certificatesSeeded++;
        });
      }

      // Admission Leads
      ev.leads.forEach((ld) => {
        insLead.run(
          ld.leadId,
          ld.studentId,
          ev.eventId,
          ld.studentName,
          ld.mobile,
          ld.interestedCourse,
          dateWithOffset(ld.demoClassDateOffset),
          ld.leadStatus,
          dateWithOffset(ld.demoClassDateOffset + 1),
          ld.remarks,
          `${eventDate} 11:20:00 IST`
        );
        leadsSeeded++;
      });

      insLog.run(
        `LOG-DEMO-${ev.eventId}`,
        ev.eventId,
        'DEMO_WORKSHOP_SEEDED',
        'SYSTEM',
        now,
        `${ev.institutionName} (${ev.students.length} students)`
      );
    }

    // Point defaultEventId to first demo event if none or pointing to removed placeholder
    const curDefault = (
      db.prepare("SELECT setting_value FROM settings WHERE setting_key = 'defaultEventId'").get() as
        | { setting_value: string }
        | undefined
    )?.setting_value;
    const defaultExists = curDefault
      ? Boolean(db.prepare('SELECT 1 FROM events WHERE event_id = ? AND is_archived = 0').get(curDefault))
      : false;
    if (!defaultExists) {
      db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('defaultEventId', ?)").run(
        DEMO_EVENT_IDS[0]
      );
    }
  });

  tx();
  return { eventsSeeded, studentsSeeded, submissionsSeeded, certificatesSeeded, leadsSeeded };
}

export function clearDemoInstitutions(db: Database.Database): { removedEvents: number } {
  const placeholders = DEMO_EVENT_IDS.map(() => '?').join(', ');
  let removedEvents = 0;

  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM admission_leads WHERE event_id IN (${placeholders}) OR lead_id LIKE 'LEAD-DEMO-%'`).run(
      ...DEMO_EVENT_IDS
    );
    db.prepare(`DELETE FROM live_question_responses WHERE event_id IN (${placeholders})`).run(...DEMO_EVENT_IDS);
    db.prepare(`DELETE FROM activity_logs WHERE event_id IN (${placeholders}) OR log_id LIKE 'LOG-DEMO-%'`).run(
      ...DEMO_EVENT_IDS
    );
    const info = db.prepare(`DELETE FROM events WHERE event_id IN (${placeholders})`).run(...DEMO_EVENT_IDS);
    removedEvents = info.changes;

    // Update defaultEventId to any remaining real event (or empty)
    const nextReal = db
      .prepare('SELECT event_id FROM events WHERE is_archived = 0 ORDER BY created_at DESC LIMIT 1')
      .get() as { event_id: string } | undefined;
    db.prepare("INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES ('defaultEventId', ?)").run(
      nextReal?.event_id || ''
    );
  });

  tx();
  return { removedEvents };
}

export type Lang = 'en' | 'hi';

export interface PublicSettings {
  instituteName: string;
  instituteShortName: string;
  tagline: string;
  location: string;
  directorName: string;
  directorTitle: string;
  phone: string;
  whatsapp: string;
  websiteUrl: string;
  mapsUrl: string;
  logoDataUrl: string;
  directorPhotoDataUrl?: string;
  signatureDataUrl: string;
  sealDataUrl: string;
  privacyNotice: string;
  dataRetentionDays: string;
  defaultEventId: string;
  gasWebhookUrl?: string;
  gasWebhookSecretConfigured?: string;
  googleSpreadsheetId?: string;
  googleSpreadsheetUrl?: string;
  googleSheetsAutoPull?: string;
  featuredCourseName: string;
  featuredCourseOneTimeFee: string;
  featuredCourseMonthlyFee: string;
  featuredCourseMonths: string;
  featuredCourseBenefitsJson: string;
  coursesCatalogJson: string;
}

export interface WorkshopEvent {
  event_id: string;
  event_name: string;
  institution_name: string;
  event_date: string;
  duration: string;
  instructor: string;
  registration_status: 'OPEN' | 'CLOSED';
  workshop_status: 'UPCOMING' | 'LIVE' | 'PAUSED' | 'ENDED';
  quiz_status: 'LOCKED' | 'ACTIVE' | 'CLOSED';
  certificate_status: 'AUTO' | 'RELEASED' | 'HOLD';
  quiz_mode: 'INDEPENDENT' | 'INSTRUCTOR';
  total_questions: number;
  marks_per_question: number;
  negative_marking: number;
  passing_percentage: number;
  quiz_duration_minutes: number;
  question_timer_seconds: number;
  certificate_type: string;
  excellence_threshold: number;
  review_released: number;
  leaderboard_finalized: number;
  minor_consent_required: number;
  active_question_order: number;
  reveal_active_answer: number;
  presenter_slide: string;
  countdown_end_iso?: string | null;
  is_archived: number;
  created_at: string;
  registered_count?: number;
  student_count?: number;
  submission_count?: number;
  linked_question_count?: number;
}

export interface CertificateRecord {
  certificate_id: string;
  student_id: string;
  event_id: string;
  student_name: string;
  certificate_type: string;
  issue_date: string;
  verification_token: string;
  download_request_count: number;
  last_download_request: string;
  certificate_status: 'VALID' | 'REVOKED';
  event_name?: string;
  institution_name?: string;
}

export interface QuizQuestionClient {
  questionId: string;
  category: string;
  questionEn: string;
  questionHi: string;
  difficulty: string;
  marks: number;
  options: Array<{ key: string; en: string; hi: string }>;
}

export interface LeaderboardEntry {
  rank: number;
  alias: string;
  participantCode?: string;
  eventId?: string;
  eventName?: string;
  institutionName?: string;
  score: number;
  totalMarks: number;
  percentage: number;
  timeTakenSeconds: number;
  performance?: string;
  submissionTime?: string;
}

export interface PublicLeaderboardResponse {
  scope: 'ALL' | 'EVENT';
  eventId: string;
  eventName: string;
  institutionName: string;
  eventDate?: string;
  workshopStatus?: string;
  quizStatus?: string;
  leaderboardFinalized: boolean;
  totalParticipants: number;
  totalSubmissions: number;
  averagePercentage: number;
  highestPercentage: number;
  fastestTimeSeconds: number | null;
  updatedAt: string;
  top10: LeaderboardEntry[];
  entries: LeaderboardEntry[];
}

export interface CourseItem {
  name: string;
  duration: string;
  highlight: string;
}

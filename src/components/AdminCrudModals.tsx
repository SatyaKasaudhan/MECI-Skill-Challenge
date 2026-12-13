import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { CertificateRecord, WorkshopEvent } from '../types';

export interface ConfirmDialogConfig {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

const COURSE_OPTIONS = [
  'ADCA',
  'DCA',
  'CCC',
  'Tally Prime with GST',
  'Advanced Excel',
  'Graphic Designing',
  'Video Editing',
  'Artificial Intelligence',
  'Web Development',
  'Computer Programming',
  'Not Decided',
];

const KNOWLEDGE_LEVELS = ['Beginner', 'Basic Knowledge', 'Intermediate', 'Advanced'];

const CERTIFICATE_TYPES = [
  'Certificate of Participation',
  'Certificate of Merit',
  'Certificate of Excellence',
  'Certificate of Achievement',
];

const LEAD_STATUSES = ['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'CONVERTED', 'CLOSED'];

export function ConfirmDialogModal({
  config,
  onClose,
}: {
  config: ConfirmDialogConfig | null;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);

  if (!config) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await config.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="max-w-md w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              config.danger
                ? 'bg-red-50 dark:bg-red-950/50 text-[#DC2626]'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1">
            <h3 className="text-base font-extrabold text-[#101014] dark:text-white">{config.title}</h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{config.message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className={`px-4 py-2.5 rounded-lg text-xs font-bold text-white disabled:opacity-50 ${
              config.danger ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-emerald-700 hover:bg-emerald-800'
            }`}
          >
            {busy ? 'Processing...' : config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EditEventModal({
  event,
  onClose,
  onSave,
}: {
  event: WorkshopEvent | null;
  onClose: () => void;
  onSave: (eventId: string, patch: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState(() => ({
    eventName: event?.event_name || '',
    institutionName: event?.institution_name || '',
    eventDate: event?.event_date || '',
    duration: event?.duration || '',
    instructor: event?.instructor || '',
    minorConsentRequired: event?.minor_consent_required === 1,
  }));
  const [saving, setSaving] = useState(false);

  if (!event) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(event.event_id, form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="max-w-lg w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">Edit Workshop Event · {event.event_id}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Workshop Title</label>
            <input
              required
              value={form.eventName}
              onChange={(e) => setForm({ ...form, eventName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Institution Name</label>
            <input
              required
              value={form.institutionName}
              onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Event Date</label>
              <input
                type="date"
                required
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Duration (Optional)</label>
              <input
                placeholder="e.g., 45 Mins, 2 Hours (optional)"
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Speaker / Instructor</label>
            <input
              required
              value={form.instructor}
              onChange={(e) => setForm({ ...form, instructor: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <label className="flex items-center gap-2 font-medium pt-1">
            <input
              type="checkbox"
              checked={form.minorConsentRequired}
              onChange={(e) => setForm({ ...form, minorConsentRequired: e.target.checked })}
              className="accent-[#DC2626]"
            />
            <span>Require Parent / Guardian Consent (School Event)</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 bg-[#DC2626] text-white rounded-lg text-xs font-bold">
            {saving ? 'Saving...' : 'Save Event Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function StudentFormModal({
  mode,
  eventId,
  defaultInstitution,
  student,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit';
  eventId: string;
  defaultInstitution: string;
  student: Record<string, unknown> | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, studentId?: string) => Promise<void>;
}) {
  const [form, setForm] = useState(() => ({
    fullName: student ? String(student.full_name || '') : '',
    mobileNumber: student ? String(student.mobile_number || '') : '',
    email: student ? String(student.email || '') : '',
    institution: student ? String(student.institution || defaultInstitution) : defaultInstitution,
    course: student ? String(student.course || '') : '',
    semester: student ? String(student.semester || '') : '',
    city: student ? String(student.city || '') : '',
    interestedCourse: student ? String(student.interested_course || 'ADCA') : 'ADCA',
    knowledgeLevel: student ? String(student.knowledge_level || 'Beginner') : 'Beginner',
  }));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        { ...form, eventId },
        student ? String(student.student_id) : undefined
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="max-w-lg w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4 my-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">
            {mode === 'create' ? `Add Student to ${eventId}` : `Edit Student · ${String(student?.student_id)}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Full Name (Printed on Certificate) *</label>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">10-Digit Indian Mobile *</label>
            <input
              required
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              value={form.mobileNumber}
              onChange={(e) => setForm({ ...form, mobileNumber: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              placeholder="9876543210"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Email Address</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">College / School / University *</label>
            <input
              required
              value={form.institution}
              onChange={(e) => setForm({ ...form, institution: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Class / Course *</label>
            <input
              required
              value={form.course}
              onChange={(e) => setForm({ ...form, course: e.target.value })}
              placeholder="B.A. / B.Sc. / BCA"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Year / Semester *</label>
            <input
              required
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value })}
              placeholder="2nd Year / Sem 4"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">City / Village</label>
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="Birdpur / Siddharthnagar"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Computer Knowledge Level</label>
            <select
              value={form.knowledgeLevel}
              onChange={(e) => setForm({ ...form, knowledgeLevel: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            >
              {KNOWLEDGE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Interested Computer Course</label>
            <select
              value={form.interestedCourse}
              onChange={(e) => setForm({ ...form, interestedCourse: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            >
              {COURSE_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 bg-[#DC2626] text-white rounded-lg text-xs font-bold">
            {saving ? 'Saving...' : mode === 'create' ? 'Register Student' : 'Update Student'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CertificateFormModal({
  mode,
  eventId,
  students,
  certificate,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit';
  eventId: string;
  students: Array<Record<string, unknown>>;
  certificate: CertificateRecord | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, certificateId?: string) => Promise<void>;
}) {
  const [studentId, setStudentId] = useState(
    certificate?.student_id || (students[0] ? String(students[0].student_id) : '')
  );
  const [studentName, setStudentName] = useState(certificate?.student_name || '');
  const [certificateType, setCertificateType] = useState(
    certificate?.certificate_type || 'Certificate of Participation'
  );
  const [status, setStatus] = useState<'VALID' | 'REVOKED'>(
    certificate?.certificate_status === 'REVOKED' ? 'REVOKED' : 'VALID'
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (mode === 'create') {
        await onSave({ studentId, eventId, certificateType });
      } else if (certificate) {
        await onSave({ studentName, certificateType, status }, certificate.certificate_id);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="max-w-md w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">
            {mode === 'create' ? 'Issue Manual Certificate' : `Edit Certificate · ${certificate?.certificate_id}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {mode === 'create' ? (
            <div>
              <label className="block font-semibold mb-1">Select Registered Student *</label>
              {students.length === 0 ? (
                <p className="text-amber-600">No students registered in {eventId} yet. Add a student first.</p>
              ) : (
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
                >
                  {students.map((st) => (
                    <option key={String(st.student_id)} value={String(st.student_id)}>
                      {String(st.student_id)} — {String(st.full_name)} ({String(st.mobile_number)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div>
              <label className="block font-semibold mb-1">Recipient Name on Certificate *</label>
              <input
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">Certificate Type</label>
            <select
              value={certificateType}
              onChange={(e) => setCertificateType(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            >
              {CERTIFICATE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {mode === 'edit' && (
            <div>
              <label className="block font-semibold mb-1">Verification Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value === 'REVOKED' ? 'REVOKED' : 'VALID')}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
              >
                <option value="VALID">VALID</option>
                <option value="REVOKED">REVOKED</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || (mode === 'create' && !studentId)}
            className="px-5 py-2 bg-[#DC2626] text-white rounded-lg text-xs font-bold disabled:opacity-40"
          >
            {saving ? 'Saving...' : mode === 'create' ? 'Issue Certificate' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function LeadFormModal({
  mode,
  eventId,
  lead,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit';
  eventId: string;
  lead: Record<string, unknown> | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, leadId?: string) => Promise<void>;
}) {
  const [form, setForm] = useState(() => ({
    studentName: lead ? String(lead.student_name || '') : '',
    mobile: lead ? String(lead.mobile || '') : '',
    interestedCourse: lead ? String(lead.interested_course || 'ADCA') : 'ADCA',
    demoClassDate: lead ? String(lead.demo_class_date || '') : '',
    leadStatus: lead ? String(lead.lead_status || 'NEW') : 'NEW',
    followUpDate: lead ? String(lead.follow_up_date || '') : '',
    remarks: lead ? String(lead.remarks || '') : '',
  }));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ ...form, eventId }, lead ? String(lead.lead_id) : undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="max-w-lg w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">
            {mode === 'create' ? 'Add Admission Enquiry / Lead' : `Edit Lead · ${String(lead?.lead_id)}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Student Name *</label>
            <input
              required
              value={form.studentName}
              onChange={(e) => setForm({ ...form, studentName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">10-Digit Mobile *</label>
            <input
              required
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              placeholder="9876543210"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Interested Course</label>
            <select
              value={form.interestedCourse}
              onChange={(e) => setForm({ ...form, interestedCourse: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            >
              {COURSE_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Lead Status</label>
            <select
              value={form.leadStatus}
              onChange={(e) => setForm({ ...form, leadStatus: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            >
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Demo Class Date</label>
            <input
              type="date"
              value={form.demoClassDate}
              onChange={(e) => setForm({ ...form, demoClassDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Follow-Up Date</label>
            <input
              type="date"
              value={form.followUpDate}
              onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Remarks / Notes</label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 bg-[#DC2626] text-white rounded-lg text-xs font-bold">
            {saving ? 'Saving...' : mode === 'create' ? 'Save Lead' : 'Update Lead'}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Student Registration with Indian Mobile Validation & Duplicate Prevention
 */
function registerStudentApi_(data) {
  const eventsList = getSheetRowsAsObjects_(CONFIG.SHEETS.EVENTS);
  const fallbackEvId = eventsList.length > 0 ? String(eventsList[0].EventID || '') : 'MECI-2026-001';
  const eventId = String(data.eventId || fallbackEvId).trim();
  const fullName = String(data.fullName || '').trim();
  const mobile = String(data.mobile || '').replace(/\D/g, '');
  if (!fullName || fullName.length < 2) {
    return { ok: false, error: 'Please enter your full name.' };
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS);
    for (let i = 0; i < existing.length; i++) {
      if (existing[i].EventID === eventId && String(existing[i].MobileNumber) === mobile) {
        return { ok: false, error: 'This mobile number is already registered for this workshop.' };
      }
    }
    const year = new Date().getFullYear();
    const studentId = 'MECI-' + year + '-' + ('00000' + (existing.length + 1)).slice(-5);
    const sheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.STUDENTS);
    sheet.appendRow([
      studentId, eventId, fullName, mobile, data.email || '',
      data.institution || '', data.course || '', data.semester || '',
      data.city || '', data.interestedCourse || 'Not Decided',
      data.knowledgeLevel || 'Beginner', istNow_(),
      data.privacyConsent ? 'YES' : 'NO', data.marketingConsent ? 'YES' : 'NO',
    ].map(sanitizeCell_));
    invalidateCache_(CONFIG.SHEETS.STUDENTS);

    const token = generateSecureToken_();
    createSession_(token, 'STUDENT', studentId, eventId);
    logActivity_(eventId, 'STUDENT_REGISTERED', studentId, fullName);
    return { ok: true, studentId: studentId, token: token };
  } finally {
    lock.releaseLock();
  }
}

function updateStudentApi_(studentId, data) {
  const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).filter(function (s) {
    return String(s.StudentID) === String(studentId);
  })[0];
  if (!existing) return { ok: false, error: 'Student not found.' };
  const fullName = data.fullName !== undefined ? String(data.fullName).trim() : String(existing.FullName);
  const res = upsertRowByKeyLocked_(CONFIG.SHEETS.STUDENTS, 'StudentID', studentId, [
    studentId,
    existing.EventID,
    fullName,
    data.mobileNumber !== undefined ? String(data.mobileNumber).replace(/\D/g, '') : existing.MobileNumber,
    data.email !== undefined ? data.email : existing.Email,
    data.institution !== undefined ? data.institution : existing.Institution,
    data.course !== undefined ? data.course : existing.Course,
    data.semester !== undefined ? data.semester : existing.Semester,
    data.city !== undefined ? data.city : existing.City,
    data.interestedCourse !== undefined ? data.interestedCourse : existing.InterestedCourse,
    data.knowledgeLevel !== undefined ? data.knowledgeLevel : existing.KnowledgeLevel,
    existing.RegistrationTime,
    existing.PrivacyConsent,
    existing.MarketingConsent,
  ]);
  // Sync updated name onto student's certificates
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES).filter(function (c) {
    return String(c.StudentID) === String(studentId);
  });
  certs.forEach(function (c) {
    upsertRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', c.CertificateID, [
      c.CertificateID, c.StudentID, c.EventID, fullName, c.CertificateType, c.IssueDate,
      c.VerificationToken, c.PDFFileID, c.DownloadRequestCount, c.LastDownloadRequest, c.CertificateStatus,
    ]);
  });
  logActivity_(existing.EventID, 'STUDENT_UPDATED', 'ADMIN', studentId + ' -> ' + fullName);
  return res;
}

function deleteStudentApi_(studentId) {
  const delStudent = deleteRowByKeyLocked_(CONFIG.SHEETS.STUDENTS, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.QUIZ_SUBMISSIONS, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.STUDENT_ANSWERS, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'StudentID', studentId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.POLL_RESPONSES, 'StudentID', studentId);
  logActivity_('', 'STUDENT_DELETED', 'ADMIN', studentId);
  return delStudent;
}

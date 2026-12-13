/**
 * Server-Side Certificate Issuance, CRUD Management, Download Logs & Verification
 */
function issueCertificate_(studentId, eventId, certType) {
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES);
  for (let i = 0; i < certs.length; i++) {
    if (certs[i].StudentID === studentId && certs[i].EventID === eventId && certs[i].CertificateType === certType) {
      return certs[i];
    }
  }
  const student = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).filter(function (s) { return s.StudentID === studentId; })[0];
  const certId = 'MECI-' + eventId.split('-')[0] + '-' + new Date().getFullYear() + '-' + ('00000' + (certs.length + 1)).slice(-5);
  const token = generateSecureToken_();
  const issueDate = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  appendRowLocked_(CONFIG.SHEETS.CERTIFICATES, [
    certId, studentId, eventId, student ? student.FullName : 'Participant',
    certType, issueDate, token, '', 0, '', 'VALID',
  ]);
  logActivity_(eventId, 'CERTIFICATE_ISSUED', studentId, certId + ' (' + certType + ')');
  return { CertificateID: certId, VerificationToken: token, CertificateType: certType, IssueDate: issueDate, CertificateStatus: 'VALID' };
}

function updateCertificateApi_(certificateId, data) {
  const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES).filter(function (c) {
    return String(c.CertificateID) === String(certificateId);
  })[0];
  if (!existing) return { ok: false, error: 'Certificate not found.' };
  return upsertRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', certificateId, [
    existing.CertificateID,
    existing.StudentID,
    existing.EventID,
    data.studentName !== undefined ? data.studentName : existing.StudentName,
    data.certificateType !== undefined ? data.certificateType : existing.CertificateType,
    existing.IssueDate,
    existing.VerificationToken,
    existing.PDFFileID,
    existing.DownloadRequestCount,
    existing.LastDownloadRequest,
    data.status === 'REVOKED' ? 'REVOKED' : data.status === 'VALID' ? 'VALID' : existing.CertificateStatus,
  ]);
}

function logCertificateDownloadApi_(certificateId) {
  const existing = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES).filter(function (c) {
    return String(c.CertificateID) === String(certificateId);
  })[0];
  if (!existing) return { ok: false, error: 'Certificate not found.' };
  const nextCount = Number(existing.DownloadRequestCount || 0) + 1;
  const now = istNow_();
  const res = upsertRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', certificateId, [
    existing.CertificateID, existing.StudentID, existing.EventID, existing.StudentName,
    existing.CertificateType, existing.IssueDate, existing.VerificationToken,
    existing.PDFFileID, nextCount, now, existing.CertificateStatus,
  ]);
  logActivity_(existing.EventID, 'CERTIFICATE_DOWNLOAD_REQUESTED', existing.StudentID, certificateId);
  return res;
}

function deleteCertificateApi_(certificateId) {
  logActivity_('', 'CERTIFICATE_DELETED', 'ADMIN', certificateId);
  return deleteRowByKeyLocked_(CONFIG.SHEETS.CERTIFICATES, 'CertificateID', certificateId);
}

function verifyCertificateApi_(token) {
  if (!token) return { ok: false, status: 'INVALID' };
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES);
  const cert = certs.filter(function (c) { return c.VerificationToken === token; })[0];
  if (!cert) return { ok: false, status: 'NOT_FOUND' };
  const ev = getPublicEvent(cert.EventID);
  return {
    ok: cert.CertificateStatus === 'VALID',
    status: cert.CertificateStatus,
    certificateId: cert.CertificateID,
    studentName: cert.StudentName,
    certificateType: cert.CertificateType,
    workshopName: ev ? ev.EventName : cert.EventID,
    institutionName: ev ? ev.InstitutionName : '',
    issueDate: cert.IssueDate,
    issuingInstitute: CONFIG.INSTITUTE_NAME,
  };
}

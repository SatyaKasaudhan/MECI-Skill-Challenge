/**
 * Optional Consent-Based Admission Enquiries & Free Demo Class Bookings
 */
function createLeadApi_(data) {
  const name = String(data.studentName || '').trim();
  const mobile = String(data.mobile || '').replace(/\D/g, '');
  if (!name || !/^[6-9]\d{9}$/.test(mobile)) {
    return { ok: false, error: 'Please provide a valid name and 10-digit Indian mobile number.' };
  }
  const leadId = 'LEAD-' + Date.now();
  appendRowLocked_(CONFIG.SHEETS.ADMISSION_LEADS, [
    leadId, data.studentId || '', data.eventId || '', name, mobile,
    data.interestedCourse || 'ADCA', data.demoClassDate || '',
    'EXPLICIT_ENQUIRY', 'NEW', '', data.remarks || '',
  ]);
  logActivity_(data.eventId || '', 'ADMISSION_LEAD_CREATED', leadId, name);
  return { ok: true, leadId: leadId };
}

/**
 * Admin Analytics Aggregations
 */
function getAdminAnalytics(adminToken) {
  if (!verifySession_(adminToken, 'ADMIN')) return { ok: false, error: 'Unauthorized' };
  const events = getSheetRowsAsObjects_(CONFIG.SHEETS.EVENTS);
  const students = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS);
  const subs = getSheetRowsAsObjects_(CONFIG.SHEETS.QUIZ_SUBMISSIONS);
  const certs = getSheetRowsAsObjects_(CONFIG.SHEETS.CERTIFICATES);
  const leads = getSheetRowsAsObjects_(CONFIG.SHEETS.ADMISSION_LEADS);

  let totalScore = 0, highest = 0;
  subs.forEach(function (s) {
    const p = Number(s.Percentage || 0);
    totalScore += p;
    if (p > highest) highest = p;
  });

  return {
    ok: true,
    totalEvents: events.length,
    totalStudents: students.length,
    quizSubmissions: subs.length,
    certificatesIssued: certs.length,
    averageScore: subs.length ? Math.round((totalScore / subs.length) * 10) / 10 : 0,
    highestScore: highest,
    admissionLeads: leads.length,
  };
}

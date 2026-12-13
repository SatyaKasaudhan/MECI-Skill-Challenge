/**
 * Masked Leaderboard Computation (Highest Score -> Lowest Time -> Earliest Submission)
 */
function getPublicLeaderboard(eventId) {
  const subs = getSheetRowsAsObjects_(CONFIG.SHEETS.QUIZ_SUBMISSIONS).filter(function (s) {
    return s.EventID === eventId;
  });
  const students = {};
  getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).forEach(function (st) {
    students[st.StudentID] = st.FullName;
  });

  subs.sort(function (a, b) {
    if (Number(b.ObtainedMarks) !== Number(a.ObtainedMarks)) return Number(b.ObtainedMarks) - Number(a.ObtainedMarks);
    if (Number(a.TimeTaken) !== Number(b.TimeTaken)) return Number(a.TimeTaken) - Number(b.TimeTaken);
    return String(a.SubmissionTime).localeCompare(String(b.SubmissionTime));
  });

  return subs.slice(0, 10).map(function (s, idx) {
    const rawName = String(students[s.StudentID] || 'Participant').trim().split(/\s+/);
    const masked = rawName.length > 1 ? rawName[0] + ' ' + rawName[rawName.length - 1].charAt(0) + '.' : rawName[0];
    return {
      rank: idx + 1,
      displayName: masked,
      score: Number(s.ObtainedMarks),
      totalMarks: Number(s.TotalMarks),
      percentage: Number(s.Percentage),
      timeTaken: Number(s.TimeTaken),
    };
  });
}

function deleteQuizSubmissionApi_(submissionId) {
  const delSub = deleteRowByKeyLocked_(CONFIG.SHEETS.QUIZ_SUBMISSIONS, 'SubmissionID', submissionId);
  deleteRowByKeyLocked_(CONFIG.SHEETS.STUDENT_ANSWERS, 'SubmissionID', submissionId);
  logActivity_('', 'SUBMISSION_DELETED', 'ADMIN', submissionId);
  return delSub;
}

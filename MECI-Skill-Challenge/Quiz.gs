/**
 * Server-Authoritative Bilingual Quiz Scoring (Never exposes correct answers before submission)
 */
function getQuizQuestionsForStudent(studentToken) {
  const session = verifySession_(studentToken, 'STUDENT');
  if (!session) return { ok: false, error: 'Invalid session' };
  const allQuestions = getSheetRowsAsObjects_(CONFIG.SHEETS.QUESTIONS)
    .filter(function (q) { return q.Status === 'ACTIVE'; })
    .slice(0, 15)
    .map(function (q) {
      return {
        questionId: q.QuestionID,
        category: q.Category,
        questionEn: q.QuestionEnglish,
        questionHi: q.QuestionHindi,
        options: {
          A: { en: q.OptionAEnglish, hi: q.OptionAHindi },
          B: { en: q.OptionBEnglish, hi: q.OptionBHindi },
          C: { en: q.OptionCEnglish, hi: q.OptionCHindi },
          D: { en: q.OptionDEnglish, hi: q.OptionDHindi },
        },
        marks: Number(q.Marks || 1),
      };
    });
  return { ok: true, questions: allQuestions };
}

function submitQuizApi_(studentToken, data) {
  const session = verifySession_(studentToken, 'STUDENT');
  if (!session) return { ok: false, error: 'Unauthorized session' };

  const lock = LockService.getScriptLock();
  lock.waitLock(CONFIG.LOCK_TIMEOUT_MS);
  try {
    const subs = getSheetRowsAsObjects_(CONFIG.SHEETS.QUIZ_SUBMISSIONS);
    const already = subs.some(function (s) {
      return s.StudentID === session.ActorID && s.EventID === session.EventID;
    });
    if (already) return { ok: false, error: 'Quiz already submitted for this event.' };

    const qMap = {};
    getSheetRowsAsObjects_(CONFIG.SHEETS.QUESTIONS).forEach(function (q) {
      qMap[q.QuestionID] = q;
    });

    const answers = data.answers || {};
    const questionIds = Object.keys(qMap).slice(0, 15);
    let attempted = 0, correct = 0, incorrect = 0, obtained = 0, totalMarks = 0;
    const subId = 'SUB-' + Date.now();
    const answerRows = [];

    questionIds.forEach(function (qid) {
      const q = qMap[qid];
      const marks = Number(q.Marks || 1);
      totalMarks += marks;
      const sel = answers[qid] || '';
      const isCorrect = sel && sel === q.CorrectOption;
      if (sel) {
        attempted++;
        if (isCorrect) { correct++; obtained += marks; } else { incorrect++; }
      }
      answerRows.push([subId, session.ActorID, session.EventID, qid, sel, q.CorrectOption, isCorrect ? 'TRUE' : 'FALSE', isCorrect ? marks : 0]);
    });

    const unattempted = questionIds.length - attempted;
    const pct = totalMarks > 0 ? Math.round((obtained / totalMarks) * 10000) / 100 : 0;
    const perf = pct >= 90 ? 'Outstanding' : pct >= 75 ? 'Excellent' : pct >= 60 ? 'Very Good' : pct >= 40 ? 'Good' : 'Keep Learning';

    const subSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.QUIZ_SUBMISSIONS);
    subSheet.appendRow([
      subId, session.ActorID, session.EventID, questionIds.length,
      attempted, correct, incorrect, unattempted, obtained, totalMarks,
      pct, data.startTime || istNow_(), istNow_(), Number(data.timeTaken || 0), '', perf,
    ].map(sanitizeCell_));

    const ansSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.STUDENT_ANSWERS);
    if (answerRows.length > 0) {
      ansSheet.getRange(ansSheet.getLastRow() + 1, 1, answerRows.length, 8).setValues(answerRows);
    }
    invalidateCache_(CONFIG.SHEETS.QUIZ_SUBMISSIONS);

    const cert = issueCertificate_(session.ActorID, session.EventID, 'Certificate of Participation');
    return { ok: true, submissionId: subId, obtained: obtained, totalMarks: totalMarks, percentage: pct, performance: perf, certificate: cert };
  } finally {
    lock.releaseLock();
  }
}

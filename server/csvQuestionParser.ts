import type { SeedQuestion } from './questionBankData';

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findCol(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.indexOf(cand);
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseQuestionsCsv(rawText: string): { rows: SeedQuestion[]; skipped: number } {
  const cleaned = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!cleaned) return { rows: [], skipped: 0 };

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return { rows: [], skipped: 0 };

  const rawHeaders = parseCsvLine(lines[0]).map(normHeader);

  const idxQuestionEn = findCol(rawHeaders, ['questionenglish', 'questionen', 'question', 'qen']);
  const idxCorrect = findCol(rawHeaders, ['correctoption', 'correct', 'answer', 'ans']);
  const useHeaderMapping = idxQuestionEn !== -1 && idxCorrect !== -1;

  const colIndex = {
    questionId: findCol(rawHeaders, ['questionid', 'qid', 'id']),
    category: findCol(rawHeaders, ['category', 'topic', 'subject']),
    questionEn: idxQuestionEn,
    questionHi: findCol(rawHeaders, ['questionhindi', 'questionhi', 'qhi']),
    optionAEn: findCol(rawHeaders, ['optionaenglish', 'optionaen', 'optiona', 'opta', 'a']),
    optionAHi: findCol(rawHeaders, ['optionahindi', 'optionahi']),
    optionBEn: findCol(rawHeaders, ['optionbenglish', 'optionben', 'optionb', 'optb', 'b']),
    optionBHi: findCol(rawHeaders, ['optionbhindi', 'optionbhi']),
    optionCEn: findCol(rawHeaders, ['optioncenglish', 'optioncen', 'optionc', 'optc', 'c']),
    optionCHi: findCol(rawHeaders, ['optionchindi', 'optionchi']),
    optionDEn: findCol(rawHeaders, ['optiondenglish', 'optionden', 'optiond', 'optd', 'd']),
    optionDHi: findCol(rawHeaders, ['optiondhindi', 'optiondhi']),
    correctOption: idxCorrect,
    explanationEn: findCol(rawHeaders, ['explanationenglish', 'explanationen', 'explanation']),
    explanationHi: findCol(rawHeaders, ['explanationhindi', 'explanationhi']),
    difficulty: findCol(rawHeaders, ['difficulty', 'level']),
    marks: findCol(rawHeaders, ['marks', 'score', 'points']),
  };

  const rows: SeedQuestion[] = [];
  let skipped = 0;
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const pick = (idx: number, fallbackPos: number): string => {
      if (useHeaderMapping) return idx >= 0 ? cols[idx] || '' : '';
      return cols[fallbackPos] || '';
    };

    if (!useHeaderMapping && cols.length < 13) {
      skipped++;
      continue;
    }

    const qEn = pick(colIndex.questionEn, 2).trim();
    const optAEn = pick(colIndex.optionAEn, 4).trim();
    const optBEn = pick(colIndex.optionBEn, 6).trim();
    const optCEn = pick(colIndex.optionCEn, 8).trim();
    const optDEn = pick(colIndex.optionDEn, 10).trim();
    const rawCorrect = pick(colIndex.correctOption, 12).trim().toUpperCase().replace(/[^ABCD]/g, '').slice(0, 1);

    if (!qEn || !optAEn || !optBEn || !['A', 'B', 'C', 'D'].includes(rawCorrect)) {
      skipped++;
      continue;
    }

    const qHi = pick(colIndex.questionHi, 3).trim() || qEn;
    const rawDiff = pick(colIndex.difficulty, 15).trim();
    const difficulty: 'Easy' | 'Medium' | 'Hard' =
      rawDiff === 'Medium' || rawDiff === 'Hard' ? rawDiff : 'Easy';
    const rawMarks = Number(pick(colIndex.marks, 16) || 1);
    const marks = Number.isFinite(rawMarks) && rawMarks > 0 ? rawMarks : 1;

    const qid = pick(colIndex.questionId, 0).trim() || `QIMP-${stamp}-${String(i).padStart(3, '0')}`;
    const expEn = pick(colIndex.explanationEn, 13).trim();
    const expHi = pick(colIndex.explanationHi, 14).trim() || expEn;

    rows.push({
      questionId: qid,
      category: pick(colIndex.category, 1).trim() || 'Computer Fundamentals',
      questionEn: qEn,
      questionHi: qHi,
      optionAEn: optAEn,
      optionAHi: pick(colIndex.optionAHi, 5).trim() || optAEn,
      optionBEn: optBEn,
      optionBHi: pick(colIndex.optionBHi, 7).trim() || optBEn,
      optionCEn: optCEn,
      optionCHi: pick(colIndex.optionCHi, 9).trim() || optCEn,
      optionDEn: optDEn,
      optionDHi: pick(colIndex.optionDHi, 11).trim() || optDEn,
      correctOption: rawCorrect as 'A' | 'B' | 'C' | 'D',
      explanationEn: expEn,
      explanationHi: expHi,
      difficulty,
      marks,
    });
  }

  return { rows, skipped };
}

import QRCode from 'qrcode';
import { DEFAULT_LOGO_URL } from '../i18n';
import { buildPublicAppUrl } from './routing';

export interface ScoreBadgeInput {
  studentId: string;
  studentName: string;
  eventId: string;
  eventName: string;
  institutionName: string;
  eventDate: string;
  instituteName: string;
  location: string;
  logoUrl?: string;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  correct: number;
  totalQuestions: number;
  timeTakenSeconds: number;
  rankDisplay: number | null;
  performance: string;
  certificateId?: string;
  verificationToken?: string;
  gasWebhookUrl?: string;
}

export interface GeneratedScoreBadge {
  dataUrl: string;
  blob: Blob | null;
  fileName: string;
  targetUrl: string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function buildScoreBadgeTargetUrl(input: Pick<ScoreBadgeInput, 'verificationToken' | 'eventId' | 'gasWebhookUrl'>): string {
  if (input.verificationToken) {
    return buildPublicAppUrl(
      `/verify?token=${encodeURIComponent(input.verificationToken)}`,
      input.gasWebhookUrl
    );
  }
  return buildPublicAppUrl(
    `/leaderboard/${encodeURIComponent(input.eventId)}`,
    input.gasWebhookUrl
  );
}

export function buildWhatsAppScoreUrl(input: ScoreBadgeInput): string {
  const targetUrl = buildScoreBadgeTargetUrl(input);
  const mins = Math.floor(input.timeTakenSeconds / 60);
  const secs = input.timeTakenSeconds % 60;
  const timeStr = `${mins}m ${secs}s`;
  const lines = [
    `*${input.instituteName} — Workshop Quiz Result*`,
    `Participant: *${input.studentName}* (${input.studentId})`,
    `Workshop: ${input.eventName}`,
    `Score: *${input.percentage}%* (${input.obtainedMarks}/${input.totalMarks} marks · ${input.correct}/${input.totalQuestions} correct)`,
    `Completion Time: ${timeStr} · ${input.performance}`,
    input.rankDisplay ? `Rank: *#${input.rankDisplay}*` : '',
    input.certificateId ? `Certificate ID: ${input.certificateId}` : '',
    `Verify / View Live: ${targetUrl}`,
  ].filter(Boolean);

  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

export async function generateScoreBadgePng(input: ScoreBadgeInput): Promise<GeneratedScoreBadge> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const S = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const targetUrl = buildScoreBadgeTargetUrl(input);
  const [logoImg, qrDataUrl] = await Promise.all([
    loadImage(input.logoUrl || DEFAULT_LOGO_URL),
    QRCode.toDataURL(targetUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#101014', light: '#FFFFFF' },
    }),
  ]);
  const qrImg = await loadImage(qrDataUrl);

  // Background
  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#0E0E13');
  bg.addColorStop(0.55, '#15151C');
  bg.addColorStop(1, '#101015');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Subtle crimson + gold frame
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 28, 28, S - 56, S - 56, 34);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(220, 38, 38, 0.7)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 42, 42, S - 84, S - 84, 24);
  ctx.stroke();

  // Top Header Row: Logo + Institute
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(118, 118, 42, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(76, 76, 84, 84);
    ctx.drawImage(logoImg, 80, 80, 76, 76);
    ctx.restore();

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(118, 118, 44, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MECI SKILL CHALLENGE · OFFICIAL SCORE CARD', logoImg ? 182 : 76, 108);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 22px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText(input.instituteName.slice(0, 48), logoImg ? 182 : 76, 144);

  // Student Name & Workshop Info
  ctx.fillStyle = '#FFFFFF';
  const nameText = input.studentName.trim() || 'Participant';
  const hasDevanagari = /[\u0900-\u097F]/.test(nameText);
  let nameSize = 54;
  const nameFamily = hasDevanagari
    ? '"Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif'
    : '"Playfair Display", "Plus Jakarta Sans", Georgia, serif';
  while (nameSize > 30) {
    ctx.font = `700 ${nameSize}px ${nameFamily}`;
    if (ctx.measureText(nameText).width <= 920) break;
    nameSize -= 2;
  }
  ctx.fillText(nameText, 76, 248);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 23px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  const workshopLine = `${input.eventName} · ${input.eventDate}`;
  ctx.fillText(workshopLine.slice(0, 62), 76, 290);

  ctx.fillStyle = '#F87171';
  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.fillText(`${input.studentId} · ${input.institutionName.slice(0, 36)}`, 76, 328);

  // Center Score Card Panel
  drawRoundedRect(ctx, 76, 372, S - 152, 340, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Circular Gauge on left inside panel
  const gx = 248;
  const gy = 542;
  const gr = 108;
  const pct = Math.min(100, Math.max(0, Number(input.percentage)));
  const accent = pct >= 75 ? '#22C55E' : pct >= 40 ? '#D4AF37' : '#EF4444';

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(gx, gy, gr, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineCap = 'round';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(gx, gy, gr, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * pct) / 100);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 54px "JetBrains Mono", monospace';
  ctx.fillText(`${pct}%`, gx, gy + 12);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(`${input.obtainedMarks}/${input.totalMarks} MARKS`, gx, gy + 48);

  // Metrics on right inside panel
  const rx = 415;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(input.performance.toUpperCase(), rx, 444);

  if (input.rankDisplay) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 44px "JetBrains Mono", monospace';
    ctx.fillText(`RANK #${input.rankDisplay}`, rx, 502);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VERIFIED SCORE', rx, 500);
  }

  const mins = Math.floor(input.timeTakenSeconds / 60);
  const secs = input.timeTakenSeconds % 60;
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Correct Answers: ${input.correct} / ${input.totalQuestions}`, rx, 566);
  ctx.fillText(`Completion Time: ${mins}m ${secs}s`, rx, 610);
  if (input.certificateId) {
    ctx.fillStyle = '#86EFAC';
    ctx.font = '600 21px "JetBrains Mono", monospace';
    ctx.fillText(`Cert ID: ${input.certificateId}`, rx, 658);
  }

  // Footer Row: QR Badge + Verification Instructions
  const qrBoxSize = 232;
  const qrX = S - 76 - qrBoxSize;
  const qrY = 758;
  if (qrImg) {
    drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(qrImg, qrX + 16, qrY + 16, qrBoxSize - 32, qrBoxSize - 32);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan QR Code to Verify Live', 76, 822);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    input.verificationToken
      ? 'Instant online certificate authenticity & workshop record'
      : 'View live workshop leaderboard & verified score',
    76,
    862
  );

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(input.location.slice(0, 56), 76, 922);

  ctx.fillStyle = '#DC2626';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('LEARN · PARTICIPATE · ACHIEVE', 76, 962);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  const safeName = nameText.replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_').slice(0, 32) || 'Participant';

  return {
    dataUrl,
    blob,
    fileName: `MECI_ScoreCard_${safeName}.png`,
    targetUrl,
  };
}

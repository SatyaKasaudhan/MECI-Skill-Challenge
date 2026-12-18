import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { DEFAULT_LOGO_URL, DEFAULT_SIGNATURE_URL } from '../i18n';
import { buildPublicAppUrl } from './routing';

export interface CertificateRenderInput {
  certificateId: string;
  certificateType: string;
  studentName: string;
  workshopTitle: string;
  institutionName: string;
  eventDate: string;
  duration: string;
  issueDate: string;
  verificationToken: string;
  instituteName: string;
  location: string;
  directorName: string;
  directorTitle: string;
  logoUrl?: string;
  signatureUrl?: string;
  sealUrl?: string;
  rankLabel?: string;
  gasWebhookUrl?: string;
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

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let y = startY;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, centerX, y);
      line = words[i];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, centerX, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Generates a print-ready Landscape A4 (297mm x 210mm) PDF certificate with crisp English & Hindi Devanagari rendering,
 * ornate gold border, MECI crimson/charcoal branding, watermark, signature, optional seal, and verification QR code.
 */
export async function generateCertificatePdf(input: CertificateRenderInput): Promise<void> {
  // Ensure web fonts (Playfair Display, Plus Jakarta Sans, Noto Sans Devanagari) are loaded
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const W = 2480;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // 1. Ivory parchment background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#FFFDF9');
  bgGrad.addColorStop(0.5, '#FFFFFF');
  bgGrad.addColorStop(1, '#FBF8F1');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Outer Crimson accent frame + Double Gold inner frame
  ctx.strokeStyle = '#101014';
  ctx.lineWidth = 14;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 8;
  ctx.strokeRect(72, 72, W - 144, H - 144);

  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 3;
  ctx.strokeRect(94, 94, W - 188, H - 188);

  // Decorative corner ornaments in Gold & Crimson
  const drawCorner = (x: number, y: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.fillStyle = '#D4AF37';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(96, 0);
    ctx.lineTo(74, 22);
    ctx.lineTo(22, 22);
    ctx.lineTo(22, 74);
    ctx.lineTo(0, 96);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(36, 36, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawCorner(102, 102, 1, 1);
  drawCorner(W - 102, 102, -1, 1);
  drawCorner(102, H - 102, 1, -1);
  drawCorner(W - 102, H - 102, -1, -1);

  // Load images in parallel
  const verifyUrl = buildPublicAppUrl(
    `/verify?token=${encodeURIComponent(input.verificationToken)}`,
    input.gasWebhookUrl
  );
  const [logoImg, sigImg, sealImg, qrDataUrl] = await Promise.all([
    loadImage(input.logoUrl || DEFAULT_LOGO_URL),
    loadImage(input.signatureUrl || DEFAULT_SIGNATURE_URL),
    input.sealUrl ? loadImage(input.sealUrl) : Promise.resolve(null),
    QRCode.toDataURL(verifyUrl, { width: 320, margin: 1, color: { dark: '#101014', light: '#FFFFFF' } }),
  ]);
  const qrImg = await loadImage(qrDataUrl);

  // 3. Subtle institutional crest watermark in center
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.055;
    const wmSize = 720;
    ctx.drawImage(logoImg, (W - wmSize) / 2, (H - wmSize) / 2 + 40, wmSize, wmSize);
    ctx.restore();
  }

  // 4. Header: MECI Logo + Institute Name
  const cx = W / 2;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, 232, 86, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - 86, 146, 172, 172);
    ctx.drawImage(logoImg, cx - 80, 152, 160, 160);
    ctx.restore();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, 232, 88, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#DC2626';
  ctx.font = '700 44px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText(input.instituteName.toUpperCase(), cx, 382);

  ctx.fillStyle = '#475569';
  ctx.font = '500 28px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText(input.location, cx, 426);

  // Thin gold divider
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 420, 464);
  ctx.lineTo(cx + 420, 464);
  ctx.stroke();

  // 5. Certificate Title
  ctx.fillStyle = '#101014';
  ctx.font = '700 84px "Playfair Display", Georgia, serif';
  ctx.fillText(input.certificateType.toUpperCase(), cx, 566);

  if (input.rankLabel) {
    ctx.fillStyle = '#B45309';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(input.rankLabel, cx, 622);
  }

  // 6. Presentation Line
  ctx.fillStyle = '#334155';
  ctx.font = '500 36px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('This certificate is proudly presented to', cx, input.rankLabel ? 688 : 668);

  // 7. Student Name with automatic font resizing for long names + Devanagari support
  const displayName = input.studentName.trim();
  const hasDevanagari = /[\u0900-\u097F]/.test(displayName);
  let nameFontSize = 96;
  const maxNameWidth = 1860;
  const nameFontFamily = hasDevanagari
    ? '"Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif'
    : '"Playfair Display", "Noto Sans Devanagari", Georgia, serif';

  while (nameFontSize > 42) {
    ctx.font = `700 ${nameFontSize}px ${nameFontFamily}`;
    if (ctx.measureText(displayName).width <= maxNameWidth) break;
    nameFontSize -= 4;
  }

  const nameY = input.rankLabel ? 806 : 792;
  ctx.fillStyle = '#DC2626';
  ctx.fillText(displayName, cx, nameY);

  // Gold underline beneath student name
  const nameWidth = Math.min(maxNameWidth, Math.max(540, ctx.measureText(displayName).width + 120));
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - nameWidth / 2, nameY + 28);
  ctx.lineTo(cx + nameWidth / 2, nameY + 28);
  ctx.stroke();

  // 8. Workshop Citation Body
  ctx.fillStyle = '#1E293B';
  ctx.font = '500 36px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  let cursorY = nameY + 96;
  ctx.fillText('for successfully participating in the educational workshop on', cx, cursorY);

  cursorY += 64;
  ctx.fillStyle = '#101014';
  ctx.font = '700 44px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  cursorY = wrapCenteredText(ctx, `“${input.workshopTitle}”`, cx, cursorY, 1920, 56);

  cursorY += 16;
  ctx.fillStyle = '#334155';
  ctx.font = '500 34px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  cursorY = wrapCenteredText(
    ctx,
    `conducted by ${input.instituteName} at ${input.institutionName} on ${input.eventDate}.`,
    cx,
    cursorY,
    1940,
    48
  );

  ctx.fillStyle = '#475569';
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  const durationTrimmed = String(input.duration || '').trim();
  const metaLine = durationTrimmed
    ? `Workshop Duration: ${durationTrimmed}   ·   Issue Date: ${input.issueDate}`
    : `Issue Date: ${input.issueDate}`;
  ctx.fillText(metaLine, cx, cursorY + 22);

  // 9. Footer Zone: Verification QR (Left), Optional Seal (Center), Director Signature (Right)
  const footerBaseY = 1480;

  // Left: QR Code + Certificate ID
  if (qrImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(210, 1295, 224, 224);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3;
    ctx.strokeRect(210, 1295, 224, 224);
    ctx.drawImage(qrImg, 222, 1307, 200, 200);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#101014';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(`ID: ${input.certificateId}`, 210, 1564);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan QR to verify authenticity', 210, 1600);

  // Center: Institute Seal (uploaded or crisp geometric gold seal emblem)
  if (sealImg) {
    ctx.drawImage(sealImg, cx - 95, 1330, 190, 190);
  } else {
    ctx.save();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, 1435, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, 1435, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#B45309';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MECI VERIFIED', cx, 1428);
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SKILL CHALLENGE', cx, 1458);
    ctx.restore();
  }

  // Right: Director Signature + Designation
  const sigX = W - 460;
  if (sigImg) {
    const maxW = 390;
    const maxH = 145;
    const ratio = Math.min(maxW / (sigImg.naturalWidth || maxW), maxH / (sigImg.naturalHeight || maxH));
    const drawW = (sigImg.naturalWidth || maxW) * ratio;
    const drawH = (sigImg.naturalHeight || maxH) * ratio;
    ctx.save();
    // Multiply blends white paper background cleanly into the ivory parchment
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(sigImg, sigX - drawW / 2, footerBaseY - 34 - drawH, drawW, drawH);
    ctx.restore();
  } else {
    // Clean authentic ink-style italic signature fallback
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'italic 600 58px "Playfair Display", Georgia, serif';
    ctx.fillText(input.directorName, sigX, 1418);
    ctx.restore();
  }

  ctx.strokeStyle = '#101014';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sigX - 210, footerBaseY - 28);
  ctx.lineTo(sigX + 210, footerBaseY - 28);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#101014';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(input.directorName, sigX, footerBaseY + 18);

  ctx.fillStyle = '#DC2626';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(input.directorTitle, sigX, footerBaseY + 56);

  ctx.fillStyle = '#475569';
  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Marvellous Education Computer Institute', sigX, footerBaseY + 92);

  // Convert high-res canvas to Landscape A4 PDF
  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
  const safeName = displayName.replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_').slice(0, 40) || 'Participant';
  pdf.save(`${input.certificateId}_${safeName}.pdf`);
}

export function generateAdminSummaryPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: string[][]
) {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.setFillColor(16, 16, 20);
  pdf.rect(0, 0, 297, 26, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(16);
  pdf.text(title, 14, 13);
  pdf.setFontSize(10);
  pdf.setTextColor(212, 175, 55);
  pdf.text(subtitle, 14, 20);

  let y = 36;
  const colW = Math.floor(270 / Math.max(1, headers.length));

  pdf.setFillColor(241, 245, 249);
  pdf.rect(14, y - 6, 270, 8, 'F');
  pdf.setTextColor(16, 16, 20);
  pdf.setFontSize(9);
  headers.forEach((h, i) => {
    pdf.text(String(h).slice(0, 22), 16 + i * colW, y);
  });
  y += 8;

  pdf.setFontSize(8.5);
  for (const row of rows) {
    if (y > 195) {
      pdf.addPage();
      y = 20;
    }
    row.forEach((cell, i) => {
      pdf.text(String(cell ?? '').slice(0, 26), 16 + i * colW, y);
    });
    pdf.setDrawColor(226, 232, 240);
    pdf.line(14, y + 2, 284, y + 2);
    y += 7;
  }

  pdf.save(`${title.replace(/\s+/g, '_')}.pdf`);
}

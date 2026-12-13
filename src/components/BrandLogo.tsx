import { useState } from 'react';
import { DEFAULT_LOGO_URL } from '../i18n';

interface BrandLogoProps {
  logoDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ logoDataUrl, size = 'md', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);
  const src = logoDataUrl || DEFAULT_LOGO_URL;
  const dims =
    size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-16 w-16' : 'h-11 w-11';

  if (failed) {
    return (
      <div
        className={`${dims} ${className} rounded-lg bg-[#101014] text-white flex items-center justify-center font-serif font-bold text-sm border border-[#D4AF37]/60 shrink-0`}
        aria-label="MECI Emblem"
      >
        M
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Marvellous Education Computer Institute Logo"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} ${className} rounded-full object-contain bg-white p-0.5 border border-slate-200 dark:border-zinc-700 shrink-0`}
    />
  );
}

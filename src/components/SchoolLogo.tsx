import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { sanitizeLogoUrl } from '../utils/logoHelper';

interface SchoolLogoProps {
  logoUrl?: string;
  schoolName?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; icon: string }> = {
  sm: { box: 'w-7 h-7 rounded-md', icon: 'w-4 h-4' },
  md: { box: 'w-12 h-12 rounded-lg', icon: 'w-5 h-5' },
  lg: { box: 'w-16 h-16 rounded-xl', icon: 'w-7 h-7' },
};

export function SchoolLogo({
  logoUrl,
  schoolName = 'Sekolah',
  size = 'md',
  className = '',
}: SchoolLogoProps) {
  const safeSrc = sanitizeLogoUrl(logoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const dims = SIZE_CLASSES[size];

  if (safeSrc && !failed) {
    return (
      <div
        className={`inline-flex items-center justify-center bg-white border border-slate-200 overflow-hidden shrink-0 p-1 ${dims.box} ${className}`}
      >
        <img
          src={safeSrc}
          alt={`Logo ${schoolName}`}
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
          referrerPolicy="no-referrer"
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center bg-slate-900 text-white shrink-0 ${dims.box} ${className}`}
    >
      <BookOpen className={dims.icon} />
    </div>
  );
}

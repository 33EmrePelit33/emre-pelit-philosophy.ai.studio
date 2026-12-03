import React, { useState } from 'react';
import galaxyBackdropCosmos from '../assets/images/galaxy_backdrop_cosmos_1796187848983.jpg';

export type ReadingBackdropTheme = 'paper' | 'sepia' | 'stark' | 'dark' | string;

interface LaboratoryAmbientBackdropProps {
  theme: ReadingBackdropTheme;
}

/**
 * High-clarity cosmic galaxy photograph site background.
 * Replaces the previous faint laboratory background with a crisp, clearly visible
 * spiral galaxy photograph across all reading modes while preserving WCAG AA/AAA
 * readability on foreground editorial surfaces.
 */
export const LaboratoryAmbientBackdrop: React.FC<LaboratoryAmbientBackdropProps> = ({ theme }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const isDark = theme === 'dark';
  const isSepia = theme === 'sepia';
  const isStark = theme === 'stark';

  const veilClass = isDark
    ? 'bg-gradient-to-b from-slate-950/22 via-transparent to-slate-950/40'
    : isSepia
    ? 'bg-gradient-to-b from-amber-950/18 via-transparent to-slate-950/32'
    : isStark
    ? 'bg-gradient-to-b from-slate-950/14 via-transparent to-slate-950/28'
    : 'bg-gradient-to-b from-slate-950/16 via-transparent to-slate-950/34';

  return (
    <div
      aria-hidden="true"
      className="galaxy-ambient-backdrop lab-ambient-backdrop no-print fixed inset-0 z-0 pointer-events-none overflow-hidden select-none bg-[#030712]"
    >
      {!imgFailed ? (
        <img
          src={galaxyBackdropCosmos}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center opacity-100 brightness-[0.98] contrast-[1.06] saturate-[1.08]"
        />
      ) : (
        <div
          className="w-full h-full"
          style={{
            background:
              'radial-gradient(ellipse 78% 58% at 50% 44%, rgba(56, 98, 178, 0.55), rgba(15, 23, 42, 0.94) 62%, #020617 100%)',
          }}
        />
      )}
      <div className={`absolute inset-0 transition-colors duration-300 ${veilClass}`} />
    </div>
  );
};

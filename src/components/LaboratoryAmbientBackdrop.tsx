import React, { useState } from 'react';
import labBackdropLight from '../assets/images/lab_backdrop_light_1796151718520.jpg';
import labBackdropDark from '../assets/images/lab_backdrop_dark_1796151719944.jpg';

export type ReadingBackdropTheme = 'paper' | 'sepia' | 'stark' | 'dark' | string;

interface LaboratoryAmbientBackdropProps {
  theme: ReadingBackdropTheme;
}

/**
 * Eye-friendly, low-fatigue ambient scientific laboratory backdrop.
 * Adapts smoothly between daylight optical-bench photography and twilight
 * obsidian-lab photography with calibrated matte veils to preserve WCAG AAA
 * text legibility across all reading modes.
 */
export const LaboratoryAmbientBackdrop: React.FC<LaboratoryAmbientBackdropProps> = ({ theme }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const isDark = theme === 'dark';
  const isSepia = theme === 'sepia';
  const isStark = theme === 'stark';

  const baseColorClass = isDark
    ? 'bg-[#0B1120]'
    : isSepia
    ? 'bg-[#F4ECD8]'
    : isStark
    ? 'bg-white'
    : 'bg-[#FBF9F5]';

  const imageClass = isDark
    ? 'opacity-[0.34] blur-[1.2px] saturate-[0.78] brightness-[0.88]'
    : isSepia
    ? 'opacity-[0.22] blur-[1.5px] sepia-[0.28] saturate-[0.70] contrast-[0.94]'
    : isStark
    ? 'opacity-[0.16] blur-[1.5px] grayscale-[0.25] contrast-[0.92]'
    : 'opacity-[0.26] blur-[1.2px] saturate-[0.72] contrast-[0.94]';

  const verticalVeilClass = isDark
    ? 'bg-gradient-to-b from-[#0B1120]/78 via-[#0B1120]/70 to-[#0B1120]/86'
    : isSepia
    ? 'bg-gradient-to-b from-[#F4ECD8]/85 via-[#F4ECD8]/78 to-[#EDE2C8]/88'
    : isStark
    ? 'bg-gradient-to-b from-white/88 via-white/82 to-slate-50/90'
    : 'bg-gradient-to-b from-[#FBF9F5]/82 via-[#F8F5EE]/75 to-[#F5F2EB]/86';

  const radialSoftnessStyle: React.CSSProperties = isDark
    ? {
        background:
          'radial-gradient(ellipse 74% 68% at 50% 42%, rgba(11,17,32,0.44), rgba(11,17,32,0.12) 68%, rgba(7,11,22,0.42) 100%)',
      }
    : isSepia
    ? {
        background:
          'radial-gradient(ellipse 74% 68% at 50% 42%, rgba(244,236,216,0.52), rgba(244,236,216,0.16) 70%, rgba(232,221,196,0.34) 100%)',
      }
    : isStark
    ? {
        background:
          'radial-gradient(ellipse 74% 68% at 50% 42%, rgba(255,255,255,0.58), rgba(255,255,255,0.18) 70%, rgba(241,245,249,0.36) 100%)',
      }
    : {
        background:
          'radial-gradient(ellipse 74% 68% at 50% 42%, rgba(251,249,245,0.52), rgba(248,245,238,0.14) 70%, rgba(238,233,222,0.34) 100%)',
      };

  return (
    <div
      aria-hidden="true"
      className={`lab-ambient-backdrop no-print fixed inset-0 z-0 pointer-events-none overflow-hidden select-none transition-colors duration-300 ${baseColorClass}`}
    >
      {!imgFailed && (
        <img
          src={isDark ? labBackdropDark : labBackdropLight}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover object-center scale-[1.03] transition-opacity duration-500 ${imageClass}`}
        />
      )}
      <div className={`absolute inset-0 transition-colors duration-300 ${verticalVeilClass}`} />
      <div className="absolute inset-0" style={radialSoftnessStyle} />
    </div>
  );
};

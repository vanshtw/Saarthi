/**
 * Saarthi monogram — an 8-spoke chariot wheel on a sunset-gradient
 * disc. Used wherever a small Saarthi logo is needed (title bar,
 * tab rail brand). Scales cleanly from 16px to 64px.
 *
 * Why an SVG and not a cropped photo: the painting is gorgeous at
 * hero size but reads as mud below ~64px. The wheel is the cleanest
 * theme-relevant glyph that survives shrinking.
 */

import { useId } from "react";

interface Props {
  size?: number;
  className?: string;
  /** Adds a saffron drop-shadow halo. */
  glow?: boolean;
  title?: string;
}

export default function HeroLogo({
  size = 32,
  className,
  glow = true,
  title,
}: Props) {
  const uid = useId();
  const bgId = `saarthi-mark-bg-${uid}`;
  const rimId = `saarthi-mark-rim-${uid}`;

  const SPOKES = 8;
  const spokes = Array.from({ length: SPOKES }).map((_, i) => {
    const a = (Math.PI * 2 * i) / SPOKES;
    return {
      i,
      x1: 24 + Math.cos(a) * 6.4,
      y1: 24 + Math.sin(a) * 6.4,
      x2: 24 + Math.cos(a) * 18,
      y2: 24 + Math.sin(a) * 18,
    };
  });

  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={title ?? "Saarthi"}
      style={{
        flexShrink: 0,
        filter: glow
          ? "drop-shadow(0 0 8px rgba(255, 107, 26, 0.55))"
          : undefined,
      }}
    >
      <defs>
        {/* Sunset-gradient disc — gold core, saffron mid, crimson edge */}
        <radialGradient id={bgId} cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#ffd166" />
          <stop offset="55%" stopColor="#ff6b1a" />
          <stop offset="100%" stopColor="#a8252d" />
        </radialGradient>
        {/* Thin gold ring on the very edge */}
        <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff8e7" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#f4c430" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#fff8e7" stopOpacity="0.6" />
        </linearGradient>
      </defs>

      {/* Background disc */}
      <circle cx={24} cy={24} r={22} fill={`url(#${bgId})`} />

      {/* Outer gold rim */}
      <circle
        cx={24}
        cy={24}
        r={21.5}
        fill="none"
        stroke={`url(#${rimId})`}
        strokeWidth="1.1"
      />

      {/* Inner faint rim — separates spokes from edge */}
      <circle
        cx={24}
        cy={24}
        r={18.8}
        fill="none"
        stroke="#fff8e7"
        strokeWidth="0.6"
        opacity="0.4"
      />

      {/* 8 spokes */}
      {spokes.map((s) => (
        <line
          key={s.i}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke="#fff8e7"
          strokeWidth="1.7"
          strokeLinecap="round"
          opacity="0.95"
        />
      ))}

      {/* Inner ring around the hub */}
      <circle
        cx={24}
        cy={24}
        r={6.4}
        fill="none"
        stroke="#fff8e7"
        strokeWidth="1.1"
        opacity="0.9"
      />

      {/* Hub */}
      <circle cx={24} cy={24} r={2.6} fill="#fff8e7" />
      <circle cx={24} cy={24} r={1.2} fill="#a8252d" />
    </svg>
  );
}

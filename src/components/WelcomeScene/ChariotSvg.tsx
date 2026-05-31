import { motion, type MotionProps } from "framer-motion";

/**
 * The Saarthi Chariot Silhouette.
 *
 *   ▸ Sun rises behind the scene (Kurukshetra dawn)
 *   ▸ Two horses gallop, layered for depth
 *   ▸ Krishna at front — peacock-feather crown radiating from his head
 *   ▸ Arjuna behind — bow drawn skyward, arrow nocked
 *   ▸ One large detailed wheel grounds the composition
 *
 * Each major piece is its own group so the welcome cinematic
 * can stage them in. Drawn in `currentColor` for theming.
 */

interface Props {
  variant?: "full" | "compact" | "micro";
  className?: string;
  style?: React.CSSProperties;
  animated?: boolean;
}

const ease = [0.22, 1, 0.36, 1];

const sunVariants = {
  hidden: { scale: 0.6, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 0.55,
    transition: { duration: 1.6, ease, delay: 0.1 },
  },
};

const horseVariants = {
  hidden: { x: -220, opacity: 0 },
  visible: (i: number) => ({
    x: 0,
    opacity: i === 0 ? 1 : 0.85,
    transition: { duration: 0.95, ease, delay: 0.5 + i * 0.12 },
  }),
};

const chariotVariants = {
  hidden: { x: -140, opacity: 0 },
  visible: { x: 0, opacity: 1, transition: { duration: 0.9, ease, delay: 1.0 } },
};

const figureVariants = {
  hidden: { opacity: 0, scale: 0.94, y: 8 },
  visible: (delay: number) => ({
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.65, ease, delay },
  }),
};

const reinsVariants = {
  hidden: { pathLength: 0, opacity: 0 },
  visible: {
    pathLength: 1,
    opacity: 1,
    transition: { duration: 0.7, ease, delay: 1.9 },
  },
};

const arrowGlintVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: [0, 1, 0],
    transition: { duration: 1.4, delay: 2.6, repeat: Infinity, repeatDelay: 4 },
  },
};

const haloVariants = {
  hidden: { opacity: 0, scale: 0.85 },
  visible: {
    opacity: [0.45, 0.95, 0.45],
    scale: [1, 1.04, 1],
    transition: {
      duration: 3.2,
      delay: 2.3,
      repeat: Infinity,
      ease: "easeInOut",
    },
  },
};

// ──────────────────────────────────────────────────────────────────
// HORSE — stylized side-profile silhouette, mid-gallop.
// Composed of clean shapes (no anatomical realism) so it reads as
// "horse" instantly at any scale. Origin (0,0) at top-left of bbox.
// ──────────────────────────────────────────────────────────────────
function Horse({
  x = 0,
  y = 0,
  scale = 1,
  index = 0,
  animated = false,
}: {
  x?: number;
  y?: number;
  scale?: number;
  index?: number;
  animated?: boolean;
}) {
  const Tag = animated ? motion.g : "g";
  const extra: MotionProps = animated
    ? {
        variants: horseVariants,
        custom: index,
        initial: "hidden",
        animate: "visible",
      }
    : {};
  return (
    <Tag transform={`translate(${x} ${y}) scale(${scale})`} {...(extra as object)}>
      {/* Body — main torso ellipse */}
      <ellipse cx={140} cy={88} rx={70} ry={22} fill="currentColor" />

      {/* Rump bulge */}
      <ellipse cx={196} cy={84} rx={22} ry={26} fill="currentColor" />

      {/* Neck — diagonal connecting torso to head */}
      <path
        d="M 84 80
           L 38 38
           L 24 44
           L 70 92
           Z"
        fill="currentColor"
      />

      {/* Head — wedge */}
      <path
        d="M 38 38
           L 6 32
           L 0 46
           L 8 52
           L 24 50
           Z"
        fill="currentColor"
      />

      {/* Ear */}
      <path d="M 28 28 L 32 18 L 38 30 Z" fill="currentColor" />

      {/* Mane — flowing back, three layered waves */}
      <path
        d="M 38 38
           Q 56 22, 76 28
           Q 70 38, 64 42
           Q 56 30, 44 36
           Z"
        fill="currentColor"
      />
      <path
        d="M 64 42
           Q 84 30, 102 36
           Q 96 46, 88 50
           Q 80 38, 72 44
           Z"
        fill="currentColor"
      />
      <path
        d="M 88 50
           Q 108 40, 122 50
           Q 114 60, 106 62
           Q 100 50, 92 56
           Z"
        fill="currentColor"
      />

      {/* Tail — flowing back */}
      <path
        d="M 214 80
           Q 240 76, 250 90
           Q 256 110, 246 128
           Q 244 116, 238 108
           Q 234 118, 226 122
           Q 232 106, 226 96
           Q 218 92, 214 92
           Z"
        fill="currentColor"
      />

      {/* Front leg — back-most, planted */}
      <rect x={94} y={104} width={8} height={48} fill="currentColor" rx={1.5} />
      <rect x={92} y={148} width={12} height={6} fill="currentColor" rx={1.5} />

      {/* Front leg — raised, knee bent */}
      <path
        d="M 110 104
           L 114 126
           L 100 138
           L 102 142
           L 118 132
           L 122 110
           Z"
        fill="currentColor"
      />

      {/* Back leg — extended back */}
      <path
        d="M 196 106
           L 218 152
           L 212 156
           L 192 116
           Z"
        fill="currentColor"
      />
      <rect x={210} y={148} width={14} height={6} fill="currentColor" rx={1.5} />

      {/* Back leg — planted forward */}
      <rect x={178} y={104} width={8} height={50} fill="currentColor" rx={1.5} />
      <rect x={176} y={150} width={12} height={6} fill="currentColor" rx={1.5} />

      {/* Belly highlight gap (negative space hint) */}
      <ellipse cx={150} cy={102} rx={26} ry={4} fill="var(--bg-base, #1a1825)" opacity={0.4} />

      {/* Eye */}
      <circle cx={14} cy={42} r={1.6} fill="var(--bg-base, #1a1825)" />
    </Tag>
  );
}

export default function ChariotSvg({
  variant = "full",
  className,
  style,
  animated = false,
}: Props) {
  // ── MICRO: 16px favicon — just the bow + arrow
  if (variant === "micro") {
    return (
      <svg
        viewBox="0 0 32 32"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        style={style}
      >
        <path
          d="M 7 4 C 3 12, 3 20, 7 28 L 9 28 C 6 20, 6 12, 9 4 Z"
          fill="currentColor"
        />
        <line
          x1="8"
          y1="16"
          x2="28"
          y2="16"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path d="M 24 12 L 28 16 L 24 20 Z" fill="currentColor" />
      </svg>
    );
  }

  // ── COMPACT: 24-32px taskbar — small horse + bow
  if (variant === "compact") {
    return (
      <svg
        viewBox="0 0 64 48"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        style={style}
      >
        <g transform="translate(0 14) scale(0.16)">
          <Horse />
        </g>
        <path
          d="M 48 4 C 44 14, 44 26, 48 36"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line x1="50" y1="20" x2="62" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // ── FULL: hero scene
  return (
    <svg
      viewBox="0 0 1200 560"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-label="Krishna as Saarthi driving Arjuna's chariot"
    >
      <defs>
        <radialGradient id="sunGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--yashoda-gold, #f4c430)" stopOpacity="0.9" />
          <stop offset="40%" stopColor="var(--saffron, #ff6b1a)" stopOpacity="0.5" />
          <stop offset="100%" stopColor="var(--saffron, #ff6b1a)" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="peacockGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--peacock-emerald, #0f8b5c)" />
          <stop offset="60%" stopColor="var(--mor-pankh, #3a2c8c)" />
          <stop offset="100%" stopColor="var(--mor-pankh-deep, #251a5e)" />
        </radialGradient>
      </defs>

      {/* SUN — rising behind the scene */}
      <motion.g
        variants={sunVariants}
        initial={animated ? "hidden" : false}
        animate={animated ? "visible" : undefined}
        style={{ transformOrigin: "600px 360px" }}
      >
        <circle cx={600} cy={360} r={240} fill="url(#sunGrad)" />
        <circle cx={600} cy={360} r={140} fill="var(--yashoda-gold, #f4c430)" opacity="0.18" />
      </motion.g>

      {/* GROUND BAND with dust puffs */}
      <motion.g
        initial={animated ? { opacity: 0 } : false}
        animate={animated ? { opacity: 0.6 } : undefined}
        transition={{ duration: 1.0, delay: 0.3, ease }}
      >
        <rect x="0" y="478" width="1200" height="1.5" fill="currentColor" opacity="0.28" />
        {[
          [80, 490, 14],
          [200, 494, 9],
          [320, 488, 16],
          [440, 494, 8],
          [560, 490, 12],
          [690, 494, 9],
          [820, 488, 14],
          [950, 492, 10],
          [1080, 490, 12],
        ].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="currentColor" opacity="0.07" />
        ))}
      </motion.g>

      {/* HORSES — two galloping, parallaxed for depth */}
      <Horse x={140} y={328} scale={1.0} index={0} animated={animated} />
      <Horse x={70} y={306} scale={1.0} index={1} animated={animated} />

      {/* REINS — sweeping arc from horses' heads to Krishna's hands */}
      <motion.path
        d="M 200 360 C 340 320, 460 320, 560 360"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.78"
        variants={reinsVariants}
        initial={animated ? "hidden" : false}
        animate={animated ? "visible" : undefined}
      />
      <motion.path
        d="M 190 374 C 340 336, 460 336, 552 374"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
        variants={reinsVariants}
        initial={animated ? "hidden" : false}
        animate={animated ? "visible" : undefined}
      />

      {/* CHARIOT BODY */}
      <motion.g
        variants={chariotVariants}
        initial={animated ? "hidden" : false}
        animate={animated ? "visible" : undefined}
      >
        {/* Yoke connecting to horses */}
        <path
          d="M 260 360 L 540 374 L 540 384 L 260 370 Z"
          fill="currentColor"
          opacity="0.9"
        />

        {/* Decorative front upsweep (Krishna's side) */}
        <path
          d="M 540 374
             C 552 322, 580 308, 604 332
             L 604 374 Z"
          fill="currentColor"
        />

        {/* Main platform */}
        <path
          d="M 540 374
             L 820 374
             L 836 412
             L 836 462
             L 524 462
             L 524 412 Z"
          fill="currentColor"
        />

        {/* Decorative back upsweep (Arjuna's side) */}
        <path
          d="M 820 374
             C 836 348, 854 342, 860 362
             L 836 412 Z"
          fill="currentColor"
        />

        {/* Rail bars */}
        {[610, 658, 706, 754, 800].map((cx, i) => (
          <rect
            key={i}
            x={cx}
            y={340 - (i % 2) * 6}
            width={4}
            height={34 + (i % 2) * 6}
            fill="currentColor"
          />
        ))}

        {/* Decorative band */}
        <rect x={524} y={418} width={312} height={3} fill="var(--yashoda-gold, #f4c430)" opacity="0.6" />
        <rect x={524} y={444} width={312} height={2} fill="var(--yashoda-gold, #f4c430)" opacity="0.35" />
      </motion.g>

      {/* KRISHNA — the Saarthi, at front of chariot */}
      <motion.g
        variants={figureVariants}
        custom={1.5}
        initial={animated ? "hidden" : false}
        animate={animated ? "visible" : undefined}
      >
        {/* Peacock-feather halo (multiple feathers radiating from crown) */}
        <motion.g variants={haloVariants} initial="hidden" animate="visible">
          {/* Left feather */}
          <path
            d="M 572 196
               C 542 174, 532 144, 540 116
               C 548 130, 560 156, 572 174
               Z"
            fill="url(#peacockGrad)"
          />
          {/* Center feather */}
          <path
            d="M 572 196
               C 564 158, 570 124, 580 100
               C 584 122, 580 158, 580 178
               Z"
            fill="url(#peacockGrad)"
          />
          {/* Right feather */}
          <path
            d="M 572 196
               C 602 174, 612 144, 604 116
               C 596 130, 584 156, 572 174
               Z"
            fill="url(#peacockGrad)"
          />
          {/* Feather "eyes" - the iconic peacock spots */}
          <circle cx={548} cy={134} r={6} fill="var(--yashoda-gold, #f4c430)" />
          <circle cx={548} cy={134} r={2.5} fill="var(--mor-pankh-deep, #251a5e)" />
          <circle cx={580} cy={120} r={7} fill="var(--yashoda-gold, #f4c430)" />
          <circle cx={580} cy={120} r={3} fill="var(--mor-pankh-deep, #251a5e)" />
          <circle cx={598} cy={134} r={6} fill="var(--yashoda-gold, #f4c430)" />
          <circle cx={598} cy={134} r={2.5} fill="var(--mor-pankh-deep, #251a5e)" />
        </motion.g>

        {/* Crown band */}
        <rect x={552} y={196} width={42} height={8} fill="var(--yashoda-gold, #f4c430)" rx={1} />

        {/* Head */}
        <circle cx={573} cy={222} r={24} fill="currentColor" />

        {/* Body / dhoti */}
        <path
          d="M 555 246
             L 591 246
             L 604 374
             L 542 374
             Z"
          fill="currentColor"
        />

        {/* Sash diagonal */}
        <path
          d="M 552 256
             L 596 296
             L 600 286
             L 558 248 Z"
          fill="var(--yashoda-gold, #f4c430)"
          opacity="0.65"
        />

        {/* Forward arm holding reins */}
        <path
          d="M 552 278
             L 540 300
             L 526 314
             L 530 320
             L 548 312
             L 564 290
             Z"
          fill="currentColor"
        />

        {/* Back arm */}
        <path
          d="M 594 280
             L 604 300
             L 614 308
             L 618 304
             L 610 290
             L 600 280
             Z"
          fill="currentColor"
        />
      </motion.g>

      {/* ARJUNA — behind Krishna, bow drawn skyward */}
      <motion.g
        variants={figureVariants}
        custom={1.9}
        initial={animated ? "hidden" : false}
        animate={animated ? "visible" : undefined}
      >
        {/* Bow — large vertical arc */}
        <path
          d="M 656 78
             C 624 168, 624 336, 656 430"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        {/* Bow tip decorations */}
        <circle cx={656} cy={78} r={5} fill="currentColor" />
        <circle cx={656} cy={430} r={5} fill="currentColor" />

        {/* Bowstring — taut, pulled back to Arjuna's hand */}
        <path
          d="M 656 78
             L 758 254
             L 656 430"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          opacity="0.9"
          strokeLinecap="round"
        />

        {/* Arrow shaft pointing skyward */}
        <line
          x1="704"
          y1="254"
          x2="704"
          y2="36"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Arrowhead */}
        <path d="M 704 24 L 696 50 L 712 50 Z" fill="currentColor" />

        {/* Arrow fletching */}
        <path d="M 704 252 L 698 264 L 704 258 L 710 264 Z" fill="currentColor" />

        {/* Gold glint on arrowtip */}
        <motion.circle
          cx={704}
          cy={24}
          r={7}
          fill="var(--yashoda-gold, #f4c430)"
          variants={arrowGlintVariants}
          initial="hidden"
          animate="visible"
        />

        {/* Helmet/crown — distinctive crenellated edge */}
        <path
          d="M 690 188
             L 740 188
             L 736 174
             L 728 180
             L 722 170
             L 714 180
             L 706 170
             L 698 180
             Z"
          fill="currentColor"
        />
        {/* Crown band */}
        <rect x={688} y={188} width={54} height={6} fill="var(--yashoda-gold, #f4c430)" opacity="0.85" rx={1} />

        {/* Head */}
        <circle cx={714} cy={216} r={24} fill="currentColor" />

        {/* Body */}
        <path
          d="M 696 240
             L 732 240
             L 744 374
             L 686 374
             Z"
          fill="currentColor"
        />

        {/* Sash */}
        <path
          d="M 694 252
             L 740 296
             L 738 286
             L 698 244 Z"
          fill="var(--yashoda-gold, #f4c430)"
          opacity="0.6"
        />

        {/* Forward arm holding bow center */}
        <path
          d="M 690 278
             L 672 286
             L 660 300
             L 664 306
             L 678 296
             L 696 286
             Z"
          fill="currentColor"
        />

        {/* Back arm — drawing the bow string */}
        <path
          d="M 736 274
             L 752 270
             L 766 268
             L 768 274
             L 754 280
             L 740 282
             Z"
          fill="currentColor"
        />
      </motion.g>

      {/* WHEEL — large, detailed, foreground */}
      <motion.g
        initial={animated ? { rotate: -240, opacity: 0 } : false}
        animate={animated ? { rotate: 0, opacity: 1 } : undefined}
        transition={{ duration: 1.2, ease, delay: 1.3 }}
        style={{ transformOrigin: "640px 480px", transformBox: "fill-box" }}
      >
        {/* Outer rim */}
        <circle cx={640} cy={480} r={66} fill="none" stroke="currentColor" strokeWidth="7" />
        {/* Inner rim for depth */}
        <circle cx={640} cy={480} r={54} fill="none" stroke="currentColor" strokeWidth="2" opacity="0.65" />
        {/* Hub */}
        <circle cx={640} cy={480} r={14} fill="currentColor" />
        <circle cx={640} cy={480} r={6} fill="var(--bg-base, #1a1825)" />
        <circle cx={640} cy={480} r={2.5} fill="currentColor" />
        {/* Spokes — 8 of them */}
        {Array.from({ length: 8 }).map((_, i) => {
          const angle = (Math.PI * 2 * i) / 8;
          const x1 = 640 + Math.cos(angle) * 16;
          const y1 = 480 + Math.sin(angle) * 16;
          const x2 = 640 + Math.cos(angle) * 62;
          const y2 = 480 + Math.sin(angle) * 62;
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          );
        })}
      </motion.g>

      {/* Far-side wheel (partial, behind chariot) */}
      <motion.g
        initial={animated ? { opacity: 0 } : false}
        animate={animated ? { opacity: 0.38 } : undefined}
        transition={{ duration: 0.8, delay: 1.5 }}
      >
        <circle cx={768} cy={480} r={56} fill="none" stroke="currentColor" strokeWidth="5" />
        <circle cx={768} cy={480} r={9} fill="currentColor" />
        {Array.from({ length: 6 }).map((_, i) => {
          const angle = (Math.PI * 2 * i) / 6;
          const x1 = 768 + Math.cos(angle) * 10;
          const y1 = 480 + Math.sin(angle) * 10;
          const x2 = 768 + Math.cos(angle) * 52;
          const y2 = 480 + Math.sin(angle) * 52;
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          );
        })}
      </motion.g>
    </svg>
  );
}

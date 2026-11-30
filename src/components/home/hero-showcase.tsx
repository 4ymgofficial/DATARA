'use client';

import Image from 'next/image';
import { motion, useReducedMotion } from 'motion/react';

export function HeroShowcase() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="relative flex w-full items-center justify-center py-2 sm:py-4 select-none">
      {/* Subtle atmospheric electric-blue glow behind the floating illustration */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-48 sm:h-64 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(40,123,255,0.22)_0%,rgba(23,47,98,0.08)_48%,transparent_75%)] blur-2xl dark:bg-[radial-gradient(ellipse_at_center,rgba(40,123,255,0.34)_0%,rgba(23,47,98,0.16)_50%,transparent_75%)]"
      />

      {/* Lightweight GPU-composited signal rings (hidden under prefers-reduced-motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
      >
        <span className="animate-datara-signal h-44 w-44 sm:h-64 sm:w-64 rounded-full border border-[#287BFF]/25 dark:border-[#60A5FA]/25" />
      </div>

      {/* Frameless transparent 16:6 PNG hero illustration */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[720px]"
      >
        <div className={shouldReduceMotion ? '' : 'animate-datara-float'}>
          <Image
            src="/images/datara-hero.png"
            alt="DATARA unified digital wallet, mobile data signal, utility payments, and connectivity ecosystem"
            width={1920}
            height={720}
            priority
            referrerPolicy="no-referrer"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 55vw, 700px"
            className="h-auto w-full object-contain drop-shadow-[0_18px_36px_rgba(16,29,58,0.18)] dark:drop-shadow-[0_20px_42px_rgba(0,0,0,0.55)]"
          />
        </div>
      </motion.div>
    </div>
  );
}

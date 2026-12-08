import React from 'react';
import { motion } from 'motion/react';

export function FoodBridgeMark({
  className = 'w-8 h-8',
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <div
      className={`rounded-xl flex items-center justify-center shrink-0 ${
        inverted
          ? 'bg-[#D9B66F] text-[#123D32] shadow-xs'
          : 'bg-[#123D32] text-[#D9B66F] border border-[#D9B66F]/30 shadow-xs'
      } ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[62%] h-[62%]"
        aria-hidden="true"
      >
        <path
          d="M3.5 17.5C6.2 12.2 9.4 9.5 12 9.5C14.6 9.5 17.8 12.2 20.5 17.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M12 4C9.2 4 7.2 6 7.2 8.6C9.9 8.6 12 6.7 12 4Z"
          fill="currentColor"
        />
        <path
          d="M12 4C14.8 4 16.8 6 16.8 8.6C14.1 8.6 12 6.7 12 4Z"
          fill="currentColor"
          fillOpacity="0.65"
        />
        <circle cx="12" cy="15.8" r="1.7" fill="currentColor" />
      </svg>
    </div>
  );
}

export function NexoOrbLogo({
  size = 'md',
  active = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}) {
  const dims =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none ${dims}`}
      aria-hidden="true"
    >
      {/* Ambient orbital halo */}
      <motion.div
        className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#16866A]/45 via-[#D9B66F]/30 to-[#22B896]/40 blur-[4px]"
        animate={{
          scale: active ? [1, 1.18, 1] : [1, 1.07, 1],
          opacity: active ? [0.7, 1, 0.7] : [0.45, 0.7, 0.45],
        }}
        transition={{
          duration: active ? 1.2 : 3.2,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />

      {/* Rotating outer orbital ring */}
      <motion.svg
        viewBox="0 0 40 40"
        className="w-full h-full relative z-10"
        animate={{ rotate: 360 }}
        transition={{
          duration: active ? 2.4 : 9,
          repeat: Infinity,
          ease: 'linear',
        }}
      >
        <defs>
          <linearGradient id="nexoRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D9B66F" />
            <stop offset="55%" stopColor="#16866A" />
            <stop offset="100%" stopColor="#22B896" />
          </linearGradient>
        </defs>
        <circle
          cx="20"
          cy="20"
          r="17"
          fill="#0B261F"
          stroke="url(#nexoRingGrad)"
          strokeWidth="2"
          strokeDasharray="24 8 10 8"
        />
        <circle cx="20" cy="3" r="2.2" fill="#D9B66F" />
        <circle cx="35" cy="27" r="1.6" fill="#22B896" />
      </motion.svg>

      {/* Counter-rotating inner core */}
      <motion.svg
        viewBox="0 0 24 24"
        className="absolute inset-0 w-full h-full p-[24%] z-20"
        animate={{ rotate: -360 }}
        transition={{
          duration: active ? 1.8 : 7,
          repeat: Infinity,
          ease: 'linear',
        }}
      >
        <circle
          cx="12"
          cy="12"
          r="8.5"
          fill="none"
          stroke="#D9B66F"
          strokeOpacity="0.6"
          strokeWidth="1.2"
          strokeDasharray="10 6"
        />
      </motion.svg>

      {/* Center crisp NEXO spark */}
      <motion.div
        className="absolute z-30 w-[34%] h-[34%] rounded-full bg-gradient-to-br from-[#D9B66F] via-[#22B896] to-[#16866A] shadow-[0_0_10px_rgba(217,182,111,0.7)]"
        animate={{ scale: active ? [0.9, 1.18, 0.9] : [0.95, 1.06, 0.95] }}
        transition={{
          duration: active ? 0.9 : 2.6,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />
    </div>
  );
}

export function NexoActivityWave({ label = 'NEXO is analyzing...' }: { label?: string }) {
  return (
    <div className="inline-flex items-center gap-3">
      <div className="flex items-end gap-1 h-4">
        {[0, 1, 2, 3].map((bar) => (
          <motion.span
            key={bar}
            className="w-1 rounded-full bg-gradient-to-t from-[#123D32] via-[#16866A] to-[#D9B66F]"
            animate={{ height: ['4px', '15px', '6px', '12px', '4px'] }}
            transition={{
              duration: 1.05,
              repeat: Infinity,
              delay: bar * 0.14,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>
      <span className="text-xs font-medium text-[#123D32]">{label}</span>
    </div>
  );
}

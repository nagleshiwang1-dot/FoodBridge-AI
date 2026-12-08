import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';

/* -------------------------------------------------------------------------- */
/* 1. Interactive 3D Perspective Stage (Compositor-Only MotionValues)         */
/* -------------------------------------------------------------------------- */
interface Tilt3DStageProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glareOpacity?: number;
  disabled?: boolean;
}

export function Tilt3DStage({
  children,
  className = '',
  maxTilt = 6,
  glareOpacity = 0.14,
  disabled = false,
}: Tilt3DStageProps) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const springConfig = { stiffness: 220, damping: 24, mass: 0.6 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  const rotateY = useTransform(smoothX, [0, 1], [-maxTilt, maxTilt]);
  const rotateX = useTransform(smoothY, [0, 1], [maxTilt, -maxTilt]);
  const glareX = useTransform(smoothX, [0, 1], ['15%', '85%']);
  const glareY = useTransform(smoothY, [0, 1], ['15%', '85%']);

  const glareBg = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgba(255,255,255,${glareOpacity}), transparent 55%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || prefersReduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    mouseX.set(x);
    mouseY.set(y);
  };

  const handlePointerLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  if (prefersReduced || disabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div style={{ perspective: 1300 }} className="w-full">
      <motion.div
        ref={ref}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative will-change-transform ${className}`}
      >
        {children}
        {glareOpacity > 0 && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg }}
            className="pointer-events-none absolute inset-0 rounded-[inherit] z-20 transition-opacity duration-300"
          />
        )}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Interactive 3D Orthographic Eco-Network Globe (High-DPI Canvas)         */
/* -------------------------------------------------------------------------- */
export interface GlobeNodePoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
  kind?: 'verified' | 'demo' | 'donor' | 'partner';
}

interface EcoGlobe3DCanvasProps {
  nodes?: GlobeNodePoint[];
  selectedId?: string | null;
  className?: string;
  height?: number | string;
  theme?: 'dark' | 'forest';
  interactive?: boolean;
}

const DEFAULT_GLOBAL_NODES: GlobeNodePoint[] = [
  { id: 'sf', label: 'San Francisco Hub', lat: 37.77, lng: -122.42, kind: 'donor' },
  { id: 'ny', label: 'New York Rescue', lat: 40.71, lng: -74.0, kind: 'verified' },
  { id: 'ldn', label: 'London Pantry', lat: 51.5, lng: -0.12, kind: 'verified' },
  { id: 'del', label: 'New Delhi Network', lat: 28.61, lng: 77.2, kind: 'verified' },
  { id: 'sgp', label: 'Singapore Kitchen', lat: 1.35, lng: 103.82, kind: 'partner' },
  { id: 'sao', label: 'Sao Paulo Collective', lat: -23.55, lng: -46.63, kind: 'verified' },
  { id: 'nbo', label: 'Nairobi Harvest', lat: -1.29, lng: 36.82, kind: 'verified' },
  { id: 'tok', label: 'Tokyo Circular', lat: 35.68, lng: 139.76, kind: 'partner' },
];

export function EcoGlobe3DCanvas({
  nodes,
  selectedId,
  className = '',
  height = 300,
  theme = 'dark',
  interactive = true,
}: EcoGlobe3DCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const [dragging, setDragging] = useState(false);

  const rotRef = useRef({ lon: -0.45, lat: 0.34, velLon: 0.0028 });
  const dragStartRef = useRef<{ x: number; y: number; lon: number; lat: number } | null>(null);
  const visibleRef = useRef(true);

  const activeNodes = nodes && nodes.length > 0 ? nodes : DEFAULT_GLOBAL_NODES;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Smoothly focus rotation toward selected node if it has real geo coordinates
  useEffect(() => {
    if (!selectedId) return;
    const found = activeNodes.find((n) => n.id === selectedId);
    if (!found) return;
    rotRef.current.lon = -(found.lng * Math.PI) / 180;
    rotRef.current.lat = Math.max(-0.65, Math.min(0.65, (found.lat * Math.PI) / 180));
  }, [selectedId, activeNodes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let time = 0;

    const project = (latDeg: number, lngDeg: number, lonOff: number, latOff: number, r: number, cx: number, cy: number) => {
      const phi = (latDeg * Math.PI) / 180;
      const lambda = (lngDeg * Math.PI) / 180 + lonOff;

      const x0 = Math.cos(phi) * Math.sin(lambda);
      const y0 = Math.sin(phi);
      const z0 = Math.cos(phi) * Math.cos(lambda);

      // Tilt latitude axis
      const cosT = Math.cos(latOff);
      const sinT = Math.sin(latOff);
      const y1 = y0 * cosT - z0 * sinT;
      const z1 = y0 * sinT + z0 * cosT;

      return {
        x: cx + x0 * r,
        y: cy - y1 * r,
        z: z1,
        visible: z1 > -0.1,
      };
    };

    const drawFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      if (visibleRef.current) {
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width;
        const h = rect.height;
        const cx = w / 2;
        const cy = h / 2;
        const radius = Math.min(w, h) * 0.39;

        ctx.clearRect(0, 0, w, h);

        if (!prefersReduced && !dragStartRef.current) {
          rotRef.current.lon += rotRef.current.velLon;
          time += 0.02;
        }

        const { lon, lat } = rotRef.current;

        // Ambient atmospheric outer halo
        const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius * 1.28);
        if (theme === 'forest') {
          haloGrad.addColorStop(0, 'rgba(217, 182, 111, 0.18)');
          haloGrad.addColorStop(0.65, 'rgba(22, 134, 106, 0.12)');
          haloGrad.addColorStop(1, 'rgba(18, 61, 50, 0)');
        } else {
          haloGrad.addColorStop(0, 'rgba(22, 134, 106, 0.20)');
          haloGrad.addColorStop(0.65, 'rgba(217, 182, 111, 0.10)');
          haloGrad.addColorStop(1, 'rgba(11, 38, 31, 0)');
        }
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.28, 0, Math.PI * 2);
        ctx.fill();

        // Globe sphere body
        const sphereGrad = ctx.createRadialGradient(
          cx - radius * 0.32,
          cy - radius * 0.32,
          radius * 0.12,
          cx,
          cy,
          radius
        );
        if (theme === 'forest') {
          sphereGrad.addColorStop(0, '#1B5A49');
          sphereGrad.addColorStop(0.6, '#123D32');
          sphereGrad.addColorStop(1, '#0B261F');
        } else {
          sphereGrad.addColorStop(0, '#164B3D');
          sphereGrad.addColorStop(0.6, '#0F332A');
          sphereGrad.addColorStop(1, '#081D18');
        }

        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(217, 182, 111, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Latitude & longitude graticules clipped inside sphere
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2);
        ctx.clip();

        ctx.strokeStyle = 'rgba(217, 182, 111, 0.14)';
        ctx.lineWidth = 0.8;

        for (let latLine = -60; latLine <= 60; latLine += 30) {
          ctx.beginPath();
          let started = false;
          for (let lngDeg = -180; lngDeg <= 180; lngDeg += 8) {
            const p = project(latLine, lngDeg, lon, lat, radius, cx, cy);
            if (p.z > 0) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }

        for (let lngLine = -180; lngLine < 180; lngLine += 30) {
          ctx.beginPath();
          let started = false;
          for (let latDeg = -90; latDeg <= 90; latDeg += 8) {
            const p = project(latDeg, lngLine, lon, lat, radius, cx, cy);
            if (p.z > 0) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }

        // Subtle animated orbital ring
        ctx.strokeStyle = 'rgba(217, 182, 111, 0.25)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.ellipse(cx, cy, radius * 1.16, radius * 0.34, -0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Project active nodes
        const projected = activeNodes.map((node) => ({
          node,
          pos: project(node.lat, node.lng, lon, lat, radius, cx, cy),
        }));

        // Glowing connection arcs between consecutive / hub nodes
        if (projected.length > 1) {
          const anchor = projected[0];
          for (let i = 1; i < projected.length; i++) {
            const target = projected[i];
            if (!anchor.pos.visible && !target.pos.visible) continue;
            const midX = (anchor.pos.x + target.pos.x) / 2;
            const midY = (anchor.pos.y + target.pos.y) / 2 - radius * 0.28;

            const grad = ctx.createLinearGradient(
              anchor.pos.x,
              anchor.pos.y,
              target.pos.x,
              target.pos.y
            );
            grad.addColorStop(0, 'rgba(217, 182, 111, 0.82)');
            grad.addColorStop(0.5, 'rgba(34, 184, 150, 0.90)');
            grad.addColorStop(1, 'rgba(217, 182, 111, 0.55)');

            ctx.strokeStyle = grad;
            ctx.lineWidth = target.node.id === selectedId ? 2 : 1.15;
            ctx.beginPath();
            ctx.moveTo(anchor.pos.x, anchor.pos.y);
            ctx.quadraticCurveTo(midX, midY, target.pos.x, target.pos.y);
            ctx.stroke();

            // Traveling energy pulse along arc
            if (!prefersReduced) {
              const t = (time * 0.45 + i * 0.23) % 1;
              const inv = 1 - t;
              const px = inv * inv * anchor.pos.x + 2 * inv * t * midX + t * t * target.pos.x;
              const py = inv * inv * anchor.pos.y + 2 * inv * t * midY + t * t * target.pos.y;
              ctx.fillStyle = '#D9B66F';
              ctx.beginPath();
              ctx.arc(px, py, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Draw location markers & pulses
        projected.forEach(({ node, pos }, idx) => {
          if (pos.z < -0.05) return;
          const isSel = node.id === selectedId;
          const color =
            node.kind === 'demo'
              ? '#D9B66F'
              : node.kind === 'donor'
              ? '#F7F8F3'
              : '#22B896';

          const pulseScale = prefersReduced ? 1 : 1 + 0.55 * Math.sin(time * 2.2 + idx);

          // Outer glow ring
          ctx.strokeStyle = color;
          ctx.globalAlpha = isSel ? 0.85 : 0.42;
          ctx.lineWidth = isSel ? 1.8 : 1;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, (isSel ? 9 : 6) * pulseScale, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = 1;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, isSel ? 4.4 : 3.1, 0, Math.PI * 2);
          ctx.fill();

          if (isSel || pos.z > 0.55) {
            ctx.font = '600 10px "DM Sans", sans-serif';
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.fillText(node.label.slice(0, 20), pos.x + 8, pos.y + 3);
          }
        });

        ctx.restore();
        ctx.restore();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [activeNodes, selectedId, theme, prefersReduced]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      lon: rotRef.current.lon,
      lat: rotRef.current.lat,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    rotRef.current.lon = dragStartRef.current.lon + dx * 0.008;
    rotRef.current.lat = Math.max(-0.85, Math.min(0.85, dragStartRef.current.lat + dy * 0.006));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  return (
    <div ref={containerRef} className={`relative select-none ${className}`} style={{ height }}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`w-full h-full block ${
          interactive ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        aria-label="Interactive 3D food rescue connection globe"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Lightweight GPU Particle Success Burst (<= 18 particles)                */
/* -------------------------------------------------------------------------- */
const PARTICLE_VECTORS = Array.from({ length: 18 }).map((_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.08);
  const dist = 56 + (i % 3) * 28;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist - 14,
    rotate: (i % 2 === 0 ? 1 : -1) * (90 + i * 18),
    color: i % 3 === 0 ? '#16866A' : i % 3 === 1 ? '#D9B66F' : '#123D32',
    size: i % 2 === 0 ? 8 : 6,
    delay: (i % 4) * 0.035,
  };
});

export function ParticleSuccessBurst({ triggerKey }: { triggerKey: string | number }) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-30"
    >
      {PARTICLE_VECTORS.map((p, idx) => (
        <motion.span
          key={idx}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.x,
            y: p.y,
            scale: [0, 1.15, 0.65],
            opacity: [1, 1, 0],
            rotate: p.rotate,
          }}
          transition={{
            duration: 1.05,
            delay: p.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            borderRadius: idx % 2 === 0 ? '9999px' : '2px',
          }}
          className="absolute shadow-xs"
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Golden Light Sweep Overlay for Certificates                             */
/* -------------------------------------------------------------------------- */
export function GoldenLightSweep({ sweepKey }: { sweepKey: string }) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  return (
    <motion.div
      key={sweepKey}
      aria-hidden="true"
      initial={{ x: '-130%', opacity: 0.9 }}
      animate={{ x: '220%', opacity: [0.2, 0.95, 0.2] }}
      transition={{ duration: 1.55, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none absolute inset-y-0 w-1/2 z-20 skew-x-[-22deg]"
      style={{
        background:
          'linear-gradient(90deg, transparent 0%, rgba(217, 182, 111, 0.30) 45%, rgba(255, 250, 224, 0.55) 50%, rgba(217, 182, 111, 0.30) 55%, transparent 100%)',
      }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Smooth Animated Counter (Tabular Numerals + Reduced-Motion Safe)        */
/* -------------------------------------------------------------------------- */
export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 0.9,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(0);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (prefersReduced) {
      setDisplay(target);
      prevRef.current = target;
      return;
    }

    const startVal = prevRef.current;
    const startTime = performance.now();
    const totalMs = Math.max(250, duration * 1000);
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / totalMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (target - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
        setDisplay(target);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, prefersReduced]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString();

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}


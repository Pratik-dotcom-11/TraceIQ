"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type HTMLMotionProps,
  type Transition,
} from "framer-motion";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Shared TraceIQ Motion Tokens                                                */
/* -------------------------------------------------------------------------- */
export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EASE_IN_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const SPRING_GENTLE: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 26,
  mass: 0.9,
};

export const DURATION = {
  instant: 0.12,
  fast: 0.18,
  base: 0.28,
  slow: 0.42,
} as const;

function useCanPointerHover(): boolean {
  const prefersReduced = useReducedMotion();
  const [finePointer, setFinePointer] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    setFinePointer(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setFinePointer(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return Boolean(finePointer && !prefersReduced);
}

/* -------------------------------------------------------------------------- */
/* FadeIn — Crisp opacity entrance                                             */
/* -------------------------------------------------------------------------- */
export interface FadeInProps extends HTMLMotionProps<"div"> {
  delay?: number;
  duration?: number;
  y?: number;
}

export function FadeIn({
  children,
  delay = 0,
  duration = DURATION.base,
  y = 0,
  className,
  ...props
}: FadeInProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? undefined : { opacity: 0, y: y ? -4 : 0 }}
      transition={{ duration: prefersReduced ? 0 : duration, delay, ease: EASE_OUT_EXPO }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* ScrollReveal — Viewport-triggered compositor entrance                       */
/* -------------------------------------------------------------------------- */
export interface ScrollRevealProps extends HTMLMotionProps<"div"> {
  delay?: number;
  duration?: number;
  y?: number;
}

export function ScrollReveal({
  children,
  delay = 0,
  duration = DURATION.base,
  y = 14,
  className,
  ...props
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: prefersReduced ? 0 : duration, delay, ease: EASE_OUT_EXPO }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* SlideIn — Directional entrance transition                                   */
/* -------------------------------------------------------------------------- */
export type SlideDirection = "up" | "down" | "left" | "right";

export interface SlideInProps extends HTMLMotionProps<"div"> {
  direction?: SlideDirection;
  distance?: number;
  delay?: number;
  duration?: number;
}

export function SlideIn({
  children,
  direction = "up",
  distance = 14,
  delay = 0,
  duration = DURATION.base,
  className,
  ...props
}: SlideInProps) {
  const prefersReduced = useReducedMotion();
  const offset = {
    up: { x: 0, y: distance },
    down: { x: 0, y: -distance },
    left: { x: distance, y: 0 },
    right: { x: -distance, y: 0 },
  }[direction];

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, ...offset }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={prefersReduced ? undefined : { opacity: 0, ...offset }}
      transition={{ duration: prefersReduced ? 0 : duration, delay, ease: EASE_OUT_EXPO }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* ScaleIn — Focused pop/scale entrance for overlays, cards, and callouts      */
/* -------------------------------------------------------------------------- */
export interface ScaleInProps extends HTMLMotionProps<"div"> {
  delay?: number;
  initialScale?: number;
  duration?: number;
}

export function ScaleIn({
  children,
  delay = 0,
  initialScale = 0.96,
  duration = DURATION.fast,
  className,
  ...props
}: ScaleInProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, scale: initialScale }}
      animate={{ opacity: 1, scale: 1 }}
      exit={prefersReduced ? undefined : { opacity: 0, scale: initialScale }}
      transition={{ duration: prefersReduced ? 0 : duration, delay, ease: EASE_OUT_EXPO }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* StaggerGroup & StaggerItem — Orchestrated list/grid reveals                 */
/* -------------------------------------------------------------------------- */
export interface StaggerGroupProps extends HTMLMotionProps<"div"> {
  stagger?: number;
  delayChildren?: number;
  inView?: boolean;
}

export function StaggerGroup({
  children,
  stagger = 0.055,
  delayChildren = 0.03,
  inView = false,
  className,
  ...props
}: StaggerGroupProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : "hidden"}
      animate={prefersReduced ? undefined : inView ? undefined : "visible"}
      whileInView={prefersReduced ? undefined : inView ? "visible" : undefined}
      viewport={inView ? { once: true, amount: 0.1 } : undefined}
      variants={
        prefersReduced
          ? undefined
          : {
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: stagger,
                  delayChildren,
                },
              },
            }
      }
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
  ...props
}: HTMLMotionProps<"div">) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      variants={
        prefersReduced
          ? undefined
          : {
              hidden: { opacity: 0, y: 10 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: DURATION.base, ease: EASE_OUT_EXPO },
              },
            }
      }
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* HoverLift — Subtle tactile hover & tap feedback wrapper                     */
/* -------------------------------------------------------------------------- */
export function HoverLift({
  children,
  className,
  lift = -2,
  ...props
}: { children: ReactNode; lift?: number } & Omit<HTMLMotionProps<"div">, "children">) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      whileHover={prefersReduced ? undefined : { y: lift }}
      whileTap={prefersReduced ? undefined : { scale: 0.99 }}
      transition={SPRING_SNAPPY}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Magnetic — Subtle cursor-follow spring pull for hero/primary CTAs           */
/* -------------------------------------------------------------------------- */
export function Magnetic({
  children,
  className,
  strength = 0.24,
  maxOffset = 7,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
  maxOffset?: number;
}) {
  const canHover = useCanPointerHover();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 22, mass: 0.45 });
  const springY = useSpring(y, { stiffness: 320, damping: 22, mass: 0.45 });

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (!canHover) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const clampedX = Math.max(-maxOffset, Math.min(maxOffset, dx * strength));
    const clampedY = Math.max(-maxOffset, Math.min(maxOffset, dy * strength));
    x.set(clampedX);
    y.set(clampedY);
  }

  function handleMouseLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={canHover ? { x: springX, y: springY } : undefined}
      className={cn("inline-flex", className)}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* DepthSurface — Subtle 3D perspective & cursor sheen for featured visuals    */
/* -------------------------------------------------------------------------- */
export function DepthSurface({
  children,
  className,
  maxTilt = 2.5,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const canHover = useCanPointerHover();
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);

  const smoothRotateX = useSpring(rotateX, { stiffness: 220, damping: 24 });
  const smoothRotateY = useSpring(rotateY, { stiffness: 220, damping: 24 });
  const glareBackground = useMotionTemplate`radial-gradient(280px circle at ${glareX}% ${glareY}%, rgba(139, 92, 246, 0.12), rgba(6, 182, 212, 0.05) 45%, transparent 72%)`;

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (!canHover) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
    rotateY.set((px - 0.5) * maxTilt * 2);
    rotateX.set((0.5 - py) * maxTilt * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
  }

  function handleMouseLeave() {
    rotateX.set(0);
    rotateY.set(0);
    glareX.set(50);
    glareY.set(50);
  }

  if (!canHover) {
    return <div className={cn("relative", className)}>{children}</div>;
  }

  return (
    <div style={{ perspective: 1100 }} className={className}>
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: smoothRotateX,
          rotateY: smoothRotateY,
          transformStyle: "preserve-3d",
        }}
        className="group relative h-full w-full rounded-[inherit]"
      >
        <motion.div
          aria-hidden="true"
          style={{ background: glareBackground }}
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />
        {children}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AnimatedGradientBorder — GPU-composited orbiting violet/cyan border frame   */
/* -------------------------------------------------------------------------- */
export function AnimatedGradientBorder({
  children,
  className,
  innerClassName,
  active = true,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  active?: boolean;
}) {
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl p-px transition-shadow duration-300",
        active && "shadow-[0_0_28px_-12px_rgba(139,92,246,0.48)]",
        className,
      )}
    >
      {/* Rotating conic light ring (GPU transform-only, paused under prefers-reduced-motion) */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-1/2 top-1/2 h-[220%] w-[220%] rounded-full transition-opacity duration-300",
          active ? "opacity-75 group-hover:opacity-100" : "opacity-25 group-hover:opacity-75",
          "animate-gradient-orbit",
        )}
        style={{
          background:
            "conic-gradient(from 0deg, rgba(139,92,246,0.75) 0deg, rgba(6,182,212,0.7) 75deg, rgba(148,163,184,0.12) 150deg, rgba(139,92,246,0.12) 240deg, rgba(6,182,212,0.65) 310deg, rgba(139,92,246,0.75) 360deg)",
        }}
      />
      <div
        className={cn(
          "relative z-10 h-full w-full rounded-[15px] bg-[var(--bg-surface)]",
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* FloatingElement — Weightless ambient float for selected AI visual elements  */
/* -------------------------------------------------------------------------- */
export function FloatingElement({
  children,
  className,
  amplitude = 4,
  duration = 5.5,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  amplitude?: number;
  duration?: number;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      animate={{ y: [-amplitude, amplitude, -amplitude] }}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

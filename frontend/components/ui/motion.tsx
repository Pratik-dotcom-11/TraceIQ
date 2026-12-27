"use client";

import { motion, type HTMLMotionProps, type Transition } from "framer-motion";
import type { ReactNode } from "react";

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
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: y ? -4 : 0 }}
      transition={{ duration, delay, ease: EASE_OUT_EXPO }}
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
  const offset = {
    up: { x: 0, y: distance },
    down: { x: 0, y: -distance },
    left: { x: distance, y: 0 },
    right: { x: -distance, y: 0 },
  }[direction];

  return (
    <motion.div
      initial={{ opacity: 0, ...offset }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, ...offset }}
      transition={{ duration, delay, ease: EASE_OUT_EXPO }}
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
  return (
    <motion.div
      initial={{ opacity: 0, scale: initialScale }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: initialScale }}
      transition={{ duration, delay, ease: EASE_OUT_EXPO }}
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
}

export function StaggerGroup({
  children,
  stagger = 0.055,
  delayChildren = 0.04,
  className,
  ...props
}: StaggerGroupProps) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
            delayChildren,
          },
        },
      }}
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
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: DURATION.base, ease: EASE_OUT_EXPO },
        },
      }}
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
  return (
    <motion.div
      whileHover={{ y: lift }}
      whileTap={{ scale: 0.99 }}
      transition={SPRING_SNAPPY}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

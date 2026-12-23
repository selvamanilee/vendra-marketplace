"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
/** Everything animated with Motion follows the visitor's reduced-motion setting. */
export const MotionProvider = ({ children, nonce }: { children: ReactNode; nonce?: string }) => <MotionConfig reducedMotion="user" nonce={nonce}>{children}</MotionConfig>;

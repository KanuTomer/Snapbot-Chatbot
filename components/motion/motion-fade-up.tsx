"use client";

import React from "react";
import { motion } from "framer-motion";

interface MotionFadeUpProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

export function MotionFadeUp({ children, delay = 0, className = "" }: MotionFadeUpProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
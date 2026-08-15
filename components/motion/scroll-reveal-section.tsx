"use client";

import React from "react";
import { motion } from "framer-motion";

interface ScrollRevealSectionProps {
  children: React.ReactNode;
  delay?: number;
  speed?: number;
  className?: string;
}

export function ScrollRevealSection({ children, delay = 0, className = "" }: ScrollRevealSectionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.7, delay, ease: [0.215, 0.610, 0.355, 1.000] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
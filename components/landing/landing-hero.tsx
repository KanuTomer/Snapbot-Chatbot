"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, Bot } from "lucide-react";

import { MotionFadeUp } from "@/components/motion/motion-fade-up";
import { ScrollParallaxContainer } from "@/components/motion/scroll-parallax-container";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type LandingHeroProps = {
  isLoggedIn: boolean;
};

interface BotParticle {
  id: number;
  x: number;
  y: number;
  size: number;
  delay: number;
}

export function LandingHero({ isLoggedIn }: LandingHeroProps) {
  const [bots, setBots] = useState<BotParticle[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const botRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // खाली जगहों (Sides, Top & Bottom edges) में बोट्स सेट करना ताकि सेंटर का टेक्स्ट सुरक्षित रहे
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const zones = [
        // Left side empty spaces
        { minX: 3, maxX: 18, minY: 15, maxY: 85 },
        { minX: 5, maxX: 22, minY: 25, maxY: 70 },
        // Right side empty spaces
        { minX: 78, maxX: 95, minY: 15, maxY: 85 },
        { minX: 82, maxX: 97, minY: 25, maxY: 70 },
        // Top edges
        { minX: 20, maxX: 80, minY: 6, maxY: 15 },
        // Bottom corners
        { minX: 10, maxX: 30, minY: 80, maxY: 92 },
        { minX: 70, maxX: 90, minY: 80, maxY: 92 },
      ];

      const generatedBots = Array.from({ length: 10 }).map((_, i) => {
        // उपलब्ध ज़ोन्स में से रैंडमली डिस्ट्रीब्यूट करना
        const zone = zones[i % zones.length];
        const rx = Math.random() * (zone.maxX - zone.minX) + zone.minX;
        const ry = Math.random() * (zone.maxY - zone.minY) + zone.minY;

        return {
          id: i,
          x: rx,
          y: ry,
          size: Math.random() * 16 + 22, // 22px to 38px
          delay: Math.random() * 4,
        };
      });

      setBots(generatedBots);
    });

    return () => cancelAnimationFrame(frame);
  }, []);

  // कर्सर से दूर जाने (avoidance) की गणना
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || bots.length === 0) return;

    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    bots.forEach((bot) => {
      const el = botRefs.current.get(bot.id);
      if (!el) return;

      const botBaseX = (bot.x / 100) * rect.width;
      const botBaseY = (bot.y / 100) * rect.height;

      const dx = botBaseX - mouseX;
      const dy = botBaseY - mouseY;
      const distance = Math.hypot(dx, dy);
      const limit = 200; // प्रभाव क्षेत्र सीमा

      if (distance < limit) {
        const force = (limit - distance) / limit;
        const angle = Math.atan2(dy, dx);
        const pushDistance = force * 80; // और प्रभावी दूर धकेलना
        const forceX = Math.cos(angle) * pushDistance;
        const forceY = Math.sin(angle) * pushDistance;

        el.style.transform = `translate3d(${forceX}px, ${forceY}px, 0)`;
      } else {
        el.style.transform = `translate3d(0px, 0px, 0px)`;
      }
    });
  };

  const handleMouseLeave = () => {
    bots.forEach((bot) => {
      const el = botRefs.current.get(bot.id);
      if (el) {
        el.style.transform = `translate3d(0px, 0px, 0px)`;
      }
    });
  };

  return (
    <section
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative overflow-hidden"
    >
      {/* फ्लोटिंग एनीमेशन (हल्का फास्ट और अधिक विजिबल फ्लो के साथ) */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes bgFloat {
          0% { transform: translate(0px, 0px) rotate(0deg); }
          33% { transform: translate(12px, -18px) rotate(8deg); }
          66% { transform: translate(-10px, 12px) rotate(-6deg); }
          100% { transform: translate(0px, 0px) rotate(0deg); }
        }
        .animate-bg-float {
          animation: bgFloat var(--float-duration, 7s) ease-in-out infinite;
          animation-delay: var(--float-delay, 0s);
        }
      `}} />

      {/* इंटरएक्टिव बैकग्राउंड बोट आइकन्स */}
      {bots.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden" aria-hidden="true">
          {bots.map((bot) => (
            <div
              key={bot.id}
              className="animate-bg-float absolute"
              style={{
                left: `${bot.x}%`,
                top: `${bot.y}%`,
                "--float-duration": `${5 + (bot.id % 4) * 2}s`, // 5s से 11s (फास्ट फ्लो के लिए)
                "--float-delay": `${bot.delay}s`,
              } as React.CSSProperties}
            >
              <div
                ref={(el) => {
                  if (el) {
                    botRefs.current.set(bot.id, el);
                  } else {
                    botRefs.current.delete(bot.id);
                  }
                }}
                className="text-purple-500/15 dark:text-purple-400/15 transition-transform duration-500 ease-out"
                style={{
                  width: bot.size,
                  height: bot.size,
                }}
              >
                <Bot className="h-full w-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-primary/8 via-transparent to-transparent"
        aria-hidden
      />
      <ScrollParallaxContainer
        speed={-0.08}
        className="pointer-events-none absolute -left-32 top-10 hidden size-72 rounded-full bg-primary/15 blur-3xl sm:block"
      >
        <span className="sr-only">Decorative background</span>
      </ScrollParallaxContainer>
      <ScrollParallaxContainer
        speed={-0.12}
        className="pointer-events-none absolute -right-24 top-32 hidden size-96 rounded-full bg-purple-500/10 blur-3xl sm:block"
      >
        <span className="sr-only">Decorative background</span>
      </ScrollParallaxContainer>

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <MotionFadeUp className="mx-auto max-w-4xl text-center">
          <div className="mb-5 inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-center text-xs font-medium text-primary sm:text-sm">
            <Sparkles className="size-4 shrink-0" />
            <span className="text-balance">AI chatbot from your website in minutes</span>
          </div>

          <h1 className="text-3xl font-bold leading-tight tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Your website already has the answers.{" "}
            <span className="gradient-text">Turn them into a chatbot.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground text-balance sm:text-lg">
            SnapBot crawls your content, builds a knowledge base with RAG,
            generates FAQs, and deploys an embeddable widget — no coding
            required.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className={buttonVariants({
                  variant: "default",
                  size: "lg",
                  className: "h-12 px-6 text-base shadow-lg shadow-primary/20",
                })}
              >
                Open dashboard
                <ArrowRight className="ml-2 size-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className={buttonVariants({
                    variant: "default",
                    size: "lg",
                    className: "h-12 px-6 text-base shadow-lg shadow-primary/20",
                  })}
                >
                  Start free trial
                  <ArrowRight className="ml-2 size-4" />
                </Link>
                <Link
                  href="#demo"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "h-12 px-6 text-base",
                  })}
                >
                  See how it works
                </Link>
              </>
            )}
          </div>

          <div className="mt-12 grid grid-cols-2 gap-2 rounded-2xl border border-border/60 bg-card/50 p-3 backdrop-blur-sm sm:gap-4 sm:p-5 sm:grid-cols-4">
            {[
              "Free trial",
              "No API keys (Managed)",
              "Widget embed",
              "Citations included",
            ].map((item) => (
              <div
                key={item}
                className={cn(
                  "flex min-w-0 items-center justify-center break-words rounded-lg px-1.5 py-2 text-center text-[11px] font-medium leading-snug text-muted-foreground sm:px-2 sm:text-sm"
                )}
              >
                {item}
              </div>
            ))}
          </div>
        </MotionFadeUp>
      </div>
    </section>
  );
}

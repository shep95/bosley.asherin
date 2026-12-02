"use client";

import React, { memo, useState, useEffect } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useMotionValue, animate, motion } from "motion/react";
import useMeasure from "react-use-measure";

/*
 * LogoMarquee (from the shadcn/21st component), adapted for Bosley:
 *  - a logo can be an image (`src`) or a lockup (`icon` + `alt` as the name),
 *    because the site's csp allows images from itself only and these brands
 *    are drawn as gold type, not fetched from a cdn;
 *  - the edge fade uses tailwind 3's arbitrary-property syntax;
 *  - it pauses under prefers-reduced-motion.
 * Motion animates through the CSSOM (style.transform), which the csp's
 * style-src 'self' permits.
 */

export type Logo = {
  src?: string;
  alt: string;
  width?: number;
  height?: number;
  /** a mark drawn inline instead of an image */
  icon?: ReactNode;
  /** a short line under the name, shown on hover/focus */
  tagline?: string;
};

type InfiniteSliderProps = {
  children: React.ReactNode;
  gap?: number;
  duration?: number;
  durationOnHover?: number;
  direction?: "horizontal" | "vertical";
  reverse?: boolean;
  className?: string;
};

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const InfiniteSlider = memo(function InfiniteSlider({
  children,
  gap = 16,
  duration = 25,
  durationOnHover,
  direction = "horizontal",
  reverse = false,
  className,
}: InfiniteSliderProps) {
  const [currentDuration, setCurrentDuration] = useState(duration);
  const [ref, { width, height }] = useMeasure();
  const translation = useMotionValue(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [key, setKey] = useState(0);

  useEffect(() => {
    if (reducedMotion()) return;
    const size = direction === "horizontal" ? width : height;
    const contentSize = size + gap;
    const from = reverse ? -contentSize / 2 : 0;
    const to = reverse ? 0 : -contentSize / 2;

    let controls;

    if (isTransitioning) {
      controls = animate(translation, [translation.get(), to], {
        ease: "linear",
        duration: currentDuration * Math.abs((translation.get() - to) / contentSize),
        onComplete: () => {
          setIsTransitioning(false);
          setKey((prev) => prev + 1);
        },
      });
    } else {
      controls = animate(translation, [from, to], {
        ease: "linear",
        duration: currentDuration,
        repeat: Infinity,
        repeatType: "loop",
        repeatDelay: 0,
        onRepeat: () => translation.set(from),
      });
    }

    return controls?.stop;
  }, [key, translation, currentDuration, width, height, gap, isTransitioning, direction, reverse]);

  const hoverProps = durationOnHover
    ? {
        onHoverStart: () => {
          setIsTransitioning(true);
          setCurrentDuration(durationOnHover);
        },
        onHoverEnd: () => {
          setIsTransitioning(true);
          setCurrentDuration(duration);
        },
      }
    : {};

  return (
    <div className={cn("overflow-hidden", className)}>
      <motion.div
        ref={ref}
        className="flex w-max"
        style={{
          ...(direction === "horizontal" ? { x: translation } : { y: translation }),
          gap: `${gap}px`,
          flexDirection: direction === "horizontal" ? "row" : "column",
        }}
        {...hoverProps}
      >
        {children}
        {children}
      </motion.div>
    </div>
  );
});

const LogoImage = memo(function LogoImage({ logo }: { logo: Logo }) {
  if (!logo.src) {
    return (
      <span className="logo-lockup group" title={logo.tagline ? `${logo.alt} — ${logo.tagline}` : logo.alt}>
        {logo.icon && <span className="logo-mark" aria-hidden="true">{logo.icon}</span>}
        <span className="logo-name">{logo.alt}</span>
      </span>
    );
  }
  return (
    <img
      alt={logo.alt}
      src={logo.src}
      width={logo.width ?? "auto"}
      height={logo.height ?? "auto"}
      loading="lazy"
      className="pointer-events-none h-4 select-none md:h-5"
    />
  );
});

export const LogoMarquee = memo(function LogoMarquee({ logos, className }: { logos: Logo[]; className?: string }) {
  return (
    <div
      className={cn(
        "max-w-7xl mx-auto overflow-hidden py-4 [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)]",
        className,
      )}
    >
      <InfiniteSlider gap={56} reverse duration={60} durationOnHover={20}>
        {[...logos, ...logos].map((logo, i) => (
          <LogoImage key={`${logo.alt}-${i}`} logo={logo} />
        ))}
      </InfiniteSlider>
    </div>
  );
});

LogoMarquee.displayName = "LogoMarquee";
export default LogoMarquee;

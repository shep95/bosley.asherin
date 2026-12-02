/**
 * Tailwind is used only inside the Global Desk island (src/desk). Preflight is
 * off so it never resets the site's own styles; only the utility classes the
 * desk actually uses are generated.
 */
module.exports = {
  content: ["./src/desk/**/*.{ts,tsx}", "./src/components/ui/**/*.{ts,tsx}"],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        background: "hsl(var(--background) / <alpha-value>)",
      },
      transitionTimingFunction: { soft: "cubic-bezier(0.22, 1, 0.36, 1)" },
    },
  },
};

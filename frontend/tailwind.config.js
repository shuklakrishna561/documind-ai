/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        navy: {
          950: "#070b14",
          900: "#0b1020",
          800: "#101728",
          700: "#161f33",
        },
      },
      boxShadow: {
        glow: "0 24px 80px -28px rgba(139, 92, 246, 0.55)",
      },
    },
  },
  plugins: [],
};

import type { Config } from "tailwindcss";

const tailwindConfig: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "oliva-escuro": "#3B4018",
        "oliva-medio": "#575925",
        "musgo-suave": "#8C8846",
        "oliva-claro": "#BFBA6F",
        "lima-vibrante": "#D4D959",
        "fundo-app": "#F7F7F2",
        superficie: "#FFFFFF",
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 4px 16px rgba(59, 64, 24, 0.08)",
        modal: "0 12px 40px rgba(59, 64, 24, 0.16)",
      },
      borderRadius: {
        card: "1rem",
        modal: "1.25rem",
      },
    },
  },
  plugins: [],
};

export default tailwindConfig;
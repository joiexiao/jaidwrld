"use client";

import { useTheme } from "@/hooks/use-theme";
import { playSound } from "@/lib/sound";

type ThemeCtaProps = {
  className?: string;
};

export default function ThemeCta({ className = "" }: ThemeCtaProps) {
  const { theme, setTheme } = useTheme();

  const isDark = theme === "dark";

  const toggleTheme = () => {
    playSound("buttonclick");
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      onClick={toggleTheme}
      className={`relative inline-flex h-[clamp(29px,2.8vw,36px)] w-[clamp(52px,5vw,64px)] shrink-0 cursor-pointer overflow-hidden rounded-full border-0 p-0 transition-all duration-500 ease-in-out [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current motion-reduce:transition-none ${
        isDark
          ? "bg-gradient-to-b from-[#080b14] to-[#02040a] shadow-[inset_0_3px_8px_rgba(0,0,0,0.8),inset_0_-2px_4px_rgba(255,255,255,0.06)]"
          : "bg-gradient-to-b from-[#bddfff] to-[#dcedff] shadow-[inset_0_2px_5px_rgba(255,255,255,0.25),0_3px_10px_rgba(69,126,239,0.12)]"
      } ${className} `}
    >
      {/* Sun */}
      <span
        className={`absolute top-1/2 left-[12%] aspect-square h-[67%] -translate-y-1/2 rounded-full bg-yellow-300 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isDark
            ? "translate-x-[105%] scale-50 opacity-0"
            : "translate-x-0 scale-100 opacity-100"
        } `}
      />

      {/* Small sun dot */}
      <span
        className={`absolute top-[18%] right-[22%] aspect-square h-[11%] rounded-full bg-white transition-all duration-500 motion-reduce:transition-none ${
          isDark ? "scale-0 opacity-0" : "scale-100 opacity-100"
        } `}
      />

      {/* Night stars */}
      <span
        className={`absolute inset-0 transition-all duration-500 motion-reduce:transition-none ${
          isDark ? "scale-100 opacity-100" : "scale-50 opacity-0"
        } `}
      >
        <svg
          className="absolute top-[28%] left-[20%] h-auto w-[10%]"
          viewBox="0 0 24 24"
          fill="white"
        >
          <path d="M12 2.5L14.8 8.2L21 9.1L16.5 13.5L17.6 19.7L12 16.8L6.4 19.7L7.5 13.5L3 9.1L9.2 8.2L12 2.5Z" />
        </svg>

        <svg
          className="absolute top-[56%] left-[39%] h-auto w-[8%]"
          viewBox="0 0 24 24"
          fill="white"
        >
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>

        <span className="absolute top-[57%] left-[15%] aspect-square h-[5%] rounded-full bg-white" />

        <span className="absolute top-[24%] left-[52%] aspect-square h-[4%] rounded-full bg-white" />
      </span>

      {/* Moon */}
      <svg
        className={`absolute top-1/2 right-[10%] h-[75%] w-auto -translate-y-1/2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isDark
            ? "translate-x-0 scale-100 rotate-0 opacity-100"
            : "translate-x-[-100%] scale-50 rotate-[-45deg] opacity-0"
        } `}
        viewBox="0 0 64 64"
        fill="white"
        aria-hidden="true"
      >
        <path d="M49.5 48.2C45.2 53.3 38.8 56.5 31.7 56.5C18.7 56.5 8.2 46 8.2 33C8.2 20.8 17.5 10.7 29.4 9.6C22.9 16.3 22.5 27 28.8 34.1C35.2 41.3 46 42.7 53.1 37.4C53 41.3 51.7 45.1 49.5 48.2Z" />
      </svg>
    </button>
  );
}

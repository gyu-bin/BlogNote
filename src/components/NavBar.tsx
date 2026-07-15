"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";

const navItems = [
  { href: "/events", label: "행사 일정표" },
  { href: "/drafts", label: "초안 목록" },
  { href: "/publisher", label: "발행 스튜디오" },
];

export default function NavBar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-50 border-b border-stone-200/80 bg-white/90 backdrop-blur-md transition-shadow duration-300 hover:shadow-sm dark:border-stone-800 dark:bg-stone-950/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link
          href="/events"
          className="group/logo flex items-center gap-2 transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-sm font-bold text-white shadow-sm transition-all duration-200 group-hover/logo:shadow-md group-hover/logo:shadow-amber-500/20 dark:bg-amber-500 dark:text-stone-950 dark:group-hover/logo:shadow-amber-500/30">
            Q
          </span>
          <span className="text-lg font-bold tracking-tight text-stone-900 transition-colors duration-200 group-hover/logo:text-amber-800 dark:text-stone-100 dark:group-hover/logo:text-amber-400">
            큐나로그 AutoBlog
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <nav className="flex gap-1 rounded-xl bg-stone-100 p-1 dark:bg-stone-800">
            {navItems.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-all duration-200 ${
                    active
                      ? "bg-white text-stone-900 shadow-sm dark:bg-stone-700 dark:text-stone-100"
                      : "text-stone-600 hover:-translate-y-0.5 hover:bg-white/70 hover:text-stone-900 hover:shadow-sm active:translate-y-0 dark:text-stone-400 dark:hover:bg-stone-700/60 dark:hover:text-stone-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <button
            onClick={toggleTheme}
            aria-label="다크모드 전환"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-base transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50 hover:shadow-md active:scale-95 dark:border-stone-700 dark:bg-stone-800 dark:hover:border-amber-600/50 dark:hover:bg-stone-700"
          >
            {theme === "dark" ? "☀️" : "🌙"}
          </button>
        </div>
      </div>
    </header>
  );
}

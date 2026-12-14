"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { quizUrl } from "@/lib/quiz-url";

/**
 * Bottom-of-screen quiz button on phones. Appears once the reader has scrolled
 * past the intro, so it never covers the H1 or the first answer.
 */
export function StickyMobileCTA({
  locale,
  source,
  stateCode,
}: {
  locale: Locale;
  source?: string;
  stateCode?: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 500);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isEn = locale === "en";
  const href = quizUrl(locale, { source: source ? `${source}_sticky` : "sticky", state: stateCode });

  return (
    <div
      aria-hidden={!visible}
      className={`md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] transition-transform duration-200 ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
    >
      <Link
        href={href}
        tabIndex={visible ? 0 : -1}
        className="block w-full rounded-md bg-navy-900 py-3 text-center text-base font-semibold text-white hover:bg-navy-700"
      >
        {isEn ? "Free case evaluation (2 min)" : "Evaluación gratis de tu caso (2 min)"}
      </Link>
      <p className="mt-1 text-center text-[11px] text-gray-500">
        {isEn ? "No cost. No obligation. Not a law firm." : "Sin costo ni compromiso. No somos un bufete."}
      </p>
    </div>
  );
}

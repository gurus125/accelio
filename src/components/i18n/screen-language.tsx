"use client";

import * as React from "react";
import { translateLabel, withSecondLanguage, type ScreenLanguage } from "@/lib/i18n/ui-labels";

interface ScreenLanguageValue {
  language: ScreenLanguage;
  /** Hindi/Bengali first (big), English small under it. */
  localFirst: boolean;
}

const ScreenLanguageContext = React.createContext<ScreenLanguageValue>({ language: "en", localFirst: false });

/** Set once in the app layout from the salon's Settings -> Screen language. */
export function ScreenLanguageProvider({ language, localFirst = false, children }: { language: ScreenLanguage; localFirst?: boolean; children: React.ReactNode }) {
  const value = React.useMemo(() => ({ language, localFirst: localFirst && language !== "en" }), [language, localFirst]);
  return <ScreenLanguageContext.Provider value={value}>{children}</ScreenLanguageContext.Provider>;
}

export function useScreenLanguage(): ScreenLanguage {
  return React.useContext(ScreenLanguageContext).language;
}

export function useLocalFirst(): boolean {
  return React.useContext(ScreenLanguageContext).localFirst;
}

/** `const t = useT(); t("Phone or name")` -> "Phone or name / ফোন বা নাম" (or "ফোন বা নাম / Phone or name" when local-first). */
export function useT(): (en: string) => string {
  const { language, localFirst } = React.useContext(ScreenLanguageContext);
  return React.useCallback(
    (en: string) => {
      if (!localFirst) return withSecondLanguage(en, language);
      const local = translateLabel(en, language);
      return local ? `${local} / ${en}` : en;
    },
    [language, localFirst]
  );
}

/**
 * `<T>New bill</T>` shows "New bill", plus " / নতুন বিল" when the salon
 * chose a second screen language. With "local first" the Hindi/Bengali is
 * the main text and the English sits small underneath. Works inside server
 * components too.
 */
export function T({ children }: { children: string }) {
  const { language, localFirst } = React.useContext(ScreenLanguageContext);
  const second = translateLabel(children, language);
  if (second && localFirst) {
    return (
      <span className="inline-flex flex-col leading-tight">
        <span>{second}</span>
        <span className="text-[0.7em] font-normal opacity-70">{children}</span>
      </span>
    );
  }
  return (
    <>
      {children}
      {second && <span className="font-normal opacity-80"> / {second}</span>}
    </>
  );
}

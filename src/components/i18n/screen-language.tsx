"use client";

import * as React from "react";
import { translateLabel, withSecondLanguage, type ScreenLanguage } from "@/lib/i18n/ui-labels";

const ScreenLanguageContext = React.createContext<ScreenLanguage>("en");

/** Set once in the app layout from the salon's Settings -> Screen language. */
export function ScreenLanguageProvider({ language, children }: { language: ScreenLanguage; children: React.ReactNode }) {
  return <ScreenLanguageContext.Provider value={language}>{children}</ScreenLanguageContext.Provider>;
}

export function useScreenLanguage(): ScreenLanguage {
  return React.useContext(ScreenLanguageContext);
}

/** `const t = useT(); t("Phone or name")` -> "Phone or name / ফোন বা নাম" (for placeholders etc.). */
export function useT(): (en: string) => string {
  const language = useScreenLanguage();
  return React.useCallback((en: string) => withSecondLanguage(en, language), [language]);
}

/**
 * `<T>New bill</T>` shows "New bill", plus " / নতুন বিল" when the salon
 * chose a second screen language. Works inside server components too.
 */
export function T({ children }: { children: string }) {
  const language = useScreenLanguage();
  const second = translateLabel(children, language);
  return (
    <>
      {children}
      {second && <span className="font-normal opacity-80"> / {second}</span>}
    </>
  );
}

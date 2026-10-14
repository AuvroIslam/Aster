'use client';

import { useSyncExternalStore } from 'react';

/**
 * The language the learner speaks to Aster in — English or Bangla.
 *
 * Browser speech recognition listens for exactly one language per session, so
 * this has to be a choice rather than a guess. It lives outside React so every
 * microphone in the app (voice commands, spoken search, questions to the tutor)
 * hears the same language without the setting being threaded through props.
 */
export type VoiceLang = 'en' | 'bn';

const KEY = 'aster-voice-lang';
const listeners = new Set<() => void>();
let current: VoiceLang | null = null;

function read(): VoiceLang {
  if (current) return current;
  try {
    const stored = localStorage.getItem(KEY);
    current = stored === 'bn' ? 'bn' : 'en';
  } catch {
    current = 'en';
  }
  return current;
}

export function getVoiceLang(): VoiceLang {
  return typeof window === 'undefined' ? 'en' : read();
}

export function setVoiceLang(lang: VoiceLang) {
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* Private window: the choice still holds for this visit. */
  }
  document.documentElement.lang = lang;
  listeners.forEach((fn) => fn());
}

export function useVoiceLang(): VoiceLang {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getVoiceLang,
    () => 'en'
  );
}

/** The recognition locale for a language. Bangladesh, not India. */
export const recognitionLocale = (lang: VoiceLang) => (lang === 'bn' ? 'bn-BD' : 'en-US');

/** Picks the English or Bangla wording for something Aster says aloud. */
export const pick = (lang: VoiceLang, en: string, bn: string) => (lang === 'bn' ? bn : en);

/** True when the text is written in Bengali script. */
export const isBangla = (text: string) => /[ঀ-৿]/.test(text);

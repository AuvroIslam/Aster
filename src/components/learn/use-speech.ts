'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface SpeakResult {
  cancelled: boolean;
  error?: string;
}

export interface SpeechSettings {
  rate?: number;
  pitch?: number;
  volume?: number;
  voiceURI?: string;
  lang?: string;
}

/** Bare language subtag, so "bn-IN" and "bn-BD" both match a "bn" target. */
const baseLang = (code?: string) =>
  String(code ?? '')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];

/**
 * The language the text is actually written in, which beats the setting.
 *
 * A Bangla lesson still has English interface lines ("Answer ready"), and an
 * English page can hold a Bangla post. Handing Bengali script to an English
 * voice produces silence or letter-by-letter noise, so the script decides.
 */
function languageOf(text: string, fallback: string) {
  const base = baseLang(fallback) || 'en';
  if (/[ঀ-৿]/.test(text)) return 'bn';
  // Latin text under a Bangla setting is an English line, not a Bangla one.
  if (base === 'bn') return 'en';
  return base;
}

/**
 * Best installed voice for a language.
 *
 * Edge ships Microsoft's online neural voices ("Nabanita Online (Natural) -
 * Bangla (Bangladesh)"), which are far clearer than the offline ones, so those
 * rank first, and a Bangladesh voice beats an Indian one for Bangla.
 */
function bestVoice(voices: SpeechSynthesisVoice[], target: string) {
  const score = (v: SpeechSynthesisVoice) => {
    let s = 0;
    if (/natural|neural|online/i.test(v.name)) s += 4;
    if (target === 'bn' && /bd/i.test(v.lang)) s += 2;
    if (target === 'en' && /en-us/i.test(v.lang)) s += 1;
    if (v.default) s += 0.5;
    return s;
  };
  return voices
    .filter((v) => baseLang(v.lang) === target)
    .sort((a, b) => score(b) - score(a))[0];
}

/**
 * Edge fills its voice list asynchronously, and speaking before it arrives
 * lands the utterance on the default English voice. Wait briefly for it.
 */
function voicesReady(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices() ?? [];
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', done);
      resolve(synth.getVoices() ?? []);
    };
    const timer = setTimeout(done, 2000);
    synth.addEventListener?.('voiceschanged', done);
  });
}

const isEdge = () => typeof navigator !== 'undefined' && /Edg\//.test(navigator.userAgent);

/**
 * Speech synthesis via the Web Speech API.
 *
 * `speak` resolves when the utterance finishes, which is what lets the player
 * hold the video for exactly as long as Aster is talking — no estimate, no
 * guessed duration.
 */
export function useSpeech({
  rate = 1,
  pitch = 1,
  volume = 1,
  voiceURI = '',
  lang = 'en',
}: SpeechSettings = {}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);

  const currentRef = useRef<{ resolve: (r: SpeakResult) => void } | null>(null);
  const settingsRef = useRef<Required<SpeechSettings>>({ rate, pitch, volume, voiceURI, lang });
  settingsRef.current = { rate, pitch, volume, voiceURI, lang };

  // `speechSynthesis` does not exist during SSR, so support is resolved on mount.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    setSupported(true);

    const load = () => setVoices(synth.getVoices() ?? []);
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);

  // Chrome silently suspends synthesis after ~15 seconds; a periodic
  // pause/resume keeps long explanations from cutting off mid-sentence.
  // Edge has no such bug, and pausing its online voices ends the utterance
  // outright — which is what cut Bangla explanations off — so Edge is left alone.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis || isEdge()) return;
    const synth = window.speechSynthesis;
    const timer = setInterval(() => {
      if (synth.speaking && !synth.paused) {
        synth.pause();
        synth.resume();
      }
    }, 10_000);
    return () => clearInterval(timer);
  }, []);

  const cancel = useCallback(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const pending = currentRef.current;
    currentRef.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
    pending?.resolve({ cancelled: true });
  }, []);

  const speak = useCallback(
    (
      text: string,
      overrides: SpeechSettings & {
        /** Fired as the voice crosses each word, with its index into `text`. */
        onBoundary?: (charIndex: number) => void;
      } = {}
    ) =>
      new Promise<SpeakResult>((resolve) => {
        const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
        const content = String(text ?? '').trim();

        if (!synth || !content) {
          resolve({ cancelled: true });
          return;
        }

        // A newer description is always more relevant than the one it
        // interrupts, so replace rather than queue.
        if (synth.speaking || synth.pending || currentRef.current) {
          const previous = currentRef.current;
          currentRef.current = null;
          synth.cancel();
          previous?.resolve({ cancelled: true });
        }

        const settings = { ...settingsRef.current, ...overrides };
        const entry: { resolve: (r: SpeakResult) => void } = { resolve };
        currentRef.current = entry;

        let settled = false;
        let watchdog: ReturnType<typeof setTimeout> | undefined;
        const finish = (result: SpeakResult) => {
          if (settled) return;
          settled = true;
          clearTimeout(watchdog);
          if (currentRef.current === entry) {
            currentRef.current = null;
            setSpeaking(false);
          }
          resolve(result);
        };
        // `cancel` resolves through the entry directly; route it through
        // `finish` so a cancel during the voice wait below is honoured.
        entry.resolve = finish;

        setSpeaking(true);
        void voicesReady(synth).then((available) => {
          // Cancelled or replaced while the voice list was loading.
          if (settled || currentRef.current !== entry) return;

          const utterance = new SpeechSynthesisUtterance(content);
          utterance.rate = settings.rate;
          utterance.pitch = settings.pitch;
          utterance.volume = settings.volume;

          // Choose a voice that actually speaks the text's language.
          const target = languageOf(content, settings.lang);
          const chosen = available.find((v) => v.voiceURI === settings.voiceURI);
          const voice =
            chosen && baseLang(chosen.lang) === target ? chosen : bestVoice(available, target);

          if (voice) utterance.voice = voice;
          // Never force en-US — that would mislabel non-English speech.
          utterance.lang = voice?.lang || (target === 'en' ? 'en-US' : target === 'bn' ? 'bn-BD' : target);

          // Some browsers drop `end` entirely when the tab is backgrounded.
          // Without this the caller waits forever with the video paused. It
          // re-arms while the voice is still audibly going: online voices are
          // slower to start, and Bangla runs longer per character than English.
          const budget = Math.max(
            10_000,
            (content.length / 6) * 1000 * (1 / Math.max(0.5, settings.rate))
          );
          const arm = () => {
            watchdog = setTimeout(() => {
              if (synth.speaking && currentRef.current === entry) arm();
              else finish({ cancelled: false, error: 'speech-timeout' });
            }, budget);
          };
          arm();

          // Drives the on-screen caption, so the text appears at the pace it is
          // actually spoken rather than all at once.
          if (overrides.onBoundary) {
            utterance.onboundary = (event) => overrides.onBoundary?.(event.charIndex);
          }

          utterance.onend = () => finish({ cancelled: false });
          utterance.onerror = (event) =>
            finish({
              cancelled: event.error === 'interrupted' || event.error === 'canceled',
              error: event.error,
            });

          synth.speak(utterance);
        });
      }),
    []
  );

  useEffect(() => cancel, [cancel]);

  const target = baseLang(lang) || 'en';
  const languageVoices = useMemo(
    () => voices.filter((voice) => baseLang(voice.lang) === target),
    [voices, target]
  );

  return {
    speak,
    cancel,
    speaking,
    /** Voices for the active language; all voices when the device has none. */
    voices: languageVoices.length ? languageVoices : voices,
    /** False when nothing installed can speak the lesson's language. */
    voiceAvailable: languageVoices.length > 0,
    lang: target,
    supported,
  };
}

export default useSpeech;

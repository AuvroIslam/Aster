'use client';

import { AnimatePresence, motion } from 'motion/react';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { matchCommand, type Match, type VoiceCommand } from './match';
import { useSpeech } from '@/components/learn/use-speech';
import { Waveform } from '@/components/motion/waveform';
import { MicIcon } from '@/components/icons';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import {
  getVoiceLang,
  isBangla,
  pick,
  recognitionLocale,
  setVoiceLang,
  useVoiceLang,
  type VoiceLang,
} from '@/lib/voice-lang';

export type { VoiceCommand } from './match';

/* --- Browser recognition -------------------------------------------------- */

interface Alternative {
  transcript: string;
}
interface RecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: Alternative;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: { length: number; [i: number]: RecognitionResult } }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * A short rising (or falling) tone, so the learner knows the microphone opened
 * or closed without Aster having to *say* so — speech would be picked up by the
 * very microphone it is announcing.
 */
function chime(up: boolean) {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(up ? 660 : 880, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(up ? 880 : 520, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
    osc.onended = () => void ctx.close();
  } catch {
    /* No audio output: the visual state still changes. */
  }
}

/* --- Registry ------------------------------------------------------------- */

export interface VoiceLayer {
  /** Spoken by "where am I". */
  name?: string;
  commands: VoiceCommand[];
  /** Runs as the microphone opens — the lesson pauses here so the video does not drown the learner out. */
  onListen?: () => void;
  /** Runs when a session ends, with the id of the command that ran (or null). */
  onDone?: (commandId: string | null) => void;
}

type VoiceState = 'idle' | 'listening' | 'working';

interface VoiceContextValue {
  register: (id: string, layer: () => VoiceLayer) => () => void;
  listen: () => void;
  say: (text: string) => Promise<unknown>;
  lang: VoiceLang;
  state: VoiceState;
  supported: boolean;
  openHelp: () => void;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

export function useVoice() {
  const value = useContext(VoiceContext);
  if (!value) throw new Error('useVoice must be used inside <VoiceProvider>');
  return value;
}

/**
 * Adds a page's (or a dialog's) commands while it is mounted and `enabled`.
 *
 * The layer is read through a ref at the moment a command is spoken, so its
 * handlers always see the page's current state without re-registering on
 * every render.
 */
export function useVoiceCommands(layer: VoiceLayer, enabled = true) {
  const { register } = useVoice();
  const id = useId();
  const ref = useRef(layer);
  ref.current = layer;

  useEffect(() => {
    if (!enabled) return;
    return register(id, () => ref.current);
  }, [enabled, id, register]);
}

/* --- Provider ------------------------------------------------------------- */

const PAGE_NAMES: Record<string, { en: string; bn: string }> = {
  '/': { en: 'the home page', bn: 'হোম পেজ' },
  '/learn': { en: 'the lesson page', bn: 'ভিডিও লেসনের পাতা' },
  '/study': { en: 'notes and PDFs', bn: 'নোট আর পিডিএফের পাতা' },
  '/careers': { en: 'the careers page', bn: 'ক্যারিয়ার পাতা' },
  '/community': { en: 'the community', bn: 'কমিউনিটি পাতা' },
};

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const lang = useVoiceLang();
  const speech = useSpeech({ lang, rate: 1.1 });
  const { speak, cancel } = speech;

  const [state, setState] = useState<VoiceState>('idle');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [supported, setSupported] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  /** Registration order is priority order: the newest layer wins a tie. */
  const layersRef = useRef(new Map<string, () => VoiceLayer>());
  const recognitionRef = useRef<Recognition | null>(null);
  const stateRef = useRef<VoiceState>('idle');
  stateRef.current = state;

  useEffect(() => {
    setSupported(Boolean(recognitionCtor()));
    document.documentElement.lang = getVoiceLang();
  }, []);

  const register = useCallback((id: string, layer: () => VoiceLayer) => {
    layersRef.current.delete(id);
    layersRef.current.set(id, layer);
    return () => {
      layersRef.current.delete(id);
    };
  }, []);

  /**
   * Speaks a reply, switching voice wherever the script changes.
   *
   * A thread read aloud mixes English and Bangla replies, and one utterance
   * can only have one voice — so it is spoken as runs of same-script
   * sentences, each on the right voice, stopping if anything cancels it.
   */
  const say = useCallback(
    async (text: string) => {
      setReply(text);
      const sentences = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];
      const runs: string[] = [];
      let previous: boolean | null = null;
      for (const sentence of sentences) {
        const bangla = isBangla(sentence);
        if (bangla === previous && runs.length) runs[runs.length - 1] += sentence;
        else runs.push(sentence);
        previous = bangla;
      }
      for (const run of runs) {
        const result = await speak(run);
        if (result.cancelled) return result;
      }
      return { cancelled: false };
    },
    [speak]
  );

  const pageName = useCallback(() => {
    const names = PAGE_NAMES[pathname ?? '/'];
    return names ? pick(getVoiceLang(), names.en, names.bn) : pathname ?? '';
  }, [pathname]);

  /** Commands that work on every page. */
  const globalCommands = useMemo<VoiceCommand[]>(() => {
    const go = (href: string, en: string, bn: string) => () => {
      router.push(href);
      return pick(getVoiceLang(), en, bn);
    };
    return [
      {
        id: 'go-home',
        phrases: ['home', 'go home', 'home page', 'main page', 'হোম', 'মূল পাতা', 'প্রথম পাতা'],
        help: { en: 'Go home', bn: 'হোম পেজে যাও' },
        run: go('/', 'Going home.', 'হোম পেজে যাচ্ছি।'),
      },
      {
        id: 'go-learn',
        phrases: ['lesson', 'lessons', 'video', 'videos', 'youtube', 'learn', 'ভিডিও', 'লেসন', 'ইউটিউব', 'শিখ'],
        help: { en: 'Lessons: video lessons', bn: 'ভিডিও: ভিডিও লেসন' },
        run: go('/learn', 'Opening video lessons.', 'ভিডিও লেসন খুলছি।'),
      },
      {
        id: 'go-study',
        phrases: ['study', 'notes', 'pdf', 'document', 'documents', 'book', 'books', 'নোট', 'পিডিএফ', 'বই', 'ডকুমেন্ট', 'পড়াশোনা'],
        help: { en: 'Notes: PDFs and notes', bn: 'নোট: পিডিএফ আর নোট' },
        run: go('/study', 'Opening notes and PDFs.', 'নোট আর পিডিএফ খুলছি।'),
      },
      {
        id: 'go-careers',
        phrases: ['career', 'careers', 'job', 'jobs', 'employment', 'চাকরি', 'চাকুরি', 'ক্যারিয়ার', 'ক্যারিয়ার', 'জব'],
        help: { en: 'Jobs: the careers page', bn: 'চাকরি: ক্যারিয়ার পাতা' },
        run: go('/careers', 'Opening careers.', 'ক্যারিয়ার পাতা খুলছি।'),
      },
      {
        id: 'go-community',
        phrases: ['community', 'forum', 'discussion', 'discussions', 'কমিউনিটি', 'কমিউনিটি', 'আলোচনা', 'ফোরাম'],
        help: { en: 'Community: questions and discussion', bn: 'কমিউনিটি: প্রশ্ন আর আলোচনা' },
        run: go('/community', 'Opening the community.', 'কমিউনিটি খুলছি।'),
      },
      {
        id: 'go-back',
        phrases: ['go back', 'back to previous page', 'আগের পাতায় যাও', 'পেছনে যাও'],
        help: { en: 'Go back', bn: 'পেছনে যাও' },
        run: () => {
          router.back();
          return pick(getVoiceLang(), 'Going back.', 'পেছনে যাচ্ছি।');
        },
      },
      {
        id: 'where',
        phrases: ['where am i', 'what page', 'which page', 'আমি কোথায়', 'কোন পাতা', 'কোন পেজ'],
        help: { en: 'Where am I', bn: 'আমি কোথায়' },
        run: () =>
          pick(
            getVoiceLang(),
            `You are on ${pageName()}. Say help to hear what you can do here.`,
            `আপনি ${pageName()}তে আছেন। কী করা যায় শুনতে "সাহায্য" বলুন।`
          ),
      },
      {
        id: 'bangla',
        phrases: ['bangla', 'bengali', 'bangla language', 'বাংলা'],
        help: { en: 'Bangla: listen in Bangla', bn: 'বাংলা: বাংলায় শোনো' },
        run: () => {
          setVoiceLang('bn');
          // Chrome has no Bangla voice that pronounces properly; Edge does.
          return /Edg\//.test(navigator.userAgent)
            ? 'এখন থেকে আমি বাংলায় শুনব আর বলব।'
            : 'এখন থেকে আমি বাংলায় শুনব আর বলব। পরিষ্কার বাংলা উচ্চারণের জন্য মাইক্রোসফট এজ ব্রাউজার ব্যবহার করুন।';
        },
      },
      {
        id: 'english',
        phrases: ['english', 'ইংলিশ', 'ইংরেজি'],
        help: { en: 'English: listen in English', bn: 'ইংলিশ: ইংরেজিতে শোনো' },
        run: () => {
          setVoiceLang('en');
          return 'I will listen and speak in English now.';
        },
      },
      {
        id: 'quiet',
        phrases: ['stop', 'quiet', 'be quiet', 'silence', 'shut up', 'থামো', 'চুপ', 'থাম'],
        help: { en: 'Stop: stop talking', bn: 'থামো: কথা বন্ধ' },
        run: () => {
          cancel();
        },
      },
      {
        id: 'help',
        phrases: ['help', 'what can i say', 'commands', 'options', 'সাহায্য', 'হেল্প', 'কী বলতে পারি', 'কমান্ড'],
        help: { en: 'Help: hear the commands', bn: 'সাহায্য: কমান্ডগুলো শোনো' },
        run: () => {
          setHelpOpen(true);
          const l = getVoiceLang();
          const page = [...layersRef.current.values()]
            .flatMap((layer) => layer().commands)
            .filter((c) => c.help)
            .slice(0, 8)
            .map((c) => pick(l, c.help!.en, c.help!.bn));
          const intro = pick(
            l,
            `On ${pageName()} you can say: `,
            `${pageName()}তে আপনি বলতে পারেন: `
          );
          const tail = pick(
            l,
            'Anywhere, say home, lessons, notes, jobs, community, Bangla, or go back.',
            'যেকোনো জায়গায় বলুন: হোম, ভিডিও, নোট, চাকরি, কমিউনিটি, ইংলিশ, বা পেছনে যাও।'
          );
          return page.length ? `${intro}${page.join('. ')}. ${tail}` : tail;
        },
      },
    ];
  }, [router, cancel, pageName]);

  const execute = useCallback(
    async (alternatives: string[]) => {
      const layers = [...layersRef.current.values()].map((layer) => layer());
      const stack = [globalCommands, ...layers.map((l) => l.commands)];
      const l = getVoiceLang();

      // The recogniser offers several guesses; the first one that means
      // something wins, which rescues a lot of accented or noisy speech.
      let found: Match | null = null;
      /** A one-word match in a long sentence, used only if the model cannot help. */
      let weakGuess: Match | null = null;
      for (const text of alternatives) {
        found = matchCommand(text, stack);
        if (found) {
          setHeard(text);
          break;
        }
      }

      /*
       * Nothing in the phrase list matched, so ask the model what they meant.
       *
       * This is the slow path on purpose: the phrase list answers instantly and
       * offline, and only a sentence nobody anticipated — "I want work I can do
       * from my village" — is worth a network round trip. The model can only
       * reply with one of the commands on this page, so it can never invent an
       * action; unknown ids are dropped below.
       */
      // A weak hit is checked against the model, and kept only if the server
      // cannot be reached or has nothing better.
      if (found?.weak) {
        weakGuess = found;
        found = null;
      }

      if (!found) {
        setState('working');
        setReply(pick(l, 'Working out what you meant…', 'আপনি কী বলতে চেয়েছেন বুঝছি…'));
        try {
          const wanted = await api.interpret({
            text: alternatives[0],
            lang: l,
            page: pageName(),
            commands: stack.flat().map((c) => ({
              id: c.id,
              help: c.help ? pick('en', c.help.en, c.help.bn) : undefined,
              takesArg: Boolean(c.takesArg),
              phrases: c.phrases.slice(0, 4),
            })),
          });
          const command = stack.flat().find((c) => c.id === wanted.id);
          if (command) found = { command, arg: wanted.arg ?? '', score: 0, weak: false };
          else if (weakGuess) found = weakGuess;
          else {
            layers.forEach((layer) => layer.onDone?.(null));
            setState('idle');
            await say(
              wanted.reply ||
                pick(
                  l,
                  `I heard "${alternatives[0]}", but I cannot do that here. Say help to hear what I can do.`,
                  `আমি শুনলাম "${alternatives[0]}", কিন্তু এখানে সেটা করতে পারি না। কী করতে পারি শুনতে "সাহায্য" বলুন।`
                )
            );
            return;
          }
        } catch {
          // No server: the weak guess is better than refusing outright.
          if (weakGuess) found = weakGuess;
        }
      }

      if (!found) {
        layers.forEach((layer) => layer.onDone?.(null));
        setState('idle');
        await say(
          pick(
            l,
            `I heard "${alternatives[0]}", but that is not a command I know. Say help to hear the commands.`,
            `আমি শুনলাম "${alternatives[0]}", কিন্তু এটা বুঝতে পারিনি। কমান্ড শুনতে "সাহায্য" বলুন।`
          )
        );
        return;
      }

      const { command, arg } = found;
      setState('working');
      try {
        const spoken = await command.run(arg);
        layers.forEach((layer) => layer.onDone?.(command.id));
        if (typeof spoken === 'string' && spoken) void say(spoken);
        else setReply('');
      } catch {
        void say(pick(l, 'Something went wrong doing that.', 'এটা করতে গিয়ে সমস্যা হয়েছে।'));
      } finally {
        setState('idle');
      }
    },
    [globalCommands, say]
  );

  const listen = useCallback(() => {
    // Pressing again while listening sends what has been said so far.
    if (stateRef.current === 'listening') {
      recognitionRef.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    const l = getVoiceLang();
    if (!Ctor) {
      void say(
        pick(
          l,
          'Voice commands need Microsoft Edge or Google Chrome.',
          'ভয়েস কমান্ডের জন্য মাইক্রোসফট এজ বা গুগল ক্রোম লাগবে।'
        )
      );
      return;
    }

    // Aster must not hear itself, and the lesson must not talk over the learner.
    cancel();
    [...layersRef.current.values()].forEach((layer) => layer().onListen?.());

    const recognition = new Ctor();
    recognition.lang = recognitionLocale(l);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 4;
    recognitionRef.current = recognition;

    let finals: string[] = [];
    let interim = '';
    let failed: string | null = null;

    recognition.onresult = (event) => {
      interim = '';
      finals = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          for (let a = 0; a < result.length; a += 1) finals.push(result[a].transcript);
        } else interim += result[0].transcript;
      }
      setHeard((finals[0] ?? interim).trim());
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted' && event.error !== 'no-speech') failed = event.error;
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      chime(false);
      const alternatives = (finals.length ? finals : interim ? [interim] : [])
        .map((t) => t.trim())
        .filter(Boolean);
      setState('idle');

      if (failed) {
        [...layersRef.current.values()].forEach((layer) => layer().onDone?.(null));
        void say(
          failed === 'not-allowed' || failed === 'service-not-allowed'
            ? pick(l, 'I cannot use the microphone. Allow it in the browser and try again.', 'মাইক্রোফোন চালু করা যাচ্ছে না। ব্রাউজারে অনুমতি দিয়ে আবার চেষ্টা করুন।')
            : failed === 'language-not-supported'
              ? pick(l, 'This browser cannot listen in that language. Try Microsoft Edge.', 'এই ব্রাউজার এই ভাষায় শুনতে পারে না। মাইক্রোসফট এজ ব্যবহার করুন।')
              : pick(l, 'I could not hear that. Press V and try again.', 'শুনতে পাইনি। V চেপে আবার বলুন।')
        );
        return;
      }
      if (!alternatives.length) {
        [...layersRef.current.values()].forEach((layer) => layer().onDone?.(null));
        void say(pick(l, 'I did not hear anything. Press V and speak.', 'কিছু শুনিনি। V চেপে বলুন।'));
        return;
      }
      void execute(alternatives);
    };

    setHeard('');
    setReply('');
    try {
      recognition.start();
      chime(true);
      setState('listening');
    } catch {
      recognitionRef.current = null;
      setState('idle');
    }
  }, [cancel, execute, say]);

  // V (or Alt+V from inside a text field) opens the microphone anywhere.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Escape silences Aster on every page, and abandons a half-spoken command.
      if (event.key === 'Escape') {
        setHelpOpen(false);
        recognitionRef.current?.abort();
        cancel();
        return;
      }
      if (event.key.toLowerCase() !== 'v' || event.repeat || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (typing && !event.altKey) return;
      event.preventDefault();
      listen();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listen, cancel]);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  // Runs a command from typed text, exactly as if it had been spoken. Used by
  // the automated checks, which have no microphone, and handy for demos.
  useEffect(() => {
    const w = window as unknown as { __asterCommand?: (text: string) => Promise<void> };
    w.__asterCommand = (text: string) => execute([text]);
    return () => {
      delete w.__asterCommand;
    };
  }, [execute]);

  // A reply stays on screen long enough to read, then clears itself.
  useEffect(() => {
    if (!reply || speech.speaking || state !== 'idle') return;
    const timer = setTimeout(() => {
      setReply('');
      setHeard('');
    }, 5000);
    return () => clearTimeout(timer);
  }, [reply, speech.speaking, state]);

  const value = useMemo<VoiceContextValue>(
    () => ({
      register,
      listen,
      say,
      lang,
      state,
      supported,
      openHelp: () => setHelpOpen(true),
    }),
    [register, listen, say, lang, state, supported]
  );

  const helpLayers = helpOpen
    ? [...layersRef.current.values()].map((layer) => layer())
    : [];

  return (
    <VoiceContext.Provider value={value}>
      {children}
      <VoiceDock
        state={state}
        heard={heard}
        reply={reply}
        lang={lang}
        supported={supported}
        onListen={listen}
        onHelp={() => setHelpOpen(true)}
      />
      <VoiceHelp
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        lang={lang}
        page={helpLayers.flatMap((layer) => layer.commands)}
        global={globalCommands}
      />
    </VoiceContext.Provider>
  );
}

/* --- Dock ----------------------------------------------------------------- */

function VoiceDock({
  state,
  heard,
  reply,
  lang,
  supported,
  onListen,
  onHelp,
}: {
  state: VoiceState;
  heard: string;
  reply: string;
  lang: VoiceLang;
  supported: boolean;
  onListen: () => void;
  onHelp: () => void;
}) {
  const listening = state === 'listening';
  const showBubble = listening || Boolean(heard) || Boolean(reply);
  // Only Edge ships a Bangla voice that pronounces properly, so outside Edge a
  // Bangla learner is told where to go rather than left with garbled speech.
  const [edge, setEdge] = useState(true);
  useEffect(() => setEdge(/Edg\//.test(navigator.userAgent)), []);
  const needsEdge = lang === 'bn' && !edge;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {/* Everything Aster says back is also announced for screen readers. */}
      <p className="sr-only" aria-live="assertive">
        {reply}
      </p>

      <AnimatePresence>
        {showBubble && (
          <motion.div
            initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 8, filter: 'blur(8px)' }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="panel pointer-events-auto w-[min(22rem,calc(100vw-2.5rem))] rounded-panel p-4 shadow-2xl shadow-black/60"
          >
            {listening && (
              <p className="flex items-center gap-2 text-sm text-bloom">
                <Waveform bars={5} className="h-4" />
                {pick(lang, 'Listening… speak now', 'শুনছি… এখন বলুন')}
              </p>
            )}
            {heard && (
              <p className={cn('text-sm', listening ? 'mt-2 text-ink' : 'text-ink-soft')}>
                <span className="text-ink-faint">{pick(lang, 'You said: ', 'আপনি বললেন: ')}</span>“{heard}”
              </p>
            )}
            {reply && !listening && (
              <p className="mt-2 text-sm leading-relaxed text-ink">{reply}</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {needsEdge && (
        <p className="panel pointer-events-auto max-w-[22rem] rounded-card px-4 py-2.5 text-xs leading-relaxed text-ink-soft" role="note">
          বাংলা ভয়েসের জন্য <span className="text-ink">Microsoft Edge</span> ব্যবহার করুন। এই
          ব্রাউজারে বাংলা উচ্চারণ ঠিকমতো হয় না।
        </p>
      )}

      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => setVoiceLang(lang === 'bn' ? 'en' : 'bn')}
          className="panel rounded-full px-3.5 py-2.5 text-xs font-medium text-ink-soft transition-colors hover:text-ink"
          aria-label={
            lang === 'bn'
              ? 'Listening in Bangla. Switch to English.'
              : 'Listening in English. Switch to Bangla.'
          }
        >
          {lang === 'bn' ? 'বাংলা' : 'EN'}
        </button>
        <button
          type="button"
          onClick={onHelp}
          className="panel hidden rounded-full px-3.5 py-2.5 text-xs text-ink-soft transition-colors hover:text-ink sm:block"
        >
          {pick(lang, 'Commands', 'কমান্ড')}
        </button>
        <motion.button
          type="button"
          onClick={onListen}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          aria-pressed={listening}
          aria-label={
            supported
              ? listening
                ? 'Listening. Press again to send.'
                : 'Voice command. Shortcut: V.'
              : 'Voice commands need Microsoft Edge or Google Chrome.'
          }
          className={cn(
            'relative flex items-center gap-2.5 rounded-full py-3 pl-4 pr-3 text-sm font-medium transition-colors',
            listening ? 'bg-bloom text-ground' : 'bg-ink text-ground'
          )}
        >
          {listening && (
            <motion.span
              className="absolute inset-0 rounded-full ring-2 ring-bloom"
              animate={{ scale: [1, 1.25], opacity: [0.7, 0] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
              aria-hidden
            />
          )}
          <MicIcon className="h-4 w-4" />
          {listening ? pick(lang, 'Listening', 'শুনছি') : pick(lang, 'Voice', 'ভয়েস')}
          <kbd className="rounded bg-ground/15 px-1.5 py-0.5 font-mono text-[11px]">V</kbd>
        </motion.button>
      </div>
    </div>
  );
}

/* --- Help ----------------------------------------------------------------- */

function VoiceHelp({
  open,
  onClose,
  lang,
  page,
  global,
}: {
  open: boolean;
  onClose: () => void;
  lang: VoiceLang;
  page: VoiceCommand[];
  global: VoiceCommand[];
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Escape is handled by the provider's own key listener, alongside stopping
  // speech, so there is one place that decides what Escape does.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  const list = (commands: VoiceCommand[]) =>
    commands
      .filter((c) => c.help)
      .map((c) => (
        <li
          key={c.id}
          className="flex items-baseline justify-between gap-4 rounded-card px-3 py-2 text-sm transition-colors hover:bg-white/[0.04]"
        >
          <span className="text-ink">“{pick(lang, c.help!.en, c.help!.bn).split(': ')[0]}”</span>
          <span className="text-right text-xs text-ink-faint">
            {pick(lang, c.help!.en, c.help!.bn).split(': ')[1] ?? ''}
          </span>
        </li>
      ));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 grid place-items-center bg-ground-deep/70 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Voice commands"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 24, scale: 0.97, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 16, scale: 0.98, filter: 'blur(10px)' }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="panel w-full max-w-xl rounded-panel p-6 outline-none"
          >
            <h2 className="text-xl font-semibold tracking-tight">
              {pick(lang, 'Voice commands', 'ভয়েস কমান্ড')}
            </h2>
            <p className="mt-1 text-sm text-ink-faint">
              {pick(
                lang,
                'Press V, say one of these, and Aster does it. Natural sentences work too, like “take me to the jobs page”.',
                'V চাপুন, এর যেকোনো একটা বলুন। স্বাভাবিক বাক্যেও কাজ করে, যেমন “চাকরির পাতায় নিয়ে যাও”।'
              )}
            </p>

            <div className="mt-5 max-h-[60vh] space-y-5 overflow-y-auto pr-1">
              {page.some((c) => c.help) && (
                <section>
                  <h3 className="label-micro px-3">{pick(lang, 'On this page', 'এই পাতায়')}</h3>
                  <ul className="mt-2 space-y-0.5">{list(page)}</ul>
                </section>
              )}
              <section>
                <h3 className="label-micro px-3">{pick(lang, 'Anywhere', 'যেকোনো পাতায়')}</h3>
                <ul className="mt-2 space-y-0.5">{list(global)}</ul>
              </section>
            </div>

            <button
              onClick={onClose}
              className="mt-5 w-full rounded-full bg-ink py-3 text-sm font-medium text-ground"
            >
              {pick(lang, 'Close', 'বন্ধ করুন')}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stage } from './stage';
import { Timeline } from './timeline';
import { TutorPanel, type TutorHandle } from './tutor';
import { PracticeSheet } from './practice';
import { SettingsPanel } from './settings';
import { ShortcutsDialog, SearchDialog } from './dialogs';
import { UrlBar, Processing, EmptyStage, ReadyVideos, BackgroundLessonBar } from './loader';
import { usePlayback } from './use-playback';
import { useShortcuts } from './use-shortcuts';
import { useLesson } from './use-lesson';
import { useYouTube } from './use-youtube';
import { AsterMark, ChatIcon, TargetIcon } from '@/components/icons';
import { AppLinks } from '@/components/app-links';
import { cn, formatTime, languageName } from '@/lib/utils';
import type { Description, LearnerQuestion } from '@/lib/types';
import type { ReadyVideo } from '@/lib/api';
import { useVoiceCommands } from '@/components/voice/voice-provider';
import { cleanArg, parseNumber, pickIndex } from '@/components/voice/match';
import { pick, useVoiceLang } from '@/lib/voice-lang';

type Tab = 'tutor' | 'practice';

/** Spoken forms of the eight preset questions, in the tutor's order. */
const PRESET_PHRASES = [
  ['whats on screen', 'what is on screen', 'what is on the screen', 'describe the screen', 'স্ক্রিনে কী', 'পর্দায় কী'],
  ['read the code', 'read code', 'কোড পড়ো', 'কোডটা পড়ো'],
  ['read the terminal', 'terminal', 'টার্মিনাল'],
  ['describe the diagram', 'diagram', 'the picture', 'ডায়াগ্রাম', 'ছবিটা', 'চিত্র'],
  ['explain the formula', 'formula', 'equation', 'সূত্র', 'ফর্মুলা', 'সমীকরণ'],
  ['more simply', 'simpler', 'explain simply', 'সহজ করে', 'সহজভাবে'],
  ['why does this matter', 'why it matters', 'why is this important', 'কেন গুরুত্বপূর্ণ', 'কেন দরকার'],
  ['what changed', 'what is different', 'কী বদলাল', 'কী পরিবর্তন'],
];

export function Workspace() {
  const loader = useLesson();

  // Every lesson on screen is a real, described one. There is no fixture to
  // stand in for a failed load, so `live` is simply whether a lesson exists.
  const lesson = loader.lesson;
  const live = Boolean(loader.lesson);

  const [asked, setAsked] = useState<LearnerQuestion[]>([]);
  const [tab, setTab] = useState<Tab>('tutor');
  const [highContrast, setHighContrast] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [readyCount, setReadyCount] = useState(0);
  const [readyList, setReadyList] = useState<ReadyVideo[]>([]);
  /** A search spoken as a command, run as soon as the dialog opens. */
  const [searchQuery, setSearchQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const tutorRef = useRef<TutorHandle>(null);
  const lastSpokenRef = useRef<Description | null>(null);
  const playbackRef = useRef<ReturnType<typeof usePlayback> | null>(null);

  const youtube = useYouTube({
    videoId: live ? loader.videoId : null,
    // Reads through a ref because the player is created before playback exists.
    onStateChange: (isPlaying) => playbackRef.current?.syncPlaying(isPlaying),
  });

  const playback = usePlayback(
    lesson?.descriptions ?? [],
    lesson?.duration ?? 0,
    live ? youtube.bridge : null,
    lesson?.language ?? 'en'
  );
  playbackRef.current = playback;

  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? 'high' : '';
  }, [highContrast]);

  useEffect(() => {
    if (playback.speaking) lastSpokenRef.current = playback.speaking;
  }, [playback.speaking]);

  // A new lesson re-arms the schedule and clears the session's question log.
  const loadedId = loader.lesson?.id;
  useEffect(() => {
    if (!loadedId) return;
    playbackRef.current?.reset();
    setAsked([]);
  }, [loadedId]);

  /** The frame Aster last described — what a question gets grounded against. */
  const nearest = useMemo(() => {
    if (!lesson) return null;
    const past = lesson.descriptions.filter((d) => d.time <= playback.time);
    return past.length ? past[past.length - 1] : null;
  }, [lesson, playback.time]);

  const heardIds = useMemo(() => new Set(playback.heard.map((d) => d.id)), [playback.heard]);

  const practiceCount = useMemo(() => {
    const concepts = new Set([
      ...playback.heard.map((d) => d.concept),
      ...asked.map((q) => q.concept),
    ]);
    concepts.delete('unanchored');
    return concepts.size;
  }, [playback.heard, asked]);

  const announce = useCallback((message: string) => setAnnouncement(message), []);

  // The lesson left preparing in the background: say so the moment it is ready,
  // since a learner who cannot see the banner would otherwise never know.
  const backgroundStatus = loader.background?.status;
  const backgroundTitle = loader.background?.title;
  useEffect(() => {
    if (backgroundStatus === 'done') announce(`${backgroundTitle} is ready. Press Open it to watch.`);
    if (backgroundStatus === 'error') announce(`${backgroundTitle} could not be prepared.`);
  }, [backgroundStatus, backgroundTitle, announce]);

  useShortcuts(
    useMemo(
      () => ({
        onToggle: () => {
          playback.toggle();
          announce(playback.playing ? 'Paused' : 'Playing');
        },
        onSeekBy: (delta: number) => {
          playback.seek(playback.time + delta);
          announce(formatTime(playback.time + delta));
        },
        onSeekStart: () => {
          playback.seek(0);
          announce('Back to the start');
        },
        onSkipSpeech: () => {
          playback.stopSpeaking();
          announce('Description skipped');
        },
        onReplayLast: () => {
          if (lastSpokenRef.current) playback.replay(lastSpokenRef.current);
        },
        onToggleDescriptions: () => {
          const next = !playback.descriptionsOn;
          playback.setDescriptionsOn(next);
          announce(next ? 'Descriptions on' : 'Descriptions off');
        },
        onRateBy: (delta: number) => {
          const next = Math.min(2.5, Math.max(0.5, playback.rate + delta));
          playback.setRate(next);
          announce(`Speech speed ${next.toFixed(2)} times`);
        },
        /*
         * Asking stops the video first.
         *
         * The lesson does not wait while a learner composes a question, and a
         * blind learner cannot glance at the screen to catch up on what ran past
         * underneath — so the instructor kept talking, new descriptions fired,
         * and the answer arrived on top of both. Pausing is what a sighted
         * viewer does by reflex here; it just has to be done for them.
         */
        onPreset: (index: number) => {
          playback.pause();
          announce('Paused to ask');
          setTab('tutor');
          tutorRef.current?.askPreset(index);
        },
        onHelp: () => setShowShortcuts(true),
        onEscape: () => {
          playback.stopSpeaking();
          setShowShortcuts(false);
          setShowSearch(false);
        },
      }),
      [playback, announce]
    ),
    Boolean(lesson)
  );

  const busy = loader.phase === 'loading' || loader.phase === 'processing';

  /*
   * Voice: everything the keyboard does, said out loud.
   *
   * Opening the microphone pauses the lesson (the instructor would otherwise
   * be transcribed too). Commands that are about moving through the lesson put
   * it back the way it was; asking and searching leave it paused, exactly as
   * the A and W keys do.
   */
  const voiceLang = useVoiceLang();
  const wasPlayingRef = useRef(false);
  const RESUMES = new Set([null, 'forward', 'rewind', 'restart', 'skip', 'descriptions-on', 'descriptions-off', 'faster', 'slower', 'contrast', 'status']);
  const t = (en: string, bn: string) => pick(voiceLang, en, bn);
  const needLesson = () =>
    lesson
      ? null
      : busy
        ? t(
            `The lesson is still being prepared, ${loader.progress.percent} percent done. I will be ready in a moment.`,
            `লেসন এখনো তৈরি হচ্ছে, ${loader.progress.percent} শতাংশ হয়েছে। একটু পরেই তৈরি হবে।`
          )
      : t(
          'No lesson is open yet. Say "search" and a topic, or "play lesson one".',
          'এখনো কোনো লেসন খোলা নেই। "সার্চ" আর বিষয়ের নাম বলুন, অথবা "লেসন এক চালাও" বলুন।'
        );
  const seconds = (arg: string) => {
    const n = parseNumber(arg);
    return n && n > 0 ? n : 10;
  };

  useVoiceCommands({
    name: 'lesson',
    onListen: () => {
      wasPlayingRef.current = playback.playing;
      if (playback.playing || playback.speaking) playback.pause();
    },
    onDone: (id) => {
      if (wasPlayingRef.current && RESUMES.has(id) && !playbackRef.current?.playing) {
        playbackRef.current?.toggle();
      }
      wasPlayingRef.current = false;
    },
    commands: [
      {
        id: 'play',
        phrases: ['play', 'resume', 'start', 'continue', 'play video', 'চালাও', 'চালু করো', 'শুরু করো', 'প্লে'],
        help: { en: 'Play', bn: 'চালাও' },
        run: () => {
          if (needLesson()) return needLesson()!;
          wasPlayingRef.current = false;
          if (!playback.playing) playback.toggle();
        },
      },
      {
        id: 'pause',
        phrases: ['pause', 'stop', 'hold', 'wait', 'stop video', 'থামো', 'পজ', 'বিরতি', 'থামাও', 'বন্ধ করো'],
        help: { en: 'Pause', bn: 'থামো' },
        run: () => {
          wasPlayingRef.current = false;
          playback.pause();
        },
      },
      {
        id: 'forward',
        phrases: ['forward', 'skip ahead', 'go forward', 'fast forward', 'ahead', 'সামনে', 'এগিয়ে', 'এগাও'],
        takesArg: true,
        help: { en: 'Forward 30: jump ahead 30 seconds', bn: 'সামনে ৩০: ৩০ সেকেন্ড সামনে' },
        run: (arg) => {
          if (needLesson()) return needLesson()!;
          const s = seconds(arg);
          playback.seek(playback.time + s);
          return t(`Forward ${s} seconds.`, `${s} সেকেন্ড সামনে।`);
        },
      },
      {
        id: 'rewind',
        phrases: ['back', 'rewind', 'go back', 'backward', 'পেছনে', 'পিছনে', 'পেছাও', 'পিছাও'],
        takesArg: true,
        help: { en: 'Back 10: rewind 10 seconds', bn: 'পেছনে ১০: ১০ সেকেন্ড পেছনে' },
        run: (arg) => {
          if (needLesson()) return needLesson()!;
          const s = seconds(arg);
          playback.seek(playback.time - s);
          return t(`Back ${s} seconds.`, `${s} সেকেন্ড পেছনে।`);
        },
      },
      {
        id: 'restart',
        phrases: ['restart', 'from the start', 'from the beginning', 'start over', 'শুরু থেকে', 'আবার শুরু', 'প্রথম থেকে'],
        help: { en: 'Restart: from the beginning', bn: 'শুরু থেকে: প্রথম থেকে চালাও' },
        run: () => {
          if (needLesson()) return needLesson()!;
          playback.seek(0);
        },
      },
      {
        id: 'skip',
        phrases: ['skip', 'skip description', 'next', 'স্কিপ', 'এড়িয়ে যাও', 'বাদ দাও'],
        help: { en: 'Skip: skip the description', bn: 'স্কিপ: বর্ণনা বাদ দাও' },
        run: () => {
          playback.stopSpeaking();
        },
      },
      {
        id: 'replay',
        phrases: ['replay', 'repeat', 'say again', 'say that again', 'again', 'আবার বলো', 'আবার', 'রিপ্লে', 'আরেকবার'],
        help: { en: 'Repeat: replay the last description', bn: 'আবার বলো: শেষ বর্ণনা আবার' },
        run: () => {
          if (!lastSpokenRef.current)
            return t('Nothing has been described yet.', 'এখনো কিছু বর্ণনা করা হয়নি।');
          wasPlayingRef.current = false;
          playback.replay(lastSpokenRef.current);
        },
      },
      {
        id: 'descriptions-on',
        phrases: ['descriptions on', 'turn on descriptions', 'enable descriptions', 'বর্ণনা চালু'],
        help: { en: 'Descriptions on', bn: 'বর্ণনা চালু' },
        run: () => {
          playback.setDescriptionsOn(true);
          return t('Descriptions on.', 'বর্ণনা চালু।');
        },
      },
      {
        id: 'descriptions-off',
        phrases: ['descriptions off', 'turn off descriptions', 'disable descriptions', 'বর্ণনা বন্ধ'],
        help: { en: 'Descriptions off', bn: 'বর্ণনা বন্ধ' },
        run: () => {
          playback.setDescriptionsOn(false);
          return t('Descriptions off.', 'বর্ণনা বন্ধ।');
        },
      },
      {
        id: 'faster',
        phrases: ['faster', 'speak faster', 'speed up', 'দ্রুত', 'তাড়াতাড়ি', 'জোরে বলো'],
        help: { en: 'Faster: speak faster', bn: 'দ্রুত: তাড়াতাড়ি বলো' },
        run: () => {
          const next = Math.min(2.5, playback.rate + 0.25);
          playback.setRate(next);
          return t(`Speed ${next.toFixed(2)}.`, `গতি ${next.toFixed(2)}।`);
        },
      },
      {
        id: 'slower',
        phrases: ['slower', 'speak slower', 'slow down', 'ধীরে', 'আস্তে'],
        help: { en: 'Slower: speak slower', bn: 'ধীরে: আস্তে বলো' },
        run: () => {
          const next = Math.max(0.5, playback.rate - 0.25);
          playback.setRate(next);
          return t(`Speed ${next.toFixed(2)}.`, `গতি ${next.toFixed(2)}।`);
        },
      },
      {
        id: 'search',
        phrases: ['search', 'search for', 'find', 'look for', 'find a lesson', 'সার্চ', 'খোঁজো', 'খুঁজে দাও', 'খুঁজো', 'খোঁজ'],
        takesArg: true,
        help: { en: 'Search photosynthesis: find a lesson', bn: 'সার্চ সালোকসংশ্লেষণ: লেসন খোঁজো' },
        run: (rawArg) => {
          const arg = cleanArg(rawArg);
          playback.pause();
          setSearchQuery(arg);
          setShowSearch(true);
          return arg ? t(`Searching for ${arg}.`, `${arg} খুঁজছি।`) : undefined;
        },
      },
      {
        id: 'lesson-n',
        phrases: ['play lesson', 'open lesson', 'load lesson', 'lesson number', 'lesson', 'লেসন', 'ভিডিও নম্বর'],
        takesArg: true,
        help: { en: 'Play lesson one: a ready lesson', bn: 'লেসন এক: তৈরি লেসন চালাও' },
        run: (arg) => {
          const index = pickIndex(arg, readyList.length);
          if (index === null) {
            return readyList.length
              ? t(
                  `There are ${readyList.length} ready lessons: ${readyList.map((v, i) => `${i + 1}, ${v.title}`).join('. ')}. Say play lesson and a number.`,
                  `${readyList.length}টি তৈরি লেসন আছে: ${readyList.map((v, i) => `${i + 1}, ${v.title}`).join('। ')}। "লেসন" আর নম্বর বলুন।`
                )
              : t('No ready lessons are available right now. Say search and a topic.', 'এখন কোনো তৈরি লেসন নেই। "সার্চ" আর বিষয় বলুন।');
          }
          const video = readyList[index];
          void loader.load(video.url);
          return t(`Loading ${video.title}.`, `${video.title} চালু করছি।`);
        },
      },
      {
        id: 'ask',
        phrases: ['ask', 'question', 'i have a question', 'প্রশ্ন', 'জিজ্ঞেস', 'জানতে চাই'],
        takesArg: true,
        help: { en: 'Ask why is the sky blue: ask the tutor', bn: 'প্রশ্ন ...: টিউটরকে জিজ্ঞেস করো' },
        run: (arg) => {
          if (needLesson()) return needLesson()!;
          playback.pause();
          setTab('tutor');
          if (!arg) {
            return t(
              'Say ask, then your question. Or say what is on screen.',
              '"প্রশ্ন" বলে তারপর আপনার প্রশ্নটা বলুন। অথবা "স্ক্রিনে কী আছে" বলুন।'
            );
          }
          // The tab may be mounting; give the tutor a tick to attach its handle.
          setTimeout(() => tutorRef.current?.ask(arg), 50);
          return t('Looking at the frame.', 'ফ্রেমটা দেখছি।');
        },
      },
      ...PRESET_PHRASES.map((phrases, index) => ({
        id: `preset-${index + 1}`,
        phrases,
        help: index === 0 ? { en: 'What’s on screen', bn: 'স্ক্রিনে কী আছে' } : undefined,
        run: () => {
          if (needLesson()) return needLesson()!;
          playback.pause();
          setTab('tutor');
          setTimeout(() => tutorRef.current?.askPreset(index), 50);
        },
      })),
      {
        id: 'practice',
        phrases: ['practice', 'quiz', 'test me', 'অনুশীলন', 'কুইজ', 'পরীক্ষা'],
        help: { en: 'Practice: open practice', bn: 'অনুশীলন: প্র্যাকটিস খোলো' },
        run: () => {
          playback.pause();
          setTab('practice');
          return t(`Practice is open. ${practiceCount} concepts tracked.`, `অনুশীলন খোলা হয়েছে। ${practiceCount}টি বিষয় ট্র্যাক করা হচ্ছে।`);
        },
      },
      {
        id: 'tutor',
        phrases: ['tutor', 'টিউটর'],
        run: () => {
          setTab('tutor');
        },
      },
      {
        id: 'contrast',
        phrases: ['high contrast', 'contrast', 'কনট্রাস্ট'],
        help: { en: 'High contrast: toggle', bn: 'কনট্রাস্ট: চালু বা বন্ধ' },
        run: () => {
          setHighContrast((on) => !on);
        },
      },
      {
        id: 'status',
        phrases: ['status', 'what time', 'how long', 'where in the video', 'অবস্থা', 'কত সময়', 'স্ট্যাটাস'],
        help: { en: 'Status: where the lesson is', bn: 'অবস্থা: লেসন কোথায়' },
        run: () => {
          if (needLesson()) return needLesson()!;
          return t(
            `${lesson!.title}. ${formatTime(playback.time)} of ${formatTime(lesson!.duration)}. ${playback.heard.length} descriptions heard.`,
            `${lesson!.title}। ${formatTime(lesson!.duration)} এর মধ্যে ${formatTime(playback.time)}। ${playback.heard.length}টি বর্ণনা শোনা হয়েছে।`
          );
        },
      },
    ],
  });

  return (
    <div className="min-h-dvh">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <header className="panel sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-medium">
            <AsterMark className="h-5 w-5" />
            <span className="tracking-tight">Aster</span>
          </Link>

          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1">
            <UrlBar
              onLoad={(url) => {
                void loader.load(url);
              }}
              busy={busy}
            />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <AppLinks />
            <button
              onClick={() => setShowSearch(true)}
              className="rounded-full border border-line px-3 py-1.5 text-xs transition-colors hover:border-line-strong"
            >
              Find a lesson
            </button>
            {lesson && (
              <span className="rounded-full bg-white/[0.05] px-3 py-1 text-xs text-ink-soft">
                {practiceCount} {practiceCount === 1 ? 'concept' : 'concepts'} tracked
              </span>
            )}
          </div>
        </div>
      </header>

      {/*
        The lesson surface runs the full width, with the controls and the tutor
        stacked beneath it. The screen is the thing being described, so it gets
        the room; nothing sits beside it competing for width.
      */}
      <main id="main" className="mx-auto max-w-[1600px] space-y-5 p-4">
        <AnimatePresence>
          {loader.background && (
            <BackgroundLessonBar
              key={loader.background.jobId}
              lesson={loader.background}
              onOpen={() => {
                const { url } = loader.background!;
                loader.dismissBackground();
                void loader.load(url);
              }}
              onDismiss={loader.dismissBackground}
            />
          )}
        </AnimatePresence>
        <motion.div
          initial={{ opacity: 0, y: 24, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <AnimatePresence mode="wait">
            {busy || loader.phase === 'error' ? (
              <motion.div key="processing" className="space-y-5">
                <Processing
                  phase={loader.phase}
                  progress={loader.progress}
                  error={loader.error}
                  errorCode={loader.errorCode}
                  onRetry={loader.clear}
                  readyCount={readyCount}
                />
                {/*
                  A failed load is exactly when the already-described lessons
                  matter most, and a long wait is the next best reason, so they
                  are listed under both. Picking one while a video is still
                  processing leaves that job running in the background.
                */}
                {loader.phase !== 'loading' && (
                  <ReadyVideos
                    onCount={setReadyCount}
                    onList={setReadyList}
                    onPick={(url) => {
                      void loader.load(url);
                    }}
                  />
                )}
              </motion.div>
            ) : lesson ? (
              <motion.div key="lesson" className="space-y-5">
                <Stage
                  lesson={lesson}
                  time={playback.time}
                  playing={playback.playing}
                  speaking={playback.speaking}
                  spokenSentence={playback.spokenSentence}
                  holding={playback.holding}
                  onToggle={playback.toggle}
                  onSeek={playback.seek}
                  onSkipSpeech={() => {
                    playback.stopSpeaking();
                    announce('Description skipped');
                  }}
                  onReplayLast={() => {
                    if (lastSpokenRef.current) playback.replay(lastSpokenRef.current);
                  }}
                  // `heard` is state and resets with the lesson, where
                  // `lastSpokenRef` is a ref and would not re-render the button.
                  canReplay={playback.heard.length > 0}
                  playerHost={youtube.hostRef}
                  muted={youtube.muted}
                  onMute={live ? youtube.toggleMute : undefined}
                />
              </motion.div>
            ) : (
              <motion.div key="empty" className="space-y-5">
                <EmptyStage readyCount={readyCount} />
                <ReadyVideos
                  busy={busy}
                  onCount={setReadyCount}
                  onList={setReadyList}
                  onPick={(url) => {
                    void loader.load(url);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)_420px]">
        <motion.div
          initial={{ opacity: 0, x: -20, filter: 'blur(10px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
          <SettingsPanel
            rate={playback.rate}
            onRate={playback.setRate}
            volume={playback.volume}
            onVolume={playback.setVolume}
            voiceURI={playback.voiceURI}
            onVoiceURI={playback.setVoiceURI}
            voices={playback.voices}
            voiceAvailable={playback.voiceAvailable}
            speechSupported={playback.speechSupported}
            descriptionsOn={playback.descriptionsOn}
            onDescriptionsOn={playback.setDescriptionsOn}
            narration={playback.narration}
            onNarration={playback.setNarration}
            language={languageName(lesson?.language ?? 'auto')}
            highContrast={highContrast}
            onHighContrast={setHighContrast}
            speaking={Boolean(playback.speaking)}
            onTestVoice={() =>
              void playback.speakText('This is how Aster will describe what is on screen.')
            }
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
          {lesson && (
            <Timeline
              descriptions={lesson.descriptions}
              time={playback.time}
              heardIds={heardIds}
              onSeek={playback.seek}
              onReplay={playback.replay}
            />
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20, filter: 'blur(10px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
          <div className="panel flex gap-1 rounded-full p-1" role="tablist" aria-label="Assistant">
            {[
              { id: 'tutor' as const, label: 'Tutor', icon: ChatIcon },
              { id: 'practice' as const, label: 'Practice', icon: TargetIcon },
            ].map((entry) => (
              <button
                key={entry.id}
                role="tab"
                aria-selected={tab === entry.id}
                onClick={() => setTab(entry.id)}
                className={cn(
                  'relative flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-colors',
                  tab === entry.id ? 'text-ground' : 'text-ink-soft hover:text-ink'
                )}
              >
                {tab === entry.id && (
                  <motion.span
                    layoutId="assistant-tab"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-ink"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <entry.icon className="h-4 w-4" />
                  {entry.label}
                  {entry.id === 'practice' && practiceCount > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-[11px]',
                        tab === 'practice' ? 'bg-ground/20' : 'bg-white/[0.08] text-ink-soft'
                      )}
                    >
                      {practiceCount}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -14, filter: 'blur(8px)' }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              {tab === 'tutor' ? (
                <TutorPanel
                  time={playback.time}
                  nearest={nearest}
                  asked={asked}
                  handleRef={tutorRef}
                  videoId={live ? loader.videoId : null}
                  onAsk={(question) => {
                    setAsked((prev) => [...prev, question]);
                    announce('Answer ready');
                  }}
                  onSpeak={(text) => void playback.speakText(text)}
                />
              ) : (
                <PracticeSheet
                  heard={playback.heard}
                  asked={asked}
                  all={lesson?.descriptions ?? []}
                  videoId={live ? loader.videoId : null}
                  speak={(text) => playback.speakText(text)}
                  onSeek={(seconds) => {
                    playback.seek(seconds);
                    setTab('tutor');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </motion.div>
        </div>
      </main>

      <ShortcutsDialog open={showShortcuts} onClose={() => setShowShortcuts(false)} />
      <SearchDialog
        open={showSearch}
        initialQuery={searchQuery}
        onClose={() => {
          setShowSearch(false);
          setSearchQuery('');
        }}
        onPick={(url) => {
          setShowSearch(false);
          setSearchQuery('');
          void loader.load(url);
        }}
      />
    </div>
  );
}

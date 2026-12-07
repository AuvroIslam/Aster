'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, type WireDescription, type WireTimeline } from '@/lib/api';
import type { Description, Lesson, VisualKind } from '@/lib/types';

export type LessonPhase = 'idle' | 'loading' | 'processing' | 'ready' | 'error';

export interface LessonProgress {
  percent: number;
  step: string;
}

/** The server may not name a visual kind; infer one so the UI can pick an icon. */
function inferKind(description: WireDescription): VisualKind {
  const declared = description.visualType?.toLowerCase();
  if (declared && ['code', 'terminal', 'diagram', 'graph', 'formula', 'slide'].includes(declared)) {
    return declared as VisualKind;
  }

  const text = (description.description ?? '').toLowerCase();
  if (/\bterminal\b|\bconsole\b|\bcommand\b|\boutput\b/.test(text)) return 'terminal';
  if (/\bcode\b|\bfunction\b|\bvariable\b|\bsyntax\b/.test(text)) return 'code';
  if (/\bgraph\b|\bplot\b|\bchart\b|\baxis\b/.test(text)) return 'graph';
  if (/\bformula\b|\bequation\b/.test(text)) return 'formula';
  if (/\bslide\b|\btitle\b/.test(text)) return 'slide';
  return 'diagram';
}

/**
 * Concepts drive the practice set, so every description needs one. When the
 * model does not supply it, fall back to the opening clause of the description
 * — imperfect, but it keeps gap-driven practice working on real videos.
 */
function conceptFor(description: WireDescription): string {
  if (description.concept?.trim()) return description.concept.trim();
  const text = description.description ?? '';
  const firstClause = text.split(/[,.;:]/)[0] || text;
  return firstClause.trim().slice(0, 60).toLowerCase();
}

/**
 * Translates one wire moment into the shape the UI works in. This is the only
 * place the server's field names (`description`, `visualType`) are read — see
 * `WireDescription` for why they differ. The server emits no stable id, so one
 * is derived from the timestamp, which is unique within a timeline.
 */
function toDescription(wire: WireDescription, index: number): Description {
  return {
    id: `d${index}-${Math.round(wire.time * 100)}`,
    time: wire.time,
    mode: wire.mode ?? 'brief',
    kind: inferKind(wire),
    text: wire.description ?? '',
    confidence: wire.confidence ?? 0.9,
    concept: conceptFor(wire),
  };
}

export function toLesson(timeline: WireTimeline, meta: {
  title: string;
  channel: string;
  duration: number;
}): Lesson {
  return {
    id: timeline.videoId,
    title: meta.title,
    channel: meta.channel,
    duration: meta.duration,
    // `language` is a descriptor object on the wire; the UI wants the bare code
    // it can hand to a speech voice.
    language: timeline.language?.code ?? 'auto',
    consideredMoments: timeline.stats?.candidates ?? 0,
    descriptions: (timeline.descriptions ?? []).map(toDescription),
  };
}

/**
 * A video still being described on the server after the learner moved on to a
 * ready lesson. The server job keeps running either way; this is only the page
 * keeping an eye on it so it can say when the lesson is ready.
 */
export interface BackgroundLesson {
  url: string;
  title: string;
  jobId: string;
  status: 'running' | 'done' | 'error';
  percent: number;
}

/**
 * Loads a YouTube URL end to end: metadata, then the description timeline as a
 * background job with progress. Processing is front-loaded and cached server
 * side, so a second viewing of the same video returns almost immediately.
 */
export function useLesson() {
  const [phase, setPhase] = useState<LessonPhase>('idle');
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [progress, setProgress] = useState<LessonProgress>({ percent: 0, step: '' });
  const [error, setError] = useState<string | null>(null);
  // The server's machine-readable code, so the UI can tell routine
  // housekeeping (expired cookies) from something actually broken.
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [background, setBackground] = useState<BackgroundLesson | null>(null);

  // `load` reads the latest percent when handing a job to the background,
  // without being rebuilt on every progress tick.
  const progressRef = useRef(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backgroundPollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /*
   * Every load gets its own number, and every await checks it is still the
   * newest. A single shared "cancelled" flag is not enough: the next load
   * resets it, and an older load still waiting on the network would carry on
   * and overwrite the newer lesson.
   */
  const loadIdRef = useRef(0);
  // The job in the foreground right now, so a switch can hand it to the background.
  const currentRef = useRef<{ url: string; title: string; jobId: string } | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) clearTimeout(pollRef.current);
    pollRef.current = null;
  }, []);

  const stopBackgroundPolling = useCallback(() => {
    if (backgroundPollRef.current) clearTimeout(backgroundPollRef.current);
    backgroundPollRef.current = null;
  }, []);

  useEffect(
    () => () => {
      loadIdRef.current++;
      stopPolling();
      stopBackgroundPolling();
    },
    [stopPolling, stopBackgroundPolling]
  );

  /** Watches a job the learner has stepped away from, slowly. */
  const watchInBackground = useCallback(
    (job: { url: string; title: string; jobId: string }, percent: number) => {
      stopBackgroundPolling();
      setBackground({ ...job, status: 'running', percent });

      const tick = async () => {
        try {
          const status = await api.jobStatus(job.jobId);
          const next: BackgroundLesson['status'] =
            status.status === 'done' ? 'done' : status.status === 'error' ? 'error' : 'running';
          setBackground((current) =>
            current?.jobId === job.jobId
              ? { ...current, status: next, percent: Math.round(status.percent ?? current.percent) }
              : current
          );
          if (next === 'running') backgroundPollRef.current = setTimeout(tick, 4000);
        } catch {
          // A blip in the connection is not a verdict on the job; try again later.
          backgroundPollRef.current = setTimeout(tick, 8000);
        }
      };
      backgroundPollRef.current = setTimeout(tick, 4000);
    },
    [stopBackgroundPolling]
  );

  const dismissBackground = useCallback(() => {
    stopBackgroundPolling();
    setBackground(null);
  }, [stopBackgroundPolling]);

  const load = useCallback(
    async (url: string) => {
      const id = ++loadIdRef.current;
      const stale = () => id !== loadIdRef.current;

      // Switching away mid-processing does not throw the work away: the server
      // finishes it regardless, and the page keeps watching it.
      const leaving = currentRef.current;
      currentRef.current = null;
      if (leaving && leaving.url !== url) {
        watchInBackground(leaving, progressRef.current.percent);
      }

      stopPolling();
      setError(null);
      setErrorCode(null);
      setLesson(null);
      setPhase('loading');
      setProgress({ percent: 0, step: 'Reading the video' });

      try {
        const info = await api.videoInfo(url);
        if (stale()) return;

        // Opening the video that was waiting in the background brings it forward.
        setBackground((current) => {
          if (current && (current.url === url || current.url.includes(info.videoId))) {
            stopBackgroundPolling();
            return null;
          }
          return current;
        });

        setVideoId(info.videoId);
        setPhase('processing');
        setProgress({ percent: 5, step: 'Understanding the lesson' });

        const { jobId } = await api.startProcessing(url);
        if (stale()) return;
        currentRef.current = { url, title: info.title, jobId };

        const poll = async () => {
          if (stale()) return;

          try {
            const status = await api.jobStatus(jobId);
            if (stale()) return;

            if (status.status === 'error') {
              currentRef.current = null;
              setError(status.error?.message ?? 'Processing failed.');
              setErrorCode(status.error?.code ?? null);
              setPhase('error');
              return;
            }

            setProgress({
              // `percent` is already 0–100; `message` is the readable line,
              // `stage` only a slug.
              percent: Math.round(status.percent ?? 0) || 10,
              step: status.message ?? status.stage ?? 'Describing what matters',
            });

            if (status.status === 'done' && status.result) {
              currentRef.current = null;
              setLesson(
                toLesson(status.result, {
                  title: info.title,
                  channel: info.channel ?? info.uploader ?? '',
                  duration: info.duration,
                })
              );
              setPhase('ready');
              return;
            }

            pollRef.current = setTimeout(poll, 1500);
          } catch (err) {
            if (stale()) return;
            currentRef.current = null;
            setError(err instanceof ApiError ? err.message : 'Lost contact with the server.');
            setErrorCode(err instanceof ApiError ? (err.code ?? null) : null);
            setPhase('error');
          }
        };

        void poll();
      } catch (err) {
        if (stale()) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'Could not reach the Aster server. Is it running on port 5174?'
        );
        setErrorCode(err instanceof ApiError ? (err.code ?? null) : null);
        setPhase('error');
      }
    },
    [stopPolling, stopBackgroundPolling, watchInBackground]
  );

  const clear = useCallback(() => {
    loadIdRef.current++;
    currentRef.current = null;
    stopPolling();
    setPhase('idle');
    setLesson(null);
    setVideoId(null);
    setError(null);
    setErrorCode(null);
  }, [stopPolling]);

  return {
    phase,
    lesson,
    videoId,
    progress,
    error,
    errorCode,
    background,
    load,
    clear,
    dismissBackground,
  };
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerBridge } from './use-playback';

/* Minimal shape of the bits of the IFrame API we actually use. */
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  loadVideoById(id: string): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (el: HTMLElement | string, opts: Record<string, unknown>) => YTPlayer;
      PlayerState: { PLAYING: number; PAUSED: number; ENDED: number; BUFFERING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<void> | null = null;

/** Loads the IFrame API once per page, however many players ask for it. */
function loadApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<void>((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    document.head.appendChild(script);
  });

  return apiPromise;
}

/**
 * Wraps a YouTube iframe as a `PlayerBridge`.
 *
 * The iframe is `aria-hidden` and keyboard-disabled: focus must never fall into
 * a player a blind learner cannot navigate. Everything meaningful is exposed by
 * Aster's own controls instead.
 */
export function useYouTube({
  videoId,
  onStateChange,
}: {
  videoId: string | null;
  onStateChange?: (playing: boolean) => void;
}) {
  /**
   * A callback ref backed by state, not a plain `useRef`.
   *
   * The lesson view mounts inside an `AnimatePresence mode="wait"`, so the host
   * node does not exist at the moment `videoId` arrives — the outgoing view is
   * still animating away. A `useRef` would be null on that pass and the effect,
   * keyed only on `videoId`, would never run again. Holding the node in state
   * makes its arrival its own trigger.
   */
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null);
  const hostRef = useCallback((node: HTMLDivElement | null) => setHostEl(node), []);
  const playerRef = useRef<YTPlayer | null>(null);
  /** A video asked for before the player was ready to be told about it. */
  const pendingVideo = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);

  const stateHandler = useRef(onStateChange);
  stateHandler.current = onStateChange;

  useEffect(() => {
    if (!videoId || !hostEl) return;

    let cancelled = false;

    void loadApi().then(() => {
      if (cancelled || !window.YT) return;

      // Re-use the existing player when only the video changed. Its methods
      // only exist once the API says it is ready, and a second lesson can be
      // asked for before that — by voice, in a couple of seconds — so the id
      // waits its turn rather than throwing.
      if (playerRef.current) {
        if (typeof playerRef.current.loadVideoById === 'function') {
          playerRef.current.loadVideoById(videoId);
        } else {
          pendingVideo.current = videoId;
        }
        return;
      }

      playerRef.current = new window.YT.Player(hostEl, {
        videoId,
        // Without these the API stamps its default 640×390 onto the iframe as
        // width/height attributes, which beat the CSS box it sits in.
        width: '100%',
        height: '100%',
        playerVars: {
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
        },
        events: {
          onReady: (event: { target: YTPlayer }) => {
            if (cancelled) return;
            setReady(true);
            setDuration(event.target.getDuration());

            // A lesson asked for while the player was still starting up.
            if (pendingVideo.current) {
              const next = pendingVideo.current;
              pendingVideo.current = null;
              event.target.loadVideoById(next);
            }
            // Autoplay policies can start the video muted without asking. Read
            // the real state back, so the speaker control tells the truth about
            // whether there is any sound.
            setMuted(event.target.isMuted());

            // The API discarded the host element, and with it the attributes
            // that kept the player out of the tab order. Re-apply them to the
            // iframe itself: focus must never land in a player a blind learner
            // cannot drive, and an aria-hidden node that can still take focus
            // is exactly the trap that creates.
            const iframe = event.target.getIframe?.();
            if (iframe) {
              iframe.setAttribute('tabindex', '-1');
              iframe.setAttribute('aria-hidden', 'true');
              iframe.setAttribute('title', 'Lesson video, controlled by Aster');
            }
          },
          onStateChange: (event: { data: number }) => {
            const YT = window.YT;
            if (!YT) return;
            if (event.data === YT.PlayerState.PLAYING) stateHandler.current?.(true);
            if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.ENDED) {
              stateHandler.current?.(false);
            }
            if (playerRef.current) setDuration(playerRef.current.getDuration());
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [videoId, hostEl]);

  useEffect(
    () => () => {
      playerRef.current?.destroy();
      playerRef.current = null;
    },
    []
  );

  const bridge: PlayerBridge = {
    play: () => playerRef.current?.playVideo(),
    pause: () => playerRef.current?.pauseVideo(),
    seekTo: (seconds) => playerRef.current?.seekTo(seconds, true),
    getTime: () => playerRef.current?.getCurrentTime() ?? 0,
  };

  const toggleMute = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) {
      player.unMute();
      setMuted(false);
    } else {
      player.mute();
      setMuted(true);
    }
  }, []);

  return { hostRef, bridge: ready ? bridge : null, ready, duration, muted, toggleMute };
}

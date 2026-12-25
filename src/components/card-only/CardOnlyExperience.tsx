"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { EnvelopeScene } from "@/components/envelope/EnvelopeScene";
import type { CardHandle } from "@/components/ChristmasCard3D";
import { CARD_ASSETS } from "@/lib/cardAssets";
import { publicAsset } from "@/lib/publicPath";

let cardScenePromise: Promise<typeof import("@/components/ChristmasCard3D")> | null = null;
function loadCardScene() {
  cardScenePromise ??= import("@/components/ChristmasCard3D");
  return cardScenePromise;
}
const ChristmasCard3D = lazy(async () => ({ default: (await loadCardScene()).ChristmasCard3D }));

const TEMPLATE = "forest-letter" as const;
const WISH = "Dear 楠楠，\n\n圣诞快乐！\n\n很开心，能在这个冬天认识你。\n原本平常的日子，因为多了一个可以分享的人，也变得有趣了许多。\n\n想和你一起看看冬天的雪，听喜欢的音乐，走一走有灯光的街道。\n\n未来还有很多未知，但我很期待，那些平凡又温暖的小事里，能有你的参与。\n\n愿这个冬天有雪、有暖意，也愿你的每一天，都有好心情。\n\n很高兴，这个冬天遇见你。";
const FONT_FAMILIES = {
  serif: '\"Noto Serif SC\", \"Source Han Serif SC\", \"Songti SC\", \"STSong\", \"SimSun\", Georgia, serif',
  sans: '\"Noto Sans SC\", \"Source Han Sans SC\", \"PingFang SC\", \"Microsoft YaHei\", system-ui, sans-serif',
} as const;

type GiftScene = "globe" | "tree";
type MusicTrack = "letter" | "globe" | "tree";

const MUSIC_TRACKS: Record<MusicTrack, string> = {
  letter: "/audio/soft-light.mp3",
  globe: "/audio/winter-ambient.mp3",
  tree: "/audio/christmas-ambient.mp3",
};
const MUSIC_PLAYBACK_RATES: Record<MusicTrack, number> = {
  // A subtle lift keeps the main greeting track warm without feeling sleepy.
  letter: 1.1,
  globe: 1,
  tree: 1,
};
const MUSIC_CROSSFADE_MS = 720;
const MUSIC_VOLUME = 0.26;

const GIFT_SCENES: Record<GiftScene, { title: string; hint: string; src: string }> = {
  globe: { title: "冬日水晶球", hint: "点击打开", src: "/gifts/christmas-globe.html" },
  tree: { title: "极光星尘圣诞树", hint: "点击点亮", src: "/gifts/christmas-tree-threejs.html?v=mobile-side-controls-2" },
};

export function CardOnlyExperience() {
  const [stage, setStage] = useState<"envelope" | "card">("envelope");
  const [open, setOpen] = useState(false);
  // Sans is easier to read on a small phone screen. The picker still lets the
  // recipient switch back to the serif treatment when viewing on desktop.
  const [font, setFont] = useState<keyof typeof FONT_FAMILIES>("sans");
  const [cardReady, setCardReady] = useState(false);
  const [cardSettled, setCardSettled] = useState(false);
  const [giftScene, setGiftScene] = useState<GiftScene | null>(null);
  const [giftClosing, setGiftClosing] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const giftCloseTimer = useRef<number | null>(null);
  const cardOpenRef = useRef(false);
  const musicMutedRef = useRef(false);
  const selectedMusicRef = useRef<MusicTrack | null>(null);
  const musicPlayingRef = useRef<Record<MusicTrack, boolean>>({ letter: false, globe: false, tree: false });
  const musicFadeFrame = useRef<number | null>(null);
  const musicTransitionRef = useRef(0);
  const cardHandleRef = useRef<CardHandle | null>(null);
  const cardSettledRef = useRef(false);
  const musicRefs = useRef<Record<MusicTrack, HTMLAudioElement | null>>({ letter: null, globe: null, tree: null });

  // Warm the card code and its artwork while the envelope is being viewed.
  // Lightweight module/image work starts immediately; heavier relief downloads
  // wait for a short idle window so the envelope keeps its first frame smooth.
  useEffect(() => {
    let cancelled = false;
    // Fetch and parse the card scene immediately. Dynamic imports are fetched
    // without blocking the first envelope paint, and starting them here gives
    // a phone the whole envelope animation to finish the network work.
    void loadCardScene().catch(() => undefined);
    void import("@/lib/cardBakes")
      .then(({ loadCoverImage }) => loadCoverImage(CARD_ASSETS[TEMPLATE].coverSrc))
      .catch(() => undefined);

    const preloadHeavyArtwork = () => {
      if (cancelled) return;
      void import("@/lib/ensureSurfaces")
        .then(({ ensureSurfaces }) => ensureSurfaces(TEMPLATE))
        .catch(() => undefined);
    };
    const browser = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (browser.requestIdleCallback) {
      const idleId = browser.requestIdleCallback(preloadHeavyArtwork, { timeout: 800 });
      return () => {
        cancelled = true;
        browser.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(preloadHeavyArtwork, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Mobile browsers only grant audio playback to a real user gesture. Retry
  // the currently selected track on the next touch while a scene is settling.
  const startAudio = useCallback((audio: HTMLAudioElement, reset = false) => {
    // Metadata-only preload is intentional for the first page load. Once a
    // track is selected, promote it to auto so mobile Safari begins fetching
    // the actual audio instead of waiting for another scene change.
    audio.preload = "auto";
    if (reset) {
      try {
        audio.currentTime = 0;
      } catch {
        // A media element can reject seeking before its metadata arrives.
      }
    }
    // Call play directly in the user's pointer/click event. Calling load and
    // then play from a rejection handler can lose that user activation on
    // iOS, so a failed request is retried on the next real interaction.
    return audio.play();
  }, []);

  const resumeSelectedMusic = useCallback(() => {
    if (musicMutedRef.current) return;
    // On the envelope there is no selected scene yet. Use the letter track as
    // the unlock track so the first tap on the wax seal also unlocks audio on
    // iOS and Android browsers.
    const track = selectedMusicRef.current ?? "letter";
    const target = track ? musicRefs.current[track] : null;
    if (!target || (musicPlayingRef.current[track] && !target.paused)) return;
    target.volume = Math.max(target.volume, 0.001);
    void startAudio(target, target.paused)
      .then(() => { musicPlayingRef.current[track] = true; })
      .catch(() => undefined);
  }, [startAudio]);

  const fadeMusicTo = useCallback((track: MusicTrack | null) => {
    if (musicFadeFrame.current !== null) window.cancelAnimationFrame(musicFadeFrame.current);
    const transition = musicTransitionRef.current + 1;
    musicTransitionRef.current = transition;
    const entries = Object.entries(musicRefs.current) as [MusicTrack, HTMLAudioElement | null][];
    const target = track ? musicRefs.current[track] : null;
    const initial = new Map(entries.filter((entry): entry is [MusicTrack, HTMLAudioElement] => entry[1] !== null).map(([, audio]) => [audio, audio.volume]));
    const beginFade = () => {
      // A newer scene selection owns the mixer. An older play promise must not
      // start a stale fade after the reader has already chosen another gift.
      if (musicTransitionRef.current !== transition) {
        if (target && selectedMusicRef.current !== track) {
          target.pause();
          target.volume = 0;
        }
        return;
      }
      const startedAt = performance.now();
      const tick = (now: number) => {
        if (musicTransitionRef.current !== transition) return;
        const progress = Math.min(1, (now - startedAt) / MUSIC_CROSSFADE_MS);
        for (const [, audio] of entries) {
          if (!audio) continue;
          const start = initial.get(audio) ?? 0;
          audio.volume = audio === target ? start + (MUSIC_VOLUME - start) * progress : start * (1 - progress);
        }
        if (progress < 1) {
          musicFadeFrame.current = window.requestAnimationFrame(tick);
          return;
        }
        for (const [, audio] of entries) {
          if (!audio || audio === target) continue;
          audio.pause();
          audio.volume = 0;
        }
        if (target) target.volume = MUSIC_VOLUME;
        musicFadeFrame.current = null;
      };
      musicFadeFrame.current = window.requestAnimationFrame(tick);
    };
    const targetIsPlaying = track !== null && target !== null && musicPlayingRef.current[track] && !target.paused;
    if (!target || targetIsPlaying) {
      beginFade();
      return;
    }

    target.volume = 0;
    initial.set(target, 0);
    void startAudio(target, target.paused)
      .then(() => {
        if (track) musicPlayingRef.current[track] = true;
        beginFade();
      })
      .catch(() => {
        // Keep the previous song audible if the new file is still blocked by
        // the browser. The next real touch retries the selected track.
        if (musicTransitionRef.current !== transition) return;
        if (track && target.paused) musicPlayingRef.current[track] = false;
        target.volume = 0;
        for (const [, audio] of entries) {
          if (audio && audio !== target && !audio.paused) audio.volume = MUSIC_VOLUME;
        }
      });
  }, [startAudio]);

  const selectMusic = useCallback((track: MusicTrack | null) => {
    const alreadySelected = selectedMusicRef.current === track;
    selectedMusicRef.current = track;
    if (musicMutedRef.current) return;

    // Gift entries ask for playback on pointerdown and again on click. The
    // second call is a useful retry on mobile browsers if the first play was
    // rejected while media was loading, but it must not restart a track that
    // has already begun playing.
    const target = track ? musicRefs.current[track] : null;
    const targetIsPlaying = track !== null && target !== null && musicPlayingRef.current[track] && !target.paused;
    if (alreadySelected && targetIsPlaying) return;
    fadeMusicTo(track);
  }, [fadeMusicTo]);

  const toggleMusic = useCallback(() => {
    const muted = !musicMutedRef.current;
    musicMutedRef.current = muted;
    setMusicMuted(muted);
    fadeMusicTo(muted ? null : selectedMusicRef.current);
  }, [fadeMusicTo]);

  const toggleCard = useCallback(() => {
    const nextOpen = !cardOpenRef.current;
    cardOpenRef.current = nextOpen;
    setOpen(nextOpen);
    if (!nextOpen) {
      cardSettledRef.current = false;
      setCardSettled(false);
    }
    selectMusic(nextOpen ? "letter" : null);
  }, [selectMusic]);

  const handleOpenProgress = useCallback((progress: number) => {
    const settled = progress >= 0.98;
    if (settled === cardSettledRef.current) return;
    cardSettledRef.current = settled;
    setCardSettled(settled);
  }, []);

  // Keep the two gift buttons attached to the projected inside pages. The 3D
  // card changes size and perspective on phones, so fixed viewport coordinates
  // would make them drift outside the paper.
  type EntryProjection = { left: number; top: number; width: number; height: number; matrix: [number, number, number, number]; opacity: number };
  const [giftLayout, setGiftLayout] = useState<{
    globe: EntryProjection;
    tree: EntryProjection;
  } | null>(null);
  const giftLayoutRef = useRef<typeof giftLayout>(null);

  useEffect(() => {
    if (stage !== "card" || !open || !cardSettled || giftScene) {
      giftLayoutRef.current = null;
      setGiftLayout(null);
      return;
    }
    let frame = 0;
    let last = 0;
    const update = (now: number) => {
      if (now - last > 50) {
        const handle = cardHandleRef.current;
        // Keep the entrances in the paper's lower margins. The letter body and
        // signature occupy the upper 90% of the right page, so the tabs stay
        // readable without covering the message while still following the 3D
        // page projection.
        // Both gift entrances sit together beneath the wreath on the left page.
        // Keeping them on one face makes the spread feel balanced and lets the
        // two tabs share exactly the same projected height and visual weight.
        const globeFace = handle?.projectFace("inside-left", { x0: 0.10, y0: 0.82, x1: 0.46, y1: 0.93 });
        const treeFace = handle?.projectFace("inside-left", { x0: 0.54, y0: 0.82, x1: 0.90, y1: 0.93 });
        if (globeFace && treeFace) {
          const projectEntry = (points: { x: number; y: number }[]): EntryProjection => {
            const [p0, p1, , p3] = points;
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const ex = p3.x - p0.x;
            const ey = p3.y - p0.y;
            const width = Math.max(1, Math.hypot(dx, dy));
            const height = Math.max(1, Math.hypot(ex, ey));
            const edgeOn = Math.min(1, Math.max(0, (width - 20) / 105));
            return {
              left: p0.x,
              top: p0.y,
              width,
              height,
              matrix: [dx / width, dy / width, ex / height, ey / height],
              opacity: edgeOn,
            };
          };
          const globeRaw = projectEntry(globeFace);
          const treeRaw = projectEntry(treeFace);
          // The card plane has a tiny perspective slope from left to right.
          // Share one screen-space baseline, size and tilt so the two tabs read
          // as a matched pair instead of appearing one pixel row above the
          // other.
          const sharedTop = (globeRaw.top + treeRaw.top) / 2;
          const sharedWidth = (globeRaw.width + treeRaw.width) / 2;
          const sharedHeight = (globeRaw.height + treeRaw.height) / 2;
          const sharedMatrix = globeRaw.matrix.map((value, index) => (value + treeRaw.matrix[index]) / 2) as EntryProjection["matrix"];
          const next = {
            globe: { ...globeRaw, top: sharedTop, width: sharedWidth, height: sharedHeight, matrix: sharedMatrix },
            tree: { ...treeRaw, top: sharedTop, width: sharedWidth, height: sharedHeight, matrix: sharedMatrix },
          };
          const previous = giftLayoutRef.current;
          const changed = (a: EntryProjection, b: EntryProjection) => Math.abs(a.left - b.left) > 0.5 || Math.abs(a.top - b.top) > 0.5 || Math.abs(a.width - b.width) > 0.5 || Math.abs(a.height - b.height) > 0.5 || Math.abs(a.matrix[0] - b.matrix[0]) > 0.01 || Math.abs(a.matrix[1] - b.matrix[1]) > 0.01 || Math.abs(a.matrix[2] - b.matrix[2]) > 0.01 || Math.abs(a.matrix[3] - b.matrix[3]) > 0.01 || Math.abs(a.opacity - b.opacity) > 0.02;
          if (!previous || changed(previous.globe, next.globe) || changed(previous.tree, next.tree)) {
            giftLayoutRef.current = next;
            setGiftLayout(next);
          }
        }
        last = now;
      }
      frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, [stage, open, cardSettled, giftScene]);

  const closeGift = useCallback(() => {
    if (giftCloseTimer.current !== null) window.clearTimeout(giftCloseTimer.current);
    setGiftClosing(true);
    // Returning from either gift always restores the card's main atmosphere.
    // Start the fade immediately so the closing animation and music transition
    // feel like one continuous movement.
    selectMusic(cardOpenRef.current ? "letter" : null);
    giftCloseTimer.current = window.setTimeout(() => {
      setGiftScene(null);
      setGiftClosing(false);
      giftCloseTimer.current = null;
    }, 320);
  }, [selectMusic]);

  useEffect(() => {
    if (!giftScene) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeGift();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [giftScene, closeGift]);

  useEffect(() => () => {
    if (giftCloseTimer.current !== null) window.clearTimeout(giftCloseTimer.current);
    if (musicFadeFrame.current !== null) window.cancelAnimationFrame(musicFadeFrame.current);
    musicTransitionRef.current += 1;
    for (const audio of Object.values(musicRefs.current)) audio?.pause();
  }, []);

  return (
    <main className="card-experience" aria-label="冬日来信" onPointerDownCapture={(event) => {
        // Gift buttons start their own track in pointerdown, which is the most
        // reliable mobile user gesture. Do not resume the letter track first.
        const target = event.target as HTMLElement;
        if (!target.closest("[data-music-track]")) resumeSelectedMusic();
      }}>
      <audio ref={(node) => { musicRefs.current.letter = node; if (node) node.playbackRate = MUSIC_PLAYBACK_RATES.letter; }} onPlaying={() => { musicPlayingRef.current.letter = true; }} onPause={() => { musicPlayingRef.current.letter = false; }} src={publicAsset(MUSIC_TRACKS.letter)} loop preload="metadata" />
      <audio ref={(node) => { musicRefs.current.globe = node; if (node) node.playbackRate = MUSIC_PLAYBACK_RATES.globe; }} onPlaying={() => { musicPlayingRef.current.globe = true; }} onPause={() => { musicPlayingRef.current.globe = false; }} src={publicAsset(MUSIC_TRACKS.globe)} loop preload="metadata" />
      <audio ref={(node) => { musicRefs.current.tree = node; if (node) node.playbackRate = MUSIC_PLAYBACK_RATES.tree; }} onPlaying={() => { musicPlayingRef.current.tree = true; }} onPause={() => { musicPlayingRef.current.tree = false; }} src={publicAsset(MUSIC_TRACKS.tree)} loop preload="metadata" />
      <header className="experience-header">
        <div className="wordmark"><span aria-hidden="true">✦</span> 冬日来信</div>
        <label className="font-picker">
          <span>字体</span>
          <select aria-label="贺卡字体" value={font} onChange={(event) => setFont(event.target.value as keyof typeof FONT_FAMILIES)}>
            <option value="serif">宋体</option>
            <option value="sans">黑体</option>
          </select>
        </label>
        <button className="music-control" type="button" onClick={toggleMusic} aria-label={musicMuted ? "打开背景音乐" : "关闭背景音乐"} aria-pressed={!musicMuted} title={musicMuted ? "打开音乐" : "关闭音乐"}>
          {musicMuted ? "♫×" : "♫"}
        </button>
        <button
          className="quiet-control"
          type="button"
          onClick={() => {
            if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
            else void document.exitFullscreen?.();
          }}
          aria-label="进入或退出全屏"
          title="全屏"
        >
          ⛶
        </button>
      </header>

      <div
        key={stage}
        className="scene-canvas"
        aria-label={stage === "envelope" ? "圣诞信封" : "3D 圣诞贺卡"}
      >
        {stage === "envelope" ? (
          <EnvelopeScene
            key="letter-envelope"
            mode="open"
            envelopeColor="ivory"
            seal={{ color: "red", stamp: "star" }}
            coverSrc={CARD_ASSETS[TEMPLATE].coverSrc}
            templateId={TEMPLATE}
            paper="cold-press"
            onBreak={() => {
              // The seal break is a genuine touch event, so it is the most
              // reliable place to unlock audio on mobile Safari.
              selectMusic("letter");
              void loadCardScene().catch(() => undefined);
            }}
            onOpened={() => setStage("card")}
          />
        ) : (
          <>
            <Suspense fallback={null}>
              <ChristmasCard3D
                key="forest-card"
                templateId={TEMPLATE}
                message={WISH}
                signature="吴豪"
                fontFamily={FONT_FAMILIES[font]}
                prebakeOtherCards={false}
                isOpen={open}
                isPaused={giftScene !== null}
                flyIn={false}
                handleRef={cardHandleRef}
                onFirstFrame={() => setCardReady(true)}
                onOpenProgress={handleOpenProgress}
                onToggleOpen={toggleCard}
              />
            </Suspense>
            {!cardReady && (
              <button
                type="button"
                className="card-poster"
                aria-label="打开贺卡"
                onClick={toggleCard}
              >
                <img src={CARD_ASSETS[TEMPLATE].coverSrc} alt="" />
                <span className="card-poster-sheen" />
              </button>
            )}
          </>
        )}
      </div>

      {stage === "card" && open && cardSettled && giftLayout && !giftScene && (
        <>
          <aside className="gift-entries" aria-label="另外两份圣诞礼物">
            <button
              type="button"
              className="gift-entry gift-entry-globe"
              data-music-track="globe"
              style={{
                left: giftLayout.globe.left,
                top: giftLayout.globe.top,
                width: giftLayout.globe.width,
                height: giftLayout.globe.height,
                opacity: giftLayout.globe.opacity,
                transform: `matrix(${giftLayout.globe.matrix.join(",")})`,
                transformOrigin: "top left",
                pointerEvents: giftLayout.globe.opacity > 0.28 ? "auto" : "none",
              }}
              onPointerDown={() => selectMusic("globe")}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") selectMusic("globe");
              }}
              onClick={() => { selectMusic("globe"); setGiftClosing(false); setGiftScene("globe"); }}
            >
              <span className="gift-medallion gift-medallion-globe" aria-hidden="true">❄</span>
              <span className="gift-entry-copy">
                <span className="gift-entry-kicker">一份冬日小景</span>
                <strong>冬日水晶球</strong>
                <small>点击打开</small>
              </span>
            </button>
            <button
              type="button"
              className="gift-entry gift-entry-tree"
              data-music-track="tree"
              style={{
                left: giftLayout.tree.left,
                top: giftLayout.tree.top,
                width: giftLayout.tree.width,
                height: giftLayout.tree.height,
                opacity: giftLayout.tree.opacity,
                transform: `matrix(${giftLayout.tree.matrix.join(",")})`,
                transformOrigin: "top left",
                pointerEvents: giftLayout.tree.opacity > 0.28 ? "auto" : "none",
              }}
              onPointerDown={() => selectMusic("tree")}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") selectMusic("tree");
              }}
              onClick={() => { selectMusic("tree"); setGiftClosing(false); setGiftScene("tree"); }}
            >
              <span className="gift-medallion gift-medallion-tree" aria-hidden="true">✦</span>
              <span className="gift-entry-copy">
                <span className="gift-entry-kicker">为你点亮</span>
                <strong>极光星尘树</strong>
                <small>点击点亮</small>
              </span>
            </button>
          </aside>
          <div className="experience-caption" aria-live="polite">
            {!cardReady ? "封面已经送达，轻点它就能打开" : open ? "轻点贺卡内页，慢慢合上这份祝福" : "点一下封面，打开给楠楠的贺卡"}
          </div>
        </>
      )}

      <nav className="card-dock" aria-label="礼物进度">
        {stage === "card" && (
          <>
            <button type="button" className="dock-action" onClick={toggleCard}>
              {open ? "合上贺卡" : "打开贺卡"}
            </button>
            <button
              type="button"
              className="dock-action"
              onClick={() => {
                setCardReady(false);
                setOpen(false);
                cardOpenRef.current = false;
                cardSettledRef.current = false;
                setCardSettled(false);
                selectMusic(null);
                setStage("envelope");
              }}
            >
              收进信封
            </button>
          </>
        )}
        <span className="dock-current" aria-current="step">✉　贺卡</span>
        <span className="dock-divider" aria-hidden="true" />
        <span className="dock-later">✧　还有两份小礼物</span>
      </nav>

      {giftScene && (
        <div
          className={`gift-overlay${giftClosing ? " is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label={GIFT_SCENES[giftScene].title}
          onClick={(event) => { if (event.target === event.currentTarget) closeGift(); }}
        >
          <section className="gift-window">
            <header className="gift-window-header">
              <div className="gift-window-title">
                <span aria-hidden="true">✦</span>
                <strong>{GIFT_SCENES[giftScene].title}</strong>
                <small>一份圣诞小惊喜</small>
              </div>
              <button type="button" className="gift-close" onClick={closeGift} aria-label="返回贺卡">返回贺卡 <span aria-hidden="true">×</span></button>
            </header>
            <iframe
              key={giftScene}
              className="gift-frame"
              src={publicAsset(GIFT_SCENES[giftScene].src)}
              title={GIFT_SCENES[giftScene].title}
              allow="autoplay; fullscreen; accelerometer; gyroscope; xr-spatial-tracking"
              allowFullScreen
            />
          </section>
        </div>
      )}
    </main>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import { Sparkles, Swords, Target, CircleDot, Hand, ThumbsUp, Camera, Volume2, VolumeX, Shield, Play, Flame } from 'lucide-react';
import { sound } from '../services/soundService';
import { GestureClassifier } from '../services/gestureRecognizer';
import { BRAND, BrandFooter, GenTechBadge, SysolLogo } from './brand/Brand';
import HallOfFame from './expo/HallOfFame';
import { toggleFullscreen } from '../services/expo';
import { Maximize } from 'lucide-react';

declare global {
  interface Window {
    Hands: any;
    Camera: any;
  }
}

export type SelectedGame =
  | 'fruitninja'
  | 'angrybirds'
  | 'starpilot'
  | 'skypop'
  | 'neonrally'
  | 'handduel'
  | 'mathcatch'
  | 'signalrecall'
  | 'palmkeeper';

interface LandingPageProps {
  onSelectGame: (game: SelectedGame) => void;
}

interface GameCardInfo {
  id: SelectedGame;
  title: string;
  tagline: string;
  badge: string;
  badgeColor: string;
  gradient: string;
  icon: string;
  features: string[];
  bannerBg: string;
  buttonClass: string;
  isNew?: boolean;
}

const GAMES: GameCardInfo[] = [
  {
    id: 'fruitninja',
    title: 'Fruit Ninja AR',
    tagline: 'Slice airborne fruits & dodge deadly bombs with your index finger blade!',
    badge: 'NEW AR SLICER',
    badgeColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    gradient: 'from-emerald-500/20 via-teal-500/10 to-transparent hover:border-emerald-400/60',
    icon: '🍉',
    bannerBg: 'bg-gradient-to-br from-emerald-600 to-teal-800',
    buttonClass: 'bg-emerald-500 hover:bg-emerald-400 text-black',
    features: [
      'Katana blade trail via index finger tracking',
      'Fruit halves split along slice angle + juice splatters',
      'Avoid 💣 bombs with 3-life strike system',
      '5 Handcrafted Dojo Levels with Jutsu power-ups (✌️, ✊, 🖐️)'
    ]
  },
  {
    id: 'angrybirds',
    title: 'Angry Birds AR',
    tagline: 'Demolish greedy pig fortresses with parabolic slingshot physics!',
    badge: 'CASCADE COLLAPSE',
    badgeColor: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    gradient: 'from-amber-500/20 via-orange-500/10 to-transparent hover:border-amber-400/60',
    icon: '🎯',
    bannerBg: 'bg-gradient-to-br from-amber-600 to-red-800',
    buttonClass: 'bg-amber-400 hover:bg-amber-300 text-black',
    features: [
      'Realistic structural support & gravity collapse physics',
      'Pinch & pull optical slingshot aiming',
      '5 Bird types: Red Leader, Bomb Bird, Triple Split, Terence',
      '4 Castle Levels with TNT chain reactions'
    ]
  },
  {
    id: 'starpilot',
    title: 'Star Pilot',
    tagline: 'Steer a starfighter with your fingertip through asteroid storms and drone swarms.',
    badge: 'SPACE SHOOTER',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    gradient: '',
    icon: '🚀',
    bannerBg: '',
    buttonClass: 'bg-cyan-400 hover:bg-cyan-300 text-black',
    isNew: true,
    features: [
      'Ship follows your index finger with auto-fire',
      '👌 Pinch to unleash a screen-clearing Nova blast',
      '✊ Fist raises a deflector shield',
      '2-minute mission with waves, power-ups and a survival bonus'
    ]
  },
  {
    id: 'skypop',
    title: 'Sky Pop',
    tagline: 'Pop rising balloons with both hands before the 60-second clock runs out.',
    badge: 'TWO-HAND PARTY',
    badgeColor: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
    gradient: '',
    icon: '🎈',
    bannerBg: '',
    buttonClass: 'bg-pink-400 hover:bg-pink-300 text-black',
    isNew: true,
    features: [
      'Tracks two hands: every fingertip pops',
      'Combo multipliers up to x5',
      'Gold, freeze ❄ and +5s ⏱ balloons',
      'Dodge spiked ✖ balloons or lose a life'
    ]
  },
  {
    id: 'palmkeeper',
    title: 'Palm Keeper',
    tagline: 'Be the goalkeeper! Shots fly out of the screen. Block them with your palms.',
    badge: 'FULL BODY',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    gradient: '',
    icon: '🧤',
    bannerBg: '',
    buttonClass: 'bg-emerald-400 hover:bg-emerald-300 text-black',
    isNew: true,
    features: [
      'Both palms act as goalkeeper gloves',
      'Landing rings show where each shot is heading',
      'Curving shots, double shots and golden balls',
      '90-second shoot-out, 5 goals and you are out'
    ]
  },
  {
    id: 'mathcatch',
    title: 'Math Catch',
    tagline: 'Solve the sum and touch the right answer before it falls.',
    badge: 'BRAIN · MATHS',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    gradient: '',
    icon: '🧮',
    bannerBg: '',
    buttonClass: 'bg-sky-400 hover:bg-sky-300 text-black',
    isNew: true,
    features: [
      'Rest a fingertip on an answer orb to choose it',
      '3 levels: + and −, times tables, ÷ and squares',
      'Speed and streak bonuses',
      'Shows the right answer when you miss'
    ]
  },
  {
    id: 'signalrecall',
    title: 'Signal Recall',
    tagline: 'Watch a sequence of hand signs, then repeat it. One more sign every round.',
    badge: 'BRAIN · MEMORY',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    gradient: '',
    icon: '🧠',
    bannerBg: '',
    buttonClass: 'bg-purple-400 hover:bg-purple-300 text-black',
    isNew: true,
    features: [
      'Five signs: ✊ 🖐️ ✌️ ☝️ 👍',
      'Sequences speed up as they grow',
      'Two lives: a miss replays the sequence',
      'Great for teaching hand-tracking basics'
    ]
  },
  {
    id: 'neonrally',
    title: 'Neon Rally',
    tagline: 'A glowing paddle duel against the Sysol AI. Your hand is the paddle.',
    badge: 'VS AI',
    badgeColor: 'bg-lime-500/20 text-lime-300 border-lime-500/30',
    gradient: '',
    icon: '🏓',
    bannerBg: '',
    buttonClass: 'bg-lime-400 hover:bg-lime-300 text-black',
    isNew: true,
    features: [
      'Paddle mirrors your hand in real time',
      '👌 Pinch on contact for a fiery power smash',
      'Edge hits and hand speed add spin',
      'Adapts to landscape and portrait screens'
    ]
  },
  {
    id: 'handduel',
    title: 'Hand Duel',
    tagline: 'Rock, paper, scissors against an AI that learns your habits.',
    badge: 'GESTURE BATTLE',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    gradient: '',
    icon: '✊',
    bannerBg: '',
    buttonClass: 'bg-amber-400 hover:bg-amber-300 text-black',
    isNew: true,
    features: [
      'Throw ✊ 🖐️ ✌️ on "SHOOT!" in front of the camera',
      'AI predicts your favourite moves',
      'Win streak bonuses, first to 3 rounds',
      'Tap buttons as a no-camera fallback'
    ]
  }
];

export const LandingPage: React.FC<LandingPageProps> = ({ onSelectGame }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [handDetected, setHandDetected] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [detectedGesture, setDetectedGesture] = useState<string>('idle');
  const [hoveredGame, setHoveredGame] = useState<SelectedGame | null>(null);
  const [hoverProgress, setHoverProgress] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // References for gesture tracking & selection timer
  const cardElementsRef = useRef<{ [key in SelectedGame]?: HTMLDivElement | null }>({});
  const hoverStartTimeRef = useRef<{ game: SelectedGame; time: number } | null>(null);
  const lastTriggerTimeRef = useRef<number>(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Initialize MediaPipe Hands for Game Selection
  useEffect(() => {
    let camera: any = null;
    let hands: any = null;
    let isCancelled = false;
    const classifier = new GestureClassifier();

    const initTracking = async () => {
      const video = videoRef.current;
      if (!video || !window.Hands || !window.Camera) return;

      try {
        hands = new window.Hands({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.65,
          minTrackingConfidence: 0.65
        });

        hands.onResults((results: any) => {
          if (isCancelled) return;

          if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            setHandDetected(true);
            const lm = results.multiHandLandmarks[0];

            // Mirrored X for natural interaction
            const screenX = (1 - lm[8].x) * window.innerWidth;
            const screenY = lm[8].y * window.innerHeight;
            setCursorPos({ x: screenX, y: screenY });

            // Hand scrolling: point near the top / bottom edge to scroll the game list.
            const scroller = scrollRef.current;
            if (scroller) {
              const edge = window.innerHeight * 0.14;
              if (screenY > window.innerHeight - edge) scroller.scrollBy({ top: 14 });
              else if (screenY < edge && screenY > 0) scroller.scrollBy({ top: -14 });
            }

            // Same classifier as the games, so signs behave identically everywhere
            const { gesture } = classifier.classify(
              lm,
              window.innerWidth,
              window.innerHeight,
              results.image?.height ? results.image.width / results.image.height : undefined
            );
            const isPinch = gesture === 'pinch';
            const isFist = gesture === 'fist';
            const isThumbsUp = gesture === 'thumbs_up';

            setDetectedGesture(gesture);

            // Test if hand cursor intersects any game card
            let currentHover: SelectedGame | null = null;
            for (const g of GAMES) {
              const el = cardElementsRef.current[g.id];
              if (el) {
                const rect = el.getBoundingClientRect();
                if (
                  screenX >= rect.left &&
                  screenX <= rect.right &&
                  screenY >= rect.top &&
                  screenY <= rect.bottom
                ) {
                  currentHover = g.id;
                  break;
                }
              }
            }

            setHoveredGame(currentHover);

            const now = performance.now();
            if (currentHover) {
              // Instant trigger if player makes pinch, fist, or thumbs_up over card!
              if (
                (isPinch || isFist || isThumbsUp) &&
                now - lastTriggerTimeRef.current > 1500
              ) {
                lastTriggerTimeRef.current = now;
                sound.playVictory();
                onSelectGame(currentHover);
                return;
              }

              // Otherwise charge by hovering over card
              if (!hoverStartTimeRef.current || hoverStartTimeRef.current.game !== currentHover) {
                hoverStartTimeRef.current = { game: currentHover, time: now };
                sound.playSwish(0.8);
                setHoverProgress(0);
              } else {
                const elapsed = now - hoverStartTimeRef.current.time;
                const chargeDuration = 1200; // 1.2s hover
                const pct = Math.min(100, Math.round((elapsed / chargeDuration) * 100));
                setHoverProgress(pct);

                if (pct >= 100 && now - lastTriggerTimeRef.current > 1500) {
                  lastTriggerTimeRef.current = now;
                  sound.playVictory();
                  onSelectGame(currentHover);
                }
              }
            } else {
              hoverStartTimeRef.current = null;
              setHoverProgress(0);
            }
          } else {
            setHandDetected(false);
            setCursorPos(null);
            setHoveredGame(null);
            setHoverProgress(0);
            setDetectedGesture('idle');
          }
        });

        camera = new window.Camera(video, {
          onFrame: async () => {
            if (video && hands && !isCancelled) {
              await hands.send({ image: video });
            }
          },
          width: 640,
          height: 480
        });

        await camera.start();
        setCameraActive(true);
      } catch (err) {
        console.warn('MediaPipe Camera init failed on landing page:', err);
      }
    };

    initTracking();

    return () => {
      isCancelled = true;
      if (camera) camera.stop();
      if (hands) hands.close();
    };
  }, [onSelectGame]);

  const toggleSound = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
  };

  return (
    <div ref={scrollRef} className="w-full h-full relative overflow-y-auto overflow-x-hidden bg-[#0a0d14] text-white select-none">
      {/* Background Hidden Video for tracking */}
      <video ref={videoRef} className="hidden" playsInline muted />

      {/* Cybernetic Ambient Glow Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-cyan-500/10 blur-3xl animate-pulse" />
        <div className="absolute top-1/3 -right-32 w-[30rem] h-[30rem] rounded-full bg-violet-500/10 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-[32rem] h-[32rem] rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:24px_24px] opacity-40" />
      </div>

      {/* FLOATING AR HAND CURSOR */}
      {cursorPos && (
        <div
          className="fixed pointer-events-none z-[100] -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{ left: `${cursorPos.x}px`, top: `${cursorPos.y}px` }}
        >
          <div className="relative flex items-center justify-center">
            {/* Outer Reticle Ring */}
            <div
              className={`w-12 h-12 rounded-full border-2 border-dashed ${
                hoveredGame ? 'border-cyan-400 animate-spin' : 'border-cyan-400'
              } transition-colors duration-200`}
            />

            {/* Inner Core Dot */}
            <div
              className={`absolute w-3.5 h-3.5 rounded-full ${
                hoveredGame ? 'bg-cyan-400 shadow-[0_0_12px_#22d3ee]' : 'bg-cyan-400 shadow-[0_0_10px_#22d3ee]'
              }`}
            />

            {/* Hover Progress Ring */}
            {hoverProgress > 0 && (
              <svg className="absolute w-16 h-16 -rotate-90">
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  stroke="#34d399"
                  strokeWidth="3.5"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * 28}
                  strokeDashoffset={2 * Math.PI * 28 * (1 - hoverProgress / 100)}
                  strokeLinecap="round"
                />
              </svg>
            )}

            {/* Gesture Badge */}
            <div className="absolute -bottom-8 whitespace-nowrap px-2 py-0.5 rounded-full bg-black/80 backdrop-blur-md border border-white/20 text-[10px] font-bold tracking-wider text-cyan-300 shadow-lg">
              {detectedGesture === 'thumbs_up'
                ? '👍 CONFIRM'
                : detectedGesture === 'pinch'
                ? '👌 PINCH SELECT'
                : detectedGesture === 'fist'
                ? '✊ FIST SELECT'
                : '🖐️ POINT / HOVER'}
            </div>
          </div>
        </div>
      )}

      {/* TOP HEADER BAR */}
      <header className="relative z-20 flex items-center justify-between px-4 sm:px-8 py-5 border-b border-white/10 backdrop-blur-md bg-black/30">
        <div className="flex items-center gap-3">
          <h1 className="sr-only">{BRAND.productLine}</h1>
          <SysolLogo size={40} subtitle="Gesture Arcade" />
          <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-slate-300">
            {BRAND.version}
          </span>
          <GenTechBadge className="hidden md:inline-flex ml-2" />
        </div>

        {/* CONTROLS & CAMERA STATUS */}
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs">
            <Camera className={`w-3.5 h-3.5 ${cameraActive ? 'text-cyan-400 animate-pulse' : 'text-gray-400'}`} />
            <span className="font-medium text-gray-300 text-[11px]">
              {cameraActive
                ? handDetected
                  ? 'Hand Tracked'
                  : 'Searching Hand...'
                : 'Connecting Camera...'}
            </span>
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 transition-colors"
            title="Toggle fullscreen (kiosk mode)"
            aria-label="Toggle fullscreen"
          >
            <Maximize className="w-4 h-4" />
          </button>
          <button
            onClick={toggleSound}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 transition-colors"
            title="Toggle Sound"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
          </button>
        </div>
      </header>

      {/* HERO SECTION */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col items-center text-center">
        {/* AR GESTURE INTERACTION BANNER */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-gray-300 mb-6 backdrop-blur-md shadow-inner">
          <Sparkles className="w-4 h-4 text-amber-400 animate-spin" />
          <span>
            <strong className="text-white">Gesture Navigation:</strong> Point at any game to charge it (point at the top / bottom edge to scroll), or <strong className="text-cyan-300">Pinch 👌</strong> / <strong className="text-amber-300">Thumbs Up 👍</strong> to start!
          </span>
        </div>

        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-4 max-w-3xl leading-tight">
          Play {GAMES.length} Games with <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-indigo-300 to-violet-300">
            Nothing but Your Hands
          </span>
        </h2>
        <p className="text-sm sm:text-base text-gray-400 max-w-2xl mb-10">
          No controllers needed. Sysol turns any laptop or phone camera into a motion controller: slice, sling, fly, pop, save goals, solve sums and test your memory.
        </p>

        {/* 3 GAME CARDS GRID */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {GAMES.map((game) => {
            const isHovered = hoveredGame === game.id;
            return (
              <div
                key={game.id}
                ref={(el) => (cardElementsRef.current[game.id] = el)}
                onClick={() => {
                  sound.playVictory();
                  onSelectGame(game.id);
                }}
                className={`relative group rounded-3xl p-6 flex flex-col justify-between text-left transition-all duration-300 border cursor-pointer ${
                  isHovered
                    ? 'border-white/60 bg-white/15 scale-[1.03] shadow-2xl shadow-cyan-500/20'
                    : 'border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10'
                } backdrop-blur-xl`}
              >
                {/* Visual Glow on Hover */}
                {isHovered && (
                  <div className="absolute inset-0 rounded-3xl bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                )}

                {/* Card Top: Badge & Icon */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${game.badgeColor}`}>
                        {game.badge}
                      </span>
                      {game.isNew && (
                        <span className="px-2 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-gradient-to-r from-cyan-400 to-violet-400 text-black">
                          New
                        </span>
                      )}
                    </div>
                    <span className="text-4xl filter drop-shadow-md group-hover:scale-125 transition-transform duration-300">
                      {game.icon}
                    </span>
                  </div>

                  <h3 className="text-2xl font-black text-white mb-2 tracking-tight group-hover:text-cyan-300 transition-colors">
                    {game.title}
                  </h3>
                  <p className="text-xs text-gray-300 leading-relaxed mb-5">
                    {game.tagline}
                  </p>

                  {/* Feature Checklist */}
                  <div className="space-y-2 mb-6">
                    {game.features.map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-[11px] text-gray-400">
                        <span className="text-cyan-400 mt-0.5">✦</span>
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Card Action Button */}
                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isHovered && hoverProgress > 0 ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-cyan-400">
                        <div className="w-4 h-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
                        <span>Launching in {Math.round((100 - hoverProgress) * 0.012)}s...</span>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-gray-400 group-hover:text-white transition-colors">
                        Hover or Tap to Play
                      </span>
                    )}
                  </div>

                  <button
                    className={`px-4 py-2 rounded-full font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg ${game.buttonClass}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Now</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <HallOfFame order={GAMES.map((g) => ({ id: g.id, icon: g.icon }))} />

        {/* GESTURE QUICK REFERENCE GUIDE BAR */}
        <div className="w-full bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md text-left">
          <div className="flex items-center gap-2 mb-3">
            <Hand className="w-4 h-4 text-cyan-400" />
            <h4 className="text-xs uppercase tracking-wider font-extrabold text-white">
              Optical Gesture Controls Quick Reference
            </h4>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
              <span className="text-lg">☝️</span>
              <p className="font-bold text-white mt-1">Air Point & Hover</p>
              <p className="text-[10px] text-gray-400">Move hand to aim or hover over games to charge launch</p>
            </div>
            <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
              <span className="text-lg">👌</span>
              <p className="font-bold text-cyan-400 mt-1">Pinch & Pull</p>
              <p className="text-[10px] text-gray-400">Pinch index & thumb to pull slingshot or instant-select game</p>
            </div>
            <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
              <span className="text-lg">🗡️</span>
              <p className="font-bold text-cyan-400 mt-1">Katana Swipe</p>
              <p className="text-[10px] text-gray-400">Rapidly slash index finger across fruits to slice combos</p>
            </div>
            <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
              <span className="text-lg">👍</span>
              <p className="font-bold text-amber-400 mt-1">Thumbs Up</p>
              <p className="text-[10px] text-gray-400">Trigger Next Level or Restart Game on game over</p>
            </div>
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <BrandFooter />
    </div>
  );
};

export default LandingPage;

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import AngryBirdsSlingshot from './components/AngryBirdsSlingshot';
import FruitNinja from './components/FruitNinja';
import StarPilot from './components/games/StarPilot';
import SkyPop from './components/games/SkyPop';
import NeonRally from './components/games/NeonRally';
import HandDuel from './components/games/HandDuel';
import MathCatch from './components/games/MathCatch';
import SignalRecall from './components/games/SignalRecall';
import PalmKeeper from './components/games/PalmKeeper';
import LandingPage, { SelectedGame } from './components/LandingPage';
import { SysolMark } from './components/brand/Brand';
import { IDLE_RETURN_MS, markActivity, msSinceActivity } from './services/expo';

export type GameMode = 'landing' | SelectedGame;

interface NavItem {
  id: SelectedGame;
  label: string;
  icon: string;
  activeClass: string;
  render: (exit: () => void) => React.ReactNode;
}

const NAV: NavItem[] = [
  { id: 'fruitninja', label: 'Fruit Ninja', icon: '🍉', activeClass: 'bg-gradient-to-r from-emerald-500 to-teal-400 text-white', render: (exit) => <FruitNinja key="fruitninja" onExitToPortal={exit} /> },
  { id: 'angrybirds', label: 'Angry Birds', icon: '🎯', activeClass: 'bg-[#fbc02d] text-black', render: (exit) => <AngryBirdsSlingshot key="angrybirds" onExitToPortal={exit} /> },
  { id: 'starpilot', label: 'Star Pilot', icon: '🚀', activeClass: 'bg-cyan-400 text-black', render: (exit) => <StarPilot key="starpilot" onExitToPortal={exit} /> },
  { id: 'skypop', label: 'Sky Pop', icon: '🎈', activeClass: 'bg-pink-400 text-black', render: (exit) => <SkyPop key="skypop" onExitToPortal={exit} /> },
  { id: 'palmkeeper', label: 'Palm Keeper', icon: '🧤', activeClass: 'bg-emerald-400 text-black', render: (exit) => <PalmKeeper key="palmkeeper" onExitToPortal={exit} /> },
  { id: 'mathcatch', label: 'Math Catch', icon: '🧮', activeClass: 'bg-sky-400 text-black', render: (exit) => <MathCatch key="mathcatch" onExitToPortal={exit} /> },
  { id: 'signalrecall', label: 'Signal Recall', icon: '🧠', activeClass: 'bg-purple-400 text-black', render: (exit) => <SignalRecall key="signalrecall" onExitToPortal={exit} /> },
  { id: 'neonrally', label: 'Neon Rally', icon: '🏓', activeClass: 'bg-lime-400 text-black', render: (exit) => <NeonRally key="neonrally" onExitToPortal={exit} /> },
  { id: 'handduel', label: 'Hand Duel', icon: '✊', activeClass: 'bg-amber-400 text-black', render: (exit) => <HandDuel key="handduel" onExitToPortal={exit} /> }
];

const IDLE_WARN_MS = 10_000;

const App: React.FC = () => {
  const [gameMode, setGameMode] = useState<GameMode>('landing');
  const [idleLeft, setIdleLeft] = useState<number | null>(null);
  const exit = () => setGameMode('landing');
  const current = NAV.find((n) => n.id === gameMode);

  const open = (mode: GameMode) => {
    markActivity();
    setGameMode(mode);
  };

  // Mouse, touch and keys count as activity; games report hand activity themselves.
  useEffect(() => {
    const onAny = () => markActivity();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, onAny, { passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, onAny));
  }, []);

  // Kiosk: return to the portal when nobody has played for a while.
  useEffect(() => {
    if (gameMode === 'landing') {
      setIdleLeft(null);
      return;
    }
    const t = window.setInterval(() => {
      const idle = msSinceActivity();
      if (idle >= IDLE_RETURN_MS) {
        setIdleLeft(null);
        setGameMode('landing');
      } else if (idle >= IDLE_RETURN_MS - IDLE_WARN_MS) {
        setIdleLeft(Math.ceil((IDLE_RETURN_MS - idle) / 1000));
      } else {
        setIdleLeft(null);
      }
    }, 250);
    return () => window.clearInterval(t);
  }, [gameMode]);

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#0a0d14]">
      {/* Floating game switcher, only inside a game */}
      {gameMode !== 'landing' && (
        <div className="fixed top-2 sm:top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 bg-[#0b0f18]/95 backdrop-blur-md p-1 sm:p-1.5 rounded-full border border-white/10 shadow-2xl max-w-[95vw] overflow-x-auto no-scrollbar">
          <button
            onClick={exit}
            className="pl-1.5 pr-3 py-1 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap text-slate-300 hover:text-white hover:bg-white/10"
            title="Back to the Sysol portal"
          >
            <SysolMark size={22} />
            <span className="hidden sm:inline tracking-[0.15em]">SYSOL</span>
          </button>
          <div className="w-px h-4 bg-white/20 mx-0.5" />
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => open(n.id)}
              className={`px-3 py-1.5 sm:py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                gameMode === n.id ? `${n.activeClass} shadow-md` : 'text-slate-400 hover:text-white'
              }`}
              title={n.label}
              aria-label={n.label}
            >
              <span>{n.icon}</span>
              <span className={gameMode === n.id ? '' : 'hidden xl:inline'}>{n.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="w-full h-full">
        {gameMode === 'landing' || !current ? (
          <LandingPage onSelectGame={(selected) => open(selected)} />
        ) : (
          current.render(exit)
        )}
      </div>

      {/* Idle warning */}
      {idleLeft !== null && (
        <div className="fixed inset-x-0 bottom-8 z-[200] flex justify-center pointer-events-none">
          <div className="px-5 py-3 rounded-2xl bg-[#0b0f18]/95 border border-amber-400/50 shadow-2xl text-center">
            <p className="text-sm font-black text-amber-200">Still playing? ✋ Wave or tap to stay</p>
            <p className="text-xs text-slate-400">Returning to the game menu in {idleLeft}s</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;

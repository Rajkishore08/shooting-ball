/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import GeminiSlingshot from './components/GeminiSlingshot';
import AngryBirdsSlingshot from './components/AngryBirdsSlingshot';
import FruitNinja from './components/FruitNinja';
import LandingPage from './components/LandingPage';

export type GameMode = 'landing' | 'fruitninja' | 'angrybirds' | 'bubbles';

const App: React.FC = () => {
  const [gameMode, setGameMode] = useState<GameMode>('landing');

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#121212]">
      {/* TOP FLOATING GAME SELECTOR PILL - Only visible when inside a game */}
      {gameMode !== 'landing' && (
        <div className="fixed top-2 sm:top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 bg-[#1e1e1e]/95 backdrop-blur-md p-1 sm:p-1.5 rounded-full border border-white/10 shadow-2xl max-w-[95vw] overflow-x-auto no-scrollbar">
          <button
            onClick={() => setGameMode('landing')}
            className="px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap text-gray-300 hover:text-white hover:bg-white/10"
            title="Return to AR Portal"
          >
            <span>🏠</span>
            <span className="hidden sm:inline">Portal</span>
          </button>
          <div className="w-px h-4 bg-white/20 mx-0.5" />
          <button
            onClick={() => setGameMode('fruitninja')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              gameMode === 'fruitninja'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-white shadow-lg shadow-emerald-500/25 ring-1 ring-emerald-300'
                : 'text-[#9e9e9e] hover:text-white'
            }`}
          >
            <span>🍉</span>
            <span>Fruit Ninja</span>
          </button>
          <button
            onClick={() => setGameMode('angrybirds')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              gameMode === 'angrybirds'
                ? 'bg-[#fbc02d] text-black shadow-md'
                : 'text-[#9e9e9e] hover:text-white'
            }`}
          >
            <span>🎯</span>
            <span>Angry Birds</span>
          </button>
          <button
            onClick={() => setGameMode('bubbles')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              gameMode === 'bubbles'
                ? 'bg-[#42a5f5] text-white shadow-md'
                : 'text-[#9e9e9e] hover:text-white'
            }`}
          >
            <span>🔮</span>
            <span>Bubble Shooter</span>
          </button>
        </div>
      )}

      {/* RENDER CURRENT GAME OR LANDING PAGE */}
      <div className="w-full h-full">
        {gameMode === 'landing' ? (
          <LandingPage onSelectGame={(selected) => setGameMode(selected)} />
        ) : gameMode === 'fruitninja' ? (
          <FruitNinja key="fruitninja" onExitToPortal={() => setGameMode('landing')} />
        ) : gameMode === 'bubbles' ? (
          <GeminiSlingshot key="bubbles" onExitToPortal={() => setGameMode('landing')} />
        ) : (
          <AngryBirdsSlingshot key="angrybirds" onExitToPortal={() => setGameMode('landing')} />
        )}
      </div>
    </div>
  );
};

export default App;

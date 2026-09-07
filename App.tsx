/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import GeminiSlingshot from './components/GeminiSlingshot';
import AngryBirdsSlingshot from './components/AngryBirdsSlingshot';

export type GameMode = 'bubbles' | 'angrybirds';

const App: React.FC = () => {
  const [gameMode, setGameMode] = useState<GameMode>('angrybirds');

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#121212]">
      {/* TOP FLOATING GAME SELECTOR PILL */}
      <div className="fixed top-6 right-[400px] z-50 flex items-center bg-[#1e1e1e]/95 backdrop-blur-md p-1 rounded-full border border-[#444746] shadow-2xl">
        <button
          onClick={() => setGameMode('bubbles')}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
            gameMode === 'bubbles'
              ? 'bg-[#42a5f5] text-white shadow-md'
              : 'text-[#9e9e9e] hover:text-white'
          }`}
        >
          <span>🔮</span>
          <span>Bubble Shooter AR</span>
        </button>
        <button
          onClick={() => setGameMode('angrybirds')}
          className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
            gameMode === 'angrybirds'
              ? 'bg-[#fbc02d] text-black shadow-md'
              : 'text-[#9e9e9e] hover:text-white'
          }`}
        >
          <span>🎯</span>
          <span>Angry Birds AR</span>
        </button>
      </div>

      {/* RENDER CURRENT GAME MODE */}
      <div className="w-full h-full">
        {gameMode === 'bubbles' ? (
          <GeminiSlingshot key="bubbles" />
        ) : (
          <AngryBirdsSlingshot key="angrybirds" />
        )}
      </div>
    </div>
  );
};

export default App;

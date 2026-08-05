import { useState } from 'react';
import { LoadingScreen } from '../components/LoadingScreen';
import { MenuScreen } from '../components/MenuScreen';
import { GameCanvas } from '../game/GameCanvas';
import { GameOverScreen } from '../components/GameOverScreen';

export type GameStats = { floors: number; kills: number; damage: number };

export function GameContainer() {
  const [state, setState] = useState<'LOADING' | 'MENU' | 'PLAYING' | 'GAME_OVER'>('LOADING');
  const [stats, setStats] = useState<GameStats>({ floors: 0, kills: 0, damage: 0 });

  return (
    <div className="w-full h-screen bg-[#0d0d0d] flex items-center justify-center overflow-hidden select-none">
      {state === 'LOADING' && <LoadingScreen onComplete={() => setState('MENU')} />}
      {state === 'MENU' && <MenuScreen onPlay={() => setState('PLAYING')} />}
      {state === 'PLAYING' && (
        <GameCanvas 
          onGameOver={(s) => {
            setStats(s);
            setState('GAME_OVER');
          }}
        />
      )}
      {state === 'GAME_OVER' && (
        <GameOverScreen 
          stats={stats} 
          onRestart={() => setState('PLAYING')}
          onMenu={() => setState('MENU')}
        />
      )}
    </div>
  );
}

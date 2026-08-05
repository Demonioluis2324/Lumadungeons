import type { GameStats } from '../pages/GameContainer';

export function GameOverScreen({ stats, onRestart, onMenu }: { stats: GameStats; onRestart: () => void; onMenu: () => void }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-black/95 z-50">
      <h1 className="text-6xl text-red-600 mb-12 font-bold" style={{ textShadow: '6px 6px 0 #300' }}>YOU DIED</h1>
      
      <div className="bg-[#111] border-4 border-[#333] p-10 mb-12 text-center text-gray-400 flex flex-col gap-6 text-lg">
        <p className="flex justify-between gap-12">
          <span>Floors Cleared</span>
          <span className="text-white">{stats.floors}</span>
        </p>
        <p className="flex justify-between gap-12">
          <span>Enemies Killed</span>
          <span className="text-white">{stats.kills}</span>
        </p>
        <p className="flex justify-between gap-12">
          <span>Damage Dealt</span>
          <span className="text-white">{stats.damage}</span>
        </p>
      </div>

      <div className="flex gap-6">
        <button 
          onClick={onRestart}
          className="px-8 py-4 bg-red-950 border-4 border-red-600 text-white hover:bg-red-900 transition-colors text-xl cursor-pointer shadow-[0_0_15px_rgba(255,0,0,0.3)]"
        >
          PLAY AGAIN
        </button>
        <button 
          onClick={onMenu}
          className="px-8 py-4 bg-gray-900 border-4 border-gray-600 text-white hover:bg-gray-800 transition-colors text-xl cursor-pointer"
        >
          MAIN MENU
        </button>
      </div>
    </div>
  );
}

import type { GameStats } from '../pages/GameContainer';
import { PixelButton } from './PixelButton';
import { PixelHeading, ScreenOverlay } from './ScreenOverlay';

function StatRow({ label, value }: { label: string; value: number }) {
  return (
    <p className="flex justify-between gap-12">
      <span>{label}</span>
      <span className="text-white">{value}</span>
    </p>
  );
}

export function GameOverScreen({ stats, onRestart, onMenu }: { stats: GameStats; onRestart: () => void; onMenu: () => void }) {
  return (
    <ScreenOverlay className="bg-black/95 z-50">
      <PixelHeading className="text-6xl text-red-600 mb-12 font-bold" shadow="6px 6px 0 #300">
        YOU DIED
      </PixelHeading>

      <div className="bg-[#111] border-4 border-[#333] p-10 mb-12 text-center text-gray-400 flex flex-col gap-6 text-lg">
        <StatRow label="Floors Cleared" value={stats.floors} />
        <StatRow label="Enemies Killed" value={stats.kills} />
        <StatRow label="Damage Dealt" value={stats.damage} />
      </div>

      <div className="flex gap-6">
        <PixelButton variant="danger" onClick={onRestart}>
          PLAY AGAIN
        </PixelButton>
        <PixelButton variant="neutral" onClick={onMenu}>
          MAIN MENU
        </PixelButton>
      </div>
    </ScreenOverlay>
  );
}

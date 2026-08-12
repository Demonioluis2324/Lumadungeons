import { useRef } from 'react';
import { useCanvasScene } from '../hooks/use-canvas-scene';
import { drawRadialGlow, drawTorch, fillRect } from '../game/render';
import { PixelButton } from './PixelButton';
import { PixelHeading, ScreenOverlay } from './ScreenOverlay';

export function MenuScreen({ onPlay }: { onPlay: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useCanvasScene(canvasRef, (ctx, canvas) => {
    const particles = Array.from({ length: 60 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      s: Math.random() * 3 + 1,
      vy: -(Math.random() * 1.5 + 0.5),
      c: Math.random() > 0.5 ? '#9b59b6' : '#00ffff'
    }));

    const drawFlickeringTorch = (time: number, x: number, y: number) => {
      const flicker = Math.sin(time / 150) * 10 + Math.random() * 5;

      ctx.globalCompositeOperation = 'lighter';
      drawRadialGlow(ctx, x, y, 150 + flicker, {
        inner: 'rgba(255, 150, 0, 0.5)',
        outer: 'rgba(0,0,0,0)',
        innerRadius: 10,
      });
      ctx.globalCompositeOperation = 'source-over';

      drawTorch(ctx, x, y, 2);
    };

    const frame = (time: number) => {
      fillRect(ctx, '#0d0d0d', 0, 0, canvas.width, canvas.height);

      drawFlickeringTorch(time, 150, 300);
      drawFlickeringTorch(time, 650, 300);

      particles.forEach(p => {
        p.y += p.vy;
        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        fillRect(ctx, p.c, p.x, p.y, p.s, p.s);
      });
    };

    return { frame };
  });

  return (
    <ScreenOverlay className="bg-black z-40">
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={600} 
        className="absolute w-[800px] h-[600px] pointer-events-none opacity-80" 
      />
      
      <div className="z-10 flex flex-col items-center mt-[-50px]">
        <PixelHeading
          className="text-6xl text-white mb-20 text-center leading-snug"
          shadow="6px 6px 0px #333"
        >
          LUMA<br/>DUNGEONS
        </PixelHeading>
        <PixelButton
          variant="primary"
          size="lg"
          onClick={onPlay}
          style={{ textShadow: '2px 2px 0px #000' }}
        >
          PLAY
        </PixelButton>
        
        <div className="mt-16 text-gray-400 text-sm flex gap-8 items-center bg-black/50 p-6 border-2 border-gray-800 rounded">
          {[
            { key: 'WASD', action: 'Move' },
            { key: 'Click', action: 'Attack' },
            { key: 'Space', action: 'Roll' },
          ].map(({ key, action }) => (
            <div key={key} className="flex flex-col items-center gap-2">
              <div className="text-cyan-400">{key}</div>
              <div>{action}</div>
            </div>
          ))}
        </div>
      </div>
    </ScreenOverlay>
  );
}

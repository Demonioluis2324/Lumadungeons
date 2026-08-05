import { useEffect, useRef } from 'react';

export function MenuScreen({ onPlay }: { onPlay: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    let frameId: number;
    const particles = Array.from({ length: 60 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      s: Math.random() * 3 + 1,
      vy: -(Math.random() * 1.5 + 0.5),
      c: Math.random() > 0.5 ? '#9b59b6' : '#00ffff'
    }));

    const render = (time: number) => {
      ctx.fillStyle = '#0d0d0d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      const drawTorch = (x: number, y: number) => {
        const flicker = Math.sin(time / 150) * 10 + Math.random() * 5;
        const grad = ctx.createRadialGradient(x, y, 10, x, y, 150 + flicker);
        grad.addColorStop(0, 'rgba(255, 150, 0, 0.5)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 200, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        
        // Torch stick
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(x - 4, y - 10, 8, 25);
        ctx.fillStyle = '#ff8c00';
        ctx.fillRect(x - 5, y - 15, 10, 10);
      };
      
      drawTorch(150, 300);
      drawTorch(650, 300);

      particles.forEach(p => {
        p.y += p.vy;
        if (p.y < -10) { 
          p.y = canvas.height + 10; 
          p.x = Math.random() * canvas.width; 
        }
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, p.s, p.s);
      });

      frameId = requestAnimationFrame(render);
    };
    
    frameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-black z-40">
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={600} 
        className="absolute w-[800px] h-[600px] pointer-events-none opacity-80" 
      />
      
      <div className="z-10 flex flex-col items-center mt-[-50px]">
        <h1 className="text-6xl text-white mb-20 text-center leading-snug" style={{ textShadow: '6px 6px 0px #333' }}>
          LUMA<br/>DUNGEONS
        </h1>
        <button 
          onClick={onPlay}
          className="px-10 py-5 bg-[#0d0d0d] border-4 border-cyan-400 text-cyan-400 text-3xl hover:bg-cyan-950 hover:scale-110 hover:shadow-[0_0_30px_rgba(0,255,255,0.6)] transition-all cursor-pointer"
          style={{ textShadow: '2px 2px 0px #000' }}
        >
          PLAY
        </button>
        
        <div className="mt-16 text-gray-400 text-sm flex gap-8 items-center bg-black/50 p-6 border-2 border-gray-800 rounded">
          <div className="flex flex-col items-center gap-2">
            <div className="text-cyan-400">WASD</div>
            <div>Move</div>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="text-cyan-400">Click</div>
            <div>Attack</div>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="text-cyan-400">Space</div>
            <div>Roll</div>
          </div>
        </div>
      </div>
    </div>
  );
}

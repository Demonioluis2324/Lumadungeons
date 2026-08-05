import { useEffect, useState } from 'react';
import { loadAssets, images, assetUrls } from '../game/assets';

export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = Date.now();
    loadAssets(
      (p) => setProgress(p),
      () => {
        const elapsed = Date.now() - start;
        const remaining = 2500 - elapsed;
        if (remaining > 0) {
          setTimeout(onComplete, remaining);
        } else {
          onComplete();
        }
      }
    );
  }, [onComplete]);

  return (
    <div className="fixed inset-0 bg-black flex flex-col items-center justify-center z-50">
      <img 
        src={assetUrls.loadingScreen} 
        alt="Loading Background"
        className="absolute inset-0 w-full h-full object-cover opacity-40 transition-opacity duration-1000"
      />
      <div className="z-10 flex flex-col items-center w-80">
        <h2 className="text-white text-xl mb-6" style={{ textShadow: '4px 4px 0 #000' }}>Loading...</h2>
        <div className="w-full h-6 bg-gray-900 border-4 border-gray-700 p-1">
          <div 
            className="h-full bg-cyan-400 transition-all duration-200" 
            style={{ width: `${Math.max(5, progress * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

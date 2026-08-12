import { useEffect, useState } from 'react';
import { loadAssets, assetUrls } from '../game/assets';
import { PixelHeading, ScreenOverlay } from './ScreenOverlay';

const MIN_VISIBLE_MS = 2500;

export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = Date.now();
    loadAssets(
      (p) => setProgress(p),
      () => {
        const remaining = MIN_VISIBLE_MS - (Date.now() - start);
        if (remaining > 0) {
          setTimeout(onComplete, remaining);
        } else {
          onComplete();
        }
      }
    );
  }, [onComplete]);

  return (
    <ScreenOverlay className="bg-black z-50">
      <img 
        src={assetUrls.loadingScreen} 
        alt="Loading Background"
        className="absolute inset-0 w-full h-full object-cover opacity-40 transition-opacity duration-1000"
      />
      <div className="z-10 flex flex-col items-center w-80">
        <PixelHeading as="h2" className="text-white text-xl mb-6">
          Loading...
        </PixelHeading>
        <div className="w-full h-6 bg-gray-900 border-4 border-gray-700 p-1">
          <div 
            className="h-full bg-cyan-400 transition-all duration-200" 
            style={{ width: `${Math.max(5, progress * 100)}%` }}
          />
        </div>
      </div>
    </ScreenOverlay>
  );
}

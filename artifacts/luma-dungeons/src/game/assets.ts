import loadingScreenSrc from '@assets/1785785578564_1785972302673.png';
import steveSkinSrc from '@assets/steve_1785972247951.png';

export const assetUrls = {
  loadingScreen: loadingScreenSrc,
  steveSkin: steveSkinSrc,
};

export const images: Record<string, HTMLImageElement> = {};

export let assetsLoaded = false;

export function loadAssets(onProgress: (p: number) => void, onComplete: () => void) {
  if (assetsLoaded) {
    onComplete();
    return;
  }
  
  const keys = Object.keys(assetUrls);
  let loaded = 0;

  if (keys.length === 0) {
    assetsLoaded = true;
    onComplete();
    return;
  }

  keys.forEach(key => {
    const img = new Image();
    img.src = assetUrls[key as keyof typeof assetUrls];
    img.onload = () => {
      images[key] = img;
      loaded++;
      onProgress(loaded / keys.length);
      if (loaded === keys.length) {
        assetsLoaded = true;
        onComplete();
      }
    };
    img.onerror = () => {
      console.error(`Failed to load asset: ${key}`);
      loaded++; // proceed anyway to not block
      if (loaded === keys.length) {
        assetsLoaded = true;
        onComplete();
      }
    };
  });
}

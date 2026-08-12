import loadingScreenSrc from '@assets/1785785578564_1785972302673.png';
import steveSkinSrc from '@assets/steve_1785972247951.png';

export const assetUrls = {
  loadingScreen: loadingScreenSrc,
  steveSkin: steveSkinSrc,
};

export type AssetKey = keyof typeof assetUrls;

export const images: Record<string, HTMLImageElement> = {};

export let assetsLoaded = false;

let failedAssetKeys: AssetKey[] = [];

export function getFailedAssetKeys(): AssetKey[] {
  return [...failedAssetKeys];
}

/**
 * Loads every asset. `onComplete` always runs so a missing asset never blocks
 * the game, but it receives the keys that failed so callers can surface them.
 */
export function loadAssets(
  onProgress: (p: number) => void,
  onComplete: (failedKeys: AssetKey[]) => void,
) {
  if (assetsLoaded) {
    onComplete(getFailedAssetKeys());
    return;
  }

  const keys = Object.keys(assetUrls) as AssetKey[];
  let settled = 0;
  const failed: AssetKey[] = [];

  if (keys.length === 0) {
    assetsLoaded = true;
    failedAssetKeys = [];
    onComplete([]);
    return;
  }

  const settle = () => {
    settled++;
    onProgress(settled / keys.length);
    if (settled === keys.length) {
      assetsLoaded = true;
      failedAssetKeys = failed;
      onComplete([...failed]);
    }
  };

  keys.forEach((key) => {
    const img = new Image();
    img.onload = () => {
      images[key] = img;
      settle();
    };
    img.onerror = () => {
      failed.push(key);
      console.error(`Failed to load asset "${key}" from ${assetUrls[key]}`);
      settle();
    };
    img.src = assetUrls[key];
  });
}

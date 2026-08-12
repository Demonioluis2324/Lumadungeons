import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeImage {
  static instances: FakeImage[] = [];

  src = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeImage.instances.push(this);
  }
}

async function importAssets() {
  vi.resetModules();
  return import('./assets');
}

beforeEach(() => {
  FakeImage.instances = [];
  vi.stubGlobal('Image', FakeImage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('assetUrls', () => {
  it('exposes a url for every bundled asset', async () => {
    const { assetUrls } = await importAssets();

    expect(Object.keys(assetUrls).sort()).toEqual(['loadingScreen', 'steveSkin']);
    for (const url of Object.values(assetUrls)) {
      expect(url).toBeTypeOf('string');
      expect(url).not.toBe('');
    }
  });
});

describe('loadAssets', () => {
  it('creates one image per asset url and starts unloaded', async () => {
    const { loadAssets, assetUrls, assetsLoaded } = await importAssets();
    const onComplete = vi.fn();

    expect(assetsLoaded).toBe(false);
    loadAssets(vi.fn(), onComplete);

    expect(FakeImage.instances).toHaveLength(Object.keys(assetUrls).length);
    expect(FakeImage.instances.map((img) => img.src)).toEqual(
      Object.values(assetUrls),
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('reports incremental progress and completes once every image loads', async () => {
    const assets = await importAssets();
    const onProgress = vi.fn();
    const onComplete = vi.fn();

    assets.loadAssets(onProgress, onComplete);
    const total = FakeImage.instances.length;
    FakeImage.instances.forEach((img) => img.onload?.());

    expect(onProgress.mock.calls.map(([p]) => p)).toEqual(
      Array.from({ length: total }, (_, i) => (i + 1) / total),
    );
    expect(onComplete).toHaveBeenCalledOnce();
    expect(Object.keys(assets.images).sort()).toEqual(
      Object.keys(assets.assetUrls).sort(),
    );
    expect(assets.assetsLoaded).toBe(true);
  });

  it('completes immediately on a second call once assets are cached', async () => {
    const assets = await importAssets();
    assets.loadAssets(vi.fn(), vi.fn());
    FakeImage.instances.forEach((img) => img.onload?.());
    FakeImage.instances = [];

    const onProgress = vi.fn();
    const onComplete = vi.fn();
    assets.loadAssets(onProgress, onComplete);

    expect(FakeImage.instances).toHaveLength(0);
    expect(onProgress).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledOnce();
  });

  it('still completes when every image fails to load', async () => {
    const assets = await importAssets();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onProgress = vi.fn();
    const onComplete = vi.fn();

    assets.loadAssets(onProgress, onComplete);
    FakeImage.instances.forEach((img) => img.onerror?.());

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onProgress).not.toHaveBeenCalled();
    expect(assets.images).toEqual({});
    expect(consoleError).toHaveBeenCalledTimes(FakeImage.instances.length);
  });

  it('completes after a mix of loaded and failed images', async () => {
    const assets = await importAssets();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onComplete = vi.fn();

    assets.loadAssets(vi.fn(), onComplete);
    const [first, ...rest] = FakeImage.instances;
    first.onerror?.();
    expect(onComplete).not.toHaveBeenCalled();
    rest.forEach((img) => img.onload?.());

    expect(onComplete).toHaveBeenCalledOnce();
    expect(assets.assetsLoaded).toBe(true);
  });
});

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIsMobile } from './use-mobile';

type ChangeListener = () => void;

const listeners = new Set<ChangeListener>();
let removeListener: ReturnType<typeof vi.fn>;

function setWidth(width: number) {
  window.innerWidth = width;
}

function fireChange() {
  act(() => {
    listeners.forEach((listener) => listener());
  });
}

beforeEach(() => {
  listeners.clear();
  removeListener = vi.fn((_event: string, listener: ChangeListener) => {
    listeners.delete(listener);
  });
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_event: string, listener: ChangeListener) => {
        listeners.add(listener);
      },
      removeEventListener: removeListener,
    })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useIsMobile', () => {
  it('reports true below the 768px breakpoint', () => {
    setWidth(500);

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(true);
  });

  it('reports false at and above the breakpoint', () => {
    setWidth(768);

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(false);
  });

  it('subscribes to a max-width query one pixel below the breakpoint', () => {
    setWidth(1024);

    renderHook(() => useIsMobile());

    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 767px)');
  });

  it('updates when the media query changes', () => {
    setWidth(1024);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    setWidth(400);
    fireChange();

    expect(result.current).toBe(true);
  });

  it('removes its listener on unmount', () => {
    setWidth(1024);
    const { unmount } = renderHook(() => useIsMobile());

    unmount();

    expect(removeListener).toHaveBeenCalledOnce();
    expect(listeners.size).toBe(0);
  });
});

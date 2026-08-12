import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reducer, toast, useToast } from './use-toast';

const TOAST_REMOVE_DELAY = 1000000;

type State = Parameters<typeof reducer>[0];
type ToasterToast = State['toasts'][number];

function makeToast(id: string, overrides: Partial<ToasterToast> = {}): ToasterToast {
  return { id, title: `toast ${id}`, open: true, ...overrides };
}

describe('use-toast reducer', () => {
  it('adds a toast to the front of the list', () => {
    const state = reducer({ toasts: [makeToast('1')] }, {
      type: 'ADD_TOAST',
      toast: makeToast('2'),
    });

    expect(state.toasts[0].id).toBe('2');
  });

  it('enforces the toast limit of one', () => {
    const state = reducer({ toasts: [makeToast('1')] }, {
      type: 'ADD_TOAST',
      toast: makeToast('2'),
    });

    expect(state.toasts).toHaveLength(1);
    expect(state.toasts.map((t) => t.id)).toEqual(['2']);
  });

  it('updates only the matching toast', () => {
    const state = reducer({ toasts: [makeToast('1'), makeToast('2')] }, {
      type: 'UPDATE_TOAST',
      toast: { id: '2', title: 'updated' },
    });

    expect(state.toasts[0]).toEqual(makeToast('1'));
    expect(state.toasts[1].title).toBe('updated');
    expect(state.toasts[1].open).toBe(true);
  });

  it('ignores updates for unknown ids', () => {
    const initial = { toasts: [makeToast('1')] };

    const state = reducer(initial, {
      type: 'UPDATE_TOAST',
      toast: { id: 'missing', title: 'updated' },
    });

    expect(state.toasts).toEqual(initial.toasts);
  });

  it('closes the targeted toast on dismiss', () => {
    const state = reducer({ toasts: [makeToast('1'), makeToast('2')] }, {
      type: 'DISMISS_TOAST',
      toastId: '1',
    });

    expect(state.toasts.map((t) => t.open)).toEqual([false, true]);
  });

  it('closes every toast when dismissing without an id', () => {
    const state = reducer({ toasts: [makeToast('1'), makeToast('2')] }, {
      type: 'DISMISS_TOAST',
    });

    expect(state.toasts.every((t) => t.open === false)).toBe(true);
  });

  it('removes the targeted toast', () => {
    const state = reducer({ toasts: [makeToast('1'), makeToast('2')] }, {
      type: 'REMOVE_TOAST',
      toastId: '1',
    });

    expect(state.toasts.map((t) => t.id)).toEqual(['2']);
  });

  it('removes every toast when no id is given', () => {
    const state = reducer({ toasts: [makeToast('1'), makeToast('2')] }, {
      type: 'REMOVE_TOAST',
    });

    expect(state.toasts).toEqual([]);
  });

  it('does not mutate the previous state', () => {
    const initial = { toasts: [makeToast('1')] };

    reducer(initial, { type: 'DISMISS_TOAST', toastId: '1' });
    reducer(initial, { type: 'REMOVE_TOAST', toastId: '1' });

    expect(initial.toasts).toEqual([makeToast('1')]);
  });
});

describe('useToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    // Drain the shared module-level toast state so tests stay independent.
    const { result } = renderHook(() => useToast());
    act(() => {
      result.current.dismiss();
      vi.advanceTimersByTime(TOAST_REMOVE_DELAY);
    });
    cleanup();
    vi.useRealTimers();
  });

  it('starts with no toasts', () => {
    const { result } = renderHook(() => useToast());

    expect(result.current.toasts).toEqual([]);
  });

  it('exposes an added toast to every subscriber', () => {
    const first = renderHook(() => useToast());
    const second = renderHook(() => useToast());

    act(() => {
      toast({ title: 'hello' });
    });

    expect(first.result.current.toasts).toHaveLength(1);
    expect(first.result.current.toasts[0]).toMatchObject({
      title: 'hello',
      open: true,
    });
    expect(second.result.current.toasts).toEqual(first.result.current.toasts);
  });

  it('gives each toast a unique id', () => {
    const { result } = renderHook(() => useToast());

    let firstId = '';
    let secondId = '';
    act(() => {
      firstId = result.current.toast({ title: 'first' }).id;
      secondId = result.current.toast({ title: 'second' }).id;
    });

    expect(firstId).not.toBe(secondId);
    // Only the newest toast is kept because the limit is 1.
    expect(result.current.toasts.map((t) => t.id)).toEqual([secondId]);
  });

  it('updates a toast through the returned handle', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      const handle = toast({ title: 'before' });
      handle.update({ id: handle.id, title: 'after' });
    });

    expect(result.current.toasts[0].title).toBe('after');
  });

  it('closes then removes a dismissed toast after the removal delay', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      toast({ title: 'hello' }).dismiss();
    });
    expect(result.current.toasts[0].open).toBe(false);

    act(() => {
      vi.advanceTimersByTime(TOAST_REMOVE_DELAY - 1);
    });
    expect(result.current.toasts).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.toasts).toEqual([]);
  });

  it('dismisses a toast when its onOpenChange reports a close', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      toast({ title: 'hello' });
    });
    act(() => {
      result.current.toasts[0].onOpenChange?.(false);
    });

    expect(result.current.toasts[0].open).toBe(false);
  });

  it('keeps the toast open when onOpenChange reports an open', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      toast({ title: 'hello' });
    });
    act(() => {
      result.current.toasts[0].onOpenChange?.(true);
    });

    expect(result.current.toasts[0].open).toBe(true);
  });

  it('stops notifying unmounted subscribers', () => {
    const first = renderHook(() => useToast());
    const second = renderHook(() => useToast());
    const stale = first.result.current.toasts;

    first.unmount();
    act(() => {
      toast({ title: 'hello' });
    });

    expect(first.result.current.toasts).toBe(stale);
    expect(second.result.current.toasts).toHaveLength(1);
  });
});

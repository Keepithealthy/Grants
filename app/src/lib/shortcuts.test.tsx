import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useShortcuts } from './shortcuts';

const pressed = vi.fn();
const key = (name: string, more: KeyboardEventInit = {}, on: Element = document.body) => fireEvent.keyDown(on, { key: name, ...more });

function Page({ dialog = false }: { dialog?: boolean }) {
  useShortcuts();
  return <>
    <button aria-keyshortcuts="T" onClick={() => pressed('tak')}>Tak</button>
    <button aria-keyshortcuts="Control+Z" onClick={() => pressed('cofnij starsze')}>Cofnij</button>
    <button aria-keyshortcuts="Control+Z" onClick={() => pressed('cofnij')}>Cofnij</button>
    <button aria-keyshortcuts="O" disabled onClick={() => pressed('obserwujemy')}>Obserwujemy</button>
    <button aria-keyshortcuts="Control+Enter" onClick={() => pressed('przekaż')}>Przekaż Claude</button>
    <input aria-label="Szukaj" type="search" aria-keyshortcuts="/" />
    <input aria-label="Zaznacz" type="checkbox" />
    {dialog && <dialog open><button aria-keyshortcuts="N" onClick={() => pressed('nie')}>Nie</button></dialog>}
  </>;
}

beforeEach(() => { pressed.mockClear(); localStorage.clear(); });
afterEach(cleanup);

describe('a key', () => {
  it('presses the button it is written on, whatever the size of the letter', () => {
    render(<Page />);
    key('t');
    key('T', { shiftKey: true });
    expect(pressed.mock.calls).toEqual([['tak'], ['tak']]);
  });

  it('does not press a button that is not available, nor one behind an open dialog', () => {
    const { rerender } = render(<Page />);
    key('o');
    rerender(<Page dialog />);
    key('t');
    expect(pressed).not.toHaveBeenCalled();
    key('n');
    expect(pressed).toHaveBeenCalledWith('nie');
  });

  it('is a letter like any other where somebody writes, but not on a tick', () => {
    render(<Page />);
    key('t', {}, screen.getByLabelText('Szukaj'));
    expect(pressed).not.toHaveBeenCalled();
    key('t', {}, screen.getByLabelText('Zaznacz'));
    expect(pressed).toHaveBeenCalledOnce();
  });

  it('held down counts once, and belongs to the browser when pressed with Alt or Ctrl', () => {
    render(<Page />);
    key('t', { repeat: true });
    key('t', { ctrlKey: true });
    key('t', { altKey: true });
    expect(pressed).not.toHaveBeenCalled();
  });

  it('takes back the last thing with Ctrl or Cmd and Z', () => {
    render(<Page />);
    key('z', { ctrlKey: true });
    key('z', { metaKey: true });
    expect(pressed.mock.calls).toEqual([['cofnij'], ['cofnij']]);
  });

  it('may have a name of its own instead of a letter', () => {
    render(<Page />);
    key('Enter', { ctrlKey: true });
    expect(pressed.mock.calls).toEqual([['przekaż']]);
  });

  it('leads to a field without writing itself into it', () => {
    render(<Page />);
    expect(key('/')).toBe(false); // the browser does nothing more with it
    expect(document.activeElement).toBe(screen.getByLabelText('Szukaj'));
  });
});

it('can be turned off, and stays off', () => {
  const { result, unmount } = renderHook(() => useShortcuts());
  expect(result.current[0]).toBe(true);
  act(() => result.current[1](false));
  expect(result.current[0]).toBe(false);
  unmount();
  render(<Page />);
  key('t');
  expect(pressed).not.toHaveBeenCalled();
});

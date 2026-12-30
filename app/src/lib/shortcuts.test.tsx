import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBack, useShortcuts } from './shortcuts';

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

  it('is one of two that may stand on a button; an arrow goes on for as long as it is held', () => {
    render(<><Page /><button aria-keyshortcuts="J ArrowDown" onClick={() => pressed('następny')}>Następny</button></>);
    key('j');
    key('j', { repeat: true });
    key('ArrowDown');
    key('ArrowDown', { repeat: true });
    expect(pressed.mock.calls).toEqual([['następny'], ['następny'], ['następny']]);
  });

  it('that is an arrow and has nowhere to lead scrolls the page as it always does', () => {
    render(<><Page /><button aria-keyshortcuts="K ArrowUp" disabled>Poprzedni</button></>);
    expect(key('ArrowUp')).toBe(true);
  });

  it('that somebody else has already answered does nothing more', () => {
    render(<div onKeyDown={(event) => event.preventDefault()}><Page /></div>);
    key('t', {}, screen.getByLabelText('Zaznacz'));
    expect(pressed).not.toHaveBeenCalled();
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
    const field = screen.getByLabelText<HTMLInputElement>('Szukaj');
    field.value = 'horyzont';
    expect(key('/')).toBe(false); // the browser does nothing more with it
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd], 'the next letter takes the place of the old text').toEqual([0, 8]);
  });
});

describe('Escape while an answer is begun', () => {
  const Card = ({ back, over }: { back: (() => void) | null; over?: boolean }) => {
    useBack(back);
    return <div onKeyDown={() => pressed('zamknij kartę')}><section className="dock"><button>Nie nasz temat</button></section>{over && <dialog open />}</div>;
  };
  const escape = () => key('Escape', {}, screen.getByText('Nie nasz temat'));

  it('takes that back before anything else hears of it, and only then leaves the card', () => {
    const back = vi.fn();
    const { rerender } = render(<Card back={back} />);
    expect(escape()).toBe(false);
    expect(back).toHaveBeenCalledOnce();
    expect(pressed).not.toHaveBeenCalled();
    rerender(<Card back={null} />);
    expect(escape()).toBe(true);
    expect(pressed).toHaveBeenCalledOnce();
    expect(back).toHaveBeenCalledOnce();
  });

  it('belongs to a window that has opened over the card', () => {
    const back = vi.fn();
    render(<Card back={back} over />);
    escape();
    expect(back).not.toHaveBeenCalled();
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

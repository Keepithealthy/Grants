import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, ToastSlot, useToast } from './Toast';

function Buttons({ undo }: { undo?: () => void }) {
  const toast = useToast();
  return <>
    <button onClick={() => toast.begin().show('Zapisano', { undo })}>zapisz</button>
    <button onClick={() => toast.begin().fail('Brak połączenia. Nic nie zostało zapisane.')}>zepsuj</button>
  </>;
}

describe('the message after an action', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  const save = () => fireEvent.click(screen.getByText('zapisz'));

  it('is announced and goes away after ten seconds', () => {
    render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    expect(screen.getByRole('status').textContent).toBe('');
    save();
    expect(screen.getByRole('status').textContent).toBe('Zapisano');
    expect(screen.queryByText('Cofnij')).toBeNull();
    act(() => vi.advanceTimersByTime(9900));
    expect(screen.getByRole('status').textContent).toBe('Zapisano');
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('offers Cofnij once, and stays under the second half of a double click', () => {
    const undo = vi.fn();
    render(<ToastProvider><Buttons undo={undo} /><ToastSlot /></ToastProvider>);
    save();
    fireEvent.click(screen.getByText('Cofnij'));
    fireEvent.click(screen.getByText('Cofnij'));
    expect(undo).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(10_100));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('waits while somebody is on its way to Cofnij', () => {
    render(<ToastProvider><Buttons undo={() => {}} /><ToastSlot /></ToastProvider>);
    save();
    fireEvent.focus(screen.getByText('Cofnij'));
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByText('Cofnij')).toBeTruthy();
    fireEvent.blur(screen.getByText('Cofnij'));
    act(() => vi.advanceTimersByTime(10_100));
    expect(screen.queryByText('Cofnij')).toBeNull();
  });

  it('keeps Cofnij beside the queue for as long as the database takes a decision back', () => {
    const { rerender } = render(<ToastProvider><Buttons undo={() => {}} /><ToastSlot /></ToastProvider>);
    rerender(<ToastProvider><Buttons undo={() => {}} /><ToastSlot /><section><ToastSlot docked /></section></ToastProvider>);
    save();
    act(() => vi.advanceTimersByTime(13 * 60_000));
    expect(screen.getByText('Cofnij').closest('section')).not.toBeNull();
    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(screen.queryByText('Cofnij')).toBeNull();
    // On another screen it covers something, so there it does not stay that long.
    save();
    act(() => vi.advanceTimersByTime(60_000));
    rerender(<ToastProvider><Buttons undo={() => {}} /><ToastSlot /></ToastProvider>);
    expect(screen.getByText('Cofnij')).toBeTruthy();
    act(() => vi.advanceTimersByTime(10_100));
    expect(screen.queryByText('Cofnij')).toBeNull();
  });

  it('stays when something was not saved, until somebody closes it or does something else', () => {
    render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    fireEvent.click(screen.getByText('zepsuj'));
    fireEvent.mouseLeave(screen.getByText(/Brak połączenia/));
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText('Brak połączenia. Nic nie zostało zapisane.')).toBeTruthy();
    fireEvent.click(screen.getByText('Zamknij'));
    expect(screen.getByRole('status').textContent).toBe('');
    fireEvent.click(screen.getByText('zepsuj'));
    save();
    expect(screen.getByRole('status').textContent).toBe('Zapisano');
  });

  it('does not keep the next one when the pointer was on the one before', () => {
    render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    fireEvent.click(screen.getByText('zepsuj'));
    fireEvent.mouseEnter(screen.getByText('Zamknij'));
    fireEvent.click(screen.getByText('Zamknij'));
    save();
    act(() => vi.advanceTimersByTime(10_100));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('stays, without looking like a failure, when it is about more than anybody can look over again', () => {
    const undo = vi.fn();
    const Many = () => { const toast = useToast(); return <button onClick={() => toast.begin().show('nie dla nas', { title: '40 programów', undo, stays: true })}>wiele</button>; };
    render(<ToastProvider><Many /><ToastSlot /></ToastProvider>);
    fireEvent.click(screen.getByText('wiele'));
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('status').querySelector('.failed')).toBeNull();
    fireEvent.click(screen.getByText('Cofnij'));
    expect(undo).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(10_100));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('is not talked over by something that began before it', () => {
    const say: Record<string, ReturnType<ReturnType<typeof useToast>['begin']>> = {};
    const Two = () => { const toast = useToast(); return <button onClick={() => { say.a = toast.begin(); say.b = toast.begin(); say.c = toast.begin(); }}>dwa naraz</button>; };
    render(<ToastProvider><Two /><Buttons /><ToastSlot /></ToastProvider>);
    fireEvent.click(screen.getByText('dwa naraz'));
    act(() => { vi.advanceTimersByTime(50); say.a?.fail('A: ktoś to zmienił'); });
    act(() => { vi.advanceTimersByTime(50); say.b?.show('B: złożone', { undo: () => {} }); });
    act(() => { vi.advanceTimersByTime(50); say.c?.fail('C: brak połączenia'); });
    act(() => vi.advanceTimersByTime(60_000));
    for (const text of ['A: ktoś to zmienił', 'B: złożone', 'C: brak połączenia']) expect(screen.getByText(text)).toBeTruthy();
    // One press closes them all, so that nothing moves under the second half of a double click.
    fireEvent.click(screen.getByText('Zamknij'));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('names the programme, and leads back to one that was not saved', () => {
    const open = vi.fn();
    const Lost = () => { const toast = useToast(); return <button onClick={() => toast.begin().fail('brak połączenia.', { title: 'Grant A', open })}>zgub</button>; };
    render(<ToastProvider><Lost /><ToastSlot /></ToastProvider>);
    fireEvent.click(screen.getByText('zgub'));
    expect(screen.getByRole('status').textContent).toContain('Grant A: brak połączenia.');
    fireEvent.click(screen.getByText('Otwórz'));
    expect(open).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('shows in the open card, where the page behind cannot be reached', () => {
    const { rerender } = render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    rerender(<ToastProvider><Buttons /><ToastSlot /><section><ToastSlot /></section></ToastProvider>);
    save();
    expect(screen.getAllByText('Zapisano')).toHaveLength(1);
    expect(screen.getByText('Zapisano').closest('section')).not.toBeNull();
  });
});

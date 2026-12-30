import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, ToastSlot, useToast } from './Toast';

function Buttons({ undo }: { undo?: () => void }) {
  const toast = useToast();
  return <>
    <button onClick={() => toast.begin().show('Zapisano', undo)}>zapisz</button>
    <button onClick={() => toast.begin().fail('Brak połączenia. Nic nie zostało zapisane.')}>zepsuj</button>
  </>;
}

describe('the message after an action', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  const save = () => fireEvent.click(screen.getByText('zapisz'));

  it('is announced and goes away after seven seconds', () => {
    render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    expect(screen.getByRole('status').textContent).toBe('');
    save();
    expect(screen.getByRole('status').textContent).toBe('Zapisano');
    expect(screen.queryByText('Cofnij')).toBeNull();
    act(() => vi.advanceTimersByTime(6900));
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
    act(() => vi.advanceTimersByTime(7100));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('waits while somebody is on its way to Cofnij', () => {
    render(<ToastProvider><Buttons undo={() => {}} /><ToastSlot /></ToastProvider>);
    save();
    fireEvent.focus(screen.getByText('Cofnij'));
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByText('Cofnij')).toBeTruthy();
    fireEvent.blur(screen.getByText('Cofnij'));
    act(() => vi.advanceTimersByTime(7100));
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

  it('is not talked over by something that began before it', () => {
    const say: Record<string, ReturnType<ReturnType<typeof useToast>['begin']>> = {};
    const Two = () => { const toast = useToast(); return <button onClick={() => { say.a = toast.begin(); say.b = toast.begin(); say.c = toast.begin(); }}>dwa naraz</button>; };
    render(<ToastProvider><Two /><Buttons /><ToastSlot /></ToastProvider>);
    fireEvent.click(screen.getByText('dwa naraz'));
    act(() => { vi.advanceTimersByTime(50); say.a?.fail('A: ktoś to zmienił'); });
    act(() => { vi.advanceTimersByTime(50); say.b?.show('B: złożone', () => {}); });
    act(() => { vi.advanceTimersByTime(50); say.c?.fail('C: brak połączenia'); });
    act(() => vi.advanceTimersByTime(60_000));
    for (const text of ['A: ktoś to zmienił', 'B: złożone', 'C: brak połączenia']) expect(screen.getByText(text)).toBeTruthy();
    fireEvent.click(screen.getAllByText('Zamknij')[0] as HTMLElement);
    expect(screen.queryByText('A: ktoś to zmienił')).toBeNull();
    expect(screen.getByText('C: brak połączenia')).toBeTruthy();
    // What starts now comes after all of them has been seen.
    act(() => { vi.advanceTimersByTime(50); });
    save();
    expect(screen.getByRole('status').textContent).toBe('Zapisano');
  });

  it('shows in the open card, where the page behind cannot be reached', () => {
    const { rerender } = render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    rerender(<ToastProvider><Buttons /><ToastSlot /><section><ToastSlot /></section></ToastProvider>);
    save();
    expect(screen.getAllByText('Zapisano')).toHaveLength(1);
    expect(screen.getByText('Zapisano').closest('section')).not.toBeNull();
  });
});

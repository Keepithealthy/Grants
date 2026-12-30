import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, ToastSlot, useToast } from './Toast';

function Buttons({ undo }: { undo?: () => void }) {
  const toast = useToast();
  return <>
    <button onClick={() => toast.show('Zapisano', undo)}>zapisz</button>
    <button onClick={() => toast.fail('Brak połączenia. Nic nie zostało zapisane.')}>zepsuj</button>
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

  it('offers Cofnij once and disappears when it is used', () => {
    const undo = vi.fn();
    render(<ToastProvider><Buttons undo={undo} /><ToastSlot /></ToastProvider>);
    save();
    fireEvent.click(screen.getByText('Cofnij'));
    expect(undo).toHaveBeenCalledOnce();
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

  it('shows in the open card, where the page behind cannot be reached', () => {
    const { rerender } = render(<ToastProvider><Buttons /><ToastSlot /></ToastProvider>);
    rerender(<ToastProvider><Buttons /><ToastSlot /><section><ToastSlot /></section></ToastProvider>);
    save();
    expect(screen.getAllByText('Zapisano')).toHaveLength(1);
    expect(screen.getByText('Zapisano').closest('section')).not.toBeNull();
  });
});

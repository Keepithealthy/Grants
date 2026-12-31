import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeCard, formatRoute, invitationLink, parseRoute, useInvitation, useRoute } from './route';

describe('addresses', () => {
  it('reads the project, the screen and the open programme', () => {
    expect(parseRoute('#/kih/programy/OPP-8001-K', ['kih', 'senior']))
      .toEqual({ project: 'kih', view: 'programy', key: 'OPP-8001-K' });
  });

  it('falls back to the first allowed project and the decisions', () => {
    expect(parseRoute('', ['senior'])).toEqual({ project: 'senior', view: 'decyzje', key: null });
    expect(parseRoute('#/kih/wnioski', ['kih'])).toEqual({ project: 'kih', view: 'decyzje', key: null });
  });

  it('keeps the programme of a project the reader cannot see, so the screen can say there is no such one', () => {
    expect(parseRoute('#/senior/programy/OPP-8001-L', ['kih'])).toEqual({ project: 'kih', view: 'programy', key: 'OPP-8001-L' });
  });

  it('survives an address somebody cut or mistyped', () => {
    expect(parseRoute('#/kih/programy/%E0%A4%A', ['kih'])).toEqual({ project: 'kih', view: 'programy', key: null });
    expect(parseRoute('#/kih/programy/', ['kih'])).toEqual({ project: 'kih', view: 'programy', key: null });
  });

  it('writes the address it reads', () => {
    expect(formatRoute(parseRoute('#/kih/terminy', ['kih']))).toBe('#/kih/terminy');
    expect(formatRoute({ project: 'kih', view: 'programy', key: 'OPP-8001-K' })).toBe('#/kih/programy/OPP-8001-K');
  });
});

describe('moving between addresses', () => {
  beforeEach(() => { history.replaceState(null, '', '#/kih/programy/OPP-8001-K'); });
  const allowed: ('kih' | 'senior')[] = ['kih', 'senior'];
  const start = () => renderHook(() => useRoute(allowed));

  it('changes the programme and keeps the screen', () => {
    const { result } = start();
    act(() => result.current[1]({ key: 'OPP-8002-K' }));
    expect(location.hash).toBe('#/kih/programy/OPP-8002-K');
    expect(result.current[0].key).toBe('OPP-8002-K');
  });

  it('closes the card when the screen or the project changes', () => {
    const { result } = start();
    act(() => result.current[1]({ view: 'terminy' }));
    expect(location.hash).toBe('#/kih/terminy');
    act(() => result.current[1]({ key: 'OPP-8001-K' }));
    act(() => result.current[1]({ project: 'senior' }));
    expect(location.hash).toBe('#/senior/terminy');
  });

  it('can replace the address without a new step for the back button', () => {
    const { result } = start();
    const before = history.length;
    act(() => result.current[1]({ key: 'OPP-8003-K' }, true));
    expect(result.current[0].key).toBe('OPP-8003-K');
    expect(history.length).toBe(before);
  });

  it('closes a card opened in the app with the back button, and one opened from a link in place', async () => {
    const { result } = start();
    const linked = history.length;
    act(() => closeCard(result.current[1]));
    expect(location.hash).toBe('#/kih/programy');
    expect(history.length).toBe(linked);

    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    act(() => result.current[1]({ key: 'OPP-8002-K' }));
    act(() => result.current[1]({ key: 'OPP-8003-K' }, true)); // the next one after a decision
    act(() => closeCard(result.current[1]));
    expect(back).toHaveBeenCalledOnce();
  });
});

describe('an invitation', () => {
  it('is in the address its link leads to, and in no other', () => {
    const { result } = renderHook(useInvitation);
    const open = (address: string) => act(() => {
      history.replaceState(null, '', address);
      window.dispatchEvent(new Event('hashchange'));
    });
    open('#/kih/programy/OPP-8001-K');
    expect(result.current).toBeNull();
    open(invitationLink('0123abcd'));
    expect(result.current).toBe('0123abcd');
    expect(location.hash).toBe('#/start/0123abcd');
    open('#/start/0123abcd).');
    expect(result.current, 'with what stood behind it in the message').toBe('0123abcd');
    open('#/start');
    expect(result.current).toBeNull();
  });
});

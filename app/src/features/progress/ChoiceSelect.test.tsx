import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChoiceSelect } from './ChoiceSelect';

const options = [['zlozone', 'Złożone'], ['przyznane', 'Przyznane'], ['odrzucone', 'Odrzucone']].map(([value, label]) => ({ value: value as string, label: label as string }));
afterEach(cleanup);
const start = () => {
  const choose = vi.fn(async () => {});
  render(<ChoiceSelect label="Etap" value="zlozone" options={options} onChoose={choose} />);
  return { choose, select: screen.getByLabelText<HTMLSelectElement>('Etap') };
};
const pick = (select: HTMLSelectElement, value: string) => fireEvent.change(select, { target: { value } });

describe('a select that saves by itself', () => {
  it('saves at once what was picked with the mouse', () => {
    const { choose, select } = start();
    fireEvent.pointerDown(select);
    pick(select, 'przyznane');
    expect(choose).toHaveBeenCalledExactlyOnceWith('przyznane');
  });

  it('does not save what the arrow keys only pass on the way', () => {
    const { choose, select } = start();
    fireEvent.keyDown(select, { key: 'ArrowDown' }); pick(select, 'przyznane');
    fireEvent.keyDown(select, { key: 'ArrowDown' }); pick(select, 'odrzucone');
    expect(choose).not.toHaveBeenCalled();
    expect(select.value).toBe('odrzucone');
    fireEvent.keyDown(select, { key: 'Enter' });
    expect(choose).toHaveBeenCalledExactlyOnceWith('odrzucone');
  });

  it('saves on leaving, and Escape gives the old value back', () => {
    const { choose, select } = start();
    fireEvent.keyDown(select, { key: 'ArrowDown' }); pick(select, 'przyznane');
    fireEvent.keyDown(select, { key: 'Escape' });
    expect(select.value).toBe('zlozone');
    fireEvent.blur(select);
    expect(choose).not.toHaveBeenCalled();
    fireEvent.keyDown(select, { key: 'ArrowDown' }); pick(select, 'przyznane');
    fireEvent.blur(select);
    expect(choose).toHaveBeenCalledExactlyOnceWith('przyznane');
  });
});

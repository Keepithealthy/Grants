import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { ProjectCode } from '../../lib/contract';
import { itemsKey } from './useItems';

/** Dopisanie własnej pozycji. Naborów nie dopisujemy ręcznie — ich fakty należą do importu. */
export function AddItem({ project }: { project: ProjectCode }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [itemType, setItemType] = useState<'zadanie' | 'zgloszenie'>('zadanie');

  const add = useMutation({
    mutationFn: () => api.addItem(project, title.trim(), itemType),
    onSuccess: () => {
      setTitle('');
      setOpen(false);
      void client.invalidateQueries({ queryKey: itemsKey(project) });
    },
  });

  if (!open) {
    return <button type="button" className="btn btn-quiet add-open" onClick={() => setOpen(true)}>Dopisz własną pozycję</button>;
  }

  return (
    <form className="add" onSubmit={(e) => { e.preventDefault(); if (title.trim()) add.mutate(); }}>
      <input className="search" type="text" value={title} autoFocus placeholder="Co trzeba zrobić albo o co się zgłaszamy"
             aria-label="Nazwa pozycji" onChange={(e) => setTitle(e.target.value)} />
      <select className="select" value={itemType} aria-label="Rodzaj"
              onChange={(e) => setItemType(e.target.value as 'zadanie' | 'zgloszenie')}>
        <option value="zadanie">zadanie</option>
        <option value="zgloszenie">zgłoszenie</option>
      </select>
      <button type="submit" className="btn btn-primary" disabled={!title.trim() || add.isPending}>
        {add.isPending ? 'Dopisuję…' : 'Dopisz'}
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => { setOpen(false); setTitle(''); }}>Anuluj</button>
      {add.isError && <p className="notice notice-stop">{(add.error as Error).message}</p>}
    </form>
  );
}

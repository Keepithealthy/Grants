/** Every call the app makes. One place, so the contract is honoured in one place too. */
import { RPC, errorTextPl } from './contract';
import type { HistoryRow, ItemRow, MemberRow, PersonRow, ProjectCode, ResourceRow, SavePatch, DecideArgs } from './contract';
import { supabase } from './supabase';

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(errorTextPl(error));
  return data as T;
}

export const api = {
  me: () => rpc<MemberRow[]>(RPC.me, {}).then((rows) => rows[0] ?? null),
  people: (project: ProjectCode) => rpc<PersonRow[]>(RPC.people, { p_project: project }),
  items: (project: ProjectCode) => rpc<ItemRow[]>(RPC.items, { p_project: project }),
  resources: (project: ProjectCode) => rpc<ResourceRow[]>(RPC.resources, { p_project: project }),
  history: (project: ProjectCode, key: string) => rpc<HistoryRow[]>(RPC.history, { p_project: project, p_key: key }),
  addOpinion: (project: ProjectCode, key: string, body: string) =>
    rpc<null>(RPC.addOpinion, { p_project: project, p_key: key, p_body: body }),
  decide: (project: ProjectCode, keys: string[], { to, seen, reason, question, person }: DecideArgs) =>
    rpc<number>(RPC.decide, {
      p_project: project, p_keys: keys, p_to: to, p_seen: seen,
      p_reason: reason ?? null, p_question: question ?? null, p_person: person ?? null,
    }),
  save: (project: ProjectCode, keys: string[], patch: SavePatch) =>
    rpc<number>(RPC.save, { p_project: project, p_keys: keys, p_patch: patch }),
  addItem: (project: ProjectCode, title: string, itemType: 'zadanie' | 'zgloszenie', relatedKey: string | null = null) =>
    rpc<string>(RPC.addItem, { p_project: project, p_title: title, p_item_type: itemType, p_related_key: relatedKey }),
  removeItem: (project: ProjectCode, key: string) => rpc<number>(RPC.removeItem, { p_project: project, p_key: key }),
};

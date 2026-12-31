/** The words about people and what each of them may see. Free of React, like queue.ts. */
import { PROJECTS } from './contract';
import type { AccessRow, ProjectCode } from './contract';
import { ago, formatDay, programmes } from './queue';

/** The names after "nie widzi już". */
const WITHOUT: Record<ProjectCode, string> = { kih: 'KIH i Dr Kiwi', senior: 'Projektu senioralnego' };

export const projectNames = (codes: ProjectCode[]): string => PROJECTS.filter((p) => codes.includes(p.code)).map((p) => p.name).join(', ');

/** How things stand with somebody, and what kind of link they can be given: nobody needs one to see nothing. */
export function standing({ projects, seen_on, link_until }: AccessRow, today: string): [text: string, link?: string] {
  if (projects.length === 0) return ['bez dostępu'];
  if (link_until) return [`${seen_on ? 'link do nowego hasła ważny' : 'zaproszenie ważne'} do ${formatDay(link_until)}`, 'nowy link'];
  return seen_on ? [`ostatnio ${ago(seen_on, today)}`, 'nowe hasło'] : ['link już nie działa', 'nowy link'];
}

/** What came of a tick. */
export const changeText = (project: ProjectCode, on: boolean): string =>
  on ? `widzi teraz ${projectNames([project])}` : `nie widzi już ${WITHOUT[project]}`;

/** Programmes in progress with nobody to look after them: whoever leads them does not see the project. */
export const unseenText = (leads: number): string =>
  `Prowadzi ${programmes(leads)}, ${leads === 1 ? 'którego' : 'których'} nie widzi. Wskaż kogoś innego w „W toku”.`;

const SHORTEST = 12;
/** In bytes; the account service refuses more. */
const LONGEST = 72;

/** The same two limits as in supabase/functions/start. */
export function passwordProblem(password: string): string | null {
  const length = [...password].length;
  if (length < SHORTEST) return `Hasło musi mieć co najmniej ${SHORTEST} znaków.${length ? ` Teraz ma ${length}.` : ''}`;
  return new TextEncoder().encode(password).length > LONGEST ? 'To hasło jest za długie. Skróć je.' : null;
}

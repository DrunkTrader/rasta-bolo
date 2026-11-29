// Turns one spoken sentence into route parts. Speech recognition often returns no
// punctuation, so this works on words, not commas. It only keeps words that were said.
import * as L from './lexicon.js';
import type { Side } from './lexicon.js';

export interface Move { side: Side | null; at: string }
export interface Route {
  start: string;
  moves: Move[];
  house: string;
  floor: string;
  note: string;
  corrected: boolean; // the speaker changed their mind about a side
}

interface Tok { raw: string; low: string; brk: boolean } // brk: punctuation followed

// Nukta and chandrabindu vary between recognisers; compare without them.
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/़/g, '').replace(/ँ/g, 'ं').normalize('NFC');

export function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  for (const part of text.trim().split(/\s+/)) {
    const raw = part.replace(/^[,.;!?।"'()-]+|[,.;!?।"'()-]+$/g, '');
    const brk = /[,.;!?।]$/.test(part);
    if (raw) out.push({ raw, low: fold(raw), brk });
    else if (brk && out.length) out[out.length - 1]!.brk = true;
  }
  return out;
}

const compiled = new Map<string[], string[][]>();
function phrases(list: string[]): string[][] {
  let p = compiled.get(list);
  if (!p) {
    p = list.map((s) => fold(s).split(' ')).sort((a, b) => b.length - a.length);
    compiled.set(list, p);
  }
  return p;
}

/** Number of tokens matched by the longest phrase starting at i, or 0. */
export function matchAt(toks: Tok[], i: number, list: string[]): number {
  for (const p of phrases(list)) {
    if (p.every((w, k) => toks[i + k]?.low === w)) return p.length;
  }
  return 0;
}

const join = (toks: Tok[]) => toks.map((t) => t.raw).join(' ');

function strip(toks: Tok[], list: string[], ends: 'start' | 'end' | 'both'): Tok[] {
  let from = 0;
  let to = toks.length;
  if (ends !== 'end') {
    for (let n; from < to && (n = matchAt(toks, from, list)); ) from += n;
  }
  if (ends !== 'start') {
    let again = true;
    while (again && to > from) {
      again = false;
      for (const p of phrases(list)) {
        const s = to - p.length;
        if (s >= from && p.every((w, k) => toks[s + k]!.low === w)) { to = s; again = true; break; }
      }
    }
  }
  return toks.slice(from, to);
}

/** A place name with its "se / ke baad / after" removed. */
export function placeName(toks: Tok[]): string {
  let t = strip(toks, L.FILLERS, 'both');
  t = strip(t, L.AFTER_PLACE, 'end');
  t = strip(t, L.BEFORE_PLACE, 'start');
  return join(strip(t, L.FILLERS, 'both'));
}

function sideAt(toks: Tok[], i: number): { side: Side; len: number } | null {
  let best: { side: Side; len: number } | null = null;
  for (const side of ['left', 'right', 'straight'] as Side[]) {
    const len = matchAt(toks, i, L.SIDES[side]);
    if (len && (!best || len > best.len)) best = { side, len };
  }
  return best;
}

interface Turn { from: number; to: number; side: Side | null; corrected: boolean; rejected: boolean }

function findTurns(toks: Tok[]): Turn[] {
  const turns: Turn[] = [];
  for (let i = 0; i < toks.length; ) {
    const s = sideAt(toks, i);
    const verb = matchAt(toks, i, L.TURN_WORDS);
    if (!s && !verb) { i++; continue; }
    // "turn left": the verb comes first in English.
    if (!s && sideAt(toks, i + verb)) { i += verb; continue; }
    let side = s ? s.side : null;
    let j = i + (s ? s.len : verb);
    let corrected = false;
    // "left nahin right": the last choice wins.
    const skipVerbs = (p: number) => {
      for (let n; (n = matchAt(toks, p, L.TURN_WORDS) || matchAt(toks, p, L.FILLERS)); ) p += n;
      return p;
    };
    for (;;) {
      // "left lo nahi right", "turn left no turn right": verbs may sit around the "no".
      let k = skipVerbs(j);
      let negated = false;
      for (let n; (n = matchAt(toks, k, L.NEGATIONS)); ) { k += n; negated = true; }
      if (negated) k = skipVerbs(k);
      const next = negated ? sideAt(toks, k) : null;
      if (!next) break;
      side = next.side;
      corrected = true;
      j = k + next.len;
    }
    // "left mat lena", "do not turn left": this side is rejected, not travelled.
    let begin = i;
    let rejected = false;
    for (let k = Math.max(0, i - 4); k < i; k++) {
      const n = matchAt(toks, k, L.REJECT_BEFORE);
      if (!n) continue;
      let p = k + n;
      while (p < i && (matchAt(toks, p, L.TURN_WORDS) || matchAt(toks, p, L.FILLERS))) p++;
      // "mat" right after an earlier side belongs to that side.
      if (p === i && !(k > 0 && sideAt(toks, k - 1))) { begin = k; rejected = true; }
    }
    let after = j;
    for (let n; (n = matchAt(toks, after, L.TURN_WORDS)); ) after += n;
    if (matchAt(toks, after, L.REJECT_AFTER)) { rejected = true; j = after + 1; }
    // "left mudiye", "right le lijiye": swallow the verb.
    for (let n; (n = matchAt(toks, j, L.TURN_WORDS) || matchAt(toks, j, L.FILLERS)); ) j += n;
    const prev = turns[turns.length - 1];
    if (prev && prev.to === i && side === null) prev.to = j;
    else turns.push({ from: begin, to: j, side, corrected, rejected });
    i = j;
  }
  return turns;
}

function takeFloor(toks: Tok[]): { floor: string; rest: Tok[] } {
  let floor = '';
  let rest = toks;
  for (let i = 0; i < rest.length; i++) {
    const name = matchAt(rest, i, L.FLOOR_NAMES);
    const num = name || (L.NUMBERS[rest[i]!.low] ? 1 : 0);
    let len = num ? matchAt(rest, i + num, L.FLOOR_WORDS) : 0;
    if (len) len += num;
    else if (rest[i]!.low === 'basement' || rest[i]!.low === fold('बेसमेंट')) len = 1;
    if (!len) continue;
    // The last floor said wins.
    floor = join(rest.slice(i, i + len));
    // "second floor nahi third floor": drop the rejected one and the "nahi".
    let end = i + len;
    for (let n; (n = matchAt(rest, end, L.NEGATIONS)); ) end += n;
    rest = [...rest.slice(0, i), ...rest.slice(end)];
    i--;
  }
  return { floor, rest };
}

/** Where the house description begins: its first house word plus leading "teesra neela". */
function houseStart(toks: Tok[]): number {
  for (let i = 0; i < toks.length; i++) {
    if (!matchAt(toks, i, L.HOUSE_WORDS)) continue;
    let s = i;
    while (s > 0 && !toks[s - 1]!.brk && L.HOUSE_LEADS.some((w) => fold(w) === toks[s - 1]!.low)) s--;
    return s;
  }
  return -1;
}

/** Splits at "phir", "then" and punctuation. */
function clauses(toks: Tok[]): Tok[][] {
  const out: Tok[][] = [[]];
  for (let i = 0; i < toks.length; ) {
    const c = matchAt(toks, i, L.CONNECTORS);
    // "ke uske baad" is a connector; plain "ke baad" belongs to the place before it.
    if (c) { out.push([]); i += c; continue; }
    out[out.length - 1]!.push(toks[i]!);
    // "left, no right" is one thought: do not split before a negation.
    if (toks[i]!.brk && !matchAt(toks, i + 1, L.NEGATIONS)) out.push([]);
    i++;
  }
  return out.filter((c) => c.length);
}

export function extract(text: string): Route {
  const route: Route = { start: '', moves: [], house: '', floor: '', note: '', corrected: false };
  const { floor, rest } = takeFloor(tokenize(text));
  route.floor = floor;
  const notes: string[] = [];
  const houses: string[] = [];

  const placeOrHouse = (seg: Tok[]) => {
    if (!seg.length) return;
    const h = houseStart(seg);
    const before = h < 0 ? seg : seg.slice(0, h);
    if (h >= 0) houses.push(join(strip(seg.slice(h), L.FILLERS, 'end')));
    const name = placeName(before);
    if (!name) return;
    if (!route.start && !route.moves.length) route.start = name;
    else notes.push(join(strip(before, L.FILLERS, 'both')));
  };

  for (const clause of clauses(rest)) {
    const turns = findTurns(clause);
    if (!turns.length) { placeOrHouse(clause); continue; }
    let from = 0;
    turns.forEach((turn, n) => {
      const before = clause.slice(from, turn.from);
      if (turn.rejected) {
        placeOrHouse(before);
        route.corrected = true;
        from = turn.to;
        return;
      }
      const move: Move = { side: turn.side, at: placeName(before) };
      if (move.at && !route.start && !route.moves.length) { route.start = move.at; move.at = ''; }
      route.moves.push(move);
      route.corrected ||= turn.corrected;
      from = turn.to;
      // "turn left after the temple": the place follows the turn.
      if (n === turns.length - 1 && matchAt(clause, from, L.BEFORE_PLACE)) {
        const h = houseStart(clause.slice(from));
        const end = h < 0 ? clause.length : from + h;
        const place = placeName(clause.slice(from, end));
        if (place) {
          if (!route.start && route.moves.length === 1) route.start = place;
          else move.at ||= place;
        }
        from = end;
      }
    });
    placeOrHouse(clause.slice(from));
  }

  route.house = houses.join(', ');
  route.note = notes.join(', ');
  return route;
}

/** True when every token belongs to a phrase from one of the lists. */
function only(toks: Tok[], lists: string[][]): boolean {
  for (let i = 0; i < toks.length; ) {
    const n = Math.max(0, ...lists.map((l) => matchAt(toks, i, l)));
    if (!n) return false;
    i += n;
  }
  return toks.length > 0;
}
const has = (toks: Tok[], list: string[]) => toks.some((_, i) => matchAt(toks, i, list));

/** "step do", "doosra wala galat hai", "2" give 2. "bata do" is not a number. */
export function stepNumber(text: string): number | null {
  const toks = tokenize(text);
  const value = (t: Tok | undefined) => (t ? (/^\d{1,2}$/.test(t.low) ? Number(t.low) : L.NUMBERS[t.low] ?? L.NUMBERS[t.raw]) : undefined);
  for (let i = 0; i < toks.length; i++) {
    if (matchAt(toks, i, L.STEP_NAMES)) {
      const n = value(toks[i + 1]) ?? value(toks[i - 1]);
      if (n) return n;
    }
  }
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    // "do" also means "give": count it only alone or before "wala".
    if ((t.low === 'do' || t.low === 'दो') && toks.length > 1 && !/^(wala|vala|वाला)$/.test(toks[i + 1]?.low ?? '')) continue;
    const n = value(t);
    if (n) return n;
  }
  return null;
}

export type Command = 'yes' | 'no' | 'repeat' | 'restart' | null;

/** Replies such as "haan, theek hai". Anything with extra words is not a yes. */
export function command(text: string): Command {
  const toks = tokenize(text);
  if (!toks.length || toks.length > 8) return null;
  if (has(toks, L.REPEAT) && only(toks, [L.REPEAT, L.REPEAT_FILLERS])) return 'repeat';
  if (has(toks, L.RESTART) && only(toks, [L.RESTART, L.RESTART_FILLERS])) return 'restart';
  if (has(toks, L.NO) && toks.length <= 6) return 'no';
  if (has(toks, L.YES) && only(toks, [L.YES, L.YES_FILLERS])) return 'yes';
  return null;
}

/** True when a reply says nothing about the route ("haan", "pata nahi", "um"). */
export const isNonAnswer = (text: string) => only(tokenize(text), [L.NON_ANSWERS]);
export const isDone = (text: string) => only(tokenize(text), [L.DONE, L.FILLERS]);
export type RiderCommand = keyof typeof L.RIDER | null;
export function riderCommand(text: string): RiderCommand {
  const toks = tokenize(text);
  // "arrived" and "stop" are checked before "next", so "ho gaya, pahunch gaya" arrives.
  return (['arrived', 'stop', 'repeat', 'back', 'next'] as const).find((k) => has(toks, L.RIDER[k])) ?? null;
}
export const isCancel = (text: string) => has(tokenize(text), L.CANCEL);

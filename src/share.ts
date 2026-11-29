// A confirmed card travels inside the link, after "#". Browsers do not send that part
// to the server. Links come from strangers, so decoding checks every field.
import type { Route } from './extract.js';
import type { Lang } from './phrases.js';

export interface Pin { lat: number; lng: number }
export interface Card { lang: Lang; route: Route; pin?: Pin }

export const mapsLink = (pin: Pin) => `https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}`;

const validPin = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180;

const MAX_TEXT = 160;
const MAX_MOVES = 12;
const MAX_ENCODED = 6000;
const SIDE_CODE = { left: 'l', right: 'r', straight: 's' } as const;
const SIDE_NAME = { l: 'left', r: 'right', s: 'straight' } as const;

export function encodeCard({ lang, route, pin }: Card): string {
  const data: unknown[] = [1, lang, route.start, route.moves.filter((m) => m.side).map((m) => [SIDE_CODE[m.side!], m.at]), route.house, route.floor, route.note];
  if (pin) data.push([pin.lat, pin.lng]);
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const text = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_TEXT;

export function decodeCard(encoded: string): Card | null {
  if (!encoded || encoded.length > MAX_ENCODED || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const bin = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!Array.isArray(data) || (data.length !== 7 && data.length !== 8) || data[0] !== 1) return null;
    const [, lang, start, moves, house, floor, note, pin] = data;
    if (data.length === 8 && !validPin(pin)) return null;
    if ((lang !== 'hi' && lang !== 'en') || !text(start) || !text(house) || !text(floor) || !text(note)) return null;
    if (!Array.isArray(moves) || moves.length > MAX_MOVES) return null;
    const parsed: Route['moves'] = [];
    for (const m of moves) {
      if (!Array.isArray(m) || !text(m[1]) || !Object.hasOwn(SIDE_NAME, m[0])) return null;
      parsed.push({ side: SIDE_NAME[m[0] as keyof typeof SIDE_NAME], at: m[1] });
    }
    if (!start || !parsed.length || !house) return null;
    const route = { start, moves: parsed, house, floor, note, corrected: false };
    return validPin(pin) ? { lang, route, pin: { lat: pin[0], lng: pin[1] } } : { lang, route };
  } catch {
    return null;
  }
}

/** True when every field fits in a link that will decode again. */
export function fits(card: Card): boolean {
  return decodeCard(encodeCard(card)) !== null;
}

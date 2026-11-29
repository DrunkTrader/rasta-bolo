// Screens. The conversation logic lives in dialog.ts; this file only draws and listens.
import { initial, hear, steps, readBack, setLang, question, startGuided, type State, type Step } from './dialog.js';
import { say, type Lang } from './phrases.js';
import { listen, speak, hush, canListen, type MicError } from './speech.js';
import { encodeCard, decodeCard, fits, mapsLink, type Card, type Pin } from './share.js';
import { riderCommand } from './extract.js';
import { SAMPLES } from './samples.js';

type Mode = 'waiting' | 'listening' | 'understanding' | 'speaking';

const SAVED = 'rasta-bolo-card';
const LANG = 'rasta-bolo-lang';
const root = document.getElementById('app')!;
const live = document.getElementById('live')!;

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

let lang: Lang = store.get(LANG) === 'en' ? 'en' : 'hi';
let state: State = initial(lang);
let prompt = say(lang).askRoute;
let heard = '';
let mode: Mode = 'waiting';
let notice = canListen ? '' : say(lang).micUnsupported;
let mic: ReturnType<typeof listen> | null = null;
let micBlocked = false;
let drawnRoad = '';
let keepFocus = '';
let session = 0; // callbacks from a cancelled microphone session are ignored

function stopMic() {
  session++;
  mic?.cancel();
  mic = null;
}

type Child = Node | string | false | null | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v as EventListener);
    else if (v !== false && v !== undefined) node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c || c === '') node.append(c);
  return node;
}
const button = (label: string, onclick: () => void, cls = 'btn') => el('button', { type: 'button', class: cls, onclick, 'data-key': label }, label);

const ICONS: Record<string, string> = { left: '↰', right: '↱', straight: '↑' };

function icon(step: Step): string {
  if (step.kind === 'move') return ICONS[state.route.moves[step.index]?.side ?? 'straight']!;
  return { start: '◎', house: '⌂', floor: '≡', note: '!' }[step.kind];
}

/** The route drawn as a road with one milestone per step. */
function road(list: Step[], iconFor: (s: Step) => string, current = -1): HTMLElement {
  const t = say(lang);
  // Animate only when the steps change, not on every redraw.
  const key = list.map((s) => s.text).join('|');
  const fresh = key !== drawnRoad;
  drawnRoad = key;
  return el('ol', { class: fresh ? 'road fresh' : 'road' }, ...list.map((s, i) =>
    el('li', { class: `stone${i === current ? ' current' : ''}`, 'aria-current': i === current ? 'step' : false },
      el('div', { class: 'marker', 'aria-hidden': true }, el('b', {}, String(i + 1)), el('span', {}, iconFor(s))),
      el('div', { class: 'what' },
        el('p', {}, s.text),
        // Names are kept exactly as heard, so ask the speaker to look at them.
        state.stage === 'review' && s.heard && el('small', {}, `${t.checkName}: `, el('mark', {}, s.heard)),
      ),
    )));
}

function refreshLang() {
  document.documentElement.lang = lang;
}

function setMode(next: Mode) {
  mode = next;
  render();
}

async function talk(text: string) {
  prompt = text;
  live.textContent = text;
  setMode('speaking');
  await speak(text, lang);
  setMode('waiting');
}

function feed(text: string) {
  stopMic();
  heard = text;
  // Any change to the card drops the old pin and note.
  if (state.stage !== 'confirmed') { pin = undefined; pinNote = ''; }
  notice = '';
  setMode('understanding');
  const reply = hear(state, text);
  state = reply.state;
  if (state.stage === 'confirmed') save();
  void talk(reply.say);
}

function micFailed(error: MicError) {
  const t = say(lang);
  if (error === 'denied') { micBlocked = true; notice = t.micDenied; setMode('waiting'); return; }
  if (error === 'network') { notice = t.network; setMode('waiting'); return; }
  // Silence and noise count as a failed try, so the choice buttons appear after two.
  state = { ...state, failures: state.failures + 1 };
  void talk(error === 'silence' ? t.heardNothing : t.noisy);
}

function tapMic() {
  if (mode === 'listening') { mic?.stop(); return; }
  if (mode === 'speaking') return; // never listen while the app is speaking
  hush();
  heard = '';
  notice = '';
  const mine = ++session;
  const current = () => mine === session;
  mic = listen(lang, {
    onInterim: (text) => { if (!current()) return; heard = text; const box = document.getElementById('heard'); if (box) box.textContent = text; },
    onFinal: (text) => { if (current()) feed(text); },
    onError: (error) => { if (current()) micFailed(error); },
    onEnd: () => { if (!current()) return; mic = null; if (mode === 'listening') setMode('waiting'); },
  });
  setMode('listening');
}

function reset() {
  pin = undefined;
  pinNote = '';
  stopMic();
  hush();
  state = initial(lang);
  prompt = say(lang).askRoute;
  heard = '';
  mode = 'waiting';
  render();
}

function switchLang(next: Lang) {
  stopMic();
  hush();
  lang = next;
  store.set(LANG, lang);
  refreshLang();
  state = setLang(state, lang);
  prompt = question(state);
  notice = canListen ? '' : say(lang).micUnsupported;
  mode = 'waiting';
  render();
}

let pin: Pin | undefined;
let pinNote = '';
const currentCard = (): Card => (pin ? { lang, route: state.route, pin } : { lang, route: state.route });

// Location is read only when the resident taps the button.
function addPin() {
  const t = say(lang);
  const failed = () => { pinNote = t.pinFailed; render(); };
  if (!navigator.geolocation) return failed();
  navigator.geolocation.getCurrentPosition((p) => {
    if (state.stage !== 'confirmed') return;
    const round = (n: number) => Math.round(n * 1e5) / 1e5;
    pin = { lat: round(p.coords.latitude), lng: round(p.coords.longitude) };
    pinNote = say(lang).pinAdded;
    save();
    render();
  }, failed, { enableHighAccuracy: true, timeout: 10000 });
}
const linkFor = (card: Card) => `${location.origin}${location.pathname}#c=${encodeCard(card)}`;

function save() {
  if (fits(currentCard())) store.set(SAVED, encodeCard(currentCard()));
}

function header(): HTMLElement {
  const t = say(lang);
  const toggle = (code: Lang, label: string) => el('button', {
    type: 'button', class: 'lang', lang: code, 'aria-pressed': String(lang === code), 'data-key': `lang-${code}`,
    onclick: () => { if (lang !== code) { if (location.hash.startsWith('#c=')) { lang = code; store.set(LANG, code); refreshLang(); render(); } else switchLang(code); } },
  }, label);
  return el('header', {},
    el('div', { class: 'brand' }, el('span', { class: 'logo', 'aria-hidden': true }),
      el('div', {}, el('h1', {}, lang === 'hi' ? 'रास्ता बोलो' : 'Rasta Bolo'), el('p', {}, t.tagline))),
    el('div', { class: 'langs', role: 'group', 'aria-label': 'Language' }, toggle('hi', 'हिं'), toggle('en', 'EN')),
  );
}

/** Buttons that do the same thing as the voice replies. */
function choices(): HTMLElement | null {
  const t = say(lang);
  const word = (hi: string, en: string) => (lang === 'hi' ? hi : en);
  const row = (...kids: Child[]) => el('div', { class: 'choices' }, ...kids);
  const sideButtons = () => row(
    button(`↰ ${word('बाएँ', 'Left')}`, () => feed(word('बाएँ', 'left'))),
    button(`↑ ${word('सीधे', 'Straight')}`, () => feed(word('सीधे', 'straight'))),
    button(`↱ ${word('दाएँ', 'Right')}`, () => feed(word('दाएँ', 'right'))),
  );
  switch (state.stage) {
    case 'ask-field':
      // Turn buttons are offered at once for a side question, and after two failures for a turn.
      if (state.field === 'more') return row(button(t.done, () => feed(word('बस', 'done')), 'btn go'), ...Array.from(sideButtons().children));
      return state.field === 'side' || (state.field === 'move' && (state.guided || state.failures >= 2)) ? sideButtons() : null;
    case 'edit-step': {
      const step = steps(state.route, lang)[state.editing];
      return step?.kind === 'move' ? sideButtons() : null;
    }
    case 'review':
      return row(button(t.yes, () => feed(word('हाँ', 'yes')), 'btn go'), button(t.no, () => feed(word('नहीं', 'no'))), button(t.repeat, () => feed(word('फिर से', 'repeat'))));
    case 'pick-step':
      return row(...steps(state.route, lang).map((_, i) => button(`${t.step} ${i + 1}`, () => feed(`step ${i + 1}`))));
    case 'confirm-restart':
      return row(button(word('हाँ', 'Yes'), () => feed(word('हाँ', 'yes'))), button(word('नहीं', 'No'), () => feed(word('नहीं', 'no')), 'btn go'));
    default:
      return null;
  }
}

function shareBox(): HTMLElement {
  const t = say(lang);
  const card = currentCard();
  if (!fits(card)) return el('p', { class: 'notice' }, t.didNotGet);
  const link = linkFor(card);
  const message = `${t.visitorTitle}:\n${readBack(state.route, lang)}\n${link}`;
  const field = el('input', { class: 'link', readonly: true, value: link, 'aria-label': t.copy, onfocus: (e: Event) => (e.target as HTMLInputElement).select() });
  const copy = button(t.copy, () => {
    const done = () => { copy.textContent = t.copied; live.textContent = t.copied; };
    const manual = () => { field.focus(); field.select(); };
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, manual);
    else manual();
  });
  return el('section', { class: 'share' },
    el('a', { class: 'btn go wide', href: `https://wa.me/?text=${encodeURIComponent(message)}`, target: '_blank', rel: 'noopener noreferrer' }, t.share),
    el('div', { class: 'copyrow' }, field, copy),
    el('p', { class: 'hint' }, t.shareWarning),
    pin ? button(t.removePin, () => { pin = undefined; pinNote = ''; save(); render(); }, 'btn quiet') : button(t.addPin, addPin),
    pinNote && el('p', { class: 'notice', role: 'status' }, pinNote),
  );
}

function extras(): Child[] {
  const t = say(lang);
  if (state.stage !== 'ask-route') return [];
  const [full, missing, corrected] = SAMPLES[lang];
  const sample = (label: string, text: string) => el('button', { type: 'button', class: 'sample', 'data-key': label, onclick: () => feed(text) }, el('b', {}, label), el('span', {}, `“${text}”`));
  const saved = decodeCard(store.get(SAVED) ?? '');
  return [
    button(t.guided, () => { stopMic(); hush(); const reply = startGuided(lang); state = reply.state; heard = ''; void talk(reply.say); }, 'btn'),
    el('section', { class: 'samples' }, el('h2', {}, t.samples), sample(t.sampleFull, full), sample(t.sampleMissing, missing), sample(t.sampleCorrection, corrected)),
    saved && el('section', { class: 'saved' }, el('h2', {}, t.saved), el('p', {}, saved.route.start, ' → ', saved.route.house),
      el('div', { class: 'choices' },
        button(t.open, () => { lang = saved.lang; refreshLang(); state = { ...initial(lang), stage: 'confirmed', route: saved.route }; pin = saved.pin; prompt = say(lang).cardReady; render(); }),
        button(t.remove, () => { store.del(SAVED); render(); }),
      )),
  ];
}

function resident(): Child[] {
  const t = say(lang);
  const list = steps(state.route, lang);
  const typing = el('input', { type: 'text', name: 'typed', maxlength: 300, autocomplete: 'off', 'aria-label': t.typeInstead, placeholder: t.typeInstead, 'data-key': 'typed' });
  const speaking = mode === 'speaking';
  return [
    el('section', { class: 'ask' },
      el('p', { class: 'prompt', tabindex: -1 }, state.stage === 'review' && !state.failures ? t.isThisRight : prompt),
      heard && el('p', { class: 'heard' }, `${t.youSaid}: `, el('q', { id: 'heard' }, heard)),
      !heard && el('p', { class: 'heard', id: 'heard' }),
      notice && el('p', { class: 'notice', role: 'alert' }, notice),
    ),
    list.length > 0 && road(list, icon, state.stage === 'edit-step' ? state.editing : -1),
    choices(),
    state.stage === 'confirmed' && shareBox(),
    ...extras(),
    el('form', { class: 'typeform', onsubmit: (e: Event) => { e.preventDefault(); const v = typing.value.trim(); if (v) { hush(); feed(v); } } },
      typing, el('button', { type: 'submit', class: 'btn', 'data-key': 'send' }, t.send)),
    el('p', { class: 'hint' }, t.voicePrivacy),
    state.stage !== 'ask-route' && button(t.restart, reset, 'btn quiet'),
    el('div', { class: `dock ${mode}` },
      el('p', { class: 'status', role: 'status' }, mode === 'waiting' ? (canListen && !micBlocked ? t.tapToSpeak : t.typeInstead) : t[mode]),
      el('button', {
        type: 'button', class: 'mic', onclick: tapMic, 'data-key': 'mic',
        disabled: !canListen || micBlocked || speaking || mode === 'understanding',
        'aria-label': t.tapToSpeak, 'aria-pressed': String(mode === 'listening'),
      }, el('span', { class: 'glyph', 'aria-hidden': true })),
      speaking && button('■', () => { hush(); setMode('waiting'); }, 'btn stop'),
    ),
  ];
}

let at = 0;
let riding = false;
let wake: { release(): Promise<void> } | null = null;

function stopRide() {
  riding = false;
  stopMic();
  hush();
  void wake?.release().catch(() => {});
  wake = null;
}

/** Speak a line, then listen for the visitor's next word. Never listens while speaking. */
async function rideSay(card: Card, line: string, then: 'listen' | 'stop') {
  stopMic();
  mode = 'speaking';
  render();
  await speak(line, card.lang);
  if (!riding) return;
  if (then === 'stop') { stopRide(); mode = 'waiting'; render(); return; }
  rideListen(card);
}

function rideListen(card: Card) {
  if (!riding || !canListen) return;
  mode = 'listening';
  render();
  const mine = ++session;
  const current = () => mine === session && riding;
  mic = listen(card.lang, {
    onInterim: () => {},
    onFinal: (text) => { if (current()) rideHear(card, text); },
    onError: (error) => {
      if (!current()) return;
      // Minutes of silence or street noise are normal between turns: keep listening.
      if (error === 'silence' || error === 'noise') { setTimeout(() => { if (current()) rideListen(card); }, 300); return; }
      // Cannot listen at all: say so, because the rider is not looking at the screen.
      const t = say(card.lang);
      void rideSay(card, error === 'denied' ? t.micDenied : error === 'network' ? t.network : t.didNotGet, 'stop');
    },
    onEnd: () => {},
  });
}

function rideHear(card: Card, text: string) {
  const list = steps(card.route, card.lang);
  const cmd = riderCommand(text);
  if (cmd === 'stop') { stopRide(); mode = 'waiting'; render(); return; }
  if (cmd === 'arrived') { void rideSay(card, say(card.lang).arrived, 'stop'); return; }
  if (cmd === 'next') at = Math.min(list.length - 1, at + 1);
  if (cmd === 'back') at = Math.max(0, at - 1);
  if (cmd) void rideSay(card, list[at]!.text, 'listen');
  else rideListen(card); // talk not meant for us
}

function startRide(card: Card) {
  riding = true;
  at = 0;
  // Keeps the screen on in a rider's phone holder, where supported.
  (navigator as any).wakeLock?.request('screen').then((w: typeof wake) => { wake = w; }).catch(() => {});
  void rideSay(card, steps(card.route, card.lang)[0]!.text, 'listen');
}

function visitor(encoded: string): Child[] {
  const card = decodeCard(encoded);
  const t = say(lang);
  const own = el('a', { class: 'btn quiet', href: location.pathname }, t.makeYours);
  if (!card) return [el('p', { class: 'notice', role: 'alert' }, t.badLink), own];
  // Steps are shown in the language the card was made in.
  const list = steps(card.route, card.lang);
  at = Math.min(at, list.length - 1);
  const iconFor = (s: Step) => (s.kind === 'move' ? ICONS[card.route.moves[s.index]!.side!]! : { start: '◎', house: '⌂', floor: '≡', note: '!' }[s.kind]);
  const go = (n: number) => { at = Math.max(0, Math.min(list.length - 1, n)); render(); void speak(list[at]!.text, card.lang); };
  return [
    el('h2', { class: 'visit' }, t.visitorTitle),
    card.pin && el('a', { class: 'btn wide', href: mapsLink(card.pin), target: '_blank', rel: 'noopener noreferrer' }, t.maps),
    canListen && button(riding ? t.stopHandsFree : t.handsFree, () => { if (riding) { stopRide(); mode = 'waiting'; render(); } else startRide(card); }, riding ? 'btn wide' : 'btn go wide'),
    riding && el('p', { class: `ride ${mode}`, role: 'status' }, `${t[mode]} · ${t.riderHelp}`),
    road(list, iconFor, at),
    el('div', { class: 'pager' },
      button(`← ${t.previous}`, () => go(at - 1)),
      button(`🔊 ${t.listen}`, () => go(at), 'btn go'),
      button(`${t.next} →`, () => go(at + 1)),
    ),
    el('p', { class: 'hint', role: 'status' }, `${at + 1} / ${list.length}`),
    own,
  ];
}

function render() {
  const focused = (document.activeElement as HTMLElement | null)?.getAttribute('data-key');
  const draft = root.querySelector<HTMLInputElement>('input[name=typed]')?.value;
  const visiting = location.hash.startsWith('#c=');
  root.replaceChildren(...[header(), el('main', {}, ...(visiting ? visitor(location.hash.slice(3)) : resident()))]);
  document.body.classList.toggle('visiting', visiting);
  if (draft && mode !== 'understanding') { const input = root.querySelector<HTMLInputElement>('input[name=typed]'); if (input && heard !== draft) input.value = draft; }
  if (focused) keepFocus = focused;
  if (keepFocus) {
    const same = root.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(keepFocus)}"]`);
    // If that control is gone, move to the question instead of losing focus.
    (same && !same.disabled ? same : root.querySelector<HTMLElement>('.prompt'))?.focus({ preventScroll: true });
  }
}

// A visitor sees the controls in the card's language until they choose otherwise.
function followCard() {
  const card = location.hash.startsWith('#c=') ? decodeCard(location.hash.slice(3)) : null;
  if (card) lang = card.lang;
}

addEventListener('hashchange', () => { at = 0; stopRide(); followCard(); mode = 'waiting'; refreshLang(); render(); });
followCard();
refreshLang();
render();

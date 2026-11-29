// The conversation as a pure state machine: text in, new state and words to say out.
// No browser APIs here, so every voice path can be tested.
import { fits } from './share.js';
import { extract, command, stepNumber, placeName, tokenize, isNonAnswer, isCancel, isDone, type Route, type Move } from './extract.js';
import type { Side } from './lexicon.js';
import { say, sideWord, type Lang } from './phrases.js';

export type Field = 'start' | 'move' | 'side' | 'more' | 'house';
export type Stage = 'ask-route' | 'ask-field' | 'review' | 'pick-step' | 'edit-step' | 'confirm-restart' | 'confirmed';

export interface State {
  lang: Lang;
  stage: Stage;
  route: Route;
  field: Field | null;
  moveIndex: number; // which turn a side question is about
  editing: number;   // step being corrected
  failures: number;
  guided: boolean;    // one question at a time
  turnsDone: boolean; // guided mode: no more turns to ask about
}

export interface Reply { state: State; say: string }

export interface Step { kind: 'start' | 'move' | 'house' | 'floor' | 'note'; index: number; text: string; heard: string }

const emptyRoute = (): Route => ({ start: '', moves: [], house: '', floor: '', note: '', corrected: false });

export const initial = (lang: Lang): State => ({
  lang, stage: 'ask-route', route: emptyRoute(), field: null, moveIndex: -1, editing: -1, failures: 0, guided: false, turnsDone: false,
});

/** Guided mode asks for start, turns and house separately, so little can be misread. */
export function startGuided(lang: Lang): Reply {
  const state: State = { ...initial(lang), guided: true, stage: 'ask-field', field: 'start' };
  return { state, say: say(lang).askStart };
}

/** Numbered steps for a route. `heard` is the speaker's own place or house words. */
export function steps(route: Route, lang: Lang): Step[] {
  const t = say(lang);
  const out: Step[] = [];
  if (route.start) out.push({ kind: 'start', index: 0, text: t.stepStart(route.start), heard: route.start });
  route.moves.forEach((m, index) => {
    if (m.side) out.push({ kind: 'move', index, text: t.stepMove(m.at, sideWord(lang, m.side)), heard: m.at });
  });
  if (route.house) out.push({ kind: 'house', index: 0, text: t.stepHouse(route.house), heard: route.house });
  if (route.floor) out.push({ kind: 'floor', index: 0, text: t.stepFloor(route.floor), heard: '' });
  if (route.note) out.push({ kind: 'note', index: 0, text: t.stepNote(route.note), heard: route.note });
  return out;
}

export const readBack = (route: Route, lang: Lang) =>
  steps(route, lang).map((s, i) => `${i + 1}. ${s.text}.`).join(' ');

/** Ask for the first missing part, or read everything back. */
function next(state: State, prefix = ''): Reply {
  const t = say(state.lang);
  const r = state.route;
  const open = r.moves.findIndex((m) => !m.side);
  let field: Field | null = null;
  if (!r.start) field = 'start';
  else if (open >= 0) field = 'side';
  else if (!r.moves.length) field = 'move';
  else if (state.guided && !state.turnsDone && r.moves.length < 12) field = 'more';
  else if (!r.house) field = 'house';

  // Say so before the speaker confirms, not after.
  if (!field && !fits({ lang: state.lang, route: r })) return { state: initial(state.lang), say: t.tooLong };

  if (!field) {
    return {
      state: { ...state, stage: 'review', field: null, editing: -1, failures: 0 },
      say: `${prefix}${readBack(r, state.lang)} ${t.isThisRight}`,
    };
  }
  const asked: State = { ...state, stage: 'ask-field', field, moveIndex: open, editing: -1 };
  return { state: asked, say: prefix + question(asked) };
}

/** The question currently being asked, in the current language. */
export function question(state: State): string {
  const t = say(state.lang);
  const r = state.route;
  switch (state.stage) {
    case 'ask-route': return t.askRoute;
    case 'ask-field':
      return state.field === 'start' ? t.askStart
        : state.field === 'move' ? t.askMove
        : state.field === 'more' ? t.askMore
        : state.field === 'house' ? t.askHouse
        : t.askSide(r.moves[state.moveIndex]?.at || (state.moveIndex === 0 ? r.start : ''));
    case 'review': return t.isThisRight;
    case 'pick-step': return t.whichStep;
    case 'edit-step': return t.sayStepAgain(state.editing + 1, steps(r, state.lang)[state.editing]!.text);
    case 'confirm-restart': return t.confirmRestart;
    case 'confirmed': return t.cardReady;
  }
}

function fail(state: State, message: string): Reply {
  return { state: { ...state, failures: state.failures + 1 }, say: message };
}

/** A house description is kept whole: dropping "neele" or "ke peeche" would mislead the visitor. */
const wholeAnswer = (text: string, floor: string) =>
  tokenize(floor ? text.replace(floor, ' ') : text).map((t) => t.raw).join(' ');

/** Words like "se", "ke paas" are removed; the rest is kept exactly as heard. */
const asPlace = (text: string) => placeName(tokenize(text));

function answerField(state: State, text: string): Reply {
  const t = say(state.lang);
  const route: Route = { ...state.route, moves: state.route.moves.map((m) => ({ ...m })) };
  const got = extract(text);
  const spokenMove = got.moves.find((m) => m.side);

  if (state.field === 'start') {
    // A guided answer without a turn is the place name, kept whole.
    const name = state.guided && !got.moves.length ? asPlace(text) : got.start || asPlace(text);
    if (!name) return fail(state, t.didNotGet);
    route.start = name;
    if (!route.moves.length) route.moves = got.moves;
  } else if (state.field === 'side') {
    if (!spokenMove) return fail(state, `${t.needSide} ${question(state)}`);
    route.moves[state.moveIndex]!.side = spokenMove.side;
  } else if (state.field === 'move') {
    if (!got.moves.length) return fail(state, t.needSide);
    // A place heard with the turn is the place of the turn, not a new start.
    route.moves = got.moves.map((m, i) => (i === 0 && got.start && got.start !== route.start ? { ...m, at: got.start } : m));
  } else if (state.field === 'more') {
    if (!got.moves.length) {
      // No turn in the reply: the turns are over. A house description is used as one.
      if (got.house) return next({ ...state, route: { ...route, house: wholeAnswer(text, got.floor), floor: got.floor || route.floor }, turnsDone: true, failures: 0 });
      // Never trap the speaker: after one unclear reply, move on.
      if (isDone(text) || /(bas|बस|no more|that is|nahi|नहीं)/i.test(text) || state.failures >= 1) return next({ ...state, turnsDone: true, failures: 0 });
      return fail(state, `${t.didNotGet} ${t.askMore}`);
    }
    route.moves.push(...got.moves.map((m, i) => (i === 0 && got.start ? { ...m, at: got.start } : m)));
  } else if (state.field === 'house') {
    const house = wholeAnswer(text, got.floor);
    if (!house && !got.floor) return fail(state, t.didNotGet);
    route.house = house || route.house;
  }
  route.house ||= got.house;
  route.floor ||= got.floor;
  return next({ ...state, route, failures: 0 });
}

function editStep(state: State, text: string): Reply {
  const t = say(state.lang);
  const step = steps(state.route, state.lang)[state.editing]!;
  const route: Route = { ...state.route, moves: state.route.moves.map((m) => ({ ...m })) };
  const got = extract(text);

  if (step.kind === 'start') {
    const name = got.start || asPlace(text);
    if (!name) return fail(state, t.didNotGet);
    route.start = name;
  } else if (step.kind === 'move') {
    const spoken = got.moves.find((m) => m.side);
    if (!spoken) return fail(state, t.needSide);
    // Keep the old place unless a new one was said.
    const at = spoken.at || (got.start && got.start !== route.start ? got.start : route.moves[step.index]!.at);
    route.moves[step.index] = { side: spoken.side, at };
  } else if (step.kind === 'house') {
    const house = wholeAnswer(text, got.floor);
    if (!house) return fail(state, t.didNotGet);
    route.house = house;
    route.floor = got.floor || route.floor;
  } else if (step.kind === 'floor') {
    if (!got.floor && !asPlace(text)) return fail(state, t.didNotGet);
    route.floor = got.floor || asPlace(text);
  } else {
    route.note = asPlace(text);
  }
  return next({ ...state, route, failures: 0 }, `${t.changed} `);
}

function pick(state: State, text: string): Reply {
  const t = say(state.lang);
  const list = steps(state.route, state.lang);
  const n = stepNumber(text);
  if (!n || n > list.length) return fail(state, t.whichStep);
  return { state: { ...state, stage: 'edit-step', editing: n - 1, failures: 0 }, say: t.sayStepAgain(n, list[n - 1]!.text) };
}

export function hear(state: State, text: string): Reply {
  const t = say(state.lang);
  if (!text.trim()) return fail(state, t.heardNothing);
  const cmd = command(text);

  if (state.stage === 'confirm-restart') {
    if (cmd === 'yes') return { state: initial(state.lang), say: t.askRoute };
    if (cmd !== 'no') return fail(state, `${t.yesOrNo} ${t.confirmRestart}`);
    return next(state);
  }
  if (cmd === 'restart' && state.stage !== 'ask-route') return { state: { ...state, stage: 'confirm-restart' }, say: t.confirmRestart };

  switch (state.stage) {
    case 'ask-route': {
      if (cmd || isNonAnswer(text)) return fail(state, t.askRoute);
      const route = extract(text);
      if (!route.start && !route.moves.length && !route.house) return fail(state, t.didNotGet);
      return next({ ...state, route, failures: 0 });
    }
    case 'ask-field':
      if (cmd === 'repeat') return next(state);
      if (state.field === 'more' && isDone(text)) return next({ ...state, turnsDone: true, failures: 0 });
      if (isNonAnswer(text)) return fail(state, `${t.didNotGet} ${question(state)}`);
      return answerField(state, text);
    case 'review': {
      if (cmd === 'yes') return { state: { ...state, stage: 'confirmed', failures: 0 }, say: t.cardReady };
      if (cmd === 'repeat') return next(state);
      // "step two" or "doosra wala galat hai" goes straight to that step.
      if (stepNumber(text) && (/(step|kadam|स्टेप|कदम)/i.test(text) || (/(wala|वाला)/i.test(text) && /(galat|wrong|nahi|गलत|नहीं)/i.test(text)))) return pick(state, text);
      if (cmd === 'no') return { state: { ...state, stage: 'pick-step', failures: 0 }, say: t.whichStep };
      // A floor mentioned late is added, then everything is read back again.
      const late = extract(text);
      if (late.floor && !late.moves.length && !cmd) return next({ ...state, route: { ...state.route, floor: late.floor } }, `${t.changed} `);
      return fail(state, t.yesOrNo);
    }
    case 'pick-step':
      if (isCancel(text)) return next(state, `${t.kept} `);
      return pick(state, text);
    case 'edit-step':
      if (isCancel(text)) return next(state, `${t.kept} `);
      if (cmd === 'repeat' || isNonAnswer(text)) return fail(state, question(state));
      return editStep(state, text);
    case 'confirmed':
      if (cmd === 'repeat') return { state, say: readBack(state.route, state.lang) };
      if (cmd === 'no') return { state: { ...state, stage: 'pick-step' }, say: t.whichStep };
      if (stepNumber(text) && /(step|स्टेप|wala|वाला)/i.test(text)) return pick({ ...state, stage: 'pick-step' }, text);
      return { state, say: t.cardReady };
  }
}

/** The side buttons shown after two failed tries. */
export function chooseSide(state: State, side: Side): Reply {
  return hear(state, side);
}

export function setLang(state: State, lang: Lang): State {
  return { ...state, lang };
}

export type { Route, Move };

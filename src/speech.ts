// Thin wrapper over the browser's speech recognition and speech synthesis.
import type { Lang } from './phrases.js';

export type MicError = 'silence' | 'noise' | 'denied' | 'network' | 'failed';

export interface ListenHandlers {
  onInterim(text: string): void;
  onFinal(text: string): void;
  onError(error: MicError): void;
  onEnd(): void;
}

const SILENCE_MS = 6000;  // nothing heard at all
const PAUSE_MS = 2200;    // the speaker has finished
const code = (lang: Lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN');

const Recognition: any = (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

/** Starts listening. Returns a function that stops and keeps what was heard. */
export function listen(lang: Lang, handlers: ListenHandlers): { stop(): void; cancel(): void } {
  const rec = new Recognition();
  rec.lang = code(lang);
  rec.interimResults = true;
  rec.continuous = true;
  let finals = '';
  let heard = '';
  let error: MicError | null = null;
  let cancelled = false;
  let timer = setTimeout(() => { error = 'silence'; rec.stop(); }, SILENCE_MS);

  rec.onresult = (event: any) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const part = event.results[i][0].transcript;
      if (event.results[i].isFinal) finals += part + ' ';
      else interim += part;
    }
    heard = (finals + interim).trim();
    handlers.onInterim(heard);
    clearTimeout(timer);
    timer = setTimeout(() => rec.stop(), PAUSE_MS);
  };
  rec.onerror = (event: any) => {
    const map: Record<string, MicError> = {
      'no-speech': 'silence', 'not-allowed': 'denied', 'service-not-allowed': 'denied',
      network: 'network', 'audio-capture': 'failed', nomatch: 'noise',
    };
    if (event.error !== 'aborted') error = map[event.error] ?? 'failed';
  };
  rec.onend = () => {
    clearTimeout(timer);
    handlers.onEnd();
    if (cancelled) return;
    if (heard) handlers.onFinal(heard);
    else handlers.onError(error ?? 'silence');
  };
  try {
    rec.start();
  } catch {
    clearTimeout(timer);
    queueMicrotask(() => { handlers.onEnd(); handlers.onError('failed'); });
  }
  return {
    stop: () => rec.stop(),
    cancel: () => { cancelled = true; clearTimeout(timer); rec.abort(); },
  };
}

let turn = 0;

export function hush(): void {
  turn++;
  globalThis.speechSynthesis?.cancel();
}

/** Reads text aloud. Resolves when done; never hangs if the browser stays silent. */
export function speak(text: string, lang: Lang): Promise<void> {
  const synth = globalThis.speechSynthesis;
  hush();
  if (!synth) return Promise.resolve();
  const mine = turn;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = code(lang);
  utterance.rate = 0.92;
  const voice = synth.getVoices().find((v) => v.lang.replace('_', '-') === code(lang));
  if (voice) utterance.voice = voice;
  return new Promise((resolve) => {
    // Some browsers never fire "end"; give up after a time that fits the text.
    const timer = setTimeout(done, 2500 + text.length * 110);
    function done() {
      clearTimeout(timer);
      if (mine === turn) resolve();
    }
    utterance.onend = done;
    utterance.onerror = done;
    synth.speak(utterance);
  });
}

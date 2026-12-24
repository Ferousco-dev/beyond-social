import { type SayRequest } from "../core/say-this.ts";

type Listener = (request: SayRequest) => void;

const listeners = new Set<Listener>();

/** Hears every request to say new words, until the returned function is called. */
export function onSayThis(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Hands a request to the chat, which shows its cost and waits for a yes. Nothing is spent here. */
export function askToSay(request: SayRequest): void {
  for (const listener of listeners) listener(request);
}

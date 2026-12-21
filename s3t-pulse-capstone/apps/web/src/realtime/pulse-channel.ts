import Pusher from 'pusher-js';

const env = import.meta.env;
export const PULSE_CHANNEL = 'pulse';

let client: Pusher | undefined;
let listeners = 0;

function connect(): Pusher {
  client ??= new Pusher(env.VITE_PUSHER_KEY, {
    cluster: env.VITE_PUSHER_CLUSTER ?? 'mt1',
    // Self-hosted soketi when VITE_PUSHER_HOST is set.
    ...(env.VITE_PUSHER_HOST
      ? {
          wsHost: env.VITE_PUSHER_HOST,
          wsPort: Number(env.VITE_PUSHER_PORT),
          forceTLS: false,
          enabledTransports: ['ws' as const],
        }
      : {}),
  });
  return client;
}

/**
 * One WebSocket and one `pulse` subscription for the whole app; the socket
 * closes when the last listener leaves. Without VITE_PUSHER_KEY realtime is
 * off and this does nothing.
 */
export function subscribePulse(event: string, handler: (data: unknown) => void) {
  if (!env.VITE_PUSHER_KEY) return () => {};
  const channel = connect().subscribe(PULSE_CHANNEL);
  channel.bind(event, handler);
  listeners += 1;
  return () => {
    channel.unbind(event, handler);
    listeners -= 1;
    if (listeners === 0) {
      client?.unsubscribe(PULSE_CHANNEL);
      client?.disconnect();
      client = undefined;
    }
  };
}

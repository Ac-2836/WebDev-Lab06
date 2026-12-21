import Pusher, { type Channel } from 'pusher-js';

const env = import.meta.env;
export const PULSE_CHANNEL = 'pulse';

let channel: Channel | undefined;

// One WebSocket and one `pulse` subscription for the app's lifetime. It is
// never closed on a route change: unsubscribing while the subscription is
// still pending makes pusher-js send the unsubscribe later, after a
// disconnect had started closing the socket (AI Failure 12).
function pulseChannel(): Channel {
  channel ??= new Pusher(env.VITE_PUSHER_KEY, {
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
  }).subscribe(PULSE_CHANNEL);
  return channel;
}

/**
 * Binds a handler to one event of the pulse channel and returns the unbind
 * function. Without VITE_PUSHER_KEY realtime is off and this does nothing.
 */
export function subscribePulse(event: string, handler: (data: unknown) => void) {
  if (!env.VITE_PUSHER_KEY) return () => {};
  const pulse = pulseChannel();
  pulse.bind(event, handler);
  return () => {
    pulse.unbind(event, handler);
  };
}

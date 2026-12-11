import Pusher from 'pusher-js';

const env = import.meta.env;

// Self-hosted Pusher-protocol server (soketi) when VITE_PUSHER_HOST is set.
const SOCKET_OPTIONS = env.VITE_PUSHER_HOST
  ? {
      wsHost: env.VITE_PUSHER_HOST,
      wsPort: Number(env.VITE_PUSHER_PORT),
      forceTLS: false,
      enabledTransports: ['ws' as const],
    }
  : {};

export function createPusherClient(): Pusher {
  return new Pusher(env.VITE_PUSHER_KEY, {
    cluster: env.VITE_PUSHER_CLUSTER,
    ...SOCKET_OPTIONS,
  });
}

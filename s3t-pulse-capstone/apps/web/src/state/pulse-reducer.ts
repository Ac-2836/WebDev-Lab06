export type Theme = 'light' | 'dark';

export type PulseState = {
  theme: Theme;
  /** Reels this browser has signed, so the button stays "Signed". */
  signedReels: string[];
};

export type PulseAction =
  | { type: 'toggle-theme' }
  | { type: 'petition-signed'; reelId: string };

export const INITIAL_PULSE_STATE: PulseState = {
  theme: 'light',
  signedReels: [],
};

export function pulseReducer(
  state: PulseState,
  action: PulseAction
): PulseState {
  switch (action.type) {
    case 'toggle-theme':
      return { ...state, theme: state.theme === 'light' ? 'dark' : 'light' };
    case 'petition-signed':
      if (state.signedReels.includes(action.reelId)) return state;
      return { ...state, signedReels: [...state.signedReels, action.reelId] };
  }
}

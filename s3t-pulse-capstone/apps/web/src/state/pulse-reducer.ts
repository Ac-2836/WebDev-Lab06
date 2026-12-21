export type Theme = 'light' | 'dark';

export type PulseState = {
  theme: Theme;
  /** Reels this browser has signed, so the button stays "Signed". */
  signedReels: string[];
  signInOpen: boolean;
};

export type PulseAction =
  | { type: 'toggle-theme' }
  | { type: 'petition-signed'; reelId: string }
  | { type: 'open-sign-in' }
  | { type: 'close-sign-in' };

export const INITIAL_PULSE_STATE: PulseState = {
  theme: 'light',
  signedReels: [],
  signInOpen: false,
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
    case 'open-sign-in':
      return state.signInOpen ? state : { ...state, signInOpen: true };
    case 'close-sign-in':
      return state.signInOpen ? { ...state, signInOpen: false } : state;
  }
}

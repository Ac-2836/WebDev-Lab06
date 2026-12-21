import {
  createContext,
  useContext,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';
import {
  INITIAL_PULSE_STATE,
  pulseReducer,
  type PulseAction,
  type PulseState,
} from './pulse-reducer.ts';

// Split context: dispatch is stable, so components that only dispatch do
// not re-render when the state changes.
const StateContext = createContext<PulseState | null>(null);
const DispatchContext = createContext<Dispatch<PulseAction> | null>(null);

export function PulseProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(pulseReducer, INITIAL_PULSE_STATE);
  return (
    <DispatchContext value={dispatch}>
      <StateContext value={state}>{children}</StateContext>
    </DispatchContext>
  );
}

export function usePulseState(): PulseState {
  const state = useContext(StateContext);
  if (!state) throw new Error('usePulseState needs a PulseProvider');
  return state;
}

export function usePulseDispatch(): Dispatch<PulseAction> {
  const dispatch = useContext(DispatchContext);
  if (!dispatch) throw new Error('usePulseDispatch needs a PulseProvider');
  return dispatch;
}

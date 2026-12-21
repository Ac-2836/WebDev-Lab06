import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { INITIAL_PULSE_STATE, pulseReducer } from './pulse-reducer.ts';
import {
  PulseProvider,
  usePulseDispatch,
  usePulseState,
} from './PulseProvider.tsx';

describe('pulseReducer', () => {
  it('toggles the theme without mutating the previous state', () => {
    const before = structuredClone(INITIAL_PULSE_STATE);
    const next = pulseReducer(INITIAL_PULSE_STATE, { type: 'toggle-theme' });

    expect(next.theme).toBe('dark');
    expect(INITIAL_PULSE_STATE).toEqual(before);
    expect(pulseReducer(next, { type: 'toggle-theme' }).theme).toBe('light');
  });

  it('records a signed reel once', () => {
    const once = pulseReducer(INITIAL_PULSE_STATE, {
      type: 'petition-signed',
      reelId: 'r1',
    });
    const twice = pulseReducer(once, { type: 'petition-signed', reelId: 'r1' });

    expect(once.signedReels).toEqual(['r1']);
    expect(twice).toBe(once);
  });
});

describe('PulseProvider (split context)', () => {
  let dispatchOnlyRenders = 0;

  function DispatchOnly() {
    dispatchOnlyRenders += 1;
    const dispatch = usePulseDispatch();
    return (
      <button type='button' onClick={() => dispatch({ type: 'toggle-theme' })}>
        Toggle
      </button>
    );
  }

  function ThemeReader() {
    return <p>theme: {usePulseState().theme}</p>;
  }

  it('does not re-render a dispatch-only consumer on a state change', () => {
    dispatchOnlyRenders = 0;
    render(
      <PulseProvider>
        <DispatchOnly />
        <ThemeReader />
      </PulseProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

    expect(screen.getByText('theme: dark')).toBeTruthy();
    expect(dispatchOnlyRenders).toBe(1);
  });

  it('throws outside the provider', () => {
    expect(() => render(<ThemeReader />)).toThrow(/PulseProvider/);
  });
});

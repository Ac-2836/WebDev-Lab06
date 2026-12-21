import { Component, type ReactNode } from 'react';

interface State {
  crashed: boolean;
}

// Render errors show this fallback; createRoot's onCaughtError (main.tsx)
// reports them, so the boundary itself only swaps the UI.
export class CrashBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main>
        <div role='alert'>
          <h1>Trang gặp lỗi</h1>
          <p>Đã có lỗi khi hiển thị trang. Tải lại để thử tiếp.</p>
          <button type='button' onClick={() => window.location.reload()}>
            Tải lại trang
          </button>
        </div>
      </main>
    );
  }
}

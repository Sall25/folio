import { Component, type ErrorInfo, type ReactNode } from "react";
import { Failed } from "./overlay-failed";

// A side or centre page that fails to render must not take the whole app
// with it (React unmounts everything on an uncaught render error: a black
// screen). It shows what went wrong, with a way to close it, and logs the
// error and its component stack.

export class OverlayErrorBoundary extends Component<
  { children: ReactNode; onClose?: () => void; resetKey?: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[overlay] render failed:", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return <Failed error={this.state.error} onClose={this.props.onClose} />;
    }
    return this.props.children;
  }
}

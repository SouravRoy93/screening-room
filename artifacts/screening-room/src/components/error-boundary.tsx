import { Component, type ReactNode } from "react";

interface Props { children: ReactNode }
interface State { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Unhandled UI error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="empty" style={{ minHeight: "100dvh", display: "grid", placeContent: "center" }}>
          <h1 className="h2">Something went wrong</h1>
          <p>Reloading usually fixes it. Your lists are safe.</p>
          <button onClick={() => window.location.reload()} className="btn btn-primary" style={{ justifySelf: "center" }}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

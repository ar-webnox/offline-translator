import { Component, type ErrorInfo, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "./Button";
import { EmptyState } from "./primitives";

interface Props { children: ReactNode; resetKey?: string }
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("UI error:", error, info.componentStack); }
  componentDidUpdate(prev: Props) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <EmptyState icon={<TriangleAlert size={22} />} title="This page hit a problem"
        action={<><Button variant="primary" onClick={() => this.setState({ error: null })}>Try again</Button><Button onClick={() => location.reload()}>Reload app</Button></>}>
        Your data on this device is unaffected. <span className="mt-2 block break-words font-mono text-xs">{this.state.error.message}</span>
      </EmptyState>
    );
  }
}

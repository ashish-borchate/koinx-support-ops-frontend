import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Props = { children: ReactNode; title?: string };
type State = { error: Error | null };

export class TrainingErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[training]", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-4 my-6 rounded-xl border border-destructive/30 bg-destructive/5 p-6 md:mx-8">
          <h2 className="text-lg font-semibold text-foreground">{this.props.title ?? "Training could not load"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Something went wrong loading this training page. The rest of the Hub is still available — try refreshing or go
            back to Courses.
          </p>
          <p className="mt-3 font-mono text-xs text-destructive/90">{this.state.error.message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => this.setState({ error: null })}>
              Try again
            </Button>
            <Button variant="secondary" onClick={() => window.location.assign("/training")}>
              Back to Courses
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
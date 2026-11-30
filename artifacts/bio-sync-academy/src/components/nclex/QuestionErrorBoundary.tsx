import React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

interface Props {
  children: React.ReactNode;
  /** Change this prop to a new value to reset the boundary after an error. */
  resetKey: string;
  onSkip: () => void;
  skipping: boolean;
}

interface State {
  hasError: boolean;
}

export default class QuestionErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props) {
    // Reset when the question changes so the next question renders normally.
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
          <p className="text-red-400 font-semibold">This question couldn't load</p>
          <p className="text-sm text-[#8A9BB0]">
            There was a problem displaying this question. Tap Skip to continue the exam.
          </p>
          <button
            onClick={this.props.onSkip}
            disabled={this.props.skipping}
            className="px-5 py-2 rounded-lg bg-[#1B2331] text-white text-sm font-semibold hover:bg-[#252f40] transition-colors disabled:opacity-60 flex items-center gap-2 mx-auto"
          >
            {this.props.skipping ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Skipping…
              </>
            ) : (
              "Skip to continue"
            )}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

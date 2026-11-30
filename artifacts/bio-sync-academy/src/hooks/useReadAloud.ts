import { useCallback, useEffect, useRef, useState } from "react";

type PlayState = "idle" | "playing" | "paused";

export interface UseReadAloudReturn {
  supported: boolean;
  playing: boolean;
  paused: boolean;
  play: () => void;
  pause: () => void;
  stop: () => void;
  rate: number;
  setRate: (r: number) => void;
}

/**
 * Wraps the browser's SpeechSynthesis API.
 * Pass the plain-text string you want spoken.
 * The hook cancels and resets whenever `text` changes (step navigation)
 * and also on unmount.
 */
export function useReadAloud(text: string): UseReadAloudReturn {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  const [playState, setPlayState] = useState<PlayState>("idle");
  const [rate, setRate] = useState(1);

  // Keep a ref so callbacks always see the latest rate/text without stale closures
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const rateRef = useRef(rate);
  rateRef.current = rate;

  const cancelSpeech = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setPlayState("idle");
  }, [supported]);

  // Reset whenever the text changes (step navigation)
  useEffect(() => {
    cancelSpeech();
  }, [text, cancelSpeech]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const play = useCallback(() => {
    if (!supported) return;

    if (playState === "paused" && utteranceRef.current) {
      window.speechSynthesis.resume();
      setPlayState("playing");
      return;
    }

    // Start fresh
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rateRef.current;

    utterance.onend = () => setPlayState("idle");
    utterance.onerror = () => setPlayState("idle");

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    setPlayState("playing");
  }, [supported, playState, text]);

  const pause = useCallback(() => {
    if (!supported || playState !== "playing") return;
    window.speechSynthesis.pause();
    setPlayState("paused");
  }, [supported, playState]);

  const stop = useCallback(() => {
    cancelSpeech();
  }, [cancelSpeech]);

  // When rate changes mid-playback, restart from scratch (SpeechSynthesis
  // doesn't support live rate changes on an active utterance).
  const handleSetRate = useCallback(
    (newRate: number) => {
      setRate(newRate);
      rateRef.current = newRate;
      if (playState === "playing" || playState === "paused") {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = newRate;
        utterance.onend = () => setPlayState("idle");
        utterance.onerror = () => setPlayState("idle");
        utteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
        setPlayState("playing");
      }
    },
    [playState, text],
  );

  return {
    supported,
    playing: playState === "playing",
    paused: playState === "paused",
    play,
    pause,
    stop,
    rate,
    setRate: handleSetRate,
  };
}

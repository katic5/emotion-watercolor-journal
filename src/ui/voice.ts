interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((event: Event) => void) | null;
  onend: ((event: Event) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export interface VoiceCallbacks {
  onListeningChange: (listening: boolean) => void;
  onTranscript: (finalText: string, interimText: string) => void;
  onError: (message: string) => void;
}

export interface VoiceController {
  readonly isSupported: boolean;
  isListening(): boolean;
  toggle(): void;
  stop(): void;
  destroy(): void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function createVoiceController(callbacks: VoiceCallbacks): VoiceController {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    return {
      isSupported: false,
      isListening: () => false,
      toggle: () => {},
      stop: () => {},
      destroy: () => {},
    };
  }

  let recognition: SpeechRecognitionLike | null = null;
  let listening = false;
  let destroyed = false;

  const setListening = (next: boolean): void => {
    if (listening !== next) {
      listening = next;
      callbacks.onListeningChange(next);
    }
  };

  const stop = (): void => {
    if (recognition && listening) {
      try {
        recognition.stop();
      } catch {
        setListening(false);
      }
    }
  };

  const start = (): void => {
    if (destroyed || listening) {
      return;
    }

    try {
      const instance = new Ctor();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = navigator.language || 'en-US';

      instance.onstart = () => {
        if (!destroyed) {
          setListening(true);
        }
      };

      instance.onresult = (event: SpeechRecognitionEventLike) => {
        if (destroyed) {
          return;
        }
        let finalChunk = '';
        let interimChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (result?.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        callbacks.onTranscript(finalChunk, interimChunk);
      };

      instance.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (destroyed) {
          return;
        }
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          callbacks.onError('Microphone access was blocked by the browser.');
        } else if (event.error === 'no-speech') {
          callbacks.onError('No speech detected. Try again when ready.');
        } else if (event.error !== 'aborted') {
          callbacks.onError('Voice input paused unexpectedly.');
        }
      };

      instance.onend = () => {
        recognition = null;
        if (!destroyed) {
          setListening(false);
        }
      };

      recognition = instance;
      instance.start();
    } catch {
      recognition = null;
      setListening(false);
      callbacks.onError('Voice input is unavailable in this browser session.');
    }
  };

  return {
    isSupported: true,
    isListening: () => listening,
    toggle: () => {
      if (listening) {
        stop();
      } else {
        start();
      }
    },
    stop,
    destroy: () => {
      destroyed = true;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          // Ignore abort cleanup errors.
        }
        recognition = null;
      }
      listening = false;
    },
  };
}

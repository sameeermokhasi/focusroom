import { useState, useEffect, useRef, useCallback } from 'react';

export function useTimer({ onComplete } = {}) {
  const [state, setState] = useState('idle'); // idle | running | paused | done
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [remaining, setRemaining] = useState(25 * 60);
  const intervalRef = useRef(null);

  const clear = () => { clearInterval(intervalRef.current); intervalRef.current = null; };

  const start = useCallback((seconds) => {
    const duration = seconds || totalSeconds;
    setTotalSeconds(duration);
    setRemaining(duration);
    setState('running');
  }, [totalSeconds]);

  const resume = useCallback(() => setState('running'), []);
  const pause = useCallback(() => setState('paused'), []);

  const reset = useCallback((seconds) => {
    clear();
    const duration = seconds || totalSeconds;
    setTotalSeconds(duration);
    setRemaining(duration);
    setState('idle');
  }, [totalSeconds]);

  useEffect(() => {
    if (state === 'running') {
      intervalRef.current = setInterval(() => {
        setRemaining(prev => {
          if (prev <= 1) {
            clear();
            setState('done');
            onComplete?.();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      clear();
    }
    return clear;
  }, [state, onComplete]);

  const progress = totalSeconds > 0 ? 1 - remaining / totalSeconds : 0;

  const format = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  return {
    state,
    remaining,
    totalSeconds,
    progress,
    display: format(remaining),
    start,
    resume,
    pause,
    reset,
    isRunning: state === 'running',
    isPaused: state === 'paused',
    isDone: state === 'done',
    isIdle: state === 'idle',
  };
}

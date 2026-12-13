import { useCallback, useEffect, useRef, useState } from 'react';

const TOAST_DURATION_MS = 3500;

export function useToast() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    setToastMessage(msg);
    timerRef.current = setTimeout(() => {
      setToastMessage(null);
      timerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  return { toastMessage, showToast };
}

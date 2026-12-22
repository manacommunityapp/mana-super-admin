import { useCallback, useEffect, useState } from 'react';

export type DirectoryState<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T };

/** Each request owns its result until reload or unmount replaces it. */
export function useRemoteDirectory<T>(load: () => Promise<T>) {
  const [state, setState] = useState<DirectoryState<T>>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    Promise.resolve().then(load)
      .then((data) => { if (active) setState({ status: 'ready', data }); })
      .catch((cause: unknown) => { if (active) setState({ status: 'error', message: cause instanceof Error ? cause.message : 'The directory could not be loaded. Try again.' }); });
    return () => { active = false; };
  }, [load, version]);
  const reload = useCallback(() => setVersion((current) => current + 1), []);
  return { state, reload };
}

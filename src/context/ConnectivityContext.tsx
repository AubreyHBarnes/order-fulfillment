/**
 * Connectivity Context
 * File: src/context/ConnectivityContext.tsx
 *
 * Tells screens whether the app can reach the server, so a failed load can
 * say "you're offline" instead of "something went wrong", and so one slim
 * banner can warn the user app-wide. No native dependency: a cheap request
 * to the Appwrite health endpoint every 20s (5s while offline, to recover
 * fast) and whenever the app returns to the foreground. See D18.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { APPWRITE_ENDPOINT } from '@env';
import { nextConnectivity, probeServer, type ConnectivityState } from '../utils/connectivity';

interface ConnectivityValue {
  online: boolean;
  /** Probe now. Call after a failed load so the screen and banner agree. */
  recheck: () => Promise<void>;
}

const ConnectivityContext = createContext<ConnectivityValue>({
  online: true,
  recheck: async () => {},
});

const ONLINE_INTERVAL_MS = 20000;
const OFFLINE_INTERVAL_MS = 5000;

export const ConnectivityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ConnectivityState>({ online: true, failures: 0 });
  const stateRef = useRef(state);
  stateRef.current = state;

  const recheck = useCallback(async () => {
    const reachable = await probeServer(APPWRITE_ENDPOINT);
    setState((prev) => nextConnectivity(prev, reachable));
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const loop = async () => {
      await recheck();
      if (cancelled) return;
      // after one failure, look again soon: the second strike decides
      const wait = stateRef.current.failures > 0 ? OFFLINE_INTERVAL_MS : ONLINE_INTERVAL_MS;
      timer = setTimeout(loop, wait);
    };
    timer = setTimeout(loop, ONLINE_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') recheck();
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [recheck]);

  return (
    <ConnectivityContext.Provider value={{ online: state.online, recheck }}>
      {children}
    </ConnectivityContext.Provider>
  );
};

export const useConnectivity = (): ConnectivityValue => useContext(ConnectivityContext);

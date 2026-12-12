/**
 * Reachability of the Appwrite server, without a native network library.
 * Any HTTP answer (even 401) means we are online; only a thrown fetch
 * (no route, DNS failure, timeout) counts as a failure. Two failures in a
 * row flip us offline so one dropped packet does not flash a banner; one
 * success flips us back at once.
 */
export const FAILURES_BEFORE_OFFLINE = 2;

export interface ConnectivityState {
  online: boolean;
  failures: number;
}

export const nextConnectivity = (prev: ConnectivityState, reachable: boolean): ConnectivityState => {
  if (reachable) return { online: true, failures: 0 };
  const failures = prev.failures + 1;
  return { online: failures < FAILURES_BEFORE_OFFLINE, failures };
};

export const probeServer = async (endpoint: string, timeoutMs = 5000): Promise<boolean> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(`${endpoint}/health/version`, { signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

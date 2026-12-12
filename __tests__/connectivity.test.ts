import { nextConnectivity, FAILURES_BEFORE_OFFLINE } from '../src/utils/connectivity';

describe('nextConnectivity', () => {
  const online = { online: true, failures: 0 };

  it('stays online after a single failure', () => {
    expect(nextConnectivity(online, false)).toEqual({ online: true, failures: 1 });
  });

  it('goes offline after consecutive failures', () => {
    let s = online;
    for (let i = 0; i < FAILURES_BEFORE_OFFLINE; i++) s = nextConnectivity(s, false);
    expect(s.online).toBe(false);
  });

  it('recovers on the first success', () => {
    expect(nextConnectivity({ online: false, failures: 5 }, true)).toEqual(online);
  });
});

export type ClockSample = { offset: number; rtt: number; recorded: number };

export function sampleClock(previous: ClockSample | undefined, serverNow: number | undefined, started: number, received = Date.now()) {
  if (!serverNow || received < started) return previous;
  const rtt = received - started;
  if (previous && received - previous.recorded < 30_000 && rtt > previous.rtt + 50) return previous;
  return { offset: serverNow - (started + rtt / 2), rtt, recorded: received };
}

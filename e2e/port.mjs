// A random port for a suite's server in [base, base + span). Chromium refuses to load some ports (net::ERR_UNSAFE_PORT: 5060,
// 6000, 6566, 6665-6669, 6697…), which made a suite fail now and then: those are skipped.
const UNSAFE = new Set([4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
export function testPort(base, span) {
  for (;;) { const p = base + Math.floor(Math.random() * span); if (!UNSAFE.has(p)) return p; }
}

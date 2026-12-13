const mib = 1024 * 1024;

function number(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  return value && Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export function directorLimits(env: Readonly<Record<string, string | undefined>> = process.env) {
  const camera = number(env.DIRECTOR_CAMERA_HEIGHT, 720, 360, 1080);
  return {
    players: number(env.DIRECTOR_MAX_PLAYERS, 10, 1, 80),
    spectators: number(env.DIRECTOR_MAX_SPECTATORS, 12, 0, 100),
    sessions: number(env.DIRECTOR_MAX_SESSIONS, 20, 1, 500),
    sessionHours: number(env.DIRECTOR_SESSION_HOURS, 12, 1, 168),
    inviteHours: number(env.DIRECTOR_INVITE_HOURS, 12, 1, 168),
    imageBytes: number(env.DIRECTOR_MAX_IMAGE_MB, 20, 1, 20) * mib,
    musicBytes: number(env.DIRECTOR_MAX_MUSIC_MB, 30, 1, 30) * mib,
    storageBytes: number(env.DIRECTOR_STORAGE_MB, 512, 30, 102400) * mib,
    video: { width: Math.floor(camera * 16 / 9), height: camera, frameRate: 24 },
  };
}

export function inviteIsValid(startedAt: number, expires: number | undefined, now: number, hours: number) {
  return now < (expires ?? startedAt + hours * 3600000);
}

export function isSameOrigin(origin: string | null, requestUrl: string, publicUrl?: string) {
  if (!origin || origin === "null") return false;
  try { return origin === new URL(publicUrl || requestUrl).origin; }
  catch { return false; }
}

// Arbitrary media URLs are opened by the browser, never fetched by the server.
export function publicHttps(input?: string) {
  if (!input) return undefined;
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/\.$/, "").toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password ||
      !host.includes(".") || host.includes(":") || /\.(localhost|local|internal|home\.arpa)$/.test(host)) return undefined;
    if (/^\d+(\.\d+){3}$/.test(host)) {
      const [first, second] = host.split(".").map(Number);
      if (first === 0 || first === 10 || first === 127 || first >= 224 ||
          (first === 169 && second === 254) || (first === 172 && second >= 16 && second <= 31) ||
          (first === 192 && second === 168) || (first === 100 && second >= 64 && second <= 127)) return undefined;
    }
    return url.href;
  } catch { return undefined; }
}

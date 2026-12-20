import type { MusicTrack } from "./music-model";
import { loopPosition } from "./cinematics.ts";

export type MusicHandoff = () => Promise<number>;

export type MusicPlayback = {
  current: MusicTrack | null; outgoing: string[]; loading: string | null;
  elapsed: number; duration: number; transition: number | null; paused: boolean; pausing: boolean; ending: boolean; error: string;
};
type Fade = { from: number; to: number; start: number; end: number };
type Voice = {
  track: MusicTrack; audio: HTMLAudioElement; source: MediaElementAudioSourceNode;
  level: GainNode; fade: GainNode; envelope: Fade; url: string;
};

export const initialPlayback: MusicPlayback = {
  current: null, outgoing: [], loading: null, elapsed: 0, duration: 0, transition: null, paused: false, pausing: false, ending: false, error: "",
};

export function equalPower(from: number, to: number, progress: number) {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const angle = progress * Math.PI / 2;
  return Math.hypot(from * Math.cos(angle), to * Math.sin(angle));
}

function envelopeValue(fade: Fade, time: number) {
  return fade.end === fade.start ? fade.to : equalPower(fade.from, fade.to, (time - fade.start) / (fade.end - fade.start));
}

function automateGain(gain: AudioParam, envelope: Fade, to: number, duration: number, now: number): Fade {
  const from = envelopeValue(envelope, now);
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(duration ? from : to, now);
  if (duration > 0) for (let i = 1; i <= 24; i++) {
    gain.linearRampToValueAtTime(equalPower(from, to, i / 24), now + duration * i / 24);
  }
  return { from, to, start: now, end: now + duration };
}

function abortable<T>(task: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    void task.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

// This controller is also the integration point for a future scene cue: perform
// no operation to keep music, or call play, setVolume or stop with a fade.
export class MusicEngine {
  private context?: AudioContext;
  private main?: GainNode;
  private transport?: GainNode;
  private transportEnvelope: Fade = { from: 1, to: 1, start: 0, end: 0 };
  private output?: MediaStreamAudioDestinationNode;
  private voices: Voice[] = [];
  private current?: Voice;
  private pending?: AbortController;
  private loading: string | null = null;
  private paused = false;
  private pauseAt?: number;
  private error = "";
  private mixVolume = .65;
  private timer?: number;
  private closed = false;
  private readonly fetchTrack: (track: MusicTrack, signal: AbortSignal) => Promise<Blob>;
  private readonly notify: (playback: MusicPlayback) => void;

  constructor(
    fetchTrack: (track: MusicTrack, signal: AbortSignal) => Promise<Blob>,
    notify: (playback: MusicPlayback) => void,
  ) { this.fetchTrack = fetchTrack; this.notify = notify; }

  get stream() { return this.output?.stream; }

  private graph() {
    if (this.closed) throw new Error("A sessão foi encerrada.");
    if (this.context) return this.context;
    const audio = new AudioContext();
    this.context = audio;
    const main = audio.createGain();
    main.gain.value = this.mixVolume * .85;
    this.main = main;
    this.transport = audio.createGain();
    const limit = audio.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.knee.value = 0;
    limit.ratio.value = 18;
    limit.attack.value = .003;
    limit.release.value = .12;
    this.output = audio.createMediaStreamDestination();
    main.connect(this.transport);
    this.transport.connect(limit);
    limit.connect(audio.destination);
    limit.connect(this.output);
    this.timer = window.setInterval(() => this.update(), 150);
    return audio;
  }

  async play(track: MusicTrack, seconds: number, publish: (stream: MediaStream) => Promise<void>, handoff?: MusicHandoff) {
    if (!handoff && this.current?.track.id === track.id && this.current.envelope.to > 0) {
      if (this.paused) await this.resume();
      return true;
    }
    this.pending?.abort();
    const request = new AbortController();
    const expiry = window.setTimeout(() => request.abort(new Error("A música demorou para carregar. Tente novamente.")), 45000);
    this.pending = request;
    this.loading = track.id;
    this.error = "";
    this.update();
    let candidate: Voice | undefined;
    try {
      const context = this.graph();
      await abortable(context.resume(), request.signal);
      const blob = await this.fetchTrack(track, request.signal);
      request.signal.throwIfAborted();
      candidate = this.makeVoice(track, blob);
      await abortable(publish(this.output!.stream), request.signal);
      request.signal.throwIfAborted();
      await abortable(candidate.audio.play(), request.signal);
      request.signal.throwIfAborted();

      const position = handoff ? await handoff() : 0;
      request.signal.throwIfAborted();
      if (this.paused) {
        for (const voice of [...this.voices]) this.release(voice);
        this.resetPause();
      }
      if (this.voices.length >= 3) {
        const now = context.currentTime;
        const quietest = this.voices.reduce((a, b) => envelopeValue(a.envelope, now) <= envelopeValue(b.envelope, now) ? a : b);
        this.schedule(quietest, 0, .045);
        await abortable(new Promise<void>(resolve => window.setTimeout(resolve, 50)), request.signal);
        request.signal.throwIfAborted();
        this.release(quietest);
      }
      const fade = this.voices.length || handoff ? seconds : 0;
      const start = context.currentTime;
      candidate.audio.currentTime = handoff ? loopPosition(position, candidate.audio.duration) : 0;
      for (const voice of this.voices) this.schedule(voice, 0, fade, start);
      this.schedule(candidate, 1, fade, start);
      this.current = candidate;
      this.voices.push(candidate);
      candidate = undefined;
      return true;
    } catch (reason) {
      if (!request.signal.aborted || request.signal.reason?.name !== "AbortError") this.error = reason instanceof DOMException && reason.name === "NotAllowedError"
        ? "O navegador bloqueou o áudio. Clique em reproduzir novamente para liberar o som."
        : reason instanceof Error ? reason.message : "Não foi possível reproduzir esta faixa.";
      if (this.paused && this.pauseAt === undefined && this.voices.every(voice => voice.audio.paused)) {
        void this.context?.suspend().catch(() => undefined);
      }
      return false;
    } finally {
      window.clearTimeout(expiry);
      if (candidate) this.release(candidate);
      if (this.pending === request) { this.pending = undefined; this.loading = null; }
      this.update();
    }
  }

  private makeVoice(track: MusicTrack, blob: Blob): Voice {
    const context = this.context!;
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = "auto";
    audio.loop = track.repeat;
    audio.src = url;
    const source = context.createMediaElementSource(audio);
    const level = context.createGain();
    const fade = context.createGain();
    level.gain.value = track.volume;
    fade.gain.value = 0;
    source.connect(level);
    level.connect(fade);
    fade.connect(this.main!);
    const now = context.currentTime;
    const voice = { track, audio, url, source, level, fade, envelope: { from: 0, to: 0, start: now, end: now } };
    audio.onended = () => {
      if (!this.voices.includes(voice)) return;
      this.release(voice);
      this.update();
    };
    audio.onerror = () => {
      if (!this.voices.includes(voice)) return;
      if (this.current === voice) this.error = "A faixa perdeu acesso ao áudio durante a reprodução.";
      this.release(voice);
      this.update();
    };
    return voice;
  }

  private schedule(voice: Voice, to: number, duration: number, now = this.context!.currentTime) {
    voice.envelope = automateGain(voice.fade.gain, voice.envelope, to, duration, now);
  }

  private fadeTransport(to: number, seconds: number) {
    if (this.transport && this.context) {
      this.transportEnvelope = automateGain(this.transport.gain, this.transportEnvelope, to, seconds, this.context.currentTime);
    }
  }

  setVolume(value: number) {
    this.mixVolume = value;
    if (this.main && this.context) this.main.gain.setTargetAtTime(value * .85, this.context.currentTime, .025);
  }

  setTrack(track: MusicTrack) {
    for (const voice of this.voices) if (voice.track.id === track.id) {
      voice.track = track;
      voice.audio.loop = track.repeat;
      voice.level.gain.setTargetAtTime(track.volume, this.context!.currentTime, .025);
    }
    this.update();
  }

  seek(seconds: number) {
    const audio = this.current?.audio;
    if (!audio || !Number.isFinite(audio.duration) || !Number.isFinite(seconds)) return;
    audio.currentTime = Math.max(0, Math.min(seconds, Math.max(0, audio.duration - .01)));
    this.update();
  }

  pause() {
    this.cancelLoad();
    if (this.paused || !this.voices.length) { this.update(); return; }
    this.paused = true;
    this.fadeTransport(0, .45);
    this.pauseAt = this.transportEnvelope.end;
    this.update();
  }

  private finishPause() {
    this.pauseAt = undefined;
    for (const voice of this.voices) voice.audio.pause();
    if (!this.pending) void this.context?.suspend().catch(() => undefined);
  }

  private resetPause() {
    this.paused = false;
    this.pauseAt = undefined;
    this.fadeTransport(1, 0);
  }

  async resume() {
    if (!this.paused || !this.context) return;
    const current = this.current;
    this.pauseAt = undefined;
    try {
      await Promise.all([this.context.resume(), ...this.voices.map(voice => voice.audio.play())]);
      if (!this.paused || this.current !== current) return;
      this.paused = false;
      this.fadeTransport(1, .25);
      this.error = "";
    } catch {
      if (!this.paused || this.current !== current) return;
      this.error = "Não foi possível retomar a música. Clique novamente para liberar o áudio.";
      this.fadeTransport(0, 0);
      this.finishPause();
    }
    this.update();
  }

  stop(seconds: number) {
    this.cancelLoad();
    if (this.paused || !seconds) {
      for (const voice of [...this.voices]) this.release(voice);
      this.resetPause();
    } else if (this.context) {
      const now = this.context.currentTime;
      for (const voice of this.voices) this.schedule(voice, 0, seconds, now);
    }
    this.update();
  }

  private cancelLoad() {
    this.pending?.abort();
    this.pending = undefined;
    this.loading = null;
  }

  private release(voice: Voice) {
    voice.audio.onerror = voice.audio.onended = null;
    voice.audio.pause();
    voice.audio.removeAttribute("src");
    voice.audio.load();
    voice.source.disconnect();
    voice.level.disconnect();
    voice.fade.disconnect();
    URL.revokeObjectURL(voice.url);
    this.voices = this.voices.filter(candidate => candidate !== voice);
    if (this.current === voice) this.current = undefined;
  }

  private update() {
    if (this.closed) return;
    const now = this.context?.currentTime ?? 0;
    for (const voice of [...this.voices]) if (voice.envelope.to === 0 && voice.envelope.end <= now) this.release(voice);
    if (this.paused && !this.voices.length) this.resetPause();
    else if (this.pauseAt !== undefined && this.pauseAt <= now) this.finishPause();
    const current = this.current;
    const transitioning = this.voices.some(voice => voice.envelope.end > now);
    const envelope = current && current.envelope.end > now ? current.envelope : this.voices.find(voice => voice.envelope.end > now)?.envelope;
    this.notify({
      current: current?.track ?? null,
      outgoing: this.voices.filter(voice => voice !== current || voice.envelope.to === 0).map(voice => voice.track.name),
      elapsed: current?.audio.currentTime ?? 0,
      duration: current && Number.isFinite(current.audio.duration) ? current.audio.duration : current?.track.duration ?? 0,
      loading: this.loading, paused: this.paused, pausing: this.pauseAt !== undefined, ending: current?.envelope.to === 0, error: this.error,
      transition: transitioning && envelope ? Math.min(1, Math.max(0, (now - envelope.start) / (envelope.end - envelope.start))) : null,
    });
  }

  dispose() {
    this.closed = true;
    this.cancelLoad();
    window.clearInterval(this.timer);
    for (const voice of [...this.voices]) this.release(voice);
    this.output?.stream.getTracks().forEach(track => track.stop());
    void this.context?.close().catch(() => undefined);
  }
}

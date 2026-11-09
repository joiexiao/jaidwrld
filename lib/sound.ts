type SoundName = "buttonclick" | "woosh" | "menubutton" | "cardflip" | "detailbutton" | "collapsed";

const SOUND_FILES: Record<SoundName, string> = {
  buttonclick: "/soundeffects/buttonclick.mp3",
  woosh: "/soundeffects/woosh.mp3",
  menubutton: "/soundeffects/menubutton.mp3",
  cardflip: "/soundeffects/cardflip.mp3",
  detailbutton: "/soundeffects/detailbutton.mp3",
  collapsed: "/soundeffects/collapsed.mp3",
};

let audioContext: AudioContext | null = null;
const buffers = new Map<SoundName, AudioBuffer>();
let muted = false;
let loaded = false;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioContext) return audioContext;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  audioContext = new Ctor();
  return audioContext;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem("sound-muted", value ? "1" : "0");
  } catch {
    /* ignore */
  }
}

// Initialize mute state from storage (client only).
if (typeof window !== "undefined") {
  try {
    muted = localStorage.getItem("sound-muted") === "1";
  } catch {
    muted = false;
  }
}

export async function preloadSounds(): Promise<void> {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const ctx = getContext();
  if (!ctx) return;

  await Promise.all(
    (Object.keys(SOUND_FILES) as SoundName[]).map(async (name) => {
      try {
        const res = await fetch(SOUND_FILES[name]);
        const arrayBuffer = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        buffers.set(name, decoded);
      } catch {
        /* ignore individual failures */
      }
    }),
  );
}

export function playSound(name: SoundName, volume = 0.25): void {
  if (muted) return;
  if (typeof window === "undefined") return;

  // Low-end guard
  try {
    const mem = (navigator as Navigator & { deviceMemory?: number })
      .deviceMemory;
    const cores = navigator.hardwareConcurrency;
    if ((mem && mem <= 4) || (cores && cores <= 4)) return;
  } catch {
    /* ignore */
  }

  const ctx = getContext();
  if (!ctx) return;

  // Resume context on first gesture.
  if (ctx.state === "suspended") {
    void ctx.resume();
  }

  const buffer = buffers.get(name);
  if (!buffer) return;

  try {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);
  } catch {
    /* ignore */
  }
}

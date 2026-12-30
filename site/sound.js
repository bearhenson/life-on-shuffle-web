// Zen mode's calming sound, played by zen-sound.js, which makes it in the
// browser. Both come from Pale Blue · Web. Browsers only start sound inside a
// click, tap or key, so it may have to wait for one.

export const SOUNDS = [["ocean", "Ocean waves"], ["rain", "Gentle rain"], ["birds", "Birdsong"], ["tones", "Soft tones"], ["lofi", "Lo-fi beats"], ["off", "No sound"]];

let context = null, ready = null, node = null, gain = null, stopping = null;
let wanted = null; // { sound, volume, muted } while it should play

function setUp() {
  return ready ??= (async () => {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !("audioWorklet" in Context.prototype)) return false;
    // iPhone and iPad: play even when the ring switch is on silent.
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* older Safari */ }
    context = new Context();
    await context.audioWorklet.addModule("zen-sound.js");
    node = new AudioWorkletNode(context, "zen-sound", { numberOfInputs: 0, outputChannelCount: [2] });
    gain = context.createGain();
    gain.gain.value = wanted?.muted ? 0 : 1;
    node.connect(gain).connect(context.destination);
    return true;
  })().catch(() => false); // no sound here; the photos carry on
}

/** Never waited on: without a click the browser leaves it pending. */
const start = () => { if (context && context.state !== "running") context.resume().catch(() => {}); };
for (const type of ["pointerdown", "pointerup", "click", "keydown", "touchend"]) {
  addEventListener(type, () => { if (wanted) start(); }, true);
}

/** Plays this, or fades out with null. Resolves to true when the browser is
 *  still waiting for a click or tap. */
export async function play(next) {
  wanted = next;
  if (!wanted) {
    if (node && !stopping) {
      node.port.postMessage({ volume: 0 });
      stopping = setTimeout(() => { stopping = null; if (!wanted) context.suspend(); }, 2000);
    }
    return false;
  }
  clearTimeout(stopping);
  stopping = null;
  if (!(await setUp()) || !wanted) return false;
  gain.gain.setTargetAtTime(wanted.muted ? 0 : 1, context.currentTime, 0.015);
  node.port.postMessage({ sound: wanted.sound, volume: wanted.volume });
  if (context.state === "running") return false;
  start();
  await new Promise((r) => setTimeout(r, 400));
  return !!wanted && context.state !== "running";
}

/*
 * Export MP4 (H.264 + AAC) rendu image par image.
 * Chaque image est calculée à son instant exact puis encodée par WebCodecs : la qualité et la
 * durée de la vidéo ne dépendent pas de la puissance de l'ordinateur (seule la durée d'export en dépend).
 * L'assemblage du fichier MP4 est confié à Mediabunny (MPL-2.0).
 */
import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output,
  canEncodeAudio, canEncodeVideo, type AudioCodec
} from 'mediabunny';

export interface CapacitesMp4 {
  video: boolean;
  /** Codec audio utilisable dans le MP4 : AAC de préférence (le plus compatible), sinon Opus. */
  audio: AudioCodec | null;
}

export async function capacitesMp4(largeur: number, hauteur: number, ips: number): Promise<CapacitesMp4> {
  const video = await canEncodeVideo('avc', { width: largeur, height: hauteur, frameRate: ips, bitrate: debitVideo(largeur, hauteur) });
  let audio: AudioCodec | null = null;
  for (const codec of ['aac', 'opus'] as const) {
    if (await canEncodeAudio(codec, { numberOfChannels: 2, sampleRate: 48000, bitrate: 192_000 })) { audio = codec; break; }
  }
  return { video, audio };
}

/** Débit vidéo : environ 10 Mbit/s en 1080 × 1920 à 30 i/s, proportionnel au nombre de pixels. */
export function debitVideo(largeur: number, hauteur: number): number {
  return Math.round(10_000_000 * (largeur * hauteur) / (1080 * 1920));
}

/** Nombre d'images d'une vidéo de `duree` secondes (la dernière image incluse). */
export function nombreImages(duree: number, ips: number): number {
  return Math.max(1, Math.ceil(duree * ips - 1e-6));
}

export interface OptionsExport {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  largeur: number;
  hauteur: number;
  ips: number;
  duree: number;
  /** Dessine l'image de l'instant t (en secondes) dans `canvas`. */
  rendreImage: (t: number, dt: number) => void;
  /** Bande son déjà mixée (voix…), ou null pour une vidéo muette. */
  audio: AudioBuffer | null;
  codecAudio: AudioCodec | null;
  progression?: (image: number, total: number) => void;
  signal?: AbortSignal;
}

export class ExportAnnule extends Error {
  constructor() { super('Export annulé.'); }
}

export async function exporterMp4(o: OptionsExport): Promise<Blob> {
  const sortie = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(o.canvas, {
    codec: 'avc',
    bitrate: debitVideo(o.largeur, o.hauteur),
    keyFrameInterval: 2,
    latencyMode: 'quality'
  });
  sortie.addVideoTrack(video, { frameRate: o.ips });
  let piste: AudioBufferSource | null = null;
  if (o.audio && o.codecAudio) {
    piste = new AudioBufferSource({ codec: o.codecAudio, bitrate: 192_000 });
    sortie.addAudioTrack(piste);
  }
  await sortie.start();
  try {
    const total = nombreImages(o.duree, o.ips);
    const dt = 1 / o.ips;
    for (let i = 0; i < total; i++) {
      if (o.signal?.aborted) throw new ExportAnnule();
      const t = i * dt;
      o.rendreImage(t, dt);
      await video.add(t, dt);
      if (o.progression && (i % 5 === 0 || i === total - 1)) o.progression(i + 1, total);
      // Laisse le navigateur rafraîchir l'interface (barre de progression, bouton Annuler).
      if (i % 15 === 14) await new Promise(r => setTimeout(r, 0));
    }
    video.close();
    if (piste && o.audio) {
      await piste.add(o.audio);
      piste.close();
    }
    await sortie.finalize();
  } catch (e) {
    await sortie.cancel();
    throw e;
  }
  const tampon = (sortie.target as BufferTarget).buffer;
  if (!tampon) throw new Error('Le fichier MP4 est vide.');
  return new Blob([tampon], { type: 'video/mp4' });
}

/**
 * Mixe hors temps réel les répliques (débuts, tampons, vitesse, volume) en une bande son stéréo 48 kHz
 * de la durée exacte de la vidéo.
 */
export interface ElementAudio {
  debut: number;
  audio: { donnees: Float32Array; frequence: number };
  vitesse: number;
  volume: number;
}

export async function mixerBandeSon(elements: ElementAudio[], duree: number, frequence = 48000): Promise<AudioBuffer | null> {
  if (!elements.length) return null;
  const longueur = Math.max(1, Math.ceil(duree * frequence));
  const ctx = new OfflineAudioContext(2, longueur, frequence);
  for (const e of elements) {
    const tampon = ctx.createBuffer(1, e.audio.donnees.length, e.audio.frequence);
    tampon.copyToChannel(new Float32Array(e.audio.donnees), 0);
    const src = ctx.createBufferSource();
    src.buffer = tampon;
    src.playbackRate.value = e.vitesse;
    const gain = ctx.createGain();
    gain.gain.value = e.volume;
    src.connect(gain).connect(ctx.destination);
    if (e.debut < duree) src.start(Math.max(0, e.debut));
  }
  return ctx.startRendering();
}

/**
 * The player's own words, in each language the site speaks. What a mixer
 * prints on its case is left as it prints it — BPM, KEY, TEMPO, kHz, kbps,
 * STEREO — the same rule the booth's effects follow: those are read the same
 * way in every booth in the world, and translating them would help nobody.
 * What is translated is everything a person is told or asked.
 */

import { carried, type Lang } from "./strings";

export interface PlayerWords {
  /** The player as a whole, for a screen reader. */
  name: string;
  /** Rolling the case up to its head, and back down again. */
  shade: string;
  unshade: string;
  /** The title that moves across the head. */
  title: string;
  /** The level meter beside the readouts. */
  meter: string;
  /** The time played, and the time left. */
  elapsed: string;
  remaining: string;
  /** The case itself, named where the look is explained. */
  chassis: string;
}

export const PLAYER: Record<Lang, PlayerWords> = carried({
  en: {
    name: "Player",
    shade: "Roll the player up",
    unshade: "Roll the player down",
    title: "Now playing",
    meter: "Level",
    elapsed: "Time played",
    remaining: "Time left",
    chassis: "Chassis",
  },
  es: {
    name: "Reproductor",
    shade: "Plegar el reproductor",
    unshade: "Desplegar el reproductor",
    title: "Sonando ahora",
    meter: "Nivel",
    elapsed: "Tiempo reproducido",
    remaining: "Tiempo restante",
    chassis: "Chasis",
  },
  pt: {
    name: "Player",
    shade: "Recolher o player",
    unshade: "Expandir o player",
    title: "Tocando agora",
    meter: "Nível",
    elapsed: "Tempo tocado",
    remaining: "Tempo restante",
    chassis: "Chassi",
  },
  de: {
    name: "Player",
    shade: "Player einklappen",
    unshade: "Player ausklappen",
    title: "Läuft gerade",
    meter: "Pegel",
    elapsed: "Gespielte Zeit",
    remaining: "Restzeit",
    chassis: "Gehäuse",
  },
  fr: {
    name: "Lecteur",
    shade: "Replier le lecteur",
    unshade: "Déplier le lecteur",
    title: "En écoute",
    meter: "Niveau",
    elapsed: "Temps écoulé",
    remaining: "Temps restant",
    chassis: "Châssis",
  },
  it: {
    name: "Player",
    shade: "Richiudi il player",
    unshade: "Apri il player",
    title: "In riproduzione",
    meter: "Livello",
    elapsed: "Tempo riprodotto",
    remaining: "Tempo rimanente",
    chassis: "Telaio",
  },
  ja: {
    name: "プレーヤー",
    shade: "プレーヤーを畳む",
    unshade: "プレーヤーを開く",
    title: "再生中",
    meter: "レベル",
    elapsed: "再生時間",
    remaining: "残り時間",
    chassis: "筐体",
  },
});

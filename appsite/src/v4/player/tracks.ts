/**
 * The crate's starting records.
 *
 * Every id here was checked against YouTube's oEmbed endpoint before it was
 * written down, and the titles come from that answer rather than from memory
 * -- two of the first batch were attributed to the wrong artist entirely
 * until the check corrected them.
 *
 * Re-check before changing this file:
 *
 *   node scripts/crate-check.mjs
 *
 * It exits non-zero and names any id that has since been deleted, made
 * private or had embedding turned off. That happens: of sixteen ids tried
 * when this list was first made, three were already dead, including two that
 * an earlier version of the crate had hard-coded.
 *
 * **There is no worship or gospel track in this seed.** The owner asked for
 * those to be preferred by default and the preference is built
 * (`crate.ts`, `isWorship`), but every worship id tried answered 404, so
 * none is listed rather than listing one that cannot play. They need to be
 * added and checked before the preference has anything to act on.
 */

import type { Track } from "./crate";

export const TRACKS: Track[] = [
  { id: "dQw4w9WgXcQ", title: "Never Gonna Give You Up", artist: "Rick Astley", genres: ["disco", "house"], era: "80s" },
  { id: "fJ9rUzIMcZQ", title: "Bohemian Rhapsody", artist: "Queen", genres: ["rock"], era: "evergreen" },
  { id: "kJQP7kiw5Fk", title: "Despacito", artist: "Luis Fonsi ft. Daddy Yankee", genres: ["reggaeton", "latin"], era: "10s" },
  { id: "OPf0YbXqDm0", title: "Uptown Funk", artist: "Mark Ronson ft. Bruno Mars", genres: ["funk", "disco"], era: "10s" },
  { id: "09R8_2nJtjg", title: "Sugar", artist: "Maroon 5", genres: ["funk", "pop"], era: "10s" },
  { id: "RgKAFK5djSk", title: "See You Again", artist: "Wiz Khalifa ft. Charlie Puth", genres: ["hiphop", "rnb"], era: "10s" },
  { id: "60ItHLz5WEA", title: "Faded", artist: "Alan Walker", genres: ["futurebass", "edm"], era: "10s" },
  { id: "JGwWNGJdvx8", title: "Shape of You", artist: "Ed Sheeran", genres: ["pop", "tropicalhouse"], era: "10s" },
  { id: "hT_nvWreIhg", title: "Counting Stars", artist: "OneRepublic", genres: ["rock", "pop"], era: "10s" },
  { id: "CevxZvSJLk8", title: "Roar", artist: "Katy Perry", genres: ["pop"], era: "10s" },
  { id: "YQHsXMglC9A", title: "Hello", artist: "Adele", genres: ["pop", "lounge"], era: "10s" },
  { id: "2vjPBrBU-TM", title: "Chandelier", artist: "Sia", genres: ["pop", "lounge"], era: "10s" },
  { id: "lY2yjAdbvdQ", title: "Treat You Better", artist: "Shawn Mendes", genres: ["pop"], era: "10s" },
];

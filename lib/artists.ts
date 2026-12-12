// „Pentru artiști" (issue #14): Wrapped-ul artistului, din data/artists-sim.json (simulat, seed fix).

import sim from "@/data/artists-sim.json";

export type ArtistCard = {
  slotId: string;
  artist: string;
  day: number;
  stageId: string;
  setStart: string;
  setEnd: string;
  topSong: string;
  topScore: number;
  peakTime: string;
  photographers: number;
  fansInPit: number;
};

export const ARTISTS = sim.artists as ArtistCard[];
export const FEATURED_ARTIST_ID: string = sim.featured;
export const artistById = (id: string): ArtistCard | undefined => ARTISTS.find((a) => a.slotId === id);

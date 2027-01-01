/* Things that are going on right now. Nothing here is saved. */
export const live = {
  page: () => {},          // Sends something to his window.
  notify: () => {},        // Says something he was not asked for.
  mode: null,              // { text, until }: a game, practice or quiz. The brain follows it.
  tape: null,              // { kind: "type" | "notes", ... }: every word goes there instead of to him.
  did: null,               // { say, back }: the last action that can be reversed.
  results: [],             // The last list of videos, for "play the second one".
  site: { name: "", at: 0 }, // The last site opened, so "now search Arijit" searches there.
  source: "",              // Where the last answer came from.
  clips: [],               // What was copied, newest first. Only while he runs, and only if the user turned it on.
  missed: [],              // What he said while nobody was there.
  seen: Date.now(),        // When the user last talked to him.
  watching: null,          // Learning by watching.
  limits: {},              // How much of today's free amount each model has left.
  dancing: false,          // Moving to the music, until told to stop.
  controls: null,          // The buttons and boxes he saw last during a job, by number.
  lang: "en",              // The language the user last spoke.
  again: false,            // A question about the look he already has, so he must not take a new one.
  piece: null,             // The part of the screen the user circled: { text, img, at }. Kept for a few minutes, never saved.
  update: null,            // A newer version, once he has found one.
};
export const modeText = () => (live.mode && live.mode.until > Date.now() ? live.mode.text : "");
/** A line in both languages. */
export const L = (say, hi, more) => ({ say, hi, ...more });

# Play-test ratings

One file per player and entry: `judging/ratings/<entry branch>/<player>-<date>.json`. The benchmark
averages the scores into the summary (`rating (1-7)`); notes appear in the entry's section.

Play each entry for at least ten minutes, on the input the brief names as primary. If you rate
several entries, play them in a random order and, if you can, without knowing their cost.

```json
{
  "rater": "name or initials",
  "date": "2026-12-20",
  "minutes_played": 15,
  "input": "keyboard",
  "machine": "e.g. Windows laptop, RTX 3060, Chrome 131",
  "finished_mission": true,
  "tries_to_finish": 2,
  "scores": { "fun": 5, "feel": 5, "clarity": 6, "visuals": 6, "audio": 4, "difficulty_fit": 5 },
  "notes": "what stood out, good and bad"
}
```

Scores are 1 (bad) to 7 (excellent). `difficulty_fit`: 7 = right for the brief's target player,
low = far too hard or far too easy (say which in the notes). Leave a score out (`null`) rather
than guess.

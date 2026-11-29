# The Great Christmas Quiz

A live party quiz. One screen hosts, and everyone answers on their phones.

- **Host screen:** `host.html`. Open it on the laptop or TV everyone can see.
- **Players:** scan the QR code on the host screen, or go to the site and type the room code.

## Before the night

1. **Load the songs.** Open `host.html` on the laptop you'll host from. In the 🎵 panel, click **Choose song files** and select the audio files.
   - A file matches a song if its name contains the song name, for example `Wham! - Last Christmas.mp3`.
   - The files stay on that laptop. They're never uploaded, and the laptop remembers them after a refresh.
2. **Plug the laptop into speakers.** The music round plays from the host screen.
3. **Do a test run** with your own phone (see "Testing" below).

## Running a game

- Press **Start quiz**. Press Space or Enter (or click the yellow button) to move on each time.
- Each question ends when the timer runs out or when everyone has answered.
- There's a leaderboard after each round and after each physical challenge.
- **Physical challenges** interrupt the quiz at random points, with a different order every game. There are two kinds:
  - **Knockouts** (Reactions, Tap Frenzy, Shake It, Stop the Clock, Shout-o-meter): everyone plays on their phone each round, and the worst player is out, until one is left. Shake and Shout ask everyone to tap "Turn on…" on their phone first.
  - **Tasks** (Sock Race, Reindeer Games, and so on): everyone does something in the room, then you drag them into order on the host screen. Best goes at the top.
- On typed answers, tap any answer on the reveal screen to flip it between right and wrong.
- **Skip ⏭** (bottom right) skips the current question or challenge.
- **Copy results** at the end copies the standings so you can paste them into the group chat.

Keep the host tab in front. Browsers slow down background tabs, which would hold up the game.

## Scoring

| Type | Points |
|---|---|
| Multiple choice / typed | 500 for a correct answer, plus up to 500 for answering quickly. Two-part answers score half each. |
| Map pin | Up to 1000, falling to 0 at 3000 km away (1500 km for the Europe questions) |
| Most likely to… | 500 if you voted for whoever got the most votes |
| Funniest answer | 250 for each vote your answer gets |
| Guess what Ashleigh said | Correct guesses score like a multiple-choice answer. Ashleigh gets 100 for each person who guessed her right. |
| Hot take / face-off | 500 if you sided with the majority |
| Who wrote this? | 200 for each author you spot, plus 100 for each person who fails to spot yours |
| Closest number | Closest 1000, furthest 0 |
| Match / put in order | 200 for each one in the right place |
| Physical challenge | Winner 1000, last place 0, everyone else in between |

## Editing questions

Edit `questions.js`. There are instructions at the top of that file. Then run:

```
git add -A && git commit -m "Update questions" && git push
```

GitHub Pages updates about a minute later. Browsers can hold on to old copies for up to 10 minutes. After any change, bump the `?v=` numbers in `index.html` and `host.html` (e.g. `?v=3` → `?v=4`) so everyone gets the new version straight away. Note that `questions.js` is public, so a determined friend could peek at the answers.

## Testing

Open `host.html` on the laptop. Join from your phone, plus a private or incognito window on the laptop if you want a second player.

## How it works

The site is static files on GitHub Pages. Live messages between the host and the phones go through
Supabase Realtime Broadcast on the "Life" project. Nothing is stored in Supabase: no tables, no data.
Scores are kept in the host browser.

**Removing it:** delete this GitHub repo. Nothing needs cleaning up in Supabase.

Photo credits are in `CREDITS.md`.

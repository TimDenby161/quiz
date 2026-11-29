# Quiz Night

A live party quiz. One screen hosts, and everyone answers on their phones.

- **Host screen:** `host.html`. Open it on a laptop or TV.
- **Players:** scan the QR code on the host screen, or go to the site and enter the room code.

## Running a game

1. Open `host.html` on the screen everyone can see. It shows a QR code and a 4-letter room code.
2. Friends scan the code and type their name. Someone playing remotely just needs the link and the code. The question text shows on their phone too.
3. Press **Start quiz**. Press Space or Enter (or click the button) to move through each step:
   question → reveal → leaderboard → next question.
4. Each question ends when the timer runs out or when everyone has answered.
5. On typed-answer questions, tap any answer on the reveal screen to flip it between right and wrong.
6. At the end, **Copy results** copies the standings so you can paste them into the group chat.

Keep the host tab in the front. Browsers slow down background tabs, which would hold up the game.

Scores are kept in the host browser and survive a refresh. Phones that refresh or go to sleep rejoin automatically.

## Editing questions

Edit `questions.js`. There are instructions at the top of that file. Then:

```
git add -A && git commit -m "New questions" && git push
```

GitHub Pages updates about a minute later.

Note: `questions.js` is public on the site, so a determined friend could peek at the answers.

## Scoring

A correct answer scores 500 points, plus up to 500 more for answering quickly. A wrong answer or no answer scores 0.

## How it works

The site is static files on GitHub Pages. Live messages between the host and the phones go through
Supabase Realtime Broadcast on the "Life" project. Nothing is stored in Supabase: no tables, no data.

**Removing it:** delete this GitHub repo. Nothing needs cleaning up in Supabase.

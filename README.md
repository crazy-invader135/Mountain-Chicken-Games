# MountainChickenGames

Live at https://mountainchickengames.ohio69uwu.workers.dev

The site is plain HTML, CSS and JavaScript in `public/`. A Cloudflare Worker (`src/worker.js`) serves it and handles accounts and cloud saves, which live in a Cloudflare D1 database.

## Run it

```
npm install
npm run dev      # http://localhost:8787
npm test         # API tests, while dev is running
npm run deploy   # put it live
```

## Add a game

1. Put the game in `public/games/<id>/`, with an `index.html`. The id is lowercase letters, numbers and dashes.
2. Add it to the top of `public/games/games.json`. The first game in the list is shown large on the games page:

   ```json
   [
     { "id": "my-game", "title": "My Game", "blurb": "One line about it.", "cover": "cover.png" }
   ]
   ```

   `cover` is a picture in the game's folder, 16:10. Leave it out to get the frog instead.
3. To save progress, use this in the game:

   ```html
   <script type="module">
     import { load, save } from "/js/saves.js";

     const state = (await load("my-game")) ?? { level: 1 };
     state.level++;
     await save("my-game", state);
   </script>
   ```

   Signed-in players save to their account. Everyone else saves in their browser. Each player gets one save per game, up to 256 KB. Save at checkpoints rather than constantly: the limit is 60 saves a minute.

## Accounts

Accounts are a username and a password, with no email, so there is no password reset. The browser stretches the password before sending it, so the server never sees the real one, and only a salted hash is stored.

The font is Gabarito, under the SIL Open Font License (`public/fonts/gabarito-LICENSE.txt`).

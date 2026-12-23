# YouGpt

**Other AI gives you answers. YouGpt asks you questions until you find your own.**

You bring a problem. YouGpt asks one simple question at a time. When you finish, you get one page made only of sentences you wrote.

The why is in [VISION.md](VISION.md).

## What a person sees

1. **Start.** Type a problem, or say it.
2. **Answer.** One question at a time. Under each one: *Make it easier*, *Ask something else*, *Listen*, and *Why this question?*
3. **Change your mind.** Change the last answer, or stop a reply halfway.
4. **Finish.** One page of your own sentences. Remove lines, copy it, or download it.
5. **Come back.** Past chats are listed on the device that made them. No account.

Yellow is always the person's own words, everywhere in the site.

**Voice** uses the browser's own speech features (Chrome, Edge, Safari). The microphone button sends one message. *Talk* is a spoken conversation that takes turns: YouGpt asks out loud, then listens, and sends the answer after a short silence. Only text reaches the server.

## What happens behind one question

Nine helpers work in the background. The person sees them only as small characters while they wait, and in "How it works".

```
your answer
  ├─ Listener             sorts your words, and keeps only what you really wrote
  ├─ up to three helpers  each write one question, at the same time
  │     └─ Checker        reads each one, and sends it back if it gives away an answer
  └─ Guide                picks the best one, and says why in one plain line
        └─ you
```

| On the site | In the code | Job |
|---|---|---|
| Guide | `director` | Keeps you on the problem, and picks the next question |
| Why | `socratic` | Asks what you really mean |
| Doubt | `critic` | Asks what could be wrong |
| Numbers | `analyst` | Asks how much, how many and how long |
| Example | `exampleSeeker` | Asks for one real thing that happened |
| Recap | `summarizer` | Reads your own words back |
| Listener | `listener` | Sorts your sentences |
| Checker | `gatekeeper` | Stops any question that gives away an answer |
| Writer | `scribe` | Makes the final page |

A chat has five steps: say the problem, look closer, check it, put it together, decide. In the code they are `frame`, `diverge`, `challenge`, `converge` and `commit`.

The questions nobody picked are kept, so *Ask something else* is instant. If one helper fails, the others still count. If all of them fail, nothing is saved and the message goes back in the box.

## Run it

No dependencies to install. Node 20 or newer.

```bash
git clone https://github.com/Ishaan-Gpt/YouGpt.git
cd YouGpt
cp .env.example .env      # then paste your key after GEMINI_API_KEY=
npm start                 # open http://localhost:3000
```

Get a key from [Google AI Studio](https://aistudio.google.com/apikey). It stays on the server: never in the browser, the repo, or a log.

**No key?** The site runs in practice mode, where simple rules pick the questions. It says so on the page.

**Is the key working?** Open `/api/health?check=1`. It asks Gemini for one word and tells you in plain language.

Optional settings: `GEMINI_MODEL` (default `gemini-3.8-flash`), `GEMINI_FALLBACK_MODEL` (used when the first is busy), `PORT` (default `3000`).

## Put it on Cloudflare

```bash
npx wrangler deploy
npx wrangler secret put GEMINI_API_KEY     # paste the key when it asks
```

Or add the secret in the dashboard: Workers & Pages, `yougpt`, Settings, Variables and Secrets, Add, type Secret, name `GEMINI_API_KEY`.

**Then check it.** Open `/api/health?check=1` on the live site.

- `"mode":"gemini"` and `"Working. The agents are live."`: Gemini really answered.
- `"mode":"demo"`: the site can't see a key. It is in practice mode, and says so under the message box.
- `"ok":false`: there is a key, but Gemini refused it or didn't answer. The message says which.

`wrangler.jsonc` sets up the rest: the model is `gemini-3.5-flash-lite`, each chat lives in its own Durable Object and is deleted 30 days after its last message, and each visitor gets 20 messages a minute.

One answer makes up to five Gemini calls, and a few more when the Checker sends a question back. Google's free plan has a limit per minute, so several people at once can reach it. The person then sees "YouGpt is busy right now".

## Test

```bash
npm test
```

The live path is tested with a stand-in for Gemini, so no key is needed.

## Where things are

```
public/              the site: plain HTML, CSS and JS, no build step
  js/app.js          the chat, the list of chats, the final page
  js/talk.js         the spoken conversation
  js/voice.js        speech to text and text to speech, from the browser
  js/pals.js         the ten characters, drawn by hand
  js/story.js        "How it works"
  js/api.js          talks to the server
src/
  agents.js          the helpers, the no-answer rule, the steps
  session.js         one turn from start to finish, and the final page
  practice.js        the rules behind practice mode, also the safety net in live mode
  gate.js            the Checker's rules
  gemini.js          the Gemini client
  api.js             the API, the same code on both hosts
  server.js          Node host
  worker.js          Cloudflare host
```

API: `GET /api/health`, `GET /api/agents`, `POST /api/session`, `GET` and `DELETE /api/session/:id`, `POST /api/session/:id/message`, `/page` and `/mark`. Send `text`, or `smaller`, `agent`, `swap` or `edit`, to `/message`. Ask for `application/x-ndjson` to get each step as it happens.

## Limits

- The Checker works by rules in English. It catches the usual ways an answer slips out, not every one.
- Anyone with a chat's id can open it. There are no accounts.
- On your own machine, chats live in memory and go when the server stops.
- Voice takes turns. You can't talk over it, but you can tap the character to skip to your turn.
- On Google's free plan, what people type may be used to improve Google's products. The site says so under "Questions people ask".

Font: [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), SIL Open Font License.

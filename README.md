# YouGpt

**A small team in one chat. It helps you think, and you decide.**

You say what you are working on. YouGpt answers with ideas, facts, an honest opinion or a next step, whichever helps most right now. It asks a question only when the answer would change its help.

The why is in [VISION.md](VISION.md).

## What a person sees

1. **Start.** Type what you are working on, or say it.
2. **Get help.** The words appear while they are written. Under a reply are things you might want to say next, and *Simpler*, *Tell me more*, *Copy* and *Listen*.
3. **Hear another side.** When a second helper sees it differently, it adds a line.
4. **Change your mind.** Change your last message, or stop a reply halfway.
5. **Keep it.** *Summary* writes one page: what you decided, what to do next, what is good to know, what is still open.
6. **Come back.** Past chats are listed on the device that made them. No account.

**Voice** uses the browser's own speech features (Chrome, Edge, Safari). The microphone button sends one message. *Talk* is a spoken conversation that takes turns: it answers out loud, then listens, and sends what you said after a short silence. Only text reaches the server.

## The team

| Helper | Way of helping |
|---|---|
| **Spark** | Ideas you can use |
| **Scout** | Facts, numbers and real examples |
| **Frank** | An honest opinion |
| **Step** | The next small step |

One AI plays all four. The one that fits the message leads the reply. Call one by name and that one answers.

## How it thinks

One message takes **one call** to Gemini, with the whole chat in it, and the reply is streamed:

```
the chat so far + the new message
  LOOK   does this need a fact worth looking up? almost always: no
  LEAD   who answers
  SAY    the reply, on the page word by word
  ALSO   a second voice, only when it sees it differently
  NEXT   what the person might want to say next
```

- **Looking things up.** When LOOK holds search words, the call is dropped, Wikipedia is asked (free, no key), and a second call answers with what was found and a link to the page. Google's live search is not part of the free Gemini plan, so YouGpt does not look up news or prices. It says what it knows and that it should be checked.
- **No made-up links.** Links that the model writes itself are removed. Only pages that were really opened are linked.
- **Danger.** If someone may be in danger, everything else stops and it points to help.
- **Nothing is lost.** A reply that fails or is stopped is not saved, and the message goes back in the box.

## Run it

No dependencies to install. Node 20 or newer.

```bash
git clone https://github.com/Ishaan-Gpt/YouGpt.git
cd YouGpt
cp .env.example .env      # then paste your key after GEMINI_API_KEY=
npm start                 # open http://localhost:3000
```

Get a key from [Google AI Studio](https://aistudio.google.com/apikey). It stays on the server: never in the browser, the repo, or a log.

**No key?** The site runs in practice mode: a few ready notes on the most common topics, and a plain “my AI isn’t connected” for the rest.

**Is the key working?** Open `/api/health?check=1`. It asks Gemini for one word and tells you in plain language.

Optional settings: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, chosen for speed), `GEMINI_FALLBACK_MODEL` (default `gemini-3.8-flash`, used when the first is busy or says nothing for 7 seconds), `PORT` (default `3000`).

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

One answer makes one Gemini call, or two when something is looked up. Google's free plan has a limit per minute, so several people at once can reach it. The person then sees "YouGpt is busy right now".

## Test

```bash
npm test
```

The live path is tested with a stand-in for Gemini, so no key is needed.

## Where things are

```
public/              the site: plain HTML, CSS and JS, no build step
  js/app.js          the chat, the list of chats, the summary
  js/talk.js         the spoken conversation
  js/voice.js        speech to text and text to speech, from the browser
  js/pals.js         the five characters, drawn by hand
  js/story.js        "How it works"
  js/api.js          talks to the server
src/
  agents.js          the team: who they are and how they talk
  brain.js           how it helps: the instructions, the one call, the summary
  lookup.js          Scout's bookshelf: Wikipedia
  session.js         one message from start to finish
  practice.js        the ready notes for when there is no key
  gemini.js          the Gemini client
  api.js             the API, the same code on both hosts
  server.js          Node host
  worker.js          Cloudflare host
```

API: `GET /api/health`, `GET /api/agents`, `POST /api/session`, `GET` and `DELETE /api/session/:id`, `POST /api/session/:id/message`, and `/page`. Send `text` to `/message`, with `edit` to replace the last message or `spoken` for a short reply, or send `again` (`simpler` or `more`) without text. Ask for `application/x-ndjson` to get the words as they are written.

## Limits

- It can be wrong, and says so under the message box. Only what came from Wikipedia carries a link.
- News, live prices and opening hours are out of reach until a paid Gemini plan adds Google's search.
- Anyone with a chat's id can open it. There are no accounts.
- On your own machine, chats live in memory and go when the server stops.
- Voice takes turns. You can't talk over it, but you can tap the character to skip to your turn.
- On Google's free plan, what people type may be used to improve Google's products. The site says so under "Questions people ask".

Font: [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), SIL Open Font License.

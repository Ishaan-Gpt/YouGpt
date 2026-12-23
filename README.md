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

## How it thinks

YouGpt keeps a **notebook** on every chat: what the person is trying to work out, their beliefs, guesses, facts, numbers and decisions in their exact words, which of those have been tested, what does not fit together, and the one claim everything else rests on. That is how question nine can pick up something from message two.

One question takes three calls to Gemini:

```
their message
  1. think   the Listener and the Guide read it against the whole notebook,
             update it, and choose three aims for the next question
  2. write   three helpers each write one question for their aim
  3. check   the Checker, who did not write them, throws out any that give
             something away, and picks the one that will make this person think hardest
        └─ the question, with one plain line on why it is worth answering
```

If every question is thrown out, they are written once more (two more calls). If that fails too, a built-in question steps in. Plain rules (`gate.js`) run on every question as well, because a rule can't be talked round.

**The aims are moves.** `moves.js` lists about 25 ways to push someone's thinking, such as testing the weakest claim, putting two clashing lines side by side, asking for a real case, or asking what would change their mind. Each says when it fits and how to ask it. The brain picks by what was just said, and does not simply go round the list.

**A chat has five steps:** say the problem, look closer, check it, put it together, decide. A step ends when the person has done its work, not after a number of messages. Nobody is moved on while they are stuck.

**It reads the person too.** If they are stuck, the next question gets small. If they are hurting, it gets gentle. If they beg for the answer, it says no kindly and asks something smaller. If they may be in danger, the questions stop and it points to help.

| On the site | In the code | Asks |
|---|---|---|
| Guide | `director` | What do you want, what is in your hands, what will you do |
| Why | `socratic` | What do you really mean, and how do you know |
| Doubt | `critic` | What if that is wrong |
| Numbers | `analyst` | How much, which part, at what cost |
| Example | `exampleSeeker` | When did that really happen |
| Recap | `summarizer` | Here are your own words: what stands out |
| Listener | `listener` | Keeps the notebook |
| Checker | `gatekeeper` | Stops anything that gives an answer away |
| Writer | `scribe` | Makes the final page |

The questions nobody picked are kept, so *Ask something else* is instant. If a call fails halfway, nothing is saved and the message goes back in the box.

## Run it

No dependencies to install. Node 20 or newer.

```bash
git clone https://github.com/Ishaan-Gpt/YouGpt.git
cd YouGpt
cp .env.example .env      # then paste your key after GEMINI_API_KEY=
npm start                 # open http://localhost:3000
```

Get a key from [Google AI Studio](https://aistudio.google.com/apikey). It stays on the server: never in the browser, the repo, or a log.

**No key?** The site runs in practice mode. Its questions come from rules that read what the person wrote, not from a model. It says so on the page.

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

One answer makes three Gemini calls, or five when the Checker sends everything back. Google's free plan has a limit per minute, so several people at once can reach it. The person then sees "YouGpt is busy right now".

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
  brain.js           how it thinks: the notebook, and the think, write and check calls
  moves.js           the ways to push someone's thinking, and what each step is for
  agents.js          the helpers, the no-answer rule, the steps
  session.js         one turn from start to finish, and the final page
  practice.js        a smaller brain made of rules: practice mode, and the safety net in live mode
  gate.js            the Checker's rules
  gemini.js          the Gemini client
  api.js             the API, the same code on both hosts
  server.js          Node host
  worker.js          Cloudflare host
```

API: `GET /api/health`, `GET /api/agents`, `POST /api/session`, `GET` and `DELETE /api/session/:id`, `POST /api/session/:id/message`, `/page` and `/mark`. Send `text`, or `smaller`, `agent`, `swap` or `edit`, to `/message`. Ask for `application/x-ndjson` to get each step as it happens.

## Limits

- The Checker is a second look by the same model, plus rules in English. It catches most ways an answer slips out, not every one.
- Anyone with a chat's id can open it. There are no accounts.
- On your own machine, chats live in memory and go when the server stops.
- Voice takes turns. You can't talk over it, but you can tap the character to skip to your turn.
- On Google's free plan, what people type may be used to improve Google's products. The site says so under "Questions people ask".

Font: [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), SIL Open Font License.

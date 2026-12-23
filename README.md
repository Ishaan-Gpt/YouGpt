# YouGpt

**You are the GPT.**

Normally, you outsource your thinking to AI. YouGpt flips it: a Director and a set of AI agents outsource the thinking to *you*. You bring a problem or a topic to brainstorm. The agents never give you the answer, the idea, or the plan. They ask, challenge, structure, and mirror, until the analytical, critical thinking comes out of you.

The why is in [VISION.md](VISION.md).

## The site

The site is one light page told by scroll, and one room where you think.

Every agent is a punctuation mark. The ink is theirs, and the round yellow dot is you. It starts as the dot of a question mark and ends as your full stop. Agents speak in a grotesk, in ink. Your own words are always set in a serif, on yellow, wherever they show up.

| | Mark | Job |
|---|---|---|
| **Director** | `:` | Sets it up, decides who asks next, and writes that agent a note |
| **Socratic** | `?` | Asks the question under your question |
| **Critic** | `!` | Leans on your weakest claim until it holds or breaks |
| **Analyst** | `[ ]` | Draws the empty boxes. You fill them |
| **Example Seeker** | `*` | Won't accept a claim without one real case |
| **Summarizer** | `“ ”` | Reads your own words back, and nothing else |

Three subagents work between them and never speak to you:

| | Mark | Job |
|---|---|---|
| **Listener** | `,` | Sorts each answer into beliefs, guesses, examples, numbers, open questions and decisions, in your exact words |
| **Gatekeeper** | `/` | Checks every reply before you see it, and sends back anything that thinks for you |
| **Scribe** | `¶` | Turns the session into one page made only of sentences you wrote |

## One turn

```
your answer
  ├─ Listener   sorts your words. Anything you didn't write is thrown away
  └─ Director   picks the next agent and writes it a note (you can read it)
       └─ agent drafts one question
            └─ Gatekeeper  passes it, or sends it back once with the reason.
                           After two leaks a built-in question steps in
                 └─ you
```

The session moves through five phases: **Frame, Diverge, Challenge, Converge, Commit**. Tap a phase to go there; from that point it moves on by itself again. If a call to Gemini fails halfway, nothing is saved and your words stay in the box.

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

`wrangler.jsonc` sets up the rest: the model is `gemini-3.5-flash-lite`, each session lives in its own Durable Object and is forgotten 30 days after its last answer, and each visitor gets 20 answers a minute so nobody can use up the Gemini quota.

## Test

```bash
npm test
```

The live path is tested with a stub in place of Gemini, so no key is needed.

## Where things are

```
public/              the site: plain HTML, CSS and JS, no build step
  js/marks.js        the nine marks, drawn by hand
  js/dot.js          moves the yellow dot from one place to the next
  js/story.js        the scroll story
  js/room.js         the thinking room and your page
  js/gate.js         the Gatekeeper's rules, shared by the server and the demo on the page
src/
  agents.js          the agents, the subagents, the no-answer rule, the phases
  session.js         one turn from start to finish, and the Scribe
  practice.js        the rules behind practice mode, also the safety net in live mode
  gemini.js          the Gemini client
  api.js             the API, the same code on both hosts
  server.js          Node host
  worker.js          Cloudflare host
```

API: `GET /api/health`, `GET /api/agents`, `POST /api/session`, `GET` and `DELETE /api/session/:id`, `POST /api/session/:id/message`, `/page` and `/mark`. Ask for `application/x-ndjson` on `/message` to get each step as it happens.

## Limits

- The Gatekeeper works by rules in English. It catches the usual ways an answer slips out, not every one.
- Anyone with a session's id can open it. There are no accounts.
- On your own machine, sessions live in memory and go when the server stops.
- On Google's free plan, what people type may be used to improve Google's products. The site says so in its footer.

Fonts: [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) and [Newsreader](https://github.com/productiontype/Newsreader), both under the SIL Open Font License. Motion: [GSAP](https://gsap.com) and [Lenis](https://github.com/darkroomengineering/lenis).

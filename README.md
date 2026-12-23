# YouGpt

**You are the GPT.**

Normally, you outsource your thinking to AI. YouGpt flips it: a Director and a set of AI agents outsource the thinking to *you*. You bring a problem or a topic to brainstorm. The agents never give you the answer, the idea, or the plan. They ask, challenge, structure, and mirror, until the analytical, critical thinking comes out of you.

## How it works

1. You state your topic and problem.
2. The **Director** frames the session and moves it through five phases: **Frame → Diverge → Challenge → Converge → Commit**. You can also jump to any phase yourself.
3. In each phase, the Director rotates the right agents in:
   - 🎬 **Director** — framing, pacing, commitment. Keeps you on the hook.
   - ❓ **Socratic** — definitions and first principles. "What do you mean by that?"
   - ⚔️ **Critic** — steel-mans the opposite side, pushes your weakest assumption.
   - 🧩 **Analyst** — parts, causes, trade-offs, numbers instead of adjectives.
   - 🔍 **Example Seeker** — no abstract claim survives without a real example and a counter-example.
   - 🪞 **Summarizer** — mirrors only your own words back, adds nothing, asks what is missing.
4. Every agent reply ends with one question you must answer. Ask for the answer directly and it will refuse, warmly, and ask a smaller question.
5. The **Your thinking** panel collects only your words. That panel is the product.

## Run it

No dependencies. Node 18+ only.

```bash
git clone https://github.com/Ishaan-Gpt/YouGpt.git
cd YouGpt

# Live agents (Gemini):
export GEMINI_API_KEY="your-key-from-https://aistudio.google.com/apikey"
npm start
# open http://localhost:3000
```

Optional: `GEMINI_MODEL` (default `gemini-2.5-flash`), `PORT` (default `3000`). See `.env.example`.

**No key?** It still runs in demo mode with built-in Socratic prompts, so you can feel the loop before wiring a key. The UI says which mode you are in. Never commit a real key; `.env` is gitignored.

## Test

```bash
npm test
```

## Architecture

```
public/          chat UI (vanilla HTML/CSS/JS, no build step)
  index.html     setup + chat + "Your thinking" panel
  app.js         session flow, phase picker, agent badges
  style.css
src/
  agents.js      the six agents, the core no-answer rule, phases, Director rotation
  gemini.js      minimal Gemini REST client (key from env only, never logged)
  session.js     in-memory sessions, turn handling, demo-mode replies
  server.js      zero-dependency Node HTTP server + JSON API
test/
  yougpt.test.js   agent rules, phase logic, Director rotation, API flow
```

API: `GET /api/health`, `GET /api/agents`, `POST /api/session`, `POST /api/session/:id/message`.

## Limitations

- Sessions are in memory: restarting the server clears them. There is no account, database, or saved history yet.
- The no-answer rule is enforced by system prompt, not by a hard output filter. A determined user can probably jailbreak an agent into answering; the agents are told to refuse and shrink the question.
- One model (Gemini) plays every agent; agents differ by prompt and rotation, not by separate models or tools.
- Demo mode uses fixed prompts, so it repeats. It exists to prove the loop, not to replace the live agents.
- No streaming, no voice, no export of your thinking panel yet. Those are the obvious next steps.

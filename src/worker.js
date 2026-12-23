import sessionPkg from './session.js';
import agentsPkg from './agents.js';
import gemini from './gemini.js';
const { createSession, getSession, nextTurn, publicAgents } = sessionPkg;
const { PHASES } = agentsPkg;
const json=(s,b)=>new Response(JSON.stringify(b),{status:s,headers:{'Content-Type':'application/json'}});
export default { async fetch(req,env){
  if(env.GEMINI_API_KEY) globalThis.process.env.GEMINI_API_KEY=env.GEMINI_API_KEY;
  if(env.GEMINI_MODEL) globalThis.process.env.GEMINI_MODEL=env.GEMINI_MODEL;
  const url=new URL(req.url);
  try{
    if(url.pathname==='/api/health') return json(200,{ok:true,mode:gemini.hasKey()?'gemini':'demo'});
    if(url.pathname==='/api/agents') return json(200,{agents:publicAgents(),phases:PHASES.map(({id,label})=>({id,label})),mode:gemini.hasKey()?'gemini':'demo'});
    if(url.pathname==='/api/session'&&req.method==='POST'){const body=await req.json().catch(()=>({}));const s=createSession(body);return json(201,{id:s.id,mode:gemini.hasKey()?'gemini':'demo'});}
    const m=url.pathname.match(/^\/api\/session\/([\w-]+)\/message$/);
    if(m&&req.method==='POST'){const s=getSession(m[1]);if(!s)return json(404,{error:'Session not found. Start a new one.'});const body=await req.json().catch(()=>({}));if(body.phase)s.phaseOverride=body.phase;return json(200,await nextTurn(s,body.text));}
    if(url.pathname.startsWith('/api/')) return json(404,{error:'Not found'});
    return env.ASSETS.fetch(req);
  }catch(e){return json(500,{error:String(e&&e.message||e)});}
}};

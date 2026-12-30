'use strict';
/* Every AI service the app can use. The rest of the app writes one kind of request (Anthropic's Messages format) and reads one kind of
   answer. The adapters here turn that into what each service expects and back again, so adding a service means adding one entry. */
const bearer = {header: 'authorization', prefix: 'Bearer '};
const PROVIDERS = {
  anthropic: {name: 'Anthropic', about: 'Claude models', url: 'https://api.anthropic.com', format: 'messages', auth: {header: 'x-api-key', prefix: ''}, search: true, keys: 'https://platform.claude.com/settings/keys', starts: 'sk-ant-'},
  openai: {name: 'OpenAI', about: 'GPT models', url: 'https://api.openai.com/v1', format: 'responses', auth: bearer, search: true, keys: 'https://platform.openai.com/api-keys', starts: 'sk-'},
  gemini: {name: 'Google Gemini', about: 'Gemini models', url: 'https://generativelanguage.googleapis.com/v1beta', format: 'gemini', auth: {header: 'x-goog-api-key', prefix: ''}, search: true, keys: 'https://aistudio.google.com/apikey', starts: ''},
  openrouter: {name: 'OpenRouter', about: 'Hundreds of models from every company with one key', url: 'https://openrouter.ai/api/v1', format: 'chat', auth: bearer, search: true, keys: 'https://openrouter.ai/settings/keys', starts: 'sk-or-'},
  compatible: {name: 'OpenAI-compatible', about: 'Your own server or another service: DeepSeek, GLM, Groq, Ollama and most others', url: '', format: 'chat', auth: bearer, search: false, custom: true},
  messages: {name: 'Anthropic-compatible', about: 'A gateway or proxy that speaks the Claude API', url: '', format: 'messages', auth: {header: 'x-api-key', prefix: ''}, search: true, custom: true},
};

/** Plain http is only allowed to your own machine or network, where there's no certificate to use. */
const isLocalHost = h => /^(localhost|\[::1\]|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|[a-z0-9-]+\.local)$/i.test(h);
function checkUrl(text) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `http${isLocalHost(text.trim().split(/[:/]/)[0]) ? '' : 's'}://${text.trim()}`); } catch (e) { return {error: "That isn't a web address"}; }
  if (!/^https?:$/.test(u.protocol) || !(isLocalHost(u.hostname) || u.hostname.includes('.'))) return {error: "That isn't a web address"};
  if (u.username || u.password) return {error: 'Leave the sign-in details out of the address'};
  if (u.protocol === 'http:' && !isLocalHost(u.hostname)) return {error: 'Use https unless the server is on your own network'};
  return {url: (u.origin + u.pathname).replace(/\/+$/, '').replace(/\/(chat\/completions|responses|messages)$/, '')};
}

const photoData = id => `photo-base64:${id}`, photoUrl = id => `photo-dataurl:${id}`; // the platform swaps these for the picture
/* A picture drawn here (core/newmove.js) comes as its own JPEG, in data, and needs no swapping. */
const jpegData = b => b.data || photoData(b.id), jpegUrl = b => (b.data ? `data:image/jpeg;base64,${b.data}` : photoUrl(b.id));
const textOf = c => (typeof c === 'string' ? c : c.filter(b => b.type === 'text').map(b => b.text).join('\n'));
const wantsSearch = body => (body.tools || []).some(t => t.name === 'web_search');
const inWords = body => `${body.system}\n\nAnswer with one JSON object and nothing else: no explanation, no code fences. It must match this JSON Schema:\n${JSON.stringify(body.output_config.format.schema)}`;

/** plain: ask for the JSON in words, for models that can't be held to a schema. */
const FORMATS = {
  messages: {
    path: ep => (/\/v1$/.test(ep.url) ? '/messages' : '/v1/messages'), models: ep => (/\/v1$/.test(ep.url) ? '/models?limit=1000' : '/v1/models?limit=1000'), headers: {'anthropic-version': '2026-10-21'},
    ask: (body, ep, plain) => { const {output_config, system, ...rest} = body; return {...rest, system: plain ? inWords(body) : system, ...(plain ? {} : {output_config}), messages: body.messages.map(m => ({...m, content: Array.isArray(m.content) ? m.content.map(b => (b.type === 'photo' ? {type: 'image', source: {type: 'base64', media_type: 'image/jpeg', data: jpegData(b)}} : b)) : m.content}))}; },
    read: r => r,
    list: r => (r.data || []).map(m => ({id: m.id, name: m.display_name || m.id})),
  },
  responses: {
    path: () => '/responses', models: () => '/models', headers: {},
    ask: (body, ep, plain) => ({model: body.model, max_output_tokens: body.max_tokens, store: false, instructions: plain ? inWords(body) : body.system,
      input: body.messages.map(m => ({role: m.role, content: m.role === 'assistant' ? textOf(m.content) : m.content.map(b => (b.type === 'photo' ? {type: 'input_image', image_url: jpegUrl(b), detail: 'high'} : {type: 'input_text', text: b.text}))})),
      ...(plain ? {} : {text: {format: {type: 'json_schema', name: 'answer', strict: true, schema: body.output_config.format.schema}}}),
      ...(wantsSearch(body) ? {tools: [{type: 'web_search'}], include: ['web_search_call.action.sources']} : {})}),
    read: r => {
      const out = r.output || [], msg = out.filter(o => o.type === 'message').flatMap(o => o.content || []), calls = out.filter(o => o.type === 'web_search_call'), acts = calls.map(o => o.action || {});
      return same({text: msg.filter(c => c.type === 'output_text').map(c => c.text).join(''), refused: msg.some(c => c.type === 'refusal'), cut: r.status === 'incomplete' && (r.incomplete_details || {}).reason === 'max_output_tokens', searches: acts.filter(a => !a.type || a.type === 'search').length,
        queries: acts.flatMap(a => a.queries || (a.query ? [a.query] : [])), links: [...msg.flatMap(c => c.annotations || []).filter(a => a.type === 'url_citation'), ...acts.flatMap(a => a.sources || []), ...acts.filter(a => a.url)]});
    },
    list: r => (r.data || []).map(m => ({id: m.id, name: m.id})).filter(m => !/embed|whisper|tts|audio|realtime|image|dall-e|moderation|transcribe|sora|babbage|davinci|instruct|search|live/i.test(m.id)).sort((a, b) => b.id.localeCompare(a.id, undefined, {numeric: true})),
  },
  gemini: {
    path: (ep, body) => `/models/${encodeURIComponent(body.model.replace(/^models\//, ''))}:generateContent`, models: () => '/models?pageSize=1000', headers: {},
    ask: (body, ep, plain) => ({systemInstruction: {parts: [{text: plain ? inWords(body) : body.system}]},
      contents: body.messages.map(m => ({role: m.role === 'assistant' ? 'model' : 'user', parts: m.role === 'assistant' ? [{text: textOf(m.content)}] : m.content.map(b => (b.type === 'photo' ? {inlineData: {mimeType: 'image/jpeg', data: jpegData(b)}} : {text: b.text}))})),
      generationConfig: {maxOutputTokens: body.max_tokens, ...(plain ? {} : {responseMimeType: 'application/json', responseJsonSchema: body.output_config.format.schema})},
      ...(wantsSearch(body) ? {tools: [{googleSearch: {}}]} : {})}),
    read: r => {
      const c = (r.candidates || [])[0] || {}, g = c.groundingMetadata || {}, q = g.webSearchQueries || [];
      return same({text: ((c.content || {}).parts || []).filter(p => p.text && !p.thought).map(p => p.text).join(''), refused: !!(r.promptFeedback || {}).blockReason || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION/.test(c.finishReason || ''), cut: c.finishReason === 'MAX_TOKENS', searches: q.length, queries: q, links: (g.groundingChunks || []).map(x => ({url: (x.web || {}).uri, title: (x.web || {}).title}))});
    },
    list: r => (r.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && !/embed|tts|image|audio|live|robotics|aqa/i.test(m.name)).map(m => ({id: m.name.replace(/^models\//, ''), name: m.displayName || m.name})),
  },
  chat: {
    path: () => '/chat/completions', models: () => '/models', headers: {},
    ask: (body, ep, plain) => ({model: body.model, max_tokens: body.max_tokens, stream: false,
      messages: [{role: 'system', content: plain ? inWords(body) : body.system}, ...body.messages.map(m => ({role: m.role, content: m.role === 'assistant' ? textOf(m.content) : m.content.some(b => b.type === 'photo') ? m.content.map(b => (b.type === 'photo' ? {type: 'image_url', image_url: {url: jpegUrl(b)}} : {type: 'text', text: b.text})) : textOf(m.content)}))],
      ...(plain ? {} : {response_format: {type: 'json_schema', json_schema: {name: 'answer', strict: true, schema: body.output_config.format.schema}}}),
      ...(wantsSearch(body) ? {tools: [{type: 'openrouter:web_search'}]} : {}), ...(ep.type === 'openrouter' && !plain ? {provider: {require_parameters: true}} : {})}),
    read: r => {
      const c = (r.choices || [])[0] || {}, m = c.message || {}, links = (m.annotations || []).map(a => a.url_citation || a), used = ((r.usage || {}).server_tool_use || {}).web_search_requests || 0;
      return same({text: Array.isArray(m.content) ? textOf(m.content) : m.content || '', refused: !!m.refusal || c.finish_reason === 'content_filter', cut: c.finish_reason === 'length', searches: Math.max(used, links.length ? 1 : 0), queries: [], links});
    },
    list: r => (r.data || r.models || []).map(m => ({m, a: m.architecture || m})).filter(({a}) => (a.output_modalities || ['text']).includes('text')).map(({m, a}) => ({id: m.id || m.name, name: m.name || m.id, ...(a.input_modalities && !a.input_modalities.includes('image') ? {blind: true} : {})})),
  },
};
/** Reasoning notes and code fences around the JSON are common on smaller models. */
function bareJson(t) {
  const s = t.replace(/<think>[\s\S]*?<\/think>/g, '').trim(), a = s.indexOf('{'), b = s.lastIndexOf('}');
  return a >= 0 && b > a ? s.slice(a, b + 1) : s;
}
/** Any service's answer, in the shape the app reads. */
const same = ({text, refused, cut, searches, queries, links}) => ({stop_reason: refused ? 'refusal' : cut ? 'max_tokens' : 'end_turn', usage: {server_tool_use: {web_search_requests: searches}},
  content: [...queries.map(query => ({type: 'server_tool_use', input: {query}})), {type: 'web_search_tool_result', content: links.filter(l => l && l.url).map(l => ({url: l.url, title: l.title || l.url}))}, {type: 'text', text: bareJson(text)}]});

const wire = (ep, path, method, headers, body) => ({url: ep.url + path, method, headers: {...(body ? {'content-type': 'application/json'} : {}), ...headers}, auth: ep.keyless ? null : {key: ep.id, ...ep.auth}, body: body || null});
/* What the app reads as empty when it's left out. Missing only these isn't worth a second call, which would read the photos again. */
const CAN_DEFAULT = ['photos_show', 'foods_seen', 'to_buy', 'problem', 'meal_photo', 'creatine_g', 'could_hide_fat', 'summary', 'description', 'gaps', 'caution', 'points', 'went_well', 'could_change', 'macros', 'fixes', 'next_time'];
const parsed = t => { try { const o = JSON.parse(t); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
/** Some services take a schema and quietly ignore it, so check the fields the app needs came back. */
const fitsSchema = (t, schema) => { const o = parsed(t); return !!o && (schema.required || []).every(k => k in o || CAN_DEFAULT.includes(k)); };
/** Nothing that was asked for came back, which is a service ignoring the schema and not one answer with a gap. */
const ignoresSchema = (t, schema) => { const o = parsed(t); return !o || !Object.keys(schema.properties || {}).some(k => k in o); };
const inWordsOnly = new Set(); // services and models found to need the schema in words, so later requests skip the attempt that fails

/** Sends one request. call(request) resolves to {status, body} with body as text. */
async function askEndpoint(ep, body, call) {
  const f = FORMATS[ep.format], {tools, ...noTools} = body, usual = ep.search && tools ? body : noTools;
  // Best first. Some models refuse a schema, or a schema together with search, so step down rather than fail.
  const memo = `${ep.id} ${ep.url} ${body.model}`, tries = inWordsOnly.has(memo) ? [[noTools, true]] : [[usual, false], ...(ep.type === 'anthropic' ? [] : [...(usual.tools ? [[noTools, false]] : []), [noTools, true]])];
  let res, deaf = false; // whether it showed it can't be held to a schema
  for (const [b, plain] of tries) {
    res = await call(wire(ep, f.path(ep, b), 'POST', f.headers, f.ask(b, ep, plain)));
    if (ep.type === 'anthropic') return res;
    if (res.status === 200) {
      let r;
      try { r = f.read(JSON.parse(res.body)); } catch (e) { return res; }
      const last = (r.content || []).filter(c => c.type === 'text').map(c => c.text).pop() || '';
      res = {status: 200, body: JSON.stringify(ep.format === 'messages' ? {...r, content: (r.content || []).map(c => (c.type === 'text' ? {...c, text: bareJson(c.text)} : c))} : r)};
      if (r.stop_reason !== 'end_turn') return res;
      const schema = body.output_config.format.schema;
      if (fitsSchema(bareJson(last), schema)) { if (plain && deaf) inWordsOnly.add(memo); return res; }
      if (!plain && ignoresSchema(bareJson(last), schema)) deaf = true;
    } else if (![400, 404, 422].includes(res.status)) return res;
    else if (!plain) deaf = true;
  }
  return res;
}
/** The models this service offers right now, so new ones show up without an app update. */
async function listModels(ep, call) {
  const f = FORMATS[ep.format], {status, body} = await call(wire(ep, f.models(ep), 'GET', f.headers, null));
  let r = null;
  try { r = JSON.parse(body); } catch (e) { /* explained below */ }
  if (status !== 200 || !r) throw new Error(explain(status, r, body, ep.name));
  const seen = new Set();
  return f.list(r).filter(m => m.id && !seen.has(m.id) && seen.add(m.id));
}
if (typeof module !== 'undefined') module.exports = {PROVIDERS, FORMATS, checkUrl, isLocalHost, askEndpoint, listModels, bareJson};

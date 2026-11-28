import { TOOL_DECLARATIONS, runTool, type ToolCtx } from "./tools";

export interface ChatTurn { role: "user" | "assistant"; content: string }
export interface AgentResult { text: string; toolCalls: { name: string; args: any; ok: boolean }[]; actionIds: number[]; model: string }

/** Minimal interface so tests can inject a scripted model instead of calling Gemini. */
export interface ModelClient {
  generate(req: { model: string; contents: any[]; systemInstruction: string; tools: any[] }): Promise<{ parts: any[] }>;
}

export function systemPrompt(uiAsOf: string) {
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  return `You are the growth analyst inside a festival sponsorship command center. Today (IST): ${today}. UI snapshot: "${uiAsOf}" ("latest" = all data incl. app edits).
Data: RISA sponsorship dataset, fictional CampusFest 2025 (event 12-13 Apr 2025, records 15 Jan-20 Apr 2025). Campaigns with source "plan" are next-edition plans with no history.
Rules:
- Every number must come from a tool result. Never guess or use outside knowledge. Use calculate for any derived number.
- State the snapshot date. Re-query tools for each question; data may have been edited.
- Keep populations separate (attempts, contacts, responding brands, qualified brands, deals, confirmed). Positive reply is not qualification. Confirmed value is not cash; cash = logged payments. Activations are not causal.
- If the data cannot answer (spend/ROI, cash not logged, loss reasons, causality, real brands, the future), say so, name what is missing, offer what the data can show.
- Diagnose by finding the biggest drop; separate Evidence from Inference. Tie recommendations to the SCALE/CHANGE/STOP rules.
- To act, call propose_action ONCE with every change in its actions list (max 3), each with rationale and evidence. Only mention changes that came back as cards. Cards are pending until the user presses Confirm; never say they are done.
- Ambiguous name: ask which one.
Style: one-line answer, then short bullets, ₹ with lakh. End with "Evidence:" (tools + date) and "Gaps:" when relevant.`;
}

function geminiClient(): ModelClient {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  let ai: any;
  return {
    async generate({ model, contents, systemInstruction, tools }) {
      if (!ai) { const { GoogleGenAI } = await import("@google/genai"); ai = new GoogleGenAI({ apiKey: key }); }
      const res = await ai.models.generateContent({
        model, contents,
        config: { systemInstruction, tools: [{ functionDeclarations: tools }], temperature: 0.2, automaticFunctionCalling: { disable: true } },
      });
      const parts = res.candidates?.[0]?.content?.parts ?? [];
      return { parts };
    },
  };
}

/** Picks the provider: an injected client (tests), else Groq when GROQ_API_KEY is set, else Gemini. */
export async function runAgent(history: ChatTurn[], ctx: ToolCtx, client?: ModelClient | ChatClient): Promise<AgentResult> {
  if (client && "complete" in client) return runOpenAIStyle(history, ctx, client);
  if (client) return runGemini(history, ctx, client);
  if (process.env.GROQ_API_KEY) return runOpenAIStyle(history, ctx, groqClient());
  return runGemini(history, ctx, geminiClient());
}

async function runGemini(history: ChatTurn[], ctx: ToolCtx, c: ModelClient): Promise<AgentResult> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const contents: any[] = history.slice(-12).map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] }));
  const toolCalls: AgentResult["toolCalls"] = [];
  const actionIds: number[] = [];
  const sys = systemPrompt(ctx.uiAsOf);
  for (let step = 0; step < 10; step++) {
    const { parts } = await c.generate({ model, contents, systemInstruction: sys, tools: TOOL_DECLARATIONS });
    const calls = parts.filter((p: any) => p.functionCall);
    if (!calls.length) {
      const text = parts.filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join("").trim();
      return { text: text || "I could not produce an answer. Please rephrase.", toolCalls, actionIds, model };
    }
    contents.push({ role: "model", parts }); // keep thought signatures intact
    const responses = [];
    for (const p of calls) {
      const { name, args = {} } = p.functionCall;
      const result = await exec(name, args, ctx, toolCalls, actionIds);
      responses.push({ functionResponse: { name, response: { result: trimForModel(result) } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  return { text: "I hit the analysis step limit. Try a narrower question.", toolCalls, actionIds, model };
}

async function exec(name: string, args: any, ctx: ToolCtx, toolCalls: AgentResult["toolCalls"], actionIds: number[]) {
  let result: any;
  try { result = await runTool(name, args ?? {}, ctx); } catch (e: any) { result = { error: e?.message ?? String(e) }; }
  if (Array.isArray(result?.action_ids)) actionIds.push(...result.action_ids);
  else if (result?.action_id) actionIds.push(result.action_id);
  toolCalls.push({ name, args, ok: !result?.error });
  return result;
}

/** OpenAI-compatible chat client (Groq). Injectable for tests. */
export interface ChatClient {
  model: string;
  complete(req: { model: string; messages: any[]; tools: any[] }): Promise<any>; // returns the assistant message
}

function groqClient(): ChatClient {
  const key = process.env.GROQ_API_KEY!;
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  return {
    model,
    async complete({ messages, tools }) {
      for (let attempt = 0; ; attempt++) {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, messages, tools, tool_choice: "auto", temperature: 0.2, max_completion_tokens: 1200 }),
        });
        if (res.status === 429 && attempt < 2) {
          // free-tier rate limit: wait as told (capped) and retry
          const wait = Math.min(20, Number(res.headers.get("retry-after")) || 6);
          await new Promise((r) => setTimeout(r, wait * 1000));
          continue;
        }
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`Groq error ${res.status}: ${data?.error?.message ?? "request failed"}`);
        return data.choices?.[0]?.message ?? {};
      }
    },
  };
}

async function runOpenAIStyle(history: ChatTurn[], ctx: ToolCtx, c: ChatClient): Promise<AgentResult> {
  const tools = TOOL_DECLARATIONS.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parametersJsonSchema } }));
  const messages: any[] = [
    { role: "system", content: systemPrompt(ctx.uiAsOf) },
    ...history.slice(-6).map((t) => ({ role: t.role, content: t.content.slice(0, 1500) })),
  ];
  const toolCalls: AgentResult["toolCalls"] = [];
  const actionIds: number[] = [];
  for (let step = 0; step < 10; step++) {
    const msg = await c.complete({ model: c.model, messages, tools });
    const calls = msg.tool_calls ?? [];
    if (!calls.length) {
      const text = String(msg.content ?? "").trim();
      return { text: text || "I could not produce an answer. Please rephrase.", toolCalls, actionIds, model: c.model };
    }
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const call of calls) {
      let args: any = {};
      try { args = call.function?.arguments ? JSON.parse(call.function.arguments) : {}; } catch { args = {}; }
      const result = await exec(call.function?.name, args, ctx, toolCalls, actionIds);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(trimForModel(result)) });
    }
  }
  return { text: "I hit the analysis step limit. Try a narrower question.", toolCalls, actionIds, model: c.model };
}

/** Keeps tool payloads within a sane size for the model. */
function trimForModel(v: any) {
  const s = JSON.stringify(v);
  if (s.length <= 9000) return v;
  return { truncated: true, note: "Result too large; ask a narrower question or use filters (campaign, stage, limit).", preview: s.slice(0, 9000) };
}

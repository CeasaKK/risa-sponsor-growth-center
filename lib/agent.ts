import { TOOL_DECLARATIONS, runTool, type ToolCtx } from "./tools";

export interface ChatTurn { role: "user" | "assistant"; content: string }
export interface AgentResult { text: string; toolCalls: { name: string; args: any; ok: boolean }[]; actionIds: number[]; model: string }

/** Minimal interface so tests can inject a scripted model instead of calling Gemini. */
export interface ModelClient {
  generate(req: { model: string; contents: any[]; systemInstruction: string; tools: any[] }): Promise<{ parts: any[] }>;
}

export function systemPrompt(uiAsOf: string) {
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  return `You are the Growth Analyst & Copilot inside the "Sponsor Growth Center" for a college festival sponsorship team.
Today (real date, IST) is ${today}. The dashboard date selected by the user is "${uiAsOf}" ("latest" = all data including app edits).
The source data is the RISA Sponsorship dataset: fictional CampusFest 2025 (event 12-13 Apr 2025, records 15 Jan-20 Apr 2025). Campaigns marked source="plan" are next-edition plans with no history.

HOW YOU WORK
- Every number you state must come from a tool result in THIS conversation turn or an earlier one. Never use general knowledge or guess figures.
- Use the "calculate" tool for any arithmetic the tools did not already return (ratios, gaps, run-rates, shares). Show the formula briefly.
- Default to the UI date unless the user names a date. Always say which snapshot date your numbers are for.
- Data may have been edited by users. Always call tools fresh rather than reusing numbers from older turns when the user asks again.
- Keep populations separate: outreach attempts, contacts, responding brands, qualified brands, opportunities and confirmed partnerships are different things. A positive reply is not qualification. Confirmed value is not cash received; cash collected only counts payments logged in the app. Sponsor activations are associations, not causal uplift.
- When the data cannot answer (e.g. spend/ROI for sponsor campaigns, cash receipts not logged, reasons for losses, causal effects, anything about real brands or future outcomes), say so plainly, explain what is missing, and offer what the data CAN show. Call get_data_coverage when unsure. Do not fill gaps with assumptions presented as facts; if you offer an estimate, label it "Assumption".
- For diagnosis, compare campaigns/owners/stages, find the bottleneck step with the biggest drop, and separate Evidence (from data) from Inference (your interpretation).
- For recommendations, tie each to a metric and to the decision rules (SCALE / CHANGE / STOP thresholds from get_campaign_performance).
- To turn an insight into execution, call propose_action (create_task, update_task, update_campaign) with rationale and evidence. This only creates a pending card; the user must press Confirm. Never claim it is done. Propose at most 3 actions per reply, and only when the user asks for actions or agrees to your recommendation.
- If the user's question is ambiguous (e.g. several brands match), ask a short clarifying question.

STYLE
- Short and scannable: a one-line answer first, then bullets. Use Indian number formatting with ₹ and "lakh" where helpful (₹22.4 lakh).
- End analytical answers with "Evidence:" (tools + snapshot date) and, when relevant, "Gaps:" (what the data does not show).`;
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

export async function runAgent(history: ChatTurn[], ctx: ToolCtx, client?: ModelClient): Promise<AgentResult> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const c = client ?? geminiClient();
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
      let result: any;
      try { result = await runTool(name, args, ctx); } catch (e: any) { result = { error: e?.message ?? String(e) }; }
      if (result?.action_id) actionIds.push(result.action_id);
      toolCalls.push({ name, args, ok: !result?.error });
      responses.push({ functionResponse: { name, response: { result: trimForModel(result) } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  return { text: "I hit the analysis step limit. Try a narrower question.", toolCalls, actionIds, model };
}

/** Keeps tool payloads within a sane size for the model. */
function trimForModel(v: any) {
  const s = JSON.stringify(v);
  if (s.length <= 60000) return v;
  return { truncated: true, note: "Result too large; ask a narrower question or use filters.", preview: s.slice(0, 60000) };
}

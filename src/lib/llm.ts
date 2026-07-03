import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";
const ANTHROPIC_DEFAULT_MODEL = "claude-sonnet-4-6";

function getProvider(): "openai" | "anthropic" {
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (provider === "anthropic") return "anthropic";
  return "openai";
}

async function callOpenAI(
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number
): Promise<string> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key || key === "your-openai-api-key") {
    throw new Error(
      "OPENAI_API_KEY가 설정되지 않았습니다. .env.local에 OpenAI API 키를 입력해주세요."
    );
  }

  const client = new OpenAI({ apiKey: key });
  const model = process.env.OPENAI_MODEL?.trim() || OPENAI_DEFAULT_MODEL;

  const response = await client.chat.completions.create({
    model,
    max_tokens: maxTokens,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI API에서 빈 응답을 받았습니다.");
  }
  return content;
}

async function callAnthropic(
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number
): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key || key === "your-anthropic-api-key") {
    throw new Error(
      "ANTHROPIC_API_KEY가 설정되지 않았습니다. .env.local에 Claude API 키를 입력해주세요."
    );
  }

  const client = new Anthropic({ apiKey: key });
  const model = process.env.ANTHROPIC_MODEL?.trim() || ANTHROPIC_DEFAULT_MODEL;

  const response = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const block = response.content[0];
  if (block.type !== "text") {
    throw new Error("Unexpected response type from LLM");
  }
  return block.text;
}

export async function callLLM(
  systemPrompt: string,
  userPrompt: string,
  options?: { maxTokens?: number }
): Promise<string> {
  const maxTokens = options?.maxTokens ?? 4096;
  const provider = getProvider();

  if (provider === "anthropic") {
    return callAnthropic(systemPrompt, userPrompt, maxTokens);
  }
  return callOpenAI(systemPrompt, userPrompt, maxTokens);
}

export function parseJSONFromLLM<T>(text: string): T {
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, text];
  const jsonStr = (jsonMatch[1] ?? text).trim();
  return JSON.parse(jsonStr) as T;
}

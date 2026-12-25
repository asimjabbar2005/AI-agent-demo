import "dotenv/config";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

// ---------------------------------------------------------------------------
// Config (key comes from the environment, never from source code)
// ---------------------------------------------------------------------------
const apiKey = process.env.OPENROUTER_API_KEY ?? "";
if (!apiKey) {
  throw new Error("OPENROUTER_API_KEY environment variable is required");
}

const MODEL = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";
const MAX_STEPS = 10; // safety cap so a confused model can't loop forever

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey,
  defaultHeaders: {
    "HTTP-Referer": "https://my-app.example.com", // Optional: for app rankings on openrouter.ai
    "X-OpenRouter-Title": "Weather Agent", // Optional: title shown in openrouter.ai rankings
  },
});

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------
const WEATHER_BY_CITY: Record<string, string> = {
  islamabad: "10°C",
  lahore: "8°C",
  peshawar: "12°C",
  karachi: "20°C",
  quetta: "15°C",
};

function getWeatherDetails(city: string): string {
  return WEATHER_BY_CITY[city.trim().toLowerCase()] ?? "City not found";
}

const tools: Record<string, (input: string) => string> = {
  getWeatherDetails,
};

// ---------------------------------------------------------------------------
// Agent protocol: the model must answer with one JSON step at a time
// ---------------------------------------------------------------------------
type AgentStep =
  | { type: "plan"; plan: string }
  | { type: "action"; function: string; input: string }
  | { type: "output"; output: string };

function parseStep(raw: string): AgentStep {
  const data: unknown = JSON.parse(raw);
  if (typeof data !== "object" || data === null) {
    throw new Error("Step is not a JSON object");
  }
  const s = data as Record<string, unknown>;

  if (s.type === "plan" && typeof s.plan === "string") {
    return { type: "plan", plan: s.plan };
  }
  if (
    s.type === "action" &&
    typeof s.function === "string" &&
    typeof s.input === "string"
  ) {
    return { type: "action", function: s.function, input: s.input };
  }
  if (s.type === "output" && typeof s.output === "string") {
    return { type: "output", output: s.output };
  }
  throw new Error(`Unexpected step shape: ${raw}`);
}

const SYSTEM_PROMPT = `You are a helpful assistant with START, PLAN, ACTION, OBSERVATION and OUTPUT states.
Wait for the user prompt and first PLAN using the available tools.
After planning, take the action with the appropriate tool and wait for the observation.
Once you get the observation, return the final answer based on the START prompt and the observations.

Respond with exactly ONE JSON object per turn and strictly follow the JSON format in the example.

Available tools:
- function getWeatherDetails(city: string)
  getWeatherDetails accepts a city name as a string and returns the temperature for that city.

Example:
START
{ "type": "user", "user": "What is the sum of the weather in Islamabad and Lahore?" }
{ "type": "plan", "plan": "I will use getWeatherDetails to get the weather of Islamabad." }
{ "type": "action", "function": "getWeatherDetails", "input": "Islamabad" }
{ "type": "observation", "observation": "10°C" }
{ "type": "plan", "plan": "I will use getWeatherDetails to get the weather of Lahore." }
{ "type": "action", "function": "getWeatherDetails", "input": "Lahore" }
{ "type": "observation", "observation": "8°C" }
{ "type": "output", "output": "The sum of the weather in Islamabad and Lahore is 18°C." }
`;

// ---------------------------------------------------------------------------
// Agent loop for one user question
// ---------------------------------------------------------------------------
async function runAgent(
  messages: ChatCompletionMessageParam[],
  userQuery: string,
): Promise<string> {
  messages.push({
    role: "user",
    content: JSON.stringify({ type: "user", user: userQuery }),
  });

  for (let step = 1; step <= MAX_STEPS; step++) {
    const completion = await client.chat.completions.create({
      model: MODEL,
      messages,
      response_format: { type: "json_object" },
    });

    const content = completion.choices[0]?.message.content;
    if (!content) {
      throw new Error("Model returned an empty response");
    }
    messages.push({ role: "assistant", content });

    console.log("\n-------------------- START AI --------------------");
    console.log(content);
    console.log("-------------------- END AI --------------------\n");

    let parsed: AgentStep;
    try {
      parsed = parseStep(content);
    } catch (err) {
      // Give the model a chance to correct itself instead of crashing
      const message = err instanceof Error ? err.message : String(err);
      messages.push({
        role: "user",
        content: JSON.stringify({
          type: "observation",
          observation: `Invalid response (${message}). Reply with ONE valid JSON step.`,
        }),
      });
      continue;
    }

    switch (parsed.type) {
      case "output":
        return parsed.output;

      case "action": {
        const tool = tools[parsed.function];
        const observation = tool
          ? tool(parsed.input)
          : `Unknown tool: ${parsed.function}`;
        // "user" role works on every model; "developer" is not universally supported
        messages.push({
          role: "user",
          content: JSON.stringify({ type: "observation", observation }),
        });
        break;
      }

      case "plan":
        // Nothing to execute; the next iteration lets the model continue
        break;
    }
  }

  return `Stopped after ${MAX_STEPS} steps without a final answer.`;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
  ];
  const rl = readline.createInterface({ input, output });

  try {
    while (true) {
      const query = (await rl.question(">>: ")).trim();
      if (!query) continue;
      if (["exit", "quit"].includes(query.toLowerCase())) break;

      try {
        const answer = await runAgent(messages, query);
        console.log(`bot: ${answer}`);
      } catch (err) {
        console.error("Error:", err instanceof Error ? err.message : err);
      }
    }
  } finally {
    rl.close();
  }
}

main();

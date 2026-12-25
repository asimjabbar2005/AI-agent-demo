# Weather Agent

A small command-line AI agent written in TypeScript. It uses **native tool calling** through the OpenAI SDK, pointed at [OpenRouter](https://openrouter.ai), to answer weather questions by calling a function instead of guessing.

This is a learning and demo project. The weather data is hard-coded sample data, not a live weather service.

## How it works

```
You ──► Agent loop ──► LLM (via OpenRouter)
              ▲              │
              │              ▼ requests a tool call
              └── tool result ◄── getWeatherDetails(city)
```

1. Your question is sent to the model along with a JSON schema describing the `getWeatherDetails` tool.
2. If the model replies with `tool_calls`, the agent runs each tool and sends the results back as `role: "tool"` messages.
3. The loop repeats until the model returns a plain-text answer, which is printed.

The model can request several tools in one turn (for example, two cities), and the agent runs all of them.

## Features

- Native `tools` parameter (no hand-written JSON protocol)
- Typed TypeScript with `strict` mode
- Validation of tool arguments, since they come from the model
- Step cap (10 per question) so the agent cannot loop forever
- API key read from an environment variable, never from source code
- Conversation history kept across questions in one session

## Requirements

- Node.js 18 or newer
- An [OpenRouter](https://openrouter.ai/keys) API key

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env
# On Windows PowerShell: copy .env.example .env

# 3. Edit .env and paste your key
```

Your `.env` file should look like this:

```
OPENROUTER_API_KEY=your_key_here
# OPENROUTER_MODEL=openai/gpt-4o-mini
```

`.env` is listed in `.gitignore`. Never commit your key.

## Run

```bash
npm start
```

You will see a `>>:` prompt. Type a question, or `exit` / `quit` to leave.

## Example

```
>>: What is the sum of the weather in Islamabad and Lahore?
[tool] getWeatherDetails({"city":"Islamabad"}) -> 10°C
[tool] getWeatherDetails({"city":"Lahore"}) -> 8°C
bot: The sum of the temperatures in Islamabad and Lahore is 18°C.
```

The exact wording varies by model. The `[tool]` lines show each function call the agent made.

Supported sample cities: Islamabad, Lahore, Peshawar, Karachi, Quetta. Any other city returns "City not found".

## Configuration

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `OPENROUTER_API_KEY` | Yes | None | Your OpenRouter API key |
| `OPENROUTER_MODEL` | No | `openai/gpt-4o-mini` | Any OpenRouter model that supports tool calling |

Not every model supports tools. Check the model's page on OpenRouter before switching, especially for `:free` models, which also have strict daily request limits.

## Scripts

| Command | Description |
|---|---|
| `npm start` | Run the agent with `tsx` (no build step) |
| `npm run typecheck` | Type-check the code without running it |

## Project structure

```
weather-agent/
├── src/
│   └── index.ts        # Tool definition, agent loop and CLI
├── .env.example        # Template for your environment file
├── package.json
├── tsconfig.json
└── README.md
```

## Adding your own tool

1. Write the function (for example `getExchangeRate(currency: string)`).
2. Add its schema to `toolDefinitions` in `src/index.ts`, with a clear `description` and `parameters`.
3. Register a handler in `toolHandlers` that validates the arguments and calls your function.

The agent loop needs no changes.

## Security notes

- Treat tool arguments from the model as untrusted input, and validate them.
- Keep API keys out of source control. If a key is ever exposed, revoke it and create a new one.
- Do not send real customer or company data to free-tier model providers.

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `OPENROUTER_API_KEY environment variable is required` | `.env` is missing or not in the project root. Check the file name and that it contains the key. |
| `401` error | The key is wrong or revoked. Create a new one at openrouter.ai/keys. |
| `429` error | Rate limit reached. Wait, or use a model or account with higher limits. |
| Model ignores the tool | The model may not support tool calling. Try `openai/gpt-4o-mini`. |
| "Stopped after 10 steps" | The model kept calling tools without answering. Try a different model or rephrase the question. |

## Possible next steps

- Stream the final answer token by token
- Add a second tool and let the model combine both
- Replace the sample data with a real weather API
- Add automated tests for the tool handlers

## License

Add a license of your choice (for example MIT) before sharing publicly.

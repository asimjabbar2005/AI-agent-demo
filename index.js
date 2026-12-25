import OpenAI from "openai";

const API_KEY = process.env.OPENAI_API_KEY ?? "";
if (!API_KEY) {
  throw new Error("OPENAI_API_KEY environment variable is required");
}

const client = new OpenAI({
  apiKey: API_KEY,
});

//Tools
function getWeatherDetails(city) {
  switch (city.toLowerCase()) {
    case "islamabad":
      return "10°C";
    case "Lahore":
      return "8°C";
    case "Peshawar":
      return "12°C";
    case "Karachi":
      return "20°C";
    case "Quetta":
      return "15°C";
    default:
      return "City not found";
  }
}

const tools = {
  getWeatherDetails: getWeatherDetails,
};

const SYSTEM_PROMPT = `You are a helpful assistant with START, PLAN, ACTION, Observation and Output State.
Wait for the user prompt and first PLAN using available tools.
After Planning, Take the action with appropriate tools and wait for Observation based on Action.
Onceyou get the observation, Return the AI response based on START prompt and Observations.

Strictly follow the JSON output format as in examples

Available Tools:
-function getWeatherDetails(city: string)
getWeatherDetails is function that accepts city name as string and returns the weather details.

Example:
START
{ "type": "user", "user": What is the sum of weather Islamabad and Lahore?" }
{"type": "plan", "plan": "I will use the getWeatherDetails function to get the weather details of Islamabad."}
{"type": "action", "function": "getWeatherDetails", "input": "Islamabad"}
{"type": "observation", "observation": "10°C"}
{"type": "plan", "plan": "I will use the getWeatherDetails function to get the weather details of Lahore."}
{"type": "action", "function": "getWeatherDetails", "input": "Lahore"}
{"type": "observation", "observation": "8°C"}
{"type": "output", "output": "The sum of weather in Islamabad and Lahore is 18°C."}
`;

const messages = [{ role: "system", content: SYSTEM_PROMPT }];

while (true) {
  const query = readlineSync.question(">>: ");
  const q = {
    type: "user",
    user: query,
  };

  message.push({ role: "user", content: JSON.stringify(q) });

  while (true) {
    const chat = await client.chat.completions.create({
      model: "gpt-4",
      messages: messages,
      response_format: { type: "json_object" },
    });

    const result = chat.choices[0].messages.content;
    messages.push({ role: "assistant", content: result });

    console.log("\n\n-------------------- START AI --------------------");
    console.log(result);
    console.log("-------------------- END AI --------------------\n\n");

    const call = JSON.parse(result);

    if (call.type == "output") {
      console.log(`bot: ${call.output}`);
      break;
    } else if (call.type === "action") {
      const fn = tools[call.function];
      const observation = fn(call.input);
      const obs = { type: "observation", observation: observation };
      messages.push({ role: "developer", content: JSON.stringify(obs) });
    }
  }
}

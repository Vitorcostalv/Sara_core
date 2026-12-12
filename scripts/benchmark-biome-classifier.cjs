const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
require(path.join(root, "node_modules/dotenv")).config({ path: path.join(root, ".env") });
const casesPath = path.join(root, "benchmarks/biome-classifier/cases.v1.json");
const reportPath = process.env.BIOME_BENCHMARK_OUTPUT || path.join(root, "docs/benchmarks/biome-classifier-v1.json");

function outcome(actual, entry) {
  if (actual === "no-match") return "no-match";
  if (actual === "clarification") return entry.expectedAction === "clarification" ? "clarification" : "error";
  if (entry.expectedAction === "clarification") return "error";
  return actual === entry.expected ? "correct" : "error";
}
function summarize(rows) {
  const latency = rows.filter((row) => row.latencyMs !== null).map((row) => row.latencyMs);
  return {
    correct: rows.filter((row) => row.outcome === "correct").length,
    error: rows.filter((row) => row.outcome === "error").length,
    noMatch: rows.filter((row) => row.outcome === "no-match").length,
    clarification: rows.filter((row) => row.outcome === "clarification").length,
    latencyMs: {
      measured: latency.length,
      mean: latency.length ? Number((latency.reduce((sum, value) => sum + value, 0) / latency.length).toFixed(3)) : null,
      median: latency.length ? [...latency].sort((a, b) => a - b)[Math.floor(latency.length / 2)] : null,
    },
  };
}

async function main() {
  const input = JSON.parse(fs.readFileSync(casesPath, "utf8"));
  const { biomePresetService } = require(path.join(root, "apps/backend/dist/modules/ecology/simulation/biome-preset.service.js"));
  const keywordRows = input.cases.map((entry) => {
    const started = performance.now();
    const match = biomePresetService.findByKeyword(entry.prompt);
    const actual = match?.slug ?? "no-match";
    return { id: entry.id, expected: entry.expectedAction ?? entry.expected, actual,
      outcome: outcome(actual, entry), latencyMs: Number((performance.now() - started).toFixed(3)) };
  });

  let qwen = { status: "not-run", reason: "Qwen só é chamado explicitamente com --qwen." };
  if (process.argv.includes("--qwen")) {
    const renderApiKey = process.env.LLM_RENDER_API_KEY;
    const renderBaseUrl = process.env.LLM_RENDER_BASE_URL;
    if (!renderApiKey || !renderBaseUrl) {
      qwen = { status: "not-run", reason: "LLM_RENDER_API_KEY e LLM_RENDER_BASE_URL não estão configuradas neste ambiente." };
    } else {
      const { RenderLlmProvider } = require(path.join(root, "apps/backend/dist/modules/llm/providers/render.provider.js"));
      const { localClassifierRequest } = require(path.join(root, "apps/backend/dist/modules/ecology/llm/terrain-local-classifier.js"));
      const request = localClassifierRequest();
      const choices = [...biomePresetService.listAll().map((preset) => preset.slug), "clarification"];
      const rows = [];
      for (const entry of input.cases) {
        const started = performance.now();
        try {
          const response = await new RenderLlmProvider().generateText({
            ...request,
            systemPrompt: `${request.systemPrompt}\nIf the description does not identify a biome, return {"biomeSlug":"clarification"}.`,
            userPrompt: entry.prompt,
            responseSchema: { type: "object", properties: { biomeSlug: { type: "string", enum: choices } }, required: ["biomeSlug"], additionalProperties: false },
            baseUrl: renderBaseUrl, apiKey: renderApiKey,
            model: "sara-qwen-0.5b", timeoutMs: Number(process.env.LLM_RENDER_TIMEOUT_MS || 10000),
          });
          const actual = JSON.parse(response.text).biomeSlug;
          rows.push({ id: entry.id, expected: entry.expectedAction ?? entry.expected, actual,
            outcome: outcome(actual, entry), latencyMs: Math.round(performance.now() - started) });
        } catch (error) {
          rows.push({ id: entry.id, expected: entry.expectedAction ?? entry.expected, actual: "error",
            outcome: "error", latencyMs: Math.round(performance.now() - started), error: error.code || error.name });
        }
      }
      qwen = { status: "completed", model: "sara-qwen-0.5b", summary: summarize(rows), results: rows };
    }
  }

  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    inputs: "benchmarks/biome-classifier/cases.v1.json",
    notes: [
      "Same 20 Portuguese prompts are evaluated by catalog keyword matching and, when explicitly requested, Qwen.",
      "A keyword miss is not a request for clarification. The actual hybrid may fall back to a default; this script compares the standalone matcher and an experimental Qwen prompt, not the hosted hybrid.",
      "Qwen is not contacted on page loads, tests, or CI. Run node scripts/benchmark-biome-classifier.cjs --qwen on demand.",
      "This benchmark prompt allows a clarification response for evaluation; production's Qwen classifier still uses its existing catalog schema.",
    ],
    methods: {
      keywords: { status: "completed", summary: summarize(keywordRows), results: keywordRows },
      qwen,
    },
  };
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ output: path.relative(root, reportPath), keywords: report.methods.keywords.summary, qwen: qwen.status }, null, 2));
  if (qwen.status === "not-run" && process.argv.includes("--qwen")) process.exitCode = 2;
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });

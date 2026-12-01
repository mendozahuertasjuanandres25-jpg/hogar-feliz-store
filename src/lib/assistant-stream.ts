import { z } from "zod";

export const recommendedProductSchema = z.object({
  id: z.string(), name: z.string(), price: z.number(), image_url: z.string().nullable(), category: z.string(), slug: z.string(),
});
export type RecommendedProduct = z.infer<typeof recommendedProductSchema>;
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("status"), text: z.string() }),
  z.object({ type: z.literal("done"), products: z.array(recommendedProductSchema) }),
  z.object({ type: z.literal("error"), error: z.string() }),
]);
export type AssistantEvent = z.infer<typeof eventSchema>;

export async function readAssistantStream(response: Response, onEvent: (event: AssistantEvent) => void) {
  if (!response.body) throw new Error("No se recibió una respuesta del asistente.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  function consume() {
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
      if (!data) continue;
      const event = eventSchema.parse(JSON.parse(data));
      if (event.type === "done" || event.type === "error") finished = true;
      onEvent(event);
    }
  }
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      consume();
    }
    buffer += decoder.decode();
    if (buffer.trim()) { buffer += "\n\n"; consume(); }
    if (!finished) throw new Error("La respuesta se interrumpió. Tu consulta se conservó.");
  } finally { reader.releaseLock(); }
}
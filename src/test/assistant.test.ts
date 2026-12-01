import { describe, expect, it } from "vitest";
import { cosineSimilarity, mentionedProducts, type CatalogProduct } from "../../supabase/functions/product-assistant/catalog";
import { readAssistantStream } from "@/lib/assistant-stream";

const products: CatalogProduct[] = [
  { id: "phone", name: "Samsung Galaxy A55", description: null, price: 399, image_url: null, stock: 3, categories: { name: "Celulares", slug: "celulares" } },
  { id: "tablet", name: "Apple iPad", description: null, price: 499, image_url: null, stock: 0, categories: { name: "Tablets", slug: "tablets" } },
];

describe("recomendaciones del catálogo real", () => {
  it("solo devuelve productos mencionados con stock y su precio del catálogo", () => {
    expect(mentionedProducts(products, "Te recomiendo Samsung Galaxy A55 y Apple iPad. También un producto inventado.")).toEqual([
      { id: "phone", name: "Samsung Galaxy A55", price: 399, image_url: null, category: "Celulares", slug: "celulares" },
    ]);
  });
  it("no recomienda productos cuando la respuesta no los menciona", () => {
    expect(mentionedProducts(products, "¿Cuál es tu presupuesto?")).toEqual([]);
  });
  it("ordena por similitud de vectores, no por palabras clave", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
  });
});

describe("respuestas progresivas", () => {
  it("lee caracteres UTF-8 y eventos divididos entre varios fragmentos", async () => {
    const bytes = new TextEncoder().encode('data: {"type":"delta","text":"¡Sí!"}\r\n\r\ndata: {"type":"done","products":[]}\n\n');
    const stream = new ReadableStream({ start(c) { for (const byte of bytes) c.enqueue(new Uint8Array([byte])); c.close(); } });
    const events: unknown[] = [];
    await readAssistantStream(new Response(stream), (e) => events.push(e));
    expect(events).toEqual([{ type: "delta", text: "¡Sí!" }, { type: "done", products: [] }]);
  });
  it("detecta una conexión cortada sin presentar la respuesta como completa", async () => {
    await expect(readAssistantStream(new Response('data: {"type":"delta","text":"Parcial"}\n\n'), () => {})).rejects.toThrow("interrumpió");
  });
});
export interface CatalogProduct {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  stock: number | null;
  categories: { name: string; slug: string } | null;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

export function mentionedProducts(products: CatalogProduct[], answer: string) {
  const normalized = answer.toLocaleLowerCase();
  return products.filter((p) => (p.stock ?? 0) > 0 && normalized.includes(p.name.toLocaleLowerCase()))
    .slice(0, 3).map((p) => ({
      id: p.id, name: p.name, price: p.price, image_url: p.image_url,
      category: p.categories?.name ?? "", slug: p.categories?.slug ?? "",
    }));
}
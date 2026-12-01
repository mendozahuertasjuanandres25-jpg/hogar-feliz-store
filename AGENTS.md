# Architecture
- Product assistance runs in an authenticated Edge Function using the AI Gateway SDK; model calls and prompts never run in the browser to protect credentials and customer data.
- Recommendations use native-size Gemini embeddings for catalog entries and customer queries, followed by streamed Responses grounded in fresh catalog data; no invented product facts or external purchase links.
- The shopping assistant lives in a shared drawer so conversation survives navigation without storing customer conversations on disk.

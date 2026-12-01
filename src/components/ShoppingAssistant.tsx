import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bot, Send, Square, RotateCcw, ShoppingCart, Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/hooks/useCart";
import { supabase } from "@/integrations/supabase/client";
import { readAssistantStream, type RecommendedProduct } from "@/lib/assistant-stream";

const AssistantContext = createContext({ openAssistant: () => {} });
export const useShoppingAssistant = () => useContext(AssistantContext);
interface Message { id: string; role: "user" | "assistant"; content: string; products?: RecommendedProduct[]; complete?: boolean }
const suggestions = ["¿Qué celular me recomendás por menos de USD 500?", "Busco un regalo para un niño de 6 años", "¿Qué opciones de tablets tienen?"];

export function ShoppingAssistantProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const { user } = useAuth();
  const { addItem } = useCart();
  const abortRef = useRef<AbortController>();
  const endRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  useEffect(() => {
    abortRef.current?.abort();
    setMessages([]); setDraft(""); setError(""); setBusy(false);
  }, [user?.id]);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (open && nearBottom.current) endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, status, open]);

  async function send(question = draft) {
    const text = question.trim();
    if (!text || busy || !user) return;
    const history = messages.filter((m) => m.role === "user" || m.complete).slice(-16);
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: text };
    const assistantId = crypto.randomUUID();
    const controller = new AbortController();
    abortRef.current = controller;
    setMessages([...history, userMessage, { id: assistantId, role: "assistant", content: "" }]);
    setDraft(""); setBusy(true); setError(""); setStatus("Consultando el catálogo…"); nearBottom.current = true;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Iniciá sesión nuevamente para consultar al asistente.");
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/product-assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ messages: [...history, userMessage].map(({ role, content }) => ({ role, content })) }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const details: unknown = await response.json().catch(() => null);
        throw new Error(details && typeof details === "object" && "error" in details && typeof details.error === "string" ? details.error : "No pudimos conectar con el asistente.");
      }
      await readAssistantStream(response, (event) => {
        if (controller.signal.aborted) return;
        if (event.type === "status") setStatus(event.text);
        if (event.type === "delta") setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, content: m.content + event.text } : m));
        if (event.type === "done") setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, products: event.products, complete: true } : m));
        if (event.type === "error") throw new Error(event.error);
      });
    } catch (failure) {
      if (abortRef.current !== controller) return;
      if (controller.signal.aborted) setStatus("Respuesta detenida.");
      else { setError(failure instanceof Error ? failure.message : "No pudimos completar tu consulta."); setDraft(text); }
    } finally {
      if (abortRef.current === controller) { setBusy(false); abortRef.current = undefined; }
    }
  }

  function reset() { setMessages([]); setError(""); setDraft(""); setStatus(""); }

  return (
    <AssistantContext.Provider value={{ openAssistant: () => setOpen(true) }}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-lg flex flex-col gap-0 p-0" aria-describedby="assistant-description">
          <SheetHeader className="border-b px-5 py-5 pr-12 text-left">
            <SheetTitle className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Bot className="h-5 w-5" /></span>Asistente de compras</SheetTitle>
            <SheetDescription id="assistant-description">MegaMarket · Atención con IA</SheetDescription>
          </SheetHeader>
          <div className="flex items-center justify-between border-b px-5 py-2 text-xs text-muted-foreground">
            <span>Consultas sobre nuestro catálogo</span>
            <Button variant="ghost" size="icon" className="h-8 w-8" title="Nueva conversación" aria-label="Nueva conversación" disabled={busy || !messages.length} onClick={reset}><RotateCcw /></Button>
          </div>
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5" onScroll={() => {
            const el = scrollRef.current;
            if (el) nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
          }}>
            {!messages.length && <div className="space-y-5">
              <div><h2 className="font-display text-xl font-bold">¿Qué estás buscando?</h2><p className="mt-2 text-sm text-muted-foreground">Contame qué necesitás y cuánto querés gastar.</p></div>
              {user ? <div className="flex flex-col gap-2">{suggestions.map((question) => <Button key={question} variant="outline" className="h-auto whitespace-normal justify-start py-3 text-left" onClick={() => send(question)}>{question}</Button>)}</div>
                : <Button asChild className="w-full"><Link to="/auth" onClick={() => setOpen(false)}><LogIn /> Iniciar sesión para consultar</Link></Button>}
            </div>}
            <div className="space-y-6" role="log" aria-label="Conversación con el asistente" aria-live="polite" aria-relevant="additions">
              {messages.map((message) => <div key={message.id} className={message.role === "user" ? "ml-8 rounded-lg bg-primary p-3 text-primary-foreground" : "space-y-3"}>
                {message.role === "assistant" && <p className="flex items-center gap-2 text-xs font-semibold text-primary"><Bot className="h-4 w-4" /> MegaMarket</p>}
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content || (busy ? status : "Respuesta no completada.")}</p>
                {message.products?.map((product) => <article key={product.id} className="flex items-start gap-3 rounded-lg border bg-card p-3">
                  <img src={product.image_url ?? "/placeholder.svg"} alt={product.name} className="h-20 w-20 shrink-0 rounded-md object-cover bg-muted" />
                  <div className="min-w-0 flex-1"><Link to={`/?categoria=${encodeURIComponent(product.slug)}`} onClick={() => setOpen(false)} className="text-sm font-semibold hover:text-primary break-words">{product.name}</Link>
                    <p className="mt-1 text-xs text-muted-foreground">{product.category}</p><p className="mt-1 text-sm font-bold">USD {product.price.toLocaleString("es-AR")}</p>
                    <Button size="sm" className="mt-2" onClick={() => addItem({ id: product.id, name: product.name, price: product.price, image_url: product.image_url })}><ShoppingCart />Agregar</Button>
                  </div>
                </article>)}
              </div>)}
            </div>
            {busy && <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground" role="status"><Loader2 className="h-4 w-4 motion-safe:animate-spin" />{status}</p>}
            {error && <p className="mt-4 rounded-lg border border-destructive p-3 text-sm text-destructive" role="alert">{error}</p>}
            <div ref={endRef} />
          </div>
          <form className="border-t bg-card p-4 space-y-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <label htmlFor="assistant-question" className="sr-only">Tu pregunta sobre productos</label>
            <div className="flex items-end gap-2"><Textarea id="assistant-question" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Escribí tu pregunta…" maxLength={4000} rows={2} className="min-h-20 max-h-40 resize-none" disabled={busy || !user} />
              {busy ? <Button type="button" size="icon" title="Detener respuesta" aria-label="Detener respuesta" variant="outline" onClick={() => abortRef.current?.abort()}><Square /></Button>
                : <Button type="submit" size="icon" title="Enviar pregunta" aria-label="Enviar pregunta" disabled={!draft.trim() || !user}><Send /></Button>}
            </div><p className="text-xs text-muted-foreground">La IA puede equivocarse. Confirmá los detalles con la tienda.</p>
          </form>
        </SheetContent>
      </Sheet>
    </AssistantContext.Provider>
  );
}
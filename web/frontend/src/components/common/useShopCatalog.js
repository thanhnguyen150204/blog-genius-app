import { useEffect, useState } from "react";

export function useShopCatalog(open, resource, query = "") {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) {
      setItems([]);
      setFailed(false);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("bloggenius:shop-updated", refresh);
    setItems([]);
    setLoading(true);
    setFailed(false);

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ limit: "50", query: query.trim() });
        const res = await fetch(`/api/shop/${resource}?${params}`, { signal, cache: "no-store" });
        const data = res.ok ? await res.json() : null;
        if (!data?.success || !Array.isArray(data[resource])) throw new Error("Catalog unavailable");
        if (!signal.aborted) setItems(data[resource]);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }, query.trim() ? 300 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener("bloggenius:shop-updated", refresh);
    };
  }, [open, resource, query, revision]);

  return { items, loading, failed, retry: () => setRevision((value) => value + 1) };
}

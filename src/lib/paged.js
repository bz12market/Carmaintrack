/**
 * Lê todas as linhas de uma consulta do Supabase, 1000 de cada vez (o limite
 * de cada pedido). `build` cria a consulta, que deve ter uma ordem estável.
 */
export async function fetchAll(build, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build().range(from, from + size - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < size) return out;
  }
}

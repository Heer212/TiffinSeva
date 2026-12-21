// Every typed word must appear somewhere in the given fields (any order, any case).
export function matches(query: string, ...fields: (string | null | undefined)[]) {
  const text = fields.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

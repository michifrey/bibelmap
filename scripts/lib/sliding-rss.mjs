// Keller's Podbean RSS is a sliding window. Keep older items in the cache
// without rebuilding their XML or treating episode titles as unique IDs.
function rssParts(xml) {
  const tokens = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\/?(?:rss|channel|item)(?=[\s>])[^>]*>/gi;
  const items = new Map();
  let rss, channel, closing, start;
  for (const match of xml.matchAll(tokens)) {
    const tag = match[0];
    if (tag.startsWith('<!')) continue;
    if (/^<rss\b/i.test(tag) && !rss) rss = tag;
    else if (/^<channel\b/i.test(tag) && rss && !channel) channel = tag;
    else if (/^<item\b/i.test(tag) && channel && closing == null && start == null) start = match.index;
    else if (/^<\/item\s*>$/i.test(tag) && start != null) {
      const item = xml.slice(start, match.index + tag.length);
      const body = item.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, '');
      const id = body.match(/<guid(?=[\s>])[^>]*>\s*([^<]+?)\s*<\/guid\s*>/i)?.[1];
      if (!id) throw new Error('RSS-Folge ohne GUID');
      if (!items.has(id)) items.set(id, item);
      start = undefined;
    } else if (/^<\/channel\s*>$/i.test(tag) && channel && start == null) {
      closing = match.index;
    } else if (/^<\/rss\s*>$/i.test(tag) && closing != null && items.size) {
      return { header: [rss, channel].map((t) => t.replace(/\s+/g, ' ')).join(' '), items, closing };
    }
  }
  throw new Error('Kein vollständiger RSS-Feed mit Folgen');
}

export function mergeSlidingRss(previous, fresh) {
  const next = rssParts(fresh);
  const old = previous == null ? null : rssParts(previous);
  if (old && old.header !== next.header) throw new Error('RSS-Kopf geändert; Archiv nicht überschrieben');
  // New metadata wins for a known GUID. Retain older episodes in cache order.
  const retained = old ? [...old.items].filter(([id]) => !next.items.has(id)).map(([, item]) => item) : [];
  if (!retained.length) return fresh;
  return fresh.slice(0, next.closing) + retained.join('\n') + '\n' + fresh.slice(next.closing);
}

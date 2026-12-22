const MAX_CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;
const MIN_CHUNK_SIZE = 50;

function splitLongText(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + MAX_CHUNK_SIZE, text.length);

    if (end < text.length) {
      const breakAt = text.lastIndexOf("\n\n", end);
      if (breakAt > start + MIN_CHUNK_SIZE) {
        end = breakAt;
      } else {
        const sentenceBreak = text.lastIndexOf(". ", end);
        if (sentenceBreak > start + MIN_CHUNK_SIZE) {
          end = sentenceBreak + 1;
        }
      }
    }

    const chunk = text.slice(start, end).trim();
    if (chunk.length >= MIN_CHUNK_SIZE) {
      chunks.push(chunk);
    }

    if (end >= text.length) break;
    // Overlap only when it still moves forward; a break near `start` would
    // otherwise re-select the same break and emit near-duplicate chunks.
    const overlapStart = end - CHUNK_OVERLAP;
    start = overlapStart > start ? overlapStart : end;
  }

  return chunks;
}

export function chunkMarkdown(content: string): string[] {
  const normalized = content.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const sections = normalized.split(/(?=^#{1,3}\s)/m).filter((s) => s.trim());
  const sourceSections = sections.length > 0 ? sections : [normalized];

  const chunks: string[] = [];

  for (const section of sourceSections) {
    const trimmed = section.trim();
    if (trimmed.length <= MAX_CHUNK_SIZE) {
      if (trimmed.length >= MIN_CHUNK_SIZE) {
        chunks.push(trimmed);
      }
    } else {
      chunks.push(...splitLongText(trimmed));
    }
  }

  return chunks;
}

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

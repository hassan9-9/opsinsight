/**
 * Incremental SSE frame parser for OpsInsight chat streams.
 * Handles frames split across chunks and CRLF line endings.
 */

export type SseFrame = {
  event: string;
  data: string;
};

/**
 * Stateful parser: feed decoded text chunks; yields complete frames.
 * A frame ends at a blank line (`\n\n` or `\r\n\r\n`).
 */
export function createSseParser(): {
  push(chunk: string): SseFrame[];
  flush(): SseFrame[];
} {
  let buffer = "";

  function takeComplete(): SseFrame[] {
    const frames: SseFrame[] = [];
    // Normalize CRLF → LF for splitting, but keep working on a single buffer.
    buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    let separator = buffer.indexOf("\n\n");
    while (separator !== -1) {
      const raw = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      const frame = parseFrame(raw);
      if (frame) frames.push(frame);
      separator = buffer.indexOf("\n\n");
    }
    return frames;
  }

  return {
    push(chunk: string): SseFrame[] {
      buffer += chunk;
      return takeComplete();
    },
    flush(): SseFrame[] {
      if (!buffer.trim()) {
        buffer = "";
        return [];
      }
      const leftover = buffer;
      buffer = "";
      const frame = parseFrame(leftover.replace(/\r\n/g, "\n").replace(/\r/g, "\n"));
      return frame ? [frame] : [];
    },
  };
}

function parseFrame(raw: string): SseFrame | null {
  const lines = raw.split("\n");
  let event = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      event = line.slice("event:".length).trim();
      continue;
    }
    if (line.startsWith("data:")) {
      // Spec allows optional space after the colon.
      const value = line.slice("data:".length);
      dataLines.push(value.startsWith(" ") ? value.slice(1) : value);
    }
  }

  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join("\n") };
}

/** Parse a single complete SSE text blob into frames (convenience for tests). */
export function parseSseText(text: string): SseFrame[] {
  const parser = createSseParser();
  const frames = parser.push(text);
  return frames.concat(parser.flush());
}

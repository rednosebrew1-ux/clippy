import { clippyApi } from "../clippyApi";
import type { VisionEvent, VisionMessage } from "../../types/interfaces";

/**
 * Stream a response from the local vision server as an async iterable of text
 * chunks, mirroring the shape of `electronAi.promptStreaming`.
 */
export async function* streamVision(
  requestUUID: string,
  messages: VisionMessage[],
): AsyncGenerator<string> {
  const queue: VisionEvent[] = [];
  let wake: (() => void) | null = null;

  clippyApi.offVisionEvent();
  clippyApi.onVisionEvent((event) => {
    if (event.requestUUID !== requestUUID) return;

    queue.push(event);
    wake?.();
  });

  try {
    await clippyApi.visionPrompt(requestUUID, messages);

    while (true) {
      if (queue.length === 0) {
        await new Promise<void>((resolve) => (wake = resolve));
        wake = null;
      }

      const event = queue.shift()!;

      if (event.type === "chunk") {
        yield event.chunk;
      } else if (event.type === "error") {
        throw new Error(event.error);
      } else {
        return;
      }
    }
  } finally {
    clippyApi.offVisionEvent();
  }
}

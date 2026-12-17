import { WebContents } from "electron";

import { IpcMessages } from "../ipc-messages";
import { getStateManager } from "./state";
import { getLogger } from "./logger";
import { VisionEvent, VisionMessage } from "../types/interfaces";

const controllers = new Map<string, AbortController>();

/**
 * Convert our simple messages into the OpenAI chat-completions format,
 * which Ollama and llama.cpp's `llama-server` both accept for vision models.
 */
function toOpenAiMessages(messages: VisionMessage[]) {
  return messages.map((message) => {
    if (!message.images || message.images.length === 0) {
      return { role: message.role, content: message.text };
    }

    return {
      role: message.role,
      content: [
        ...(message.text ? [{ type: "text", text: message.text }] : []),
        ...message.images.map((url) => ({
          type: "image_url",
          image_url: { url },
        })),
      ],
    };
  });
}

function send(sender: WebContents, event: VisionEvent) {
  if (!sender.isDestroyed()) {
    sender.send(IpcMessages.VISION_EVENT, event);
  }
}

/**
 * Stream a response from the configured local vision server. Chunks, completion
 * and errors are delivered to the caller as VISION_EVENT messages.
 */
export async function promptVisionServer(
  sender: WebContents,
  requestUUID: string,
  messages: VisionMessage[],
): Promise<void> {
  const { visionServerUrl, visionModel, temperature } =
    getStateManager().store.get("settings");
  const baseUrl = (visionServerUrl || "").replace(/\/+$/, "");
  const controller = new AbortController();

  controllers.set(requestUUID, controller);

  try {
    let response: Response;

    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: visionModel,
          messages: toOpenAiMessages(messages),
          temperature,
          stream: true,
        }),
      });
    } catch (error) {
      if (controller.signal.aborted) throw error;

      throw new Error(
        `Couldn't reach the vision server at ${baseUrl}. Is Ollama (or llama-server) running? You can change the address in Settings > Advanced.`,
      );
    }

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => "");

      throw new Error(
        `The vision server returned ${response.status}${
          detail ? `: ${detail.slice(0, 300)}` : ""
        }. Make sure the model "${visionModel}" is installed and supports images.`,
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Server-sent events: one `data: {...}` line per chunk
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;

        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;

        try {
          const chunk = JSON.parse(payload)?.choices?.[0]?.delta?.content;

          if (chunk) {
            send(sender, { requestUUID, type: "chunk", chunk });
          }
        } catch {
          // Ignore keep-alive or partial lines
        }
      }
    }

    send(sender, { requestUUID, type: "done" });
  } catch (error) {
    if (controller.signal.aborted) {
      send(sender, { requestUUID, type: "done" });
    } else {
      getLogger().error("Vision request failed", error);
      send(sender, {
        requestUUID,
        type: "error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  } finally {
    controllers.delete(requestUUID);
  }
}

export function abortVisionRequest(requestUUID: string) {
  controllers.get(requestUUID)?.abort();
}

import { useState } from "react";

import { Message } from "./Message";
import { ChatInput } from "./ChatInput";
import { ANIMATION_KEYS_BRACKETS } from "../clippy-animation-helpers";
import { useChat } from "../contexts/ChatContext";
import { clippyApi, electronAi } from "../clippyApi";
import { useSharedState } from "../contexts/SharedStateContext";
import { streamVision } from "../helpers/vision-stream";
import type { VisionMessage } from "../../types/interfaces";

export type ChatProps = {
  style?: React.CSSProperties;
};

export function Chat({ style }: ChatProps) {
  const { setAnimationKey, setStatus, status, messages, addMessage } =
    useChat();
  const { settings } = useSharedState();
  const [streamingMessageContent, setStreamingMessageContent] =
    useState<string>("");
  const [lastRequestUUID, setLastRequestUUID] = useState<string>(
    crypto.randomUUID(),
  );

  const handleAbortMessage = () => {
    electronAi.abortRequest(lastRequestUUID);
    void clippyApi.visionAbort(lastRequestUUID);
  };

  const handleSendMessage = async (message: string, images: string[] = []) => {
    if (status !== "idle") {
      return;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      content: message,
      images: images.length > 0 ? images : undefined,
      sender: "user",
      createdAt: Date.now(),
    };

    // The local text models can't see images. Once an image is in the chat,
    // the rest of that chat goes to the vision server so it keeps the context.
    const useVision =
      images.length > 0 || messages.some((m) => m.images?.length);

    await addMessage(userMessage);
    setStreamingMessageContent("");
    setStatus("thinking");

    try {
      const requestUUID = crypto.randomUUID();
      setLastRequestUUID(requestUUID);

      const response = useVision
        ? streamVision(
            requestUUID,
            buildVisionMessages(
              [...messages, userMessage],
              settings.systemPrompt,
            ),
          )
        : await window.electronAi.promptStreaming(message, { requestUUID });

      let fullContent = "";
      let filteredContent = "";
      let hasSetAnimationKey = false;

      for await (const chunk of response) {
        if (fullContent === "") {
          setStatus("responding");
        }

        if (!hasSetAnimationKey) {
          const { text, animationKey } = filterMessageContent(
            fullContent + chunk,
          );

          filteredContent = text;
          fullContent = fullContent + chunk;

          if (animationKey) {
            setAnimationKey(animationKey);
            hasSetAnimationKey = true;
          }
        } else {
          filteredContent += chunk;
        }

        setStreamingMessageContent(filteredContent);
      }

      // Once streaming is complete, add the full message to the messages array
      // and clear the streaming message
      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        content: filteredContent,
        sender: "clippy",
        createdAt: Date.now(),
      };

      addMessage(assistantMessage);
    } catch (error) {
      console.error(error);

      if (useVision) {
        addMessage({
          id: crypto.randomUUID(),
          content: `Sorry, I couldn't look at that image. ${
            error instanceof Error ? error.message : String(error)
          }`,
          sender: "clippy",
          createdAt: Date.now(),
        });
      }
    } finally {
      setStreamingMessageContent("");
      setStatus("idle");
    }
  };

  return (
    <div style={style} className="chat-container">
      {messages.map((message) => (
        <Message key={message.id} message={message} />
      ))}
      {status === "responding" && (
        <Message
          message={{
            id: "streaming",
            content: streamingMessageContent,
            sender: "clippy",
            createdAt: Date.now(),
          }}
        />
      )}
      <ChatInput onSend={handleSendMessage} onAbort={handleAbortMessage} />
    </div>
  );
}

const DEFAULT_IMAGE_QUESTION = "What's in this image?";

/**
 * Build the conversation for the vision server. Only the most recent message
 * with images keeps its pictures; older ones are reduced to their text to keep
 * requests small.
 */
function buildVisionMessages(
  messages: Message[],
  systemPrompt = "",
): VisionMessage[] {
  const lastImageIndex = messages.reduce(
    (found, m, index) => (m.images?.length ? index : found),
    -1,
  );

  const result: VisionMessage[] = [];

  if (systemPrompt) {
    result.push({
      role: "system",
      text: systemPrompt.replace(
        "[LIST OF ANIMATIONS]",
        ANIMATION_KEYS_BRACKETS.join(", "),
      ),
    });
  }

  messages.forEach((m, index) => {
    const hasImages = index === lastImageIndex;

    // Skip welcome/error messages that only carry React children
    if (!m.content && !hasImages) {
      return;
    }

    result.push({
      role: m.sender === "clippy" ? "assistant" : "user",
      text: m.content || (hasImages ? DEFAULT_IMAGE_QUESTION : ""),
      images: hasImages ? m.images : undefined,
    });
  });

  return result;
}

/**
 * Filter the message content to get the text and animation key
 *
 * @param content - The content of the message
 * @returns The text and animation key
 */
function filterMessageContent(content: string): {
  text: string;
  animationKey: string;
} {
  let text = content;
  let animationKey = "";

  if (content === "[") {
    text = "";
  } else if (/^\[[A-Za-z]*$/m.test(content)) {
    text = content.replace(/^\[[A-Za-z]*$/m, "").trim();
  } else {
    // Check for animation keys in brackets
    for (const key of ANIMATION_KEYS_BRACKETS) {
      if (content.startsWith(key)) {
        animationKey = key.slice(1, -1);
        text = content.slice(key.length).trimStart();
        break;
      }
    }
  }

  return { text, animationKey };
}

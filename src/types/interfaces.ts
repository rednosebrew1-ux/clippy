export interface MessageRecord {
  id: string;
  content?: string;
  /** Attached images as data URLs (user messages only). */
  images?: string[];
  sender: "user" | "clippy";
  createdAt: number;
}

export interface ChatRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  preview: string;
}

export interface ChatWithMessages {
  chat: ChatRecord;
  messages: MessageRecord[];
}

export type ChatRecordsState = Record<string, ChatRecord>;

export interface Versions extends NodeJS.ProcessVersions {
  clippy: string;
  electron: string;
  nodeLlamaCpp: string;
  chromium: string;
}

export type NestedRecord<T> = {
  [key: string]: T | NestedRecord<T>;
};

export interface ClippyDebugInfo {
  platform: string;
  arch: string;
  versions: Record<string, string>;
  llamaBinaries: Array<string>;
  llamaBinaryFiles: NestedRecord<number>;
  checks: Record<string, boolean | string>;
  gpu: unknown;
}

/** A message sent to the vision server (OpenAI-compatible chat format). */
export interface VisionMessage {
  role: "system" | "user" | "assistant";
  text: string;
  /** Data URLs. Only user messages carry images. */
  images?: string[];
}

export type VisionEvent =
  | { requestUUID: string; type: "chunk"; chunk: string }
  | { requestUUID: string; type: "done" }
  | { requestUUID: string; type: "error"; error: string };

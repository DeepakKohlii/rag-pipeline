import type { SourceDto } from "@rag/shared";

export type ChatMessage =
  | { id: string; role: "user"; content: string }
  | {
      id: string;
      role: "assistant";
      content: string;
      sources: SourceDto[];
      cited: number[];
      notFound: boolean;
      unverified: boolean;
      streaming: boolean;
      error?: string;
    };

export type AssistantMessage = Extract<ChatMessage, { role: "assistant" }>;

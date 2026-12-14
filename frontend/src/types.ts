export type DocStatus = "processing" | "ready" | "error";

export interface Document {
  id: string;
  filename: string;
  size: number;
  status: DocStatus;
  stage: string;
  progress: number;
  pageCount: number;
  charCount: number;
  chunkCount: number;
  error: string | null;
  createdAt: string;
  processedAt: string | null;
}

export interface Source {
  documentId: string;
  filename: string;
  page: number;
  chunkId: string;
  excerpt: string;
  score: number;
}

export interface ChatResponse {
  answer: string;
  mode: "llm" | "fallback" | "none";
  sources: Source[];
  conversationId: string;
  title: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  mode?: "llm" | "fallback" | "none";
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessage: string | null;
}

export interface Settings {
  llmBaseUrl: string;
  llmModel: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  theme: "dark" | "light";
}

export interface Health {
  status: string;
  documents: number;
  readyDocuments: number;
  conversations: number;
  embeddingBackend: string;
  llmConfigured: boolean;
  chunkSize: number;
}

export interface UploadResponse {
  documents: Document[];
  duplicates: { filename: string; documentId?: string; error: string }[];
}

export interface SettingsPatch {
  llm_base_url?: string;
  llm_model?: string;
  llm_api_key?: string;
  theme?: "dark" | "light";
}

export interface ChatPayload {
  message: string;
  conversationId?: string;
  documentIds?: string[];
}

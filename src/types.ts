export type AccessTier = 'creator_20_plus' | 'learning_under_20';

export interface UserProfile {
  id: string;
  fullName: string;
  age: number;
  email: string;
  emailProvider: string;
  emailVerified: boolean;
  preferredLanguage: string;
  accessTier: AccessTier;
  createdAt: string;
}

export interface GatewayStatus {
  mailjetConfigured: boolean;
  senderEmail: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  sources?: GroundingSource[];
  attachmentName?: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: 'chat' | 'research' | 'tool';
  language: string;
  created_at: string;
  updated_at: string;
}

export interface CreationItem {
  id: string;
  type: 'image' | 'video';
  prompt: string;
  model: string;
  aspectRatio: string;
  dataUrl: string;
  createdAt: string;
}

export type WorkspaceTab = 'chat' | 'research' | 'converter' | 'about';

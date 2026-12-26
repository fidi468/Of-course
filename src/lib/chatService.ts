import type { TFunction } from 'i18next'
import { supabase } from './supabaseClient'

export type ConversationType = 'direct' | 'individual_lesson' | 'group_lesson'
export type WhoCanMessage = 'everyone' | 'teachers_only' | 'lesson_connected' | 'nobody'
export type ChatReportReason =
  | 'spam'
  | 'harassment'
  | 'abusive_language'
  | 'suspicious_behavior'
  | 'other'

export type ChatPreferences = {
  id?: number
  user_id: string
  who_can_message: WhoCanMessage
  message_notifications_enabled: boolean
  created_at?: string
  updated_at?: string
}

export type ConversationPeer = {
  id: string
  full_name: string | null
  avatar_url: string | null
  last_read_at: string | null
}

export type ConversationSummary = {
  id: string
  type: ConversationType
  lesson_request_id: number | null
  group_lesson_id: string | null
  last_message_at: string
  last_message_preview: string | null
  my_role: 'member' | 'teacher' | 'student'
  my_last_read_at: string
  unread_count: number
  peer: ConversationPeer | null
  lesson_title: string | null
  group_skill_name: string | null
  member_count: number
  i_blocked_peer: boolean
  is_restricted: boolean
}

export type ChatMessage = {
  id: number
  conversation_id: string
  sender_id: string
  content: string
  message_type: 'text' | 'system'
  created_at: string
  edited_at: string | null
  deleted_at: string | null
  sender?: {
    id: string
    full_name: string | null
    avatar_url: string | null
  } | null
}

export type IncomingMessageRequest = {
  id: string
  sender_id: string
  sender_name: string | null
  sender_avatar: string | null
  initial_message: string
  status: 'pending' | 'accepted' | 'declined'
  created_at: string
  expires_at: string
}

export type OutgoingMessageRequest = {
  id: string
  recipient_id: string
  recipient_name: string | null
  recipient_avatar: string | null
  initial_message: string
  status: 'pending' | 'accepted' | 'declined'
  created_at: string
  expires_at: string
}

export type BlockedUserItem = {
  blocked_user_id: string
  full_name: string | null
  avatar_url: string | null
  created_at: string
}

export type ChatRelationshipState =
  | 'self_or_guest'
  | 'can_request'
  | 'connected'
  | 'pending_outgoing'
  | 'pending_incoming'
  | 'blocked_by_me'
  | 'closed'

export type ChatRelationshipStatus = {
  state: ChatRelationshipState
  conversation_id?: string
  request_id?: string
}

export type AdminMessageReport = {
  id: number
  reporter_id: string
  reporter_name: string | null
  reported_user_id: string
  reported_name: string | null
  message_id: number | null
  message_content: string | null
  request_id: string | null
  request_content: string | null
  reason: ChatReportReason
  description: string | null
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed'
  admin_note: string | null
  reviewed_at: string | null
  created_at: string
}

export const REQUEST_MAX_LENGTH = 500
export const MESSAGE_MAX_LENGTH = 2000

const EXTERNAL_LINK_RE =
  /(https?:\/\/|www\.|data:[a-z]+\/|mailto:|tel:|t\.me\/|wa\.me\/|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\b[a-z0-9-]+\.(com|az|ru|tr|net|org|io|dev|app|me|gg|ly|info|biz|co|edu|gov|xyz)\b)/i

/** İlkin sorğuda xarici link, e-poçt və ya fayl URI olub-olmadığını yoxlayır (UI önbaxışı; server də bloklayır) */
export function hasDisallowedRequestLinks(text: string): boolean {
  return EXTERNAL_LINK_RE.test(text)
}

/** Serverdən qayıdan çat xəta kodlarını i18n açarlarına çevirir */
export function chatErrorText(
  error: unknown,
  t: TFunction<'translation', undefined>
): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : ''
  const upper = raw.toUpperCase()

  if (upper.includes('LINKS_NOT_ALLOWED_IN_REQUEST')) return t('chat.errors.linksNotAllowed')
  if (upper.includes('MESSAGE_EMPTY')) return t('chat.errors.empty')
  if (upper.includes('MESSAGE_TOO_LONG')) return t('chat.errors.tooLong')
  if (upper.includes('SELF_MESSAGE_NOT_ALLOWED')) return t('chat.errors.selfMessage')
  if (upper.includes('CONVERSATION_ALREADY_EXISTS')) return t('chat.errors.alreadyConnected')
  if (upper.includes('REQUEST_ALREADY_PENDING')) return t('chat.errors.alreadyPending')
  if (upper.includes('REQUEST_COOLDOWN_ACTIVE')) return t('chat.errors.cooldownActive')
  if (upper.includes('MESSAGE_PRIVACY_TEACHERS_ONLY')) return t('chat.errors.teachersOnly')
  if (upper.includes('MESSAGE_PRIVACY_LESSON_ONLY')) return t('chat.errors.lessonOnly')
  if (upper.includes('MESSAGE_REQUEST_RESTRICTED')) return t('chat.errors.restricted')
  if (upper.includes('CONVERSATION_RESTRICTED')) return t('chat.errors.conversationRestricted')
  if (upper.includes('RATE_LIMIT_EXCEEDED')) return t('chat.errors.rateLimited')
  if (upper.includes('SPAM_DETECTED')) return t('chat.errors.spamDetected')
  if (upper.includes('CONTENT_REJECTED')) return t('chat.errors.contentRejected')
  if (upper.includes('LESSON_CHAT_NOT_ACTIVE')) return t('chat.errors.lessonNotActive')
  if (upper.includes('ACCOUNT_SUSPENDED')) return t('chat.errors.suspended')
  if (upper.includes('REQUEST_ALREADY_HANDLED')) return t('chat.errors.alreadyHandled')
  if (upper.includes('FORBIDDEN') || upper.includes('ROW-LEVEL SECURITY')) {
    return t('chat.errors.forbidden')
  }
  if (upper.includes('AUTH_REQUIRED')) return t('common.loginRequired')

  return t('chat.errors.generic')
}

export async function fetchMyConversations(): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc('get_my_conversations')
  if (error) throw error
  return Array.isArray(data) ? (data as ConversationSummary[]) : []
}

export async function fetchConversationMessages(
  conversationId: string,
  limit = 150
): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select(
      `
      id,
      conversation_id,
      sender_id,
      content,
      message_type,
      created_at,
      edited_at,
      deleted_at,
      sender:profiles!messages_sender_id_fkey (
        id,
        full_name,
        avatar_url
      )
    `
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit)

  if (error) throw error
  return ((data ?? []) as unknown) as ChatMessage[]
}

export async function sendChatMessage(
  conversationId: string,
  content: string
): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('send_chat_message', {
    p_conversation_id: conversationId,
    p_content: content,
  })
  if (error) throw error
  return data as ChatMessage
}

export async function deleteChatMessage(messageId: number): Promise<void> {
  const { error } = await supabase.rpc('delete_chat_message', {
    p_message_id: messageId,
  })
  if (error) throw error
}

export async function markConversationRead(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_read', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
}

export async function fetchMyMessageRequests(): Promise<{
  incoming: IncomingMessageRequest[]
  outgoing: OutgoingMessageRequest[]
}> {
  const { data, error } = await supabase.rpc('get_my_message_requests')
  if (error) throw error
  const obj = (data ?? {}) as {
    incoming?: IncomingMessageRequest[]
    outgoing?: OutgoingMessageRequest[]
  }
  return {
    incoming: Array.isArray(obj.incoming) ? obj.incoming : [],
    outgoing: Array.isArray(obj.outgoing) ? obj.outgoing : [],
  }
}

export async function sendMessageRequest(
  recipientId: string,
  initialMessage: string
): Promise<{ ok: boolean; request_id: string }> {
  const { data, error } = await supabase.rpc('send_message_request', {
    p_recipient_id: recipientId,
    p_initial_message: initialMessage,
  })
  if (error) throw error
  return data as { ok: boolean; request_id: string }
}

export async function respondMessageRequest(
  requestId: string,
  action: 'accept' | 'decline'
): Promise<{ ok: boolean; status: string; conversation_id?: string }> {
  const { data, error } = await supabase.rpc('respond_message_request', {
    p_request_id: requestId,
    p_action: action,
  })
  if (error) throw error
  return data as { ok: boolean; status: string; conversation_id?: string }
}

export async function openIndividualLessonChat(requestId: number): Promise<string> {
  const { data, error } = await supabase.rpc('open_individual_lesson_chat', {
    p_request_id: requestId,
  })
  if (error) throw error
  return String(data)
}

export async function openGroupLessonChat(groupId: string): Promise<string> {
  const { data, error } = await supabase.rpc('open_group_lesson_chat', {
    p_group_id: groupId,
  })
  if (error) throw error
  return String(data)
}

export async function ensureChatPreferences(): Promise<ChatPreferences> {
  const { data, error } = await supabase.rpc('ensure_chat_preferences')
  if (error) throw error
  return data as ChatPreferences
}

export async function updateChatPreferences(
  whoCanMessage: WhoCanMessage,
  messageNotificationsEnabled: boolean
): Promise<ChatPreferences> {
  const { data, error } = await supabase.rpc('update_chat_preferences', {
    p_who_can_message: whoCanMessage,
    p_message_notifications_enabled: messageNotificationsEnabled,
  })
  if (error) throw error
  return data as ChatPreferences
}

export async function blockChatUser(targetUserId: string): Promise<void> {
  const { error } = await supabase.rpc('block_chat_user', {
    p_target_user_id: targetUserId,
  })
  if (error) throw error
}

export async function unblockChatUser(targetUserId: string): Promise<void> {
  const { error } = await supabase.rpc('unblock_chat_user', {
    p_target_user_id: targetUserId,
  })
  if (error) throw error
}

export async function fetchMyBlockedUsers(): Promise<BlockedUserItem[]> {
  const { data, error } = await supabase.rpc('get_my_blocked_users')
  if (error) throw error
  return Array.isArray(data) ? (data as BlockedUserItem[]) : []
}

export async function reportChatMessage(params: {
  reportedUserId: string
  reason: ChatReportReason
  description?: string | null
  messageId?: number | null
  requestId?: string | null
}): Promise<void> {
  const { error } = await supabase.rpc('report_chat_message', {
    p_reported_user_id: params.reportedUserId,
    p_reason: params.reason,
    p_description: params.description?.trim() || null,
    p_message_id: params.messageId ?? null,
    p_request_id: params.requestId ?? null,
  })
  if (error) throw error
}

export async function fetchChatRelationshipStatus(
  targetUserId: string
): Promise<ChatRelationshipStatus> {
  const { data, error } = await supabase.rpc('get_chat_relationship_status', {
    p_target_user_id: targetUserId,
  })
  if (error) throw error
  return (data ?? { state: 'self_or_guest' }) as ChatRelationshipStatus
}

export async function fetchUnreadChatCounts(): Promise<{
  unread_messages: number
  pending_requests: number
}> {
  const { data, error } = await supabase.rpc('get_unread_chat_counts')
  if (error || !data) return { unread_messages: 0, pending_requests: 0 }
  const d = data as { unread_messages?: number; pending_requests?: number }
  return {
    unread_messages: Number(d.unread_messages ?? 0),
    pending_requests: Number(d.pending_requests ?? 0),
  }
}

export async function adminListMessageReports(
  status: string = 'all'
): Promise<AdminMessageReport[]> {
  const { data, error } = await supabase.rpc('admin_list_message_reports', {
    p_status: status,
  })
  if (error) throw error
  return Array.isArray(data) ? (data as AdminMessageReport[]) : []
}

export async function adminResolveMessageReport(
  reportId: number,
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed',
  note?: string
): Promise<void> {
  const { error } = await supabase.rpc('admin_resolve_message_report', {
    p_report_id: reportId,
    p_status: status,
    p_note: note?.trim() || null,
  })
  if (error) throw error
}

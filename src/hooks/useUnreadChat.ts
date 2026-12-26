import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fetchUnreadChatCounts } from '../lib/chatService'
import { useAuth } from './useAuth'
import { useDataChanged } from '../lib/dataEvents'

export function useUnreadChat() {
  const { user } = useAuth()
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [pendingRequests, setPendingRequests] = useState(0)

  const refresh = useCallback(async () => {
    await Promise.resolve()
    if (!user) {
      setUnreadMessages(0)
      setPendingRequests(0)
      return
    }
    const counts = await fetchUnreadChatCounts()
    setUnreadMessages(counts.unread_messages)
    setPendingRequests(counts.pending_requests)
  }, [user])

  useEffect(() => {
    let ignore = false

    async function load() {
      await Promise.resolve()
      if (!user) {
        if (!ignore) {
          setUnreadMessages(0)
          setPendingRequests(0)
        }
        return
      }
      const counts = await fetchUnreadChatCounts()
      if (!ignore) {
        setUnreadMessages(counts.unread_messages)
        setPendingRequests(counts.pending_requests)
      }
    }

    void load()
    return () => {
      ignore = true
    }
  }, [user])

  useDataChanged(['chat'], () => {
    void refresh()
  })

  useEffect(() => {
    if (!user) return

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      channel = supabase
        .channel(`chat-badge-${user.id}-${Math.random().toString(36).slice(2, 8)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'messages' },
          () => void refresh()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'message_requests' },
          () => void refresh()
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'conversation_members',
            filter: `user_id=eq.${user.id}`,
          },
          () => void refresh()
        )
        .subscribe()
    } catch {
      // Realtime optional fallback
    }

    return () => {
      if (channel) void supabase.removeChannel(channel)
    }
  }, [user, refresh])

  return {
    unreadMessages,
    pendingRequests,
    totalBadge: unreadMessages + pendingRequests,
    refresh,
  }
}

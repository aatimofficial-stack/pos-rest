'use client'

import { useEffect, useState, useRef } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { Plus, Send, Trash2 } from 'lucide-react'
import { timeAgo } from '@/lib/utils'

type Channel = {
  id: string
  name: string
  type: string
  isGroup: boolean
  lastMessage: { text: string; sender: string; createdAt: string } | null
}

type Message = {
  id: string
  senderId: string
  senderName: string
  senderRole: string | null
  text: string
  createdAt: string
}

export function ChatView() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const loadChannels = () => {
    fetch('/api/chat/channels', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setChannels(data.channels ?? []))
      .catch(() => {})
  }

  const loadMessages = () => {
    if (!selectedChannel) return
    fetch(`/api/chat/messages?channelId=${selectedChannel}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setMessages(data.messages ?? []))
      .catch(() => {})
  }

  useEffect(() => { loadChannels() }, [])

  useEffect(() => {
    if (selectedChannel) {
      loadMessages()
      const interval = setInterval(loadMessages, 3000)
      return () => clearInterval(interval)
    }
  }, [selectedChannel]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const send = async () => {
    if (!text.trim() || !selectedChannel) return
    const res = await fetch('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelId: selectedChannel, text }),
    })
    if (res.ok) {
      setText('')
      loadMessages()
      loadChannels()
    }
  }

  const clearChannel = async () => {
    if (!selectedChannel) return
    if (!confirm('Clear all messages in this channel? This cannot be undone.')) return
    await fetch(`/api/chat/channels/${selectedChannel}`, { method: 'DELETE' })
    setMessages([])
    toast.success('Chat cleared.')
  }

  const createChannel = async () => {
    if (!newName.trim()) return
    const res = await fetch('/api/chat/channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, type: 'staff', isGroup: true }),
    })
    if (res.ok) {
      toast.success('Channel created.')
      setNewName('')
      setAddOpen(false)
      loadChannels()
    }
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chat</h1>
          <p className="text-slate-600 mt-1">Staff channels and customer chats</p>
        </div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11"><Plus className="w-4 h-4 mr-1" /> New Channel</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New Chat Channel</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Channel name (e.g., Night Shift Team)" className="h-11" />
              <Button onClick={createChannel} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Create</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 h-[70vh]">
        {/* Channel list */}
        <Card className="lg:col-span-1 overflow-hidden flex flex-col">
          <CardContent className="p-2 flex-1 overflow-y-auto">
            {channels.length === 0 ? (
              <div className="text-center text-slate-500 py-8 text-sm">No channels yet.</div>
            ) : (
              channels.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedChannel(c.id)}
                  className={`w-full text-left p-3 rounded-lg mb-1 transition ${selectedChannel === c.id ? 'bg-orange-100' : 'hover:bg-slate-100'}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">
                      {c.isGroup ? '👥' : '👤'} {c.name}
                    </span>
                    {c.type === 'customer' && <Badge variant="outline" className="text-xs">Customer</Badge>}
                  </div>
                  {c.lastMessage && (
                    <div className="text-xs text-slate-500 mt-1 truncate">
                      {c.lastMessage.sender}: {c.lastMessage.text} · {timeAgo(c.lastMessage.createdAt)}
                    </div>
                  )}
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Messages */}
        <Card className="lg:col-span-2 overflow-hidden flex flex-col">
          {selectedChannel ? (
            <>
              <div className="p-3 border-b border-slate-200 flex items-center justify-between">
                <div className="font-semibold text-slate-900">
                  {channels.find(c => c.id === selectedChannel)?.name ?? 'Chat'}
                </div>
                <Button size="sm" variant="ghost" onClick={clearChannel} className="text-red-600 hover:text-red-700 h-8">
                  <Trash2 className="w-3 h-3 mr-1" /> Clear
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {messages.length === 0 ? (
                  <div className="text-center text-slate-500 py-8">No messages yet. Say hi!</div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`flex flex-col ${'justify-end'}`}>
                      <div className={`max-w-[80%] p-2 rounded-lg ${'bg-orange-100 text-slate-900 ml-auto'}`}>
                        <div className="text-xs text-slate-500 mb-0.5">{m.senderName} · {timeAgo(m.createdAt)}</div>
                        <div className="text-sm">{m.text}</div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>
              <div className="p-3 border-t border-slate-200 flex gap-2">
                <Input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && send()}
                  placeholder="Type a message..."
                  className="h-11"
                />
                <Button onClick={send} className="bg-orange-600 hover:bg-orange-700 text-white h-11 px-4">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-500">
              <div className="text-center">
                <div className="text-4xl mb-2">💬</div>
                <p>Pick a channel to start chatting</p>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

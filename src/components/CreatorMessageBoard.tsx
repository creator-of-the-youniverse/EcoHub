import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Send,
  ThumbsUp,
  CheckCircle2,
  Reply,
  Search,
  Lock,
  Radio,
  ArrowDown,
  BellRing,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  CreatorMessageRecord,
  ChatMessageRecord,
  MessageCategory,
  ChatChannel,
  PlatformRole,
  FIELD_LIMITS,
  HANDLE_REGEX,
  formatFirestoreTimestamp,
} from '../types';

interface CreatorMessageBoardProps {
  messages: CreatorMessageRecord[];
  chatMessages: ChatMessageRecord[];
  currentUser: User | null;
  currentUserRole: PlatformRole;
  currentUserHandle: string;
  isAdmin: boolean;
  prefilledRecipient?: string;
  onPostMessage: (payload: {
    authorHandle: string;
    category: MessageCategory;
    subject: string;
    body: string;
  }) => Promise<void>;
  onSendChatMessage: (payload: {
    senderHandle: string;
    channel: ChatChannel;
    text: string;
    recipientHandle: string;
  }) => Promise<void>;
  onUpvoteMessage: (message: CreatorMessageRecord) => Promise<void>;
  onCreatorReply: (
    message: CreatorMessageRecord,
    replyText: string,
    markResolved: boolean
  ) => Promise<void>;
  onToggleMessageStatus: (
    message: CreatorMessageRecord,
    nextStatus: 'open' | 'resolved'
  ) => Promise<void>;
  onRequestSignIn: () => Promise<void>;
}

const CATEGORIES: MessageCategory[] = [
  'General Transmission',
  'Architecture & Portals OS',
  'Nexus Squads & Agents',
  'Weaver & Sovereign Applets',
  'Ecosystem Partnerships',
];

const CHAT_CHANNELS: ChatChannel[] = [
  'Global Creator Lounge',
  'Portals OS Support',
  'Nexus Squad Dispatch',
];

export const CreatorMessageBoard: React.FC<CreatorMessageBoardProps> = ({
  messages,
  chatMessages,
  currentUser,
  currentUserRole,
  currentUserHandle,
  isAdmin,
  prefilledRecipient,
  onPostMessage,
  onSendChatMessage,
  onUpvoteMessage,
  onCreatorReply,
  onToggleMessageStatus,
  onRequestSignIn,
}) => {
  // Real-Time Chat State
  const [activeChannel, setActiveChannel] = useState<ChatChannel>('Global Creator Lounge');
  const [chatHandle, setChatHandle] = useState(currentUserHandle || 'explorer');
  const [recipientHandle, setRecipientHandle] = useState(prefilledRecipient || 'creator');
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // New-Message Detection System State
  const [seenMessageIds, setSeenMessageIds] = useState<Set<string>>(new Set());
  const [newlyArrivedIds, setNewlyArrivedIds] = useState<Set<string>>(new Set());
  const [unseenCount, setUnseenCount] = useState(0);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const initialLoadRef = useRef(true);

  useEffect(() => {
    if (currentUserHandle) {
      setChatHandle(currentUserHandle);
    }
  }, [currentUserHandle]);

  useEffect(() => {
    if (prefilledRecipient) {
      setRecipientHandle(prefilledRecipient);
    }
  }, [prefilledRecipient]);

  // Track newly arrived real-time chat messages without page refresh
  useEffect(() => {
    if (initialLoadRef.current && chatMessages.length > 0) {
      const initSet = new Set(chatMessages.map((m) => m.id));
      setSeenMessageIds(initSet);
      initialLoadRef.current = false;
      return;
    }

    const freshIds: string[] = [];
    chatMessages.forEach((m) => {
      if (!seenMessageIds.has(m.id)) {
        freshIds.push(m.id);
      }
    });

    if (freshIds.length > 0) {
      setSeenMessageIds((prev) => {
        const next = new Set(prev);
        freshIds.forEach((id) => next.add(id));
        return next;
      });
      setNewlyArrivedIds((prev) => {
        const next = new Set(prev);
        freshIds.forEach((id) => next.add(id));
        return next;
      });
      setUnseenCount((c) => c + freshIds.length);
    }
  }, [chatMessages, seenMessageIds]);

  const channelChatMessages = useMemo(() => {
    return chatMessages
      .filter((m) => m.status === 'sent' && m.channel === activeChannel)
      .slice()
      .sort((a, b) => {
        const tA =
          typeof a.createdAt === 'string'
            ? new Date(a.createdAt).getTime()
            : a.createdAt?.toMillis?.() || 0;
        const tB =
          typeof b.createdAt === 'string'
            ? new Date(b.createdAt).getTime()
            : b.createdAt?.toMillis?.() || 0;
        return tA - tB;
      });
  }, [chatMessages, activeChannel]);

  const acknowledgeNewChatMessages = () => {
    setUnseenCount(0);
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChatError(null);

    const cleanSender = chatHandle.trim().toLowerCase().replace(/^@/, '');
    if (
      cleanSender.length < FIELD_LIMITS.HANDLE_MIN ||
      cleanSender.length > FIELD_LIMITS.HANDLE_MAX ||
      !HANDLE_REGEX.test(cleanSender)
    ) {
      setChatError('Your @handle must be 2–32 lowercase alphanumeric characters or hyphens.');
      return;
    }

    const cleanRecipient = recipientHandle.trim().toLowerCase().replace(/^@/, '') || 'creator';
    if (
      cleanRecipient.length < FIELD_LIMITS.HANDLE_MIN ||
      cleanRecipient.length > FIELD_LIMITS.HANDLE_MAX ||
      !HANDLE_REGEX.test(cleanRecipient)
    ) {
      setChatError('Recipient @handle must be 2–32 lowercase alphanumeric characters or hyphens.');
      return;
    }

    const cleanText = chatInput.trim();
    if (
      cleanText.length < FIELD_LIMITS.CHAT_TEXT_MIN ||
      cleanText.length > FIELD_LIMITS.CHAT_TEXT_MAX
    ) {
      setChatError(`Chat message must be 1–${FIELD_LIMITS.CHAT_TEXT_MAX} characters.`);
      return;
    }

    try {
      setChatSending(true);
      await onSendChatMessage({
        senderHandle: cleanSender,
        channel: activeChannel,
        text: cleanText,
        recipientHandle: cleanRecipient,
      });
      setChatInput('');
      setTimeout(() => {
        acknowledgeNewChatMessages();
      }, 80);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send instant message.');
    } finally {
      setChatSending(false);
    }
  };

  // Board Thread State
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | MessageCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'open' | 'resolved'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Board Composer State
  const [authorHandle, setAuthorHandle] = useState(currentUserHandle || 'creator');
  const [category, setCategory] = useState<MessageCategory>('Architecture & Portals OS');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Admin Reply State
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((msg) => {
      if (msg.status === 'archived') return false;
      if (selectedCategory !== 'ALL' && msg.category !== selectedCategory) return false;
      if (statusFilter !== 'ALL' && msg.status !== statusFilter) return false;
      if (!q) return true;
      return (
        msg.subject.toLowerCase().includes(q) ||
        msg.body.toLowerCase().includes(q) ||
        msg.authorHandle.toLowerCase().includes(q) ||
        msg.authorName.toLowerCase().includes(q) ||
        msg.creatorReply.toLowerCase().includes(q)
      );
    });
  }, [messages, selectedCategory, statusFilter, searchQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalizedHandle = authorHandle.trim().toLowerCase().replace(/^@/, '');
    if (
      normalizedHandle.length < FIELD_LIMITS.HANDLE_MIN ||
      normalizedHandle.length > FIELD_LIMITS.HANDLE_MAX ||
      !HANDLE_REGEX.test(normalizedHandle)
    ) {
      setFormError('Handle must be 2–32 lowercase alphanumeric characters or hyphens.');
      return;
    }

    const cleanSubject = subject.trim();
    if (
      cleanSubject.length < FIELD_LIMITS.SUBJECT_MIN ||
      cleanSubject.length > FIELD_LIMITS.SUBJECT_MAX
    ) {
      setFormError(
        `Subject must be between ${FIELD_LIMITS.SUBJECT_MIN} and ${FIELD_LIMITS.SUBJECT_MAX} characters.`
      );
      return;
    }

    const cleanBody = body.trim();
    if (
      cleanBody.length < FIELD_LIMITS.BODY_MIN ||
      cleanBody.length > FIELD_LIMITS.BODY_MAX
    ) {
      setFormError(
        `Message body must be between ${FIELD_LIMITS.BODY_MIN} and ${FIELD_LIMITS.BODY_MAX} characters.`
      );
      return;
    }

    try {
      setSubmitting(true);
      await onPostMessage({
        authorHandle: normalizedHandle,
        category,
        subject: cleanSubject,
        body: cleanBody,
      });
      setSubject('');
      setBody('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to post transmission.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminReplySubmit = async (msg: CreatorMessageRecord) => {
    const cleanReply = replyDraft.trim();
    if (!cleanReply || cleanReply.length > FIELD_LIMITS.BODY_MAX) return;
    try {
      setReplySubmitting(true);
      await onCreatorReply(msg, cleanReply, true);
      setReplyingToId(null);
      setReplyDraft('');
    } finally {
      setReplySubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Real-Time Direct Chat with the Creator of the Youniverse */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-slate-100 tracking-tight">
                Real-Time Creator & Ecosystem Live Chat
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Instant bidirectional stream with the Creator of the Youniverse (@creator) via Firestore onSnapshot — zero page refresh required
            </p>
          </div>

          {/* Channel Selector Buttons */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {CHAT_CHANNELS.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setActiveChannel(ch)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeChannel === ch
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>

        {/* New Message Arrival Alert System */}
        {unseenCount > 0 && (
          <div className="px-6 py-2 bg-sky-950/80 border-b border-sky-500/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
              <BellRing className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {unseenCount} new real-time {unseenCount === 1 ? 'message' : 'messages'} arrived in the stream
              </span>
            </div>
            <button
              type="button"
              onClick={acknowledgeNewChatMessages}
              className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-white hover:text-sky-300"
            >
              <span>Jump to Latest & Mark Seen</span>
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Live Stream Viewport (Left 8 Columns) */}
          <div className="lg:col-span-8 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between bg-slate-950/50">
            <div
              ref={chatScrollRef}
              onScroll={() => {
                if (!chatScrollRef.current) return;
                const { scrollTop, scrollHeight, clientHeight } = chatScrollRef.current;
                if (scrollHeight - scrollTop - clientHeight < 24 && unseenCount > 0) {
                  setUnseenCount(0);
                }
              }}
              className="h-80 overflow-y-auto p-5 space-y-3"
            >
              {channelChatMessages.length > 0 ? (
                channelChatMessages.map((msg) => {
                  const isMine = currentUser?.uid === msg.senderId;
                  const isCreatorAdmin = msg.senderRole === 'Admin';
                  const isNew = newlyArrivedIds.has(msg.id);

                  return (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-lg border transition-colors ${
                        isCreatorAdmin
                          ? 'bg-sky-950/25 border-sky-500/40'
                          : isMine
                          ? 'bg-slate-900 border-slate-700'
                          : 'bg-slate-900/60 border-slate-800/90'
                      }`}
                    >
                      {/* Clean unboxed inline metadata per Zero-Pill Discipline */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sky-400">
                            @{msg.senderHandle}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-200 font-sans font-medium">
                            {msg.senderName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              msg.senderRole === 'Admin'
                                ? 'text-amber-400 font-semibold'
                                : msg.senderRole === 'Creator'
                                ? 'text-emerald-400'
                                : 'text-slate-400'
                            }
                          >
                            Role: {msg.senderRole}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>→ @{msg.recipientHandle}</span>
                          {isNew && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-400 font-semibold">New Live</span>
                            </>
                          )}
                        </div>
                        <span className="tabular-nums text-slate-500">
                          {formatFirestoreTimestamp(msg.createdAt, true)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-100 mt-1.5 leading-relaxed">
                        {msg.text}
                      </p>
                    </div>
                  );
                })
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No messages in {activeChannel} yet. Send the first instant transmission!
                </div>
              )}
            </div>

            <div className="px-5 py-2.5 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Channel: {activeChannel}</span>
              <span>Active Role: {currentUserRole}</span>
            </div>
          </div>

          {/* Instant Chat Composer (Right 4 Columns) */}
          <div className="lg:col-span-4 p-5 flex flex-col justify-between bg-slate-900/40">
            {!currentUser ? (
              <div className="my-auto text-center space-y-3 p-4">
                <Lock className="w-5 h-5 text-sky-400 mx-auto" />
                <div className="text-xs font-medium text-slate-200">
                  Sign in with Google to chat live with the Creator of the Youniverse
                </div>
                <p className="text-[11px] text-slate-400">
                  Messages appear instantly for both you and @creator without refreshing.
                </p>
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="w-full py-2.5 px-4 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-lg transition-colors"
                >
                  Sign In to Join Live Chat
                </button>
              </div>
            ) : (
              <form onSubmit={handleChatSubmit} className="space-y-3.5">
                <div className="text-xs font-semibold text-slate-200">
                  Instant Message Dispatch
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Your @Handle
                    </label>
                    <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
                      <span className="text-xs font-mono text-sky-400 mr-1">@</span>
                      <input
                        type="text"
                        value={chatHandle}
                        maxLength={FIELD_LIMITS.HANDLE_MAX}
                        onChange={(e) => setChatHandle(e.target.value)}
                        className="w-full bg-transparent text-xs font-mono text-white focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Recipient @Handle
                    </label>
                    <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
                      <span className="text-xs font-mono text-emerald-400 mr-1">@</span>
                      <input
                        type="text"
                        value={recipientHandle}
                        maxLength={FIELD_LIMITS.HANDLE_MAX}
                        onChange={(e) => setRecipientHandle(e.target.value)}
                        className="w-full bg-transparent text-xs font-mono text-white focus:outline-none"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-slate-400">
                      Instant Message ({activeChannel})
                    </label>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {chatInput.length}/{FIELD_LIMITS.CHAT_TEXT_MAX}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={chatInput}
                    maxLength={FIELD_LIMITS.CHAT_TEXT_MAX}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={`Message @${recipientHandle} in real time...`}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 resize-none"
                    required
                  />
                </div>

                {chatError && (
                  <div className="p-2 rounded bg-red-950/60 border border-red-800 text-[11px] text-red-200">
                    {chatError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={chatSending}
                  className="w-full py-2.5 px-4 bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{chatSending ? 'Sending Live...' : 'Send Instant Message'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Asynchronous Structured Threads & Proposals Board */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Columns: Structured Thread Composer */}
        <section className="lg:col-span-5 border border-slate-800 bg-slate-900/60 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="text-base font-semibold text-slate-100">
              Post Structured Creator Board Thread
            </h2>
            <MessageSquare className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-xs text-slate-400 mb-5">
            Long-form proposals, Nexus PPSA agent blueprints, and Portals OS feedback with community endorsements.
          </p>

          {!currentUser ? (
            <div className="p-5 rounded-lg border border-slate-800 bg-slate-950/70 text-center space-y-3">
              <Lock className="w-5 h-5 text-sky-400 mx-auto" />
              <div className="text-xs font-medium text-slate-200">
                Sign in with your verified Google account to post a thread
              </div>
              <button
                type="button"
                onClick={onRequestSignIn}
                className="w-full py-2.5 px-4 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-lg transition-colors"
              >
                Sign In with Google to Post
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Your @Handle
                  </label>
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 focus-within:border-sky-500">
                    <span className="text-xs font-mono text-sky-400 mr-1">@</span>
                    <input
                      type="text"
                      value={authorHandle}
                      maxLength={FIELD_LIMITS.HANDLE_MAX}
                      onChange={(e) => setAuthorHandle(e.target.value)}
                      placeholder="handle"
                      className="w-full bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Transmission Channel
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MessageCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">Subject Line</label>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {subject.length}/{FIELD_LIMITS.SUBJECT_MAX}
                  </span>
                </div>
                <input
                  type="text"
                  value={subject}
                  maxLength={FIELD_LIMITS.SUBJECT_MAX}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Sovereign Weaver widget state sync with Books OS"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">Transmission Body</label>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {body.length}/{FIELD_LIMITS.BODY_MAX}
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={body}
                  maxLength={FIELD_LIMITS.BODY_MAX}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Share architectural feedback, request a new Nexus PPSA specialist agent, or propose a cross-Youniverse integration..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 resize-y"
                  required
                />
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-800/80 text-xs text-red-200">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Transmitting to Hub...' : 'Publish Board Thread'}</span>
              </button>
            </form>
          )}
        </section>

        {/* Right 7 Columns: Live Community & Creator Thread Feed */}
        <section className="lg:col-span-7 border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Creator Board Threads & Endorsements
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Community proposals and official responses from the Creator of the Youniverse
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              {(['ALL', 'open', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st === 'ALL' ? 'All Threads' : st === 'open' ? 'Open' : 'Resolved'}
                </button>
              ))}
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="px-6 py-3 bg-slate-950/50 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === 'ALL'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                All Channels
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter transmissions..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* Message List */}
          <div className="divide-y divide-slate-800">
            {filteredMessages.length > 0 ? (
              filteredMessages.map((msg) => {
                const isAuthor = currentUser?.uid === msg.authorId;
                return (
                  <article key={msg.id} className="p-6 hover:bg-slate-900/40 transition-colors">
                    {/* Unboxed Metadata Kicker */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-sky-400">
                          @{msg.authorHandle}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-300">{msg.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {formatFirestoreTimestamp(msg.createdAt, true)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span
                          className={
                            msg.status === 'resolved' ? 'text-emerald-400' : 'text-amber-400'
                          }
                        >
                          {msg.status === 'resolved' ? 'Resolved' : 'Open Dispatch'}
                        </span>
                      </div>
                    </div>

                    <h4 className="text-sm font-semibold text-white">{msg.subject}</h4>
                    <p className="text-xs text-slate-300 leading-relaxed mt-1.5 whitespace-pre-line">
                      {msg.body}
                    </p>

                    {/* Official Creator Reply Callout */}
                    {msg.creatorReply && (
                      <div className="mt-4 p-3.5 rounded-lg border border-sky-500/30 bg-sky-950/20">
                        <div className="text-[11px] font-mono text-sky-400 mb-1">
                          Official Response · Creator of the Youniverse (creatoroftheyouniverse.itsyouonline.com)
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed">{msg.creatorReply}</p>
                      </div>
                    )}

                    {/* Interactive Actions Row */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/70">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onUpvoteMessage(msg)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono tabular-nums text-slate-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-md transition-colors"
                        >
                          <ThumbsUp className="w-3.5 h-3.5 text-sky-400" />
                          <span>Endorse ({msg.upvotes})</span>
                        </button>

                        {(isAuthor || isAdmin) && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleMessageStatus(
                                msg,
                                msg.status === 'resolved' ? 'open' : 'resolved'
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-md transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>
                              {msg.status === 'resolved' ? 'Reopen Thread' : 'Mark Resolved'}
                            </span>
                          </button>
                        )}
                      </div>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingToId(replyingToId === msg.id ? null : msg.id);
                            setReplyDraft(msg.creatorReply || '');
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
                        >
                          <Reply className="w-3.5 h-3.5" />
                          <span>
                            {msg.creatorReply ? 'Edit Creator Reply' : 'Post Official Creator Reply'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Admin Official Response Composer */}
                    {isAdmin && replyingToId === msg.id && (
                      <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                        <textarea
                          rows={3}
                          value={replyDraft}
                          maxLength={FIELD_LIMITS.BODY_MAX}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          placeholder="Write official Creator of the Youniverse response..."
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReplyingToId(null)}
                            className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={replySubmitting}
                            onClick={() => handleAdminReplySubmit(msg)}
                            className="px-3 py-1.5 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-md transition-colors"
                          >
                            {replySubmitting ? 'Publishing...' : 'Publish Official Response'}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            ) : (
              <div className="p-12 text-center">
                <p className="text-sm font-medium text-slate-200">
                  No transmissions match this channel filter
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Select &quot;All Channels&quot; or use the composer on the left to start a new thread with the Creator.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Flag,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Input,
  Modal,
  Notice,
  SearchInput,
  SectionHeader,
  Skeleton,
  Textarea,
  cx,
} from "../components/ui";
import { demoConnections, demoConversations } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const DAY = 86_400_000;

function relativeTime(value) {
  if (!value) return "Recently";
  if (/^\d+[mhd]$/i.test(String(value)) || /^(today|yesterday)$/i.test(String(value)))
    return String(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "Just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days}d`;
}

function clockTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function dayKey(message) {
  if (message?.day) return message.day;
  if (!message?.created_at) return "Earlier";
  const date = new Date(message.created_at);
  return Number.isNaN(date.getTime()) ? "Earlier" : date.toDateString();
}

function dayLabel(message) {
  if (message?.day) return message.day;
  if (!message?.created_at) return "Earlier";
  const key = dayKey(message);
  if (key === new Date().toDateString()) return "Today";
  if (key === new Date(Date.now() - DAY).toDateString()) return "Yesterday";
  return new Date(message.created_at).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function bodyOf(row = {}) {
  const value = row.body ?? row.content ?? row.text ?? row.message ?? "";
  return typeof value === "string" ? value : String(value ?? "");
}

function personFrom(row = {}, fallback = {}) {
  return {
    ...fallback,
    id: row?.id || fallback.id,
    display_name: row?.display_name || fallback.display_name || "AMORA member",
    avatar_url: row?.avatar_url || fallback.avatar_url,
    city: row?.city || fallback.city,
    verified: row?.verified === true || row?.verification_status === "verified",
    online:
      typeof row?.online === "boolean"
        ? row.online
        : Boolean(
            row?.last_seen_at &&
              row?.show_online_status !== false &&
              Date.now() - new Date(row.last_seen_at).getTime() < 15 * 60_000,
          ),
  };
}

function demoMessage(row = {}) {
  let createdAt = null;
  if (/^\d{1,2}:\d{2}$/.test(String(row.time || ""))) {
    const parsed = new Date(`${new Date().toDateString()} ${row.time}`);
    if (!Number.isNaN(parsed.getTime())) createdAt = parsed.toISOString();
  }
  return {
    id: row.id,
    mine: row.from === "me",
    text: row.text || row.body || "",
    time: row.time || clockTime(createdAt),
    created_at: createdAt,
    day: row.time === "Yesterday" ? "Yesterday" : null,
  };
}

function dbMessage(row = {}, userId) {
  return {
    id: row.id,
    mine: row.sender_id === userId || row.from === "me",
    text: bodyOf(row),
    time: clockTime(row.created_at) || row.time || "",
    created_at: row.created_at || null,
    read_at: row.read_at || null,
  };
}

function starterFromConnection(row, userId) {
  const outgoing = row.requester_id === userId;
  const profile = outgoing ? row.addressee : row.requester;
  return personFrom(profile, { id: profile?.id || row.id });
}

export default function Messages({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [conversations, setConversations] = useState(() =>
    demoMode
      ? demoConversations.map((conversation) => ({
          ...conversation,
          conversationId: conversation.id,
          otherId: conversation.person?.id,
          messages: (conversation.messages || []).map(demoMessage),
        }))
      : [],
  );
  const [selectedId, setSelectedId] = useState(() =>
    demoMode ? demoConversations[0]?.id || null : null,
  );
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(!demoMode);
  const [sending, setSending] = useState(false);
  const [starterOpen, setStarterOpen] = useState(false);
  const [starterQuery, setStarterQuery] = useState("");
  const [starters, setStarters] = useState([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [blockTarget, setBlockTarget] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const scrollRef = useRef(null);

  const userId = session?.user?.id;
  const selected = conversations.find((conversation) => conversation.id === selectedId) || null;

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((conversation) => {
      const haystack = [
        conversation.person?.display_name,
        conversation.person?.city,
        ...(conversation.messages || []).map((message) => message.text),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [conversations, query]);

  const unreadTotal = conversations.reduce((total, item) => total + (item.unread || 0), 0);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [selectedId, selected?.messages?.length]);

  const loadConversations = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("conversation_members")
      .select(
        "conversation_id," +
          "conversations!inner (" +
          "id,created_at,updated_at," +
          "messages(*)," +
          "conversation_members (" +
          "user_id," +
          "profiles!conversation_members_user_id_fkey (" +
          "id,display_name,avatar_url,city,verification_status,show_online_status,last_seen_at" +
          ")" +
          ")" +
          ")",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false, foreignTable: "conversations" });

    if (error) {
      notify(errorMessage(error, "Could not load your conversations."), "error");
      setLoading(false);
      return;
    }

    const mapped = (data || []).map((membership) => {
      const conversation = membership.conversations || {};
      const members = conversation.conversation_members || [];
      const otherMembership = members.find((entry) => entry.user_id !== userId) || {};
      const other = personFrom(otherMembership.profiles || otherMembership.profile, {
        id: otherMembership.user_id,
      });
      const messages = (conversation.messages || [])
        .slice()
        .sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0))
        .map((row) => dbMessage(row, userId));
      return {
        id: conversation.id,
        conversationId: conversation.id,
        otherId: other.id,
        person: other,
        unread: messages.filter((message) => !message.mine && !message.read_at).length,
        lastAt: relativeTime(conversation.updated_at || messages[messages.length - 1]?.created_at),
        messages,
        created_at: conversation.created_at,
      };
    });

    const missingIds = mapped
      .filter(
        (conversation) =>
          conversation.otherId && /AMORA member/.test(conversation.person.display_name || ""),
      )
      .map((conversation) => conversation.otherId)
      .filter((id, index, all) => id && all.indexOf(id) === index);
    if (missingIds.length) {
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id,display_name,avatar_url,city,verification_status,show_online_status,last_seen_at")
        .in("id", missingIds);
      const byId = new Map((profilesData || []).map((row) => [row.id, row]));
      mapped.forEach((conversation) => {
        const found = byId.get(conversation.otherId);
        if (found) conversation.person = personFrom(found, conversation.person);
      });
    }

    setConversations(mapped);
    setSelectedId((current) =>
      current && mapped.some((item) => item.id === current)
        ? current
        : mapped[0]?.id || null,
    );
    setLoading(false);
  };

  useEffect(() => {
    if (demoMode) {
      setConversations(
        demoConversations.map((conversation) => ({
          ...conversation,
          conversationId: conversation.id,
          otherId: conversation.person?.id,
          messages: (conversation.messages || []).map(demoMessage),
        })),
      );
      setSelectedId(demoConversations[0]?.id || null);
      setLoading(false);
      return undefined;
    }
    let live = true;
    if (userId) loadConversations();
    else setLoading(false);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode, userId, notify]);

  const refreshMessages = async (conversationId) => {
    if (demoMode || !conversationId) return;
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    if (error) {
      notify(errorMessage(error, "Could not refresh this conversation."), "error");
      return;
    }
    const messages = (data || []).map((row) => dbMessage(row, userId));
    setConversations((current) =>
      current.map((conversation) =>
        conversation.conversationId === conversationId
          ? {
              ...conversation,
              messages,
              lastAt: relativeTime(messages[messages.length - 1]?.created_at),
            }
          : conversation,
      ),
    );
  };

  useEffect(() => {
    if (demoMode || !selected || !userId || !selected.conversationId) return undefined;
    let live = true;
    refreshMessages(selected.conversationId);

    const channel = supabase
      .channel(`messages-${selected.conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${selected.conversationId}`,
        },
        (payload) => {
          const incoming = dbMessage(payload.new, userId);
          setConversations((current) =>
            current.map((conversation) => {
              if (conversation.conversationId !== selected.conversationId) return conversation;
              if (incoming.id && conversation.messages.some((item) => item.id === incoming.id))
                return conversation;
              return {
                ...conversation,
                messages: [...conversation.messages, incoming],
                unread: incoming.mine ? conversation.unread : (conversation.unread || 0) + 1,
                lastAt: relativeTime(incoming.created_at),
              };
            }),
          );
        },
      )
      .subscribe();

    return () => {
      live = false;
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, demoMode, userId]);

  useEffect(() => {
    if (demoMode || !selected || !userId || !selected.unread) return;
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === selected.id ? { ...conversation, unread: 0 } : conversation,
      ),
    );
    supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("conversation_id", selected.conversationId)
      .neq("sender_id", userId)
      .is("read_at", null)
      .then(({ error }) => {
        if (error) notify(errorMessage(error, "Could not mark messages as read."), "error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, demoMode, userId]);

  const selectConversation = (conversation) => {
    setSelectedId(conversation.id);
    setDraft("");
  };

  const sendMessage = async (event) => {
    event?.preventDefault?.();
    const text = draft.trim();
    if (!text || !selected || sending) return;
    const target = selected;

    if (demoMode) {
      const message = {
        id: `local-${Date.now()}`,
        mine: true,
        text,
        time: clockTime(new Date().toISOString()),
        created_at: new Date().toISOString(),
      };
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === target.id
            ? {
                ...conversation,
                messages: [...conversation.messages, message],
                lastAt: "Now",
              }
            : conversation,
        ),
      );
      setDraft("");
      notify("Message sent in preview.", "info");
      return;
    }

    if (!userId || !target.conversationId) return;
    setSending(true);
    const payloadCandidates = [
      { conversation_id: target.conversationId, sender_id: userId, body: text },
      { conversation_id: target.conversationId, sender_id: userId, content: text },
      { conversation_id: target.conversationId, sender_id: userId, text },
    ];
    let inserted = false;
    for (const payload of payloadCandidates) {
      const { error } = await supabase.from("messages").insert(payload);
      if (!error) {
        inserted = true;
        break;
      }
      if (!/column|schema cache/i.test(error.message || "")) {
        notify(errorMessage(error, "Could not send that message."), "error");
        setSending(false);
        return;
      }
    }
    setSending(false);
    if (!inserted) {
      notify("This conversation does not accept messages right now.", "error");
      return;
    }
    setDraft("");
    await refreshMessages(target.conversationId);
  };

  const openStarter = async () => {
    setStarterOpen(true);
    setStarterQuery("");
    if (demoMode) {
      setStarters(
        demoConnections
          .filter((item) => item.direction === "connected")
          .map((item) => item.person),
      );
      return;
    }
    if (!userId) return;
    const { data, error } = await supabase
      .from("connections")
      .select(
        "id,requester_id,addressee_id," +
          "requester:profiles!connections_requester_id_fkey(id,display_name,avatar_url,verification_status,city,show_online_status,last_seen_at)," +
          "addressee:profiles!connections_addressee_id_fkey(id,display_name,avatar_url,verification_status,city,show_online_status,last_seen_at)",
      )
      .eq("status", "accepted")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
    if (error) {
      notify(errorMessage(error, "Could not load your connections."), "error");
      return;
    }
    setStarters((data || []).map((row) => starterFromConnection(row, userId)));
  };

  const startConversation = async (person) => {
    if (!person?.id) return;
    const existing = conversations.find(
      (conversation) => conversation.otherId === person.id || conversation.person?.id === person.id,
    );
    if (existing) {
      selectConversation(existing);
      setStarterOpen(false);
      notify(`Conversation with ${person.display_name} is already open.`, "info");
      return;
    }

    if (demoMode) {
      const conversation = {
        id: `local-${person.id}`,
        conversationId: `local-${person.id}`,
        otherId: person.id,
        person,
        unread: 0,
        lastAt: "Now",
        messages: [],
        demo: true,
      };
      setConversations((current) => [conversation, ...current]);
      setSelectedId(conversation.id);
      setStarterOpen(false);
      notify(`Started a conversation with ${person.display_name}.`);
      return;
    }

    if (!userId) return;
    setBusyAction(`start-${person.id}`);
    const argumentCandidates = [
      { other_user_id: person.id },
      { p_other_user_id: person.id },
      { recipient_id: person.id },
      { other_id: person.id },
    ];
    let conversationId = null;
    for (const args of argumentCandidates) {
      const { data, error } = await supabase.rpc("get_or_create_direct_conversation", args);
      if (!error) {
        conversationId =
          typeof data === "string" ? data : data?.id || data?.conversation_id || null;
        break;
      }
      if (!/parameter|argument|function/i.test(error.message || "")) {
        notify(errorMessage(error, "Could not start that conversation."), "error");
        setBusyAction(null);
        return;
      }
    }
    setBusyAction(null);
    if (!conversationId) {
      notify("The conversation could not be opened. Please try again.", "error");
      return;
    }
    await loadConversations();
    setSelectedId(conversationId);
    setStarterOpen(false);
    notify(`Conversation with ${person.display_name} is ready.`);
  };

  const submitReport = async () => {
    const person = selected?.person;
    if (!person) return;
    const detail = reportReason.trim() || "Message safety concern";
    if (demoMode) {
      setReportOpen(false);
      setReportReason("");
      notify(`Report received. Our safety team will review this conversation.`);
      return;
    }
    if (!userId) return;
    setBusyAction("report");
    const { error } = await supabase.from("reports").insert({
      reporter_id: userId,
      reported_id: person.id,
      category: "message_safety",
      description: detail,
    });
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not submit your report."), "error");
      return;
    }
    setReportOpen(false);
    setReportReason("");
    notify("Report submitted. Thank you for keeping AMORA safe.");
  };

  const confirmBlock = async () => {
    const person = blockTarget;
    if (!person) return;
    if (demoMode) {
      setConversations((current) => current.filter((item) => item.otherId !== person.id));
      if (selected?.otherId === person.id) setSelectedId(null);
      setBlockTarget(null);
      notify(`${person.display_name} was blocked in this preview.`, "info");
      return;
    }
    if (!userId) return;
    setBusyAction("block");
    const { error } = await supabase
      .from("blocks")
      .insert({ blocker_id: userId, blocked_id: person.id });
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not block this member."), "error");
      return;
    }
    setConversations((current) => current.filter((item) => item.otherId !== person.id));
    if (selected?.otherId === person.id) setSelectedId(null);
    setBlockTarget(null);
    notify(`${person.display_name} has been blocked.`);
  };

  const starterResults = starterQuery.trim()
    ? starters.filter((person) =>
        String(person.display_name || "")
          .toLowerCase()
          .includes(starterQuery.trim().toLowerCase()),
      )
    : starters;

  return (
    <div className="messages-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Private conversations"
        title="Messages"
        description="Thoughtful conversations, kept between the two people in them."
        action={
          <Badge tone={unreadTotal ? "rose" : "green"} icon={MessageCircle}>
            {unreadTotal ? `${unreadTotal} unread` : `${conversations.length} conversations`}
          </Badge>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: sending, reporting and blocking update this workspace locally.
        </Notice>
      )}

      <div className="messages-layout">
        <Card className="messages-conversations" padded={false}>
          <div className="messages-conversations-head">
            <div>
              <p className="messages-eyebrow">Inbox</p>
              <h3>Conversations</h3>
            </div>
            <IconButton icon={Plus} label="Start a conversation" onClick={openStarter} />
          </div>
          <div className="messages-search">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search conversations…"
              aria-label="Search conversations"
            />
          </div>
          <div className="messages-conversation-list" role="list" aria-label="Conversations">
            {loading ? (
              [0, 1, 2, 3].map((key) => (
                <Skeleton key={key} className="messages-conversation-skeleton" />
              ))
            ) : visible.length ? (
              visible.map((conversation) => (
                <button
                  type="button"
                  role="listitem"
                  key={conversation.id}
                  className={cx(
                    "messages-conversation-item",
                    selectedId === conversation.id && "messages-conversation-item-active",
                  )}
                  onClick={() => selectConversation(conversation)}
                  aria-current={selectedId === conversation.id ? "true" : undefined}
                >
                  <Avatar
                    name={conversation.person?.display_name}
                    src={conversation.person?.avatar_url}
                    size="md"
                    online={conversation.person?.online}
                    verified={conversation.person?.verified}
                  />
                  <span className="messages-conversation-copy">
                    <span className="messages-conversation-line">
                      <strong>{conversation.person?.display_name || "AMORA member"}</strong>
                      <small>{conversation.lastAt}</small>
                    </span>
                    <span className="messages-conversation-line">
                      <small className="messages-preview">
                        {conversation.messages?.length
                          ? conversation.messages[conversation.messages.length - 1].text
                          : "Say hello"}
                      </small>
                      {conversation.unread > 0 && (
                        <span className="messages-unread-dot" aria-label={`${conversation.unread} unread`}>
                          {conversation.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <EmptyState
                icon={MessageCircle}
                title="No conversations found"
                description={
                  query
                    ? "Try a different name or search term."
                    : "Start a conversation with someone you're connected with."
                }
                action={
                  !query ? (
                    <Button size="sm" variant="glass" icon={Plus} onClick={openStarter}>
                      New conversation
                    </Button>
                  ) : null
                }
              />
            )}
          </div>
          <div className="messages-conversations-foot">
            <ShieldCheck size={14} />
            <span>Your conversations are private to you and the other member.</span>
          </div>
        </Card>

        <Card className="messages-thread" padded={false}>
          {selected ? (
            <>
              <header className="messages-thread-head">
                <div className="messages-thread-person">
                  <Avatar
                    name={selected.person?.display_name}
                    src={selected.person?.avatar_url}
                    size="md"
                    online={selected.person?.online}
                    verified={selected.person?.verified}
                  />
                  <div>
                    <strong>{selected.person?.display_name || "AMORA member"}</strong>
                    <small>
                      {selected.person?.online
                        ? "Online now"
                        : selected.person?.city
                          ? `${selected.person.city} · Recently active`
                          : "Recently active"}
                    </small>
                  </div>
                </div>
                <div className="messages-thread-actions">
                  <IconButton
                    icon={Flag}
                    label="Report this conversation"
                    onClick={() => {
                      setReportReason("");
                      setReportOpen(true);
                    }}
                  />
                  <IconButton
                    icon={Ban}
                    label={`Block ${selected.person?.display_name || "member"}`}
                    onClick={() => setBlockTarget(selected.person)}
                  />
                </div>
              </header>

              <div className="messages-thread-scroll" ref={scrollRef} aria-live="polite">
                {selected.messages?.length ? (
                  selected.messages.map((message, index) => {
                    const previous = selected.messages[index - 1];
                    const showDay = !previous || dayKey(message) !== dayKey(previous);
                    return (
                      <Fragment key={message.id || `${message.time}-${index}`}>
                        {showDay && (
                          <div className="messages-date-separator" role="separator">
                            <span>{dayLabel(message)}</span>
                          </div>
                        )}
                        <div
                          className={cx(
                            "messages-bubble",
                            message.mine && "messages-bubble-mine",
                          )}
                        >
                          <p>{message.text}</p>
                          <small>{message.time}</small>
                        </div>
                      </Fragment>
                    );
                  })
                ) : (
                  <EmptyState
                    className="messages-thread-empty"
                    icon={MessageCircle}
                    title="Start the conversation"
                    description="A simple, genuine hello goes a long way."
                  />
                )}
              </div>

              <form className="messages-composer" onSubmit={sendMessage}>
                <Input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage(event);
                    }
                  }}
                  placeholder={`Message ${selected.person?.display_name || "them"}…`}
                  aria-label="Message"
                  autoComplete="off"
                />
                <Button type="submit" icon={Send} loading={sending} disabled={!draft.trim()}>
                  Send
                </Button>
              </form>
            </>
          ) : (
            <EmptyState
              className="messages-thread-empty"
              icon={MessageCircle}
              title="Choose a conversation"
              description="Select someone on the left, or start a new conversation with a connection."
              action={
                <Button variant="glass" icon={Plus} onClick={openStarter}>
                  Start a conversation
                </Button>
              }
            />
          )}
        </Card>
      </div>

      <Modal
        open={starterOpen}
        onClose={() => setStarterOpen(false)}
        eyebrow="New message"
        title="Start a conversation"
        size="md"
      >
        <Notice tone="info">
          You can message people you&apos;ve connected with. Others can&apos;t reach you here.
        </Notice>
        <SearchInput
          value={starterQuery}
          onChange={setStarterQuery}
          placeholder="Search your connections…"
          aria-label="Search connections"
        />
        <div className="messages-starter-list" role="list">
          {starterResults.length ? (
            starterResults.map((person) => (
              <button
                type="button"
                role="listitem"
                className="messages-starter-item"
                key={person.id}
                onClick={() => startConversation(person)}
                disabled={Boolean(busyAction)}
              >
                <Avatar
                  name={person.display_name}
                  src={person.avatar_url}
                  size="sm"
                  online={person.online}
                  verified={person.verified}
                />
                <span>
                  <strong>{person.display_name}</strong>
                  <small>{person.city || "AMORA member"}</small>
                </span>
                <Plus size={16} />
              </button>
            ))
          ) : (
            <EmptyState
              icon={MessageCircle}
              title="No connections yet"
              description="Connect with someone first, then you can start a private conversation."
              action={
                <Button
                  size="sm"
                  variant="glass"
                  onClick={() => {
                    setStarterOpen(false);
                    setActive("Connections");
                  }}
                >
                  View connections
                </Button>
              }
            />
          )}
        </div>
      </Modal>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        eyebrow="Safety"
        title="Report this conversation"
        footer={
          <>
            <Button variant="text" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button loading={busyAction === "report"} onClick={submitReport}>
              Submit report
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          Reports are reviewed by moderators. Misusing reports is a community violation.
        </Notice>
        <Field label="What should our team know?" hint="Category: message_safety">
          <Textarea
            rows={4}
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            placeholder="Describe what happened…"
          />
        </Field>
      </Modal>

      <Modal
        open={Boolean(blockTarget)}
        onClose={() => setBlockTarget(null)}
        eyebrow="Safety"
        title={`Block ${blockTarget?.display_name || "member"}?`}
        footer={
          <>
            <Button variant="text" onClick={() => setBlockTarget(null)}>
              Cancel
            </Button>
            <Button loading={busyAction === "block"} onClick={confirmBlock}>
              Block member
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          Blocking removes this conversation and prevents this member from contacting you again.
        </Notice>
      </Modal>
    </div>
  );
}

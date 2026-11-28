import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  CreditCard,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Notice,
  SectionHeader,
  Skeleton,
  Tabs,
  cx,
} from "../components/ui";
import { demoNotifications } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const TYPE_META = {
  connection: {
    label: "Connection",
    icon: UsersRound,
    tone: "rose",
    screen: "Connections",
  },
  message: {
    label: "Message",
    icon: MessageCircle,
    tone: "ruby",
    screen: "Messages",
  },
  room: {
    label: "Room",
    icon: Sparkles,
    tone: "gold",
    screen: "Rooms",
  },
  safety: {
    label: "Safety",
    icon: ShieldCheck,
    tone: "green",
    screen: "Safety",
  },
  billing: {
    label: "Billing",
    icon: CreditCard,
    tone: "neutral",
    screen: "Subscription",
  },
};

const FALLBACK_META = {
  label: "Update",
  icon: Bell,
  tone: "neutral",
  screen: "Home",
};

function relativeTime(value) {
  if (!value) return "Recently";
  const raw = String(value);
  if (/^(\d+\s*[smhd])$/i.test(raw) || /^(today|yesterday)$/i.test(raw)) return raw;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return raw;
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "Just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days}d ago`;
}

function normalizeNotification(row = {}, userId) {
  const type = String(row.type || row.category || "update").toLowerCase();
  return {
    id: row.id,
    type: TYPE_META[type] ? type : "update",
    title: row.title || row.heading || "New notification",
    body: row.body || row.description || row.message || "",
    time: relativeTime(row.created_at || row.time),
    created_at: row.created_at || null,
    unread: row.read_at ? false : row.is_read !== false && row.unread !== false,
    link: row.link || row.action_url || null,
    user_id: row.user_id || userId,
  };
}

export default function Notifications({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [notifications, setNotifications] = useState(() =>
    demoMode ? demoNotifications.map((item) => ({ ...item })) : [],
  );
  const [tab, setTab] = useState("all");
  const [loading, setLoading] = useState(!demoMode);
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const userId = session?.user?.id;
  const unreadCount = notifications.filter((item) => item.unread).length;

  useEffect(() => {
    if (demoMode) {
      setNotifications(demoNotifications.map((item) => ({ ...item })));
      setLoading(false);
      return undefined;
    }
    if (!userId) {
      setLoading(false);
      return undefined;
    }

    let live = true;
    setLoading(true);
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) {
          notify(errorMessage(error, "Could not load your notifications."), "error");
          setLoading(false);
          return;
        }
        setNotifications((data || []).map((row) => normalizeNotification(row, userId)));
        setLoading(false);
      });

    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const incoming = normalizeNotification(payload.new || {}, userId);
          setNotifications((current) =>
            current.some((item) => item.id === incoming.id)
              ? current
              : [incoming, ...current],
          );
        },
      )
      .subscribe();

    return () => {
      live = false;
      supabase.removeChannel(channel);
    };
  }, [demoMode, userId, notify]);

  const visible = useMemo(
    () => (tab === "unread" ? notifications.filter((item) => item.unread) : notifications),
    [notifications, tab],
  );

  const markRead = async (item) => {
    if (!item?.id || !item.unread) return;
    setNotifications((current) =>
      current.map((row) => (row.id === item.id ? { ...row, unread: false } : row)),
    );

    if (demoMode) {
      notify("Marked as read in preview.", "info");
      return;
    }
    if (!userId) return;
    setBusyId(item.id);
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", item.id)
      .eq("user_id", userId);
    setBusyId(null);
    if (error) notify(errorMessage(error, "Could not mark this notification as read."), "error");
  };

  const openNotification = async (item) => {
    await markRead(item);
    const meta = TYPE_META[item.type] || FALLBACK_META;
    const screen = meta.screen;
    if (screen && screen !== active) {
      setActive(screen);
      notify(`Opening ${screen.toLowerCase()}…`, "info");
    }
  };

  const markAllRead = async () => {
    if (!notifications.some((item) => item.unread)) {
      notify("Everything is already read.", "info");
      return;
    }
    setNotifications((current) => current.map((item) => ({ ...item, unread: false })));
    if (demoMode) {
      notify("All notifications marked as read in preview.", "info");
      return;
    }
    if (!userId) return;
    setMarkingAll(true);
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .is("read_at", null);
    setMarkingAll(false);
    if (error) {
      notify(errorMessage(error, "Could not mark everything as read."), "error");
      return;
    }
    notify("All notifications marked as read.");
  };

  return (
    <div className="notifications-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Stay in the loop"
        title="Notifications"
        description="Everything that needs your attention, in one quiet place."
        action={
          <Button icon={CheckCheck} onClick={markAllRead} loading={markingAll}>
            Mark all read
          </Button>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: read state is kept locally for this session.
        </Notice>
      )}

      <div className="notifications-toolbar">
        <Tabs
          tabs={[
            { id: "all", label: "All", count: notifications.length },
            { id: "unread", label: "Unread", count: unreadCount },
          ]}
          value={tab}
          onChange={setTab}
          className="notifications-filters"
        />
        <span className="notifications-summary" aria-live="polite">
          {unreadCount ? `${unreadCount} unread` : "You're all caught up"}
        </span>
      </div>

      {loading ? (
        <div className="notifications-list" aria-busy="true">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="notifications-skeleton" />
          ))}
        </div>
      ) : visible.length ? (
        <div className="notifications-list" role="list">
          {visible.map((item) => {
            const meta = TYPE_META[item.type] || FALLBACK_META;
            const Icon = meta.icon;
            return (
              <button
                type="button"
                role="listitem"
                key={item.id}
                className={cx(
                  "notifications-item",
                  `notifications-item-${item.type}`,
                  item.unread && "notifications-item-unread",
                )}
                onClick={() => openNotification(item)}
                disabled={busyId === item.id}
                aria-label={`${item.title}. ${meta.label} notification. ${item.unread ? "Unread" : "Read"}.`}
              >
                <span className={cx("notifications-item-icon", `notifications-icon-${meta.tone}`)}>
                  <Icon size={18} />
                </span>
                <span className="notifications-item-body">
                  <span className="notifications-item-top">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <time>{item.time}</time>
                  </span>
                  <strong>{item.title}</strong>
                  {item.body && <small>{item.body}</small>}
                </span>
                <span className="notifications-item-state">
                  {item.unread ? (
                    <span className="notifications-unread-dot" aria-hidden="true" />
                  ) : (
                    <Check size={15} aria-label="Read" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={tab === "unread" ? CheckCheck : BellRing}
          title={tab === "unread" ? "Nothing unread" : "No notifications yet"}
          description={
            tab === "unread"
              ? "You've caught up with everything. New activity will appear here."
              : "Connections, messages, room invites and account updates will show up here."
          }
          action={
            tab === "unread" ? (
              <Button variant="glass" size="sm" onClick={() => setTab("all")}>
                View all
              </Button>
            ) : null
          }
        />
      )}

      <Card className="notifications-privacy-note" padded>
        <ShieldCheck size={19} />
        <div>
          <strong>Only what matters</strong>
          <p>
            Notifications are tied to your account and never reveal private message content
            outside the app. You control what you share in your privacy settings.
          </p>
        </div>
        <Button variant="text" size="sm" onClick={() => setActive("Safety")}>
          Safety center
        </Button>
      </Card>
    </div>
  );
}

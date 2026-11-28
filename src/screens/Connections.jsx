import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  HeartHandshake,
  MessageCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Notice,
  SearchInput,
  SectionHeader,
  Skeleton,
  Stat,
  Tabs,
  cx,
} from "../components/ui";
import { demoConnections } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const relativeTime = (value) => {
  if (!value) return "Recently";
  const diff = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "Recently";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
};

const mapConnection = (row, userId) => {
  const outgoing = row.requester_id === userId;
  const raw = outgoing ? row.addressee : row.requester;
  return {
    id: row.id,
    direction: row.status === "accepted" ? "connected" : outgoing ? "sent" : "incoming",
    status: row.status,
    at: relativeTime(row.updated_at || row.created_at),
    person: {
      id: raw?.id,
      display_name: raw?.display_name || "AMORA member",
      avatar_url: raw?.avatar_url,
      city: raw?.city,
      verification_status: raw?.verification_status,
      verified: raw?.verification_status === "verified",
      online: Boolean(raw?.show_online_status),
    },
  };
};

const actionMessages = {
  accept: (name) => `${name} is now a connection. Say hello!`,
  decline: (name) => `Request from ${name} was declined.`,
  cancel: (name) => `Your request to ${name} was cancelled.`,
  remove: (name) => `${name} was removed from your connections.`,
};

export default function Connections({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [items, setItems] = useState(() =>
    demoMode ? demoConnections.map((item) => ({ ...item })) : [],
  );
  const [tab, setTab] = useState("incoming");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(!demoMode);

  const userId = session?.user?.id;

  useEffect(() => {
    if (demoMode) {
      setItems(demoConnections.map((item) => ({ ...item })));
      setLoading(false);
      return undefined;
    }
    if (!userId) {
      setLoading(false);
      return undefined;
    }

    let live = true;
    setLoading(true);
    const load = async () => {
      const [linksResult, blocksResult] = await Promise.all([
        supabase
          .from("connections")
          .select(
            "id,requester_id,addressee_id,status,created_at,updated_at," +
              "requester:profiles!connections_requester_id_fkey(id,display_name,avatar_url,city,verification_status,show_online_status)," +
              "addressee:profiles!connections_addressee_id_fkey(id,display_name,avatar_url,city,verification_status,show_online_status)",
          )
          .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
          .neq("status", "removed")
          .order("updated_at", { ascending: false }),
        supabase
          .from("blocks")
          .select("blocker_id,blocked_id")
          .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`),
      ]);

      if (!live) return;
      const errors = [linksResult.error, blocksResult.error].filter(Boolean);
      if (errors.length) notify(errorMessage(errors[0], "Could not load your connections."), "error");

      const blockedIds = new Set();
      (blocksResult.data || []).forEach((row) => {
        blockedIds.add(row.blocker_id === userId ? row.blocked_id : row.blocker_id);
      });
      setItems(
        (linksResult.data || [])
          .map((row) => mapConnection(row, userId))
          .filter((item) => !blockedIds.has(item.person.id)),
      );
      setLoading(false);
    };
    load();
    return () => {
      live = false;
    };
  }, [demoMode, userId, notify]);

  const counts = useMemo(
    () => ({
      incoming: items.filter((item) => item.direction === "incoming").length,
      sent: items.filter((item) => item.direction === "sent").length,
      connected: items.filter((item) => item.direction === "connected").length,
    }),
    [items],
  );

  const visible = useMemo(() => {
    const queryText = query.trim().toLowerCase();
    return items.filter((item) => {
      if (item.direction !== tab) return false;
      if (!queryText) return true;
      return [item.person.display_name, item.person.city]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(queryText);
    });
  }, [items, tab, query]);

  const act = async (item, action) => {
    if (!item) return;
    if (action === "message") {
      setActive("Messages");
      notify(`Opening your conversation with ${item.person.display_name}.`, "info");
      return;
    }

    const name = item.person.display_name;
    if (demoMode) {
      if (action === "accept") {
        setItems((current) =>
          current.map((row) =>
            row.id === item.id
              ? { ...row, direction: "connected", status: "accepted", at: "Just now" }
              : row,
          ),
        );
      } else {
        setItems((current) => current.filter((row) => row.id !== item.id));
      }
      notify(actionMessages[action](name), "success");
      return;
    }
    if (!userId) return;

    setBusyId(item.id);
    try {
      const { error } = await supabase
        .from("connections")
        .update({ status: action === "accept" ? "accepted" : "removed" })
        .eq("id", item.id);
      if (error) {
        notify(errorMessage(error, "Could not update this connection."), "error");
        return;
      }
      if (action === "accept") {
        setItems((current) =>
          current.map((row) =>
            row.id === item.id
              ? { ...row, direction: "connected", status: "accepted", at: "Just now" }
              : row,
          ),
        );
      } else {
        setItems((current) => current.filter((row) => row.id !== item.id));
      }
      notify(actionMessages[action](name), "success");
    } finally {
      setBusyId(null);
    }
  };

  const statusFor = (item) => {
    if (item.direction === "connected") return { label: "Connected", tone: "green" };
    if (item.direction === "sent") return { label: "Awaiting reply", tone: "gold" };
    return { label: "New request", tone: "rose" };
  };

  return (
    <div className="connections-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Your people"
        title="Connections"
        description="Review requests, follow up on introductions, and keep your circle close."
        action={
          <Badge tone="green" icon={HeartHandshake}>
            {counts.connected} connected
          </Badge>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: accepting, declining and removing update this list locally.
        </Notice>
      )}

      <div className="connections-summary" aria-label="Connection summary">
        <Stat label="Incoming requests" value={counts.incoming} icon={Clock3} tone="rose" />
        <Stat label="Sent requests" value={counts.sent} icon={ArrowRight} tone="gold" />
        <Stat label="Connected members" value={counts.connected} icon={HeartHandshake} tone="green" />
      </div>

      <Tabs
        tabs={[
          { id: "incoming", label: "Incoming", count: counts.incoming },
          { id: "sent", label: "Sent", count: counts.sent },
          { id: "connected", label: "Connected", count: counts.connected },
        ]}
        value={tab}
        onChange={setTab}
        className="connections-tabs"
      />

      <div className="connections-toolbar">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search by name or city…"
          className="connections-search"
        />
        <span>
          Showing {visible.length} {visible.length === 1 ? "request" : "requests"}
        </span>
      </div>

      {loading ? (
        <div className="connections-list" aria-busy="true">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="connections-skeleton" />
          ))}
        </div>
      ) : visible.length ? (
        <div className="connections-list">
          {visible.map((item) => {
            const status = statusFor(item);
            return (
              <article
                className={cx(
                  "connections-row",
                  item.direction === "connected" && "connections-row-connected",
                )}
                key={item.id}
              >
                <div className="connections-avatar-wrap">
                  <Avatar
                    name={item.person.display_name}
                    src={item.person.avatar_url}
                    size="lg"
                    online={item.person.online}
                    verified={item.person.verified}
                  />
                </div>
                <div className="connections-info">
                  <div className="connections-info-head">
                    <h3>{item.person.display_name}</h3>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <small>
                    {item.person.city ? `${item.person.city} · ` : ""}
                    {item.at}
                  </small>
                  <p>
                    {item.direction === "incoming"
                      ? "Would like to connect with you."
                      : item.direction === "sent"
                        ? "Your request is waiting for a response."
                        : "You're connected — start a private conversation."}
                  </p>
                </div>
                <div className="connections-actions">
                  {item.direction === "incoming" ? (
                    <>
                      <Button
                        size="sm"
                        icon={Check}
                        loading={busyId === item.id}
                        onClick={() => act(item, "accept")}
                      >
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="glass"
                        icon={X}
                        disabled={busyId === item.id}
                        onClick={() => act(item, "decline")}
                      >
                        Decline
                      </Button>
                    </>
                  ) : null}
                  {item.direction === "sent" ? (
                    <Button
                      size="sm"
                      variant="glass"
                      icon={X}
                      loading={busyId === item.id}
                      onClick={() => act(item, "cancel")}
                    >
                      Cancel
                    </Button>
                  ) : null}
                  {item.direction === "connected" ? (
                    <>
                      <Button size="sm" icon={MessageCircle} onClick={() => act(item, "message")}>
                        Message
                      </Button>
                      <Button
                        size="sm"
                        variant="text"
                        loading={busyId === item.id}
                        onClick={() => act(item, "remove")}
                      >
                        Remove
                      </Button>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={HeartHandshake}
          title={`No ${tab} requests`}
          description={
            tab === "incoming"
              ? "When someone reaches out, their request will appear here."
              : tab === "sent"
                ? "Requests you send will be listed here while they wait for a reply."
                : "Accept a request to start building your connected circle."
          }
          action={
            <Button variant="glass" icon={ArrowRight} onClick={() => setActive("Discover")}>
              Find people
            </Button>
          }
        />
      )}

      <Card className="connections-note" padded>
        <ShieldCheck size={20} />
        <div>
          <strong>Keep your circle safe</strong>
          <p>
            Only accept requests from people you recognise. Report or block any member who
            makes you uncomfortable — you never need to explain yourself.
          </p>
        </div>
        <Button variant="text" size="sm" onClick={() => setActive("Safety")}>
          Safety center
        </Button>
      </Card>
    </div>
  );
}

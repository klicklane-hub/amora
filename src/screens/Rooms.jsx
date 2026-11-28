import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Ban,
  CalendarHeart,
  Check,
  Crown,
  Flag,
  LockKeyhole,
  Mic,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  UserPlus,
  UsersRound,
  Video,
  X,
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
  KeyValue,
  Modal,
  Notice,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
  cx,
} from "../components/ui";
import {
  demoConnections,
  demoProfiles,
  demoRoomMessages,
  demoRooms,
} from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const CAPABILITY_KEYS = {
  chat: ["chat", "allow_chat", "enable_chat"],
  voice: ["voice", "allow_voice", "enable_voice"],
  video: ["video", "allow_video", "enable_video"],
  invites: ["invites", "allow_invites", "enable_invites"],
};

function clockTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function bodyOf(row = {}) {
  const value = row.body ?? row.content ?? row.text ?? row.message ?? "";
  return typeof value === "string" ? value : String(value ?? "");
}

function capability(room, key) {
  if (!room) return false;
  if (typeof room[key] === "boolean") return room[key];
  for (const candidate of CAPABILITY_KEYS[key] || []) {
    if (typeof room[candidate] === "boolean") return room[candidate];
  }
  if (Array.isArray(room.features)) return room.features.includes(key);
  if (room.features && typeof room.features === "object") return Boolean(room.features[key]);
  return false;
}

function roomFromDb(row = {}, userId) {
  const cover = row.cover_url || row.cover_image_url || row.avatar_url || null;
  return {
    id: row.id,
    name: row.name || "AMORA room",
    description: row.description || "A private space for good conversation.",
    status: row.status || "active",
    owner_id: row.owner_id,
    owner: row.owner_id === userId ? "You" : row.owner?.display_name || "AMORA member",
    avatar_url: cover,
    members: row.member_count ?? row.members ?? 0,
    membersDetail: row.members_detail || [],
    chat: capability(row, "chat"),
    voice: capability(row, "voice"),
    video: capability(row, "video"),
    invites: capability(row, "invites"),
    protected: row.is_protected !== false && row.protected !== false,
  };
}

function settingsFromRoom(room) {
  return {
    name: room?.name || "",
    description: room?.description || "",
    status: room?.status || "active",
    chat: capability(room, "chat"),
    voice: capability(room, "voice"),
    video: capability(room, "video"),
    invites: capability(room, "invites"),
    protected: room?.protected !== false,
  };
}

function demoInvitations() {
  const received = demoRooms
    .filter((room) => room.status === "invited")
    .map((room) => ({
      id: `received-${room.id}`,
      direction: "received",
      status: "pending",
      at: "1h",
      room,
      from: room.owner,
    }));
  const sent = demoConnections
    .filter((item) => item.direction === "connected")
    .slice(0, 2)
    .map((item) => ({
      id: `sent-${item.id}`,
      direction: "sent",
      status: "pending",
      at: item.at,
      room: demoRooms[0],
      to: item.person.display_name,
    }));
  return [...received, ...sent];
}

function demoPendingInvites() {
  return demoConnections
    .filter((item) => item.direction === "sent")
    .map((item) => ({
      id: `pending-${item.id}`,
      person: item.person,
      status: "pending",
      expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    }));
}

function CapabilityBadges({ room, className }) {
  const items = [
    { key: "chat", label: "Chat", icon: Send },
    { key: "voice", label: "Voice", icon: Mic },
    { key: "video", label: "Video", icon: Video },
    { key: "invites", label: "Invites", icon: UserPlus },
  ];
  const active = items.filter((item) => capability(room, item.key));
  return (
    <div className={cx("rooms-capabilities", className)} aria-label="Room capabilities">
      {active.length ? (
        active.map(({ key, label, icon: Icon }) => (
          <Badge key={key} tone="neutral" icon={Icon}>
            {label}
          </Badge>
        ))
      ) : (
        <Badge tone="neutral">Standard access</Badge>
      )}
    </div>
  );
}

export default function Rooms({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [rooms, setRooms] = useState(() =>
    demoMode ? demoRooms.map((room) => ({ ...room })) : [],
  );
  const [ownedRoom, setOwnedRoom] = useState(() =>
    demoMode ? demoRooms.find((room) => room.status === "active") || null : null,
  );
  const [invitations, setInvitations] = useState(() =>
    demoMode ? demoInvitations() : [],
  );
  const [pendingInvites, setPendingInvites] = useState(() =>
    demoMode ? demoPendingInvites() : [],
  );
  const [overlayRoomId, setOverlayRoomId] = useState(null);
  const [chatMessages, setChatMessages] = useState(() =>
    demoMode ? demoRoomMessages.map((row) => ({ ...row })) : [],
  );
  const [chatDraft, setChatDraft] = useState("");
  const [presence, setPresence] = useState([]);
  const [inviteQuery, setInviteQuery] = useState("");
  const [inviteResults, setInviteResults] = useState([]);
  const [settings, setSettings] = useState(() =>
    settingsFromRoom(demoRooms.find((room) => room.status === "active")),
  );
  const [createForm, setCreateForm] = useState({ name: "", description: "" });
  const [invitationTab, setInvitationTab] = useState("received");
  const [loading, setLoading] = useState(!demoMode);
  const [busyAction, setBusyAction] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [blockTarget, setBlockTarget] = useState(null);
  const chatScrollRef = useRef(null);

  const userId = session?.user?.id;

  const overlayRoom = useMemo(() => {
    if (!overlayRoomId) return null;
    return (
      rooms.find((room) => room.id === overlayRoomId) ||
      (ownedRoom?.id === overlayRoomId ? ownedRoom : null) ||
      invitations.map((item) => item.room).find((room) => room?.id === overlayRoomId) ||
      null
    );
  }, [overlayRoomId, rooms, ownedRoom, invitations]);

  useEffect(() => {
    if (!chatScrollRef.current) return;
    chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [chatMessages.length, overlayRoomId]);

  const loadRoomChat = async (roomId) => {
    if (!roomId || demoMode) return;
    const { data, error } = await supabase
      .from("room_messages")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });
    if (error) {
      notify(errorMessage(error, "Could not load the room conversation."), "error");
      return;
    }
    setChatMessages(
      (data || []).map((row) => ({
        id: row.id,
        mine: row.user_id === userId,
        name: row.user_id === userId ? "You" : "Member",
        text: bodyOf(row),
        time: clockTime(row.created_at),
        created_at: row.created_at,
      })),
    );
  };

  const loadPresence = async (roomId) => {
    if (!roomId || demoMode) return;
    const { data, error } = await supabase
      .from("room_presence")
      .select("user_id,last_seen_at,profiles(*)")
      .eq("room_id", roomId);
    if (error) {
      const fallback = await supabase
        .from("room_presence")
        .select("user_id,last_seen_at")
        .eq("room_id", roomId);
      if (fallback.error) return;
      setPresence(fallback.data || []);
      return;
    }
    setPresence(data || []);
  };

  const loadPendingInvites = async (roomId) => {
    if (!roomId || demoMode) return;
    const { data, error } = await supabase
      .from("room_invitations")
      .select("id,invitee_id,status,expires_at,profiles(*)")
      .eq("room_id", roomId)
      .eq("status", "pending");
    if (error) {
      notify(errorMessage(error, "Could not load pending invitations."), "error");
      return;
    }
    setPendingInvites(
      (data || []).map((row) => ({
        id: row.id,
        person: {
          id: row.invitee_id,
          display_name: row.profiles?.display_name || "AMORA member",
          avatar_url: row.profiles?.avatar_url,
        },
        status: row.status,
        expires_at: row.expires_at,
      })),
    );
  };

  useEffect(() => {
    if (demoMode) {
      const owned = demoRooms.find((room) => room.status === "active") || null;
      setRooms(demoRooms.map((room) => ({ ...room })));
      setOwnedRoom(owned);
      setSettings(settingsFromRoom(owned));
      setInvitations(demoInvitations());
      setPendingInvites(demoPendingInvites());
      setChatMessages(demoRoomMessages.map((row) => ({ ...row })));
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
      if (active === "Invitations" || active === "Rooms") {
        const [receivedResult, sentResult] = await Promise.all([
          supabase
            .from("room_invitations")
            .select("id,room_id,inviter_id,invitee_id,status,expires_at,created_at,rooms(*)")
            .eq("invitee_id", userId)
            .order("created_at", { ascending: false }),
          supabase
            .from("room_invitations")
            .select("id,room_id,inviter_id,invitee_id,status,expires_at,created_at,rooms(*)")
            .eq("inviter_id", userId)
            .order("created_at", { ascending: false }),
        ]);
        if (!live) return;
        const errors = [receivedResult.error, sentResult.error].filter(Boolean);
        if (errors.length)
          notify(errorMessage(errors[0], "Could not load your invitations."), "error");

        const decorate = (row, direction) => ({
          id: row.id,
          direction,
          status: row.status || "pending",
          at: row.created_at ? clockTime(row.created_at) : "Recently",
          expires_at: row.expires_at,
          from: direction === "received" ? "Room owner" : "You",
          to: direction === "sent" ? "Invited member" : "",
          room: roomFromDb(row.rooms || {}, userId),
        });
        const nextInvitations = [
          ...(receivedResult.data || []).map((row) => decorate(row, "received")),
          ...(sentResult.data || []).map((row) => decorate(row, "sent")),
        ];
        setInvitations(nextInvitations);

        if (active === "Rooms") {
          const { data: ownedData, error: ownedError } = await supabase
            .from("rooms")
            .select("*")
            .eq("owner_id", userId)
            .eq("status", "active");
          if (!live) return;
          if (ownedError) notify(errorMessage(ownedError, "Could not load your rooms."), "error");
          const owned = (ownedData || []).map((row) => roomFromDb(row, userId));
          const invited = nextInvitations
            .filter((item) => item.direction === "received" && item.room?.id)
            .map((item) => ({ ...item.room, status: item.status }));
          setRooms([...owned, ...invited]);
          setOwnedRoom(owned[0] || null);
        }
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("rooms")
        .select("*")
        .eq("owner_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (!live) return;
      if (error) notify(errorMessage(error, "Could not load your room."), "error");
      const room = data ? roomFromDb(data, userId) : null;
      setOwnedRoom(room);
      setSettings(settingsFromRoom(room));
      setLoading(false);
    };

    load();
    return () => {
      live = false;
    };
  }, [demoMode, userId, active, notify]);

  useEffect(() => {
    if (!overlayRoomId || demoMode || !userId) return undefined;
    loadRoomChat(overlayRoomId);
    loadPresence(overlayRoomId);
    loadPendingInvites(overlayRoomId);

    let stopped = false;
    const beat = () =>
      supabase
        .from("room_presence")
        .upsert(
          {
            room_id: overlayRoomId,
            user_id: userId,
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: "room_id,user_id" },
        )
        .then(({ error }) => {
          if (error && !stopped)
            notify(errorMessage(error, "Could not announce your presence."), "error");
        });
    beat();
    const timer = setInterval(beat, 60_000);

    const channel = supabase
      .channel(`room-presence-${overlayRoomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_presence",
          filter: `room_id=eq.${overlayRoomId}`,
        },
        () => loadPresence(overlayRoomId),
      )
      .subscribe();

    return () => {
      stopped = true;
      clearInterval(timer);
      supabase.removeChannel(channel);
      supabase
        .from("room_presence")
        .delete()
        .eq("room_id", overlayRoomId)
        .eq("user_id", userId)
        .then(({ error }) => {
          if (error) notify(errorMessage(error, "Could not clear your presence."), "error");
        });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlayRoomId, demoMode, userId]);

  useEffect(() => {
    if (!overlayRoomId || demoMode || !userId) return undefined;
    const channel = supabase
      .channel(`room-chat-${overlayRoomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "room_messages",
          filter: `room_id=eq.${overlayRoomId}`,
        },
        (payload) => {
          const row = payload.new || {};
          const incoming = {
            id: row.id,
            mine: row.user_id === userId,
            name: row.user_id === userId ? "You" : "Member",
            text: bodyOf(row),
            time: clockTime(row.created_at),
            created_at: row.created_at,
          };
          setChatMessages((current) =>
            current.some((item) => item.id === incoming.id) ? current : [...current, incoming],
          );
        },
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [overlayRoomId, demoMode, userId]);

  useEffect(() => {
    const needle = inviteQuery.trim().toLowerCase();
    if (!needle || !overlayRoom) {
      setInviteResults([]);
      return undefined;
    }
    if (demoMode) {
      setInviteResults(
        demoProfiles.filter((person) =>
          String(person.display_name || "").toLowerCase().includes(needle),
        ),
      );
      return undefined;
    }
    if (!userId) return undefined;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from("discoverable_profiles")
        .select("id,display_name,avatar_url,city,verification_status")
        .neq("id", userId)
        .ilike("display_name", `%${needle}%`)
        .limit(8);
      if (error) {
        notify(errorMessage(error, "Could not search for members."), "error");
        return;
      }
      setInviteResults(data || []);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteQuery, overlayRoomId, demoMode, userId]);

  const openRoom = (room) => {
    if (!room?.id) return;
    setOverlayRoomId(room.id);
    setChatDraft("");
    setInviteQuery("");
    if (demoMode) {
      setChatMessages(demoRoomMessages.map((row) => ({ ...row })));
      setPresence((room.membersDetail || []).map((person) => ({ user_id: person.id, profiles: person })));
      setPendingInvites(demoPendingInvites());
    } else {
      setChatMessages([]);
      setPresence([]);
      setPendingInvites([]);
    }
  };

  const closeRoom = () => {
    setOverlayRoomId(null);
    setInviteQuery("");
    setChatDraft("");
  };

  const sendRoomMessage = async (event) => {
    event?.preventDefault?.();
    const text = chatDraft.trim();
    if (!text || !overlayRoom) return;
    if (demoMode) {
      setChatMessages((current) => [
        ...current,
        {
          id: `local-${Date.now()}`,
          from: "me",
          name: "You",
          text,
          time: clockTime(new Date().toISOString()),
        },
      ]);
      setChatDraft("");
      notify("Message shared with the room in preview.", "info");
      return;
    }
    if (!userId) return;
    setBusyAction("room-message");
    const candidates = [
      { room_id: overlayRoom.id, user_id: userId, body: text },
      { room_id: overlayRoom.id, user_id: userId, content: text },
      { room_id: overlayRoom.id, user_id: userId, text },
    ];
    let sent = false;
    for (const payload of candidates) {
      const { error } = await supabase.from("room_messages").insert(payload);
      if (!error) {
        sent = true;
        break;
      }
      if (!/column|schema cache/i.test(error.message || "")) {
        notify(errorMessage(error, "Could not send that message."), "error");
        setBusyAction(null);
        return;
      }
    }
    setBusyAction(null);
    if (!sent) {
      notify("This room cannot accept messages right now.", "error");
      return;
    }
    setChatDraft("");
    await loadRoomChat(overlayRoom.id);
  };

  const invitePerson = async (person) => {
    if (!person?.id || !overlayRoom) return;
    const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    if (demoMode) {
      setPendingInvites((current) => [
        ...current.filter((item) => item.person?.id !== person.id),
        { id: `local-invite-${person.id}`, person, status: "pending", expires_at: expiresAt },
      ]);
      setInviteQuery("");
      notify(`${person.display_name} was invited for 7 days in preview.`);
      return;
    }
    if (!userId) return;
    setBusyAction(`invite-${person.id}`);
    const { data, error } = await supabase
      .from("room_invitations")
      .insert({
        room_id: overlayRoom.id,
        inviter_id: userId,
        invitee_id: person.id,
        expires_at: expiresAt,
      })
      .select("id,status,expires_at")
      .maybeSingle();
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not send that invitation."), "error");
      return;
    }
    setPendingInvites((current) => [
      ...current.filter((item) => item.person?.id !== person.id),
      {
        id: data?.id || `invite-${person.id}`,
        person,
        status: data?.status || "pending",
        expires_at: data?.expires_at || expiresAt,
      },
    ]);
    setInviteQuery("");
    notify(`${person.display_name} was invited to ${overlayRoom.name} for 7 days.`);
  };

  const revokeInvite = async (invite) => {
    if (demoMode) {
      setPendingInvites((current) => current.filter((item) => item.id !== invite.id));
      notify("Invitation revoked in preview.", "info");
      return;
    }
    setBusyAction(`revoke-${invite.id}`);
    const { error } = await supabase
      .from("room_invitations")
      .update({ status: "revoked" })
      .eq("id", invite.id);
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not revoke that invitation."), "error");
      return;
    }
    setPendingInvites((current) => current.filter((item) => item.id !== invite.id));
    notify("Invitation revoked.", "info");
  };

  const actOnInvitation = async (invite, action) => {
    if (demoMode) {
      setInvitations((current) =>
        current.map((item) =>
          item.id === invite.id
            ? { ...item, status: action === "accept" ? "accepted" : "declined" }
            : item,
        ),
      );
      notify(
        action === "accept"
          ? `You joined ${invite.room?.name || "the room"}.`
          : "Invitation declined.",
        action === "accept" ? "success" : "info",
      );
      return;
    }
    setBusyAction(`${action}-${invite.id}`);
    const { error } = await supabase
      .from("room_invitations")
      .update({ status: action === "accept" ? "accepted" : "declined" })
      .eq("id", invite.id);
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not update that invitation."), "error");
      return;
    }
    setInvitations((current) =>
      current.map((item) =>
        item.id === invite.id
          ? { ...item, status: action === "accept" ? "accepted" : "declined" }
          : item,
      ),
    );
    notify(
      action === "accept" ? "Invitation accepted. Welcome to the room." : "Invitation declined.",
      action === "accept" ? "success" : "info",
    );
  };

  const createRoom = async (event) => {
    event?.preventDefault?.();
    const name = createForm.name.trim();
    if (!name) {
      notify("Give your room a name first.", "error");
      return;
    }
    if (demoMode) {
      notify("Room creation is available when live accounts are enabled.", "info");
      return;
    }
    if (!userId) return;
    setBusyAction("create-room");
    const { data, error } = await supabase
      .from("rooms")
      .insert({ owner_id: userId, name, description: createForm.description.trim(), status: "active" })
      .select("*")
      .maybeSingle();
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not create your room."), "error");
      return;
    }
    const room = roomFromDb(data || {}, userId);
    setOwnedRoom(room);
    setSettings(settingsFromRoom(room));
    setCreateForm({ name: "", description: "" });
    notify(`${room.name} is ready. Invite someone you trust.`);
  };

  const saveSettings = async (event) => {
    event?.preventDefault?.();
    if (demoMode) {
      notify("Room settings are read-only in preview mode.", "info");
      return;
    }
    if (!ownedRoom?.id || !userId) {
      notify("Create a room before changing its settings.", "error");
      return;
    }
    setBusyAction("save-settings");
    const { data, error } = await supabase
      .from("rooms")
      .update({
        name: settings.name.trim() || ownedRoom.name,
        description: settings.description.trim(),
        status: settings.status || "active",
      })
      .eq("id", ownedRoom.id)
      .select("*")
      .maybeSingle();
    if (error) {
      setBusyAction(null);
      notify(errorMessage(error, "Could not save your room settings."), "error");
      return;
    }
    const capabilityResult = await supabase
      .from("rooms")
      .update({
        chat: settings.chat,
        voice: settings.voice,
        video: settings.video,
        invites: settings.invites,
      })
      .eq("id", ownedRoom.id);
    setBusyAction(null);
    if (capabilityResult.error && !/column|schema cache/i.test(capabilityResult.error.message || "")) {
      notify(errorMessage(capabilityResult.error, "Could not save room capabilities."), "error");
      return;
    }
    const room = roomFromDb(data || {}, userId);
    setOwnedRoom(room);
    setSettings(settingsFromRoom(room));
    notify("Room settings saved.");
  };

  const startRoomCall = async (type) => {
    if (!overlayRoom || !userId) return;
    if (demoMode) {
      notify(`${type === "video" ? "Video" : "Voice"} call started in preview.`, "info");
      return;
    }
    setBusyAction(`call-${type}`);
    const candidates = [
      { room_id: overlayRoom.id, call_type: type },
      { p_room_id: overlayRoom.id, call_type: type },
      { roomId: overlayRoom.id, type },
    ];
    let ok = false;
    for (const args of candidates) {
      const { error } = await supabase.rpc("start_room_call", args);
      if (!error) {
        ok = true;
        break;
      }
      if (!/parameter|argument|function/i.test(error.message || "")) {
        notify(errorMessage(error, "Could not start the room call."), "error");
        setBusyAction(null);
        return;
      }
    }
    setBusyAction(null);
    if (ok) notify(`Room ${type} call started. Open Calls to join.`, "info");
    else notify("The room call could not be started.", "error");
  };

  const submitReport = async () => {
    if (!reportTarget) return;
    if (demoMode) {
      setReportTarget(null);
      setReportReason("");
      notify("Room safety report received in preview.");
      return;
    }
    if (!userId) return;
    setBusyAction("room-report");
    const { error } = await supabase.from("reports").insert({
      reporter_id: userId,
      reported_id: reportTarget.id || ownedRoom?.owner_id,
      category: "room_safety",
      description: reportReason.trim() || "Room safety concern",
    });
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not submit your report."), "error");
      return;
    }
    setReportTarget(null);
    setReportReason("");
    notify("Report submitted. Thank you for keeping AMORA safe.");
  };

  const confirmBlock = async () => {
    if (!blockTarget) return;
    if (demoMode) {
      setBlockTarget(null);
      notify(`${blockTarget.display_name} was blocked in preview.`, "info");
      return;
    }
    if (!userId) return;
    setBusyAction("room-block");
    const { error } = await supabase
      .from("blocks")
      .insert({ blocker_id: userId, blocked_id: blockTarget.id });
    setBusyAction(null);
    if (error) {
      notify(errorMessage(error, "Could not block this member."), "error");
      return;
    }
    setPresence((current) => current.filter((row) => row.user_id !== blockTarget.id));
    setBlockTarget(null);
    notify(`${blockTarget.display_name} has been blocked.`);
  };

  const visibleInvitations = invitations.filter(
    (invite) => invite.direction === invitationTab,
  );
  const roomMembers = overlayRoom
    ? overlayRoom.membersDetail?.length
      ? overlayRoom.membersDetail
      : presence.map((row) => ({
          id: row.user_id,
          display_name:
            row.user_id === userId
              ? "You"
              : row.profiles?.display_name || "AMORA member",
          avatar_url: row.profiles?.avatar_url,
        }))
    : [];

  const renderRoomCard = (room) => (
    <Card className="rooms-card" padded={false} key={room.id}>
      <div
        className="rooms-card-cover"
        role="img"
        aria-label={`Cover image for ${room.name}`}
        style={room.avatar_url ? { backgroundImage: `url(${room.avatar_url})` } : undefined}
      >
        <Badge tone={room.status === "active" ? "green" : "gold"}>
          {room.status === "active" ? "Active room" : "Invitation"}
        </Badge>
        <span className="rooms-card-cover-label">
          <LockKeyhole size={13} /> Private
        </span>
      </div>
      <div className="rooms-card-body">
        <div className="rooms-card-top">
          <h3>{room.name}</h3>
          <small>Hosted by {room.owner}</small>
        </div>
        <p className="rooms-card-description">{room.description}</p>
        <CapabilityBadges room={room} />
        <div className="rooms-card-members">
          <div className="rooms-card-avatars" aria-hidden="true">
            {(room.membersDetail || []).slice(0, 4).map((person) => (
              <Avatar key={person.id} name={person.display_name} src={person.avatar_url} size="sm" />
            ))}
            {!(room.membersDetail || []).length && room.members ? (
              <Avatar name={`${room.members} members`} size="sm" />
            ) : null}
          </div>
          <small>
            <UsersRound size={13} /> {room.members || room.membersDetail?.length || 0} members
          </small>
        </div>
        <div className="rooms-card-actions">
          <Button
            size="sm"
            icon={ArrowRight}
            onClick={() => openRoom(room)}
          >
            {room.owner === "You" ? "Enter room" : "Open invitation"}
          </Button>
          {room.owner === "You" ? (
            <Button
              size="sm"
              variant="text"
              icon={Settings2}
              onClick={() => setActive("Room Settings")}
            >
              Settings
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );

  return (
    <div className="rooms-screen" data-screen={active}>
      {active === "Rooms" && (
        <>
          <SectionHeader
            eyebrow="Invite-only spaces"
            title="Rooms"
            description="Private spaces for the people you trust — conversation, voice and video in one calm place."
            action={
              <Button icon={Plus} onClick={() => setActive("My Room")}>
                Create a room
              </Button>
            }
          />
          {demoMode && (
            <Notice tone="info">
              Preview mode: room chat and invitations are local; room content stays read-only.
            </Notice>
          )}
          {!demoMode && !isPremium && (
            <Notice tone="warning">
              Room ownership is a Premium benefit.{" "}
              <button type="button" onClick={() => setActive("Subscription")}>
                See plans
              </button>
            </Notice>
          )}
          {loading ? (
            <div className="rooms-loading" aria-busy="true">
              {[0, 1].map((key) => (
                <Skeleton key={key} className="rooms-skeleton-card" />
              ))}
            </div>
          ) : rooms.length ? (
            <div className="rooms-grid">{rooms.map(renderRoomCard)}</div>
          ) : (
            <EmptyState
              icon={CalendarHeart}
              title="No rooms yet"
              description="Create your own room, or accept an invitation to someone else's."
              action={
                <Button icon={Plus} onClick={() => setActive("My Room")}>
                  Create a room
                </Button>
              }
            />
          )}
          <Card className="rooms-access-note" padded>
            <ShieldCheck size={19} />
            <div>
              <strong>Privacy comes first</strong>
              <p>
                Rooms are invite-only. Members agree to keep everything shared inside them
                private, and you can revoke an invitation at any time.
              </p>
            </div>
            <Button
              variant="text"
              size="sm"
              onClick={() => setActive("Invitations")}
            >
              View invitations
            </Button>
          </Card>
        </>
      )}

      {active === "My Room" && (
        <>
          <SectionHeader
            eyebrow="Your private space"
            title="My Room"
            description="Set the tone, choose the capabilities, and invite people you actually want to talk to."
            action={
              ownedRoom ? (
                <Button icon={Settings2} onClick={() => setActive("Room Settings")}>
                  Room settings
                </Button>
              ) : null
            }
          />
          {demoMode && (
            <Notice tone="info">Preview mode: room creation and settings are read-only.</Notice>
          )}
          {loading ? (
            <Skeleton className="rooms-skeleton-card" />
          ) : ownedRoom ? (
            <div className="rooms-owner-grid">
              <Card className="rooms-owner-hero" padded={false}>
                <div
                  className="rooms-owner-cover"
                  role="img"
                  aria-label={`Cover image for ${ownedRoom.name}`}
                  style={
                    ownedRoom.avatar_url
                      ? { backgroundImage: `url(${ownedRoom.avatar_url})` }
                      : undefined
                  }
                >
                  <Badge tone="green" icon={LockKeyhole}>
                    Active · Invite only
                  </Badge>
                </div>
                <div className="rooms-owner-body">
                  <h3>{ownedRoom.name}</h3>
                  <p>{ownedRoom.description}</p>
                  <CapabilityBadges room={ownedRoom} />
                  <div className="rooms-owner-actions">
                    <Button icon={ArrowRight} onClick={() => openRoom(ownedRoom)}>
                      Enter room
                    </Button>
                    <Button variant="glass" icon={UserPlus} onClick={() => setActive("Invitations")}>
                      Invitations
                    </Button>
                  </div>
                </div>
              </Card>
              <Card className="rooms-owner-details" padded>
                <div className="rooms-owner-details-head">
                  <UsersRound size={19} />
                  <h3>Room at a glance</h3>
                </div>
                <KeyValue label="Members" value={ownedRoom.members || ownedRoom.membersDetail?.length || 0} />
                <KeyValue label="Chat" value={capability(ownedRoom, "chat") ? "Enabled" : "Off"} />
                <KeyValue label="Voice" value={capability(ownedRoom, "voice") ? "Enabled" : "Off"} />
                <KeyValue label="Video" value={capability(ownedRoom, "video") ? "Enabled" : "Off"} />
                <KeyValue label="Invitations" value={capability(ownedRoom, "invites") ? "Members can invite" : "Host only"} />
                <div className="rooms-owner-members">
                  <small>Members inside</small>
                  <div className="rooms-member-list" role="list">
                    {(ownedRoom.membersDetail || []).length ? (
                      ownedRoom.membersDetail.map((person) => (
                        <div className="rooms-member-row" role="listitem" key={person.id}>
                          <Avatar name={person.display_name} src={person.avatar_url} size="sm" />
                          <span>{person.display_name}</span>
                        </div>
                      ))
                    ) : (
                      <small>No member details available.</small>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          ) : (
            <Card className="rooms-create-card" padded>
              <div className="rooms-create-icon">
                <Crown size={22} />
              </div>
              <h3>Create your private room</h3>
              <p>
                One room per premium member. Name it, describe it, and invite people when
                you&apos;re ready.
              </p>
              <form className="rooms-create-form" onSubmit={createRoom}>
                <Field label="Room name">
                  <Input
                    value={createForm.name}
                    onChange={(event) =>
                      setCreateForm((current) => ({ ...current, name: event.target.value }))
                    }
                    placeholder="e.g. The Velvet Room"
                    disabled={demoMode}
                  />
                </Field>
                <Field label="Description" hint="A sentence about the feeling of this room.">
                  <Textarea
                    rows={3}
                    value={createForm.description}
                    onChange={(event) =>
                      setCreateForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    placeholder="What makes this room feel like yours?"
                    disabled={demoMode}
                  />
                </Field>
                <Button type="submit" icon={Plus} loading={busyAction === "create-room"} disabled={demoMode}>
                  Create room
                </Button>
              </form>
            </Card>
          )}
        </>
      )}

      {active === "Room Settings" && (
        <>
          <SectionHeader
            eyebrow="Host controls"
            title="Room Settings"
            description="Shape how your room looks, who can do what, and when it is open."
            action={
              <Button variant="glass" icon={ArrowRight} onClick={() => setActive("My Room")}>
                Back to My Room
              </Button>
            }
          />
          {demoMode && (
            <Notice tone="info">Preview mode: these controls are read-only.</Notice>
          )}
          <form className="rooms-settings-form" onSubmit={saveSettings}>
            <Card className="rooms-settings-general" padded>
              <h3>General</h3>
              <Field label="Room name">
                <Input
                  value={settings.name}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, name: event.target.value }))
                  }
                  disabled={demoMode}
                />
              </Field>
              <Field label="Description">
                <Textarea
                  rows={4}
                  value={settings.description}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, description: event.target.value }))
                  }
                  disabled={demoMode}
                />
              </Field>
              <Field label="Status">
                <Select
                  value={settings.status}
                  onChange={(event) =>
                    setSettings((current) => ({ ...current, status: event.target.value }))
                  }
                  disabled={demoMode}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="closed">Closed</option>
                </Select>
              </Field>
            </Card>
            <Card className="rooms-settings-capabilities" padded>
              <h3>Capabilities</h3>
              <Toggle
                label="Room chat"
                description="Members can write to each other here."
                checked={settings.chat}
                onChange={(checked) => setSettings((current) => ({ ...current, chat: checked }))}
                disabled={demoMode}
              />
              <Toggle
                label="Voice calls"
                description="Start a voice room call with everyone inside."
                checked={settings.voice}
                onChange={(checked) => setSettings((current) => ({ ...current, voice: checked }))}
                disabled={demoMode}
              />
              <Toggle
                label="Video calls"
                description="Allow face-to-face conversation in the room."
                checked={settings.video}
                onChange={(checked) => setSettings((current) => ({ ...current, video: checked }))}
                disabled={demoMode}
              />
              <Toggle
                label="Member invitations"
                description="Let members invite people they trust."
                checked={settings.invites}
                onChange={(checked) => setSettings((current) => ({ ...current, invites: checked }))}
                disabled={demoMode}
              />
              <Toggle
                label="Privacy shield"
                description="Obscure room content when the app is not visible."
                checked={settings.protected}
                onChange={(checked) => setSettings((current) => ({ ...current, protected: checked }))}
                disabled={demoMode}
              />
            </Card>
            <div className="rooms-settings-actions">
              <Button type="submit" icon={Check} loading={busyAction === "save-settings"} disabled={demoMode}>
                Save changes
              </Button>
            </div>
          </form>
        </>
      )}

      {active === "Invitations" && (
        <>
          <SectionHeader
            eyebrow="Your circle"
            title="Invitations"
            description="Track the people you've invited and the rooms that invited you. Invitations last 7 days."
            action={
              <Button variant="glass" icon={ArrowRight} onClick={() => setActive("Rooms")}>
                Browse rooms
              </Button>
            }
          />
          {demoMode && (
            <Notice tone="info">
              Preview mode: accepting, declining and revoking invitations update this list locally.
            </Notice>
          )}
          <Tabs
            tabs={[
              {
                id: "received",
                label: "Received",
                count: invitations.filter((item) => item.direction === "received").length,
              },
              {
                id: "sent",
                label: "Sent",
                count: invitations.filter((item) => item.direction === "sent").length,
              },
            ]}
            value={invitationTab}
            onChange={setInvitationTab}
            className="rooms-invitation-tabs"
          />
          {loading ? (
            <div className="rooms-invitations-list" aria-busy="true">
              <Skeleton className="rooms-skeleton-row" />
              <Skeleton className="rooms-skeleton-row" />
            </div>
          ) : visibleInvitations.length ? (
            <div className="rooms-invitations-list" role="list">
              {visibleInvitations.map((invite) => (
                <Card className="rooms-invitation-row" padded key={invite.id} role="listitem">
                  <div className="rooms-invitation-info">
                    <div className="rooms-invitation-icon">
                      <CalendarHeart size={19} />
                    </div>
                    <div>
                      <h3>{invite.room?.name || "Private room"}</h3>
                      <small>
                        {invite.direction === "received"
                          ? `Invited by ${invite.from || "the host"}`
                          : `Sent to ${invite.to || "a member"}`}{" "}
                        · {invite.at}
                      </small>
                      <p>{invite.room?.description}</p>
                    </div>
                  </div>
                  <div className="rooms-invitation-actions">
                    <Badge tone={invite.status === "pending" ? "gold" : "green"}>
                      {invite.status}
                    </Badge>
                    {invite.direction === "received" && invite.status === "pending" ? (
                      <>
                        <Button
                          size="sm"
                          icon={Check}
                          loading={busyAction === `accept-${invite.id}`}
                          onClick={() => actOnInvitation(invite, "accept")}
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          icon={X}
                          disabled={Boolean(busyAction)}
                          onClick={() => actOnInvitation(invite, "decline")}
                        >
                          Decline
                        </Button>
                      </>
                    ) : null}
                    {invite.direction === "sent" && invite.status === "pending" ? (
                      <Button
                        size="sm"
                        variant="glass"
                        icon={X}
                        loading={busyAction === `revoke-${invite.id}`}
                        onClick={() => revokeInvite(invite)}
                      >
                        Revoke
                      </Button>
                    ) : null}
                    {invite.room?.id ? (
                      <Button
                        size="sm"
                        variant="text"
                        icon={ArrowRight}
                        onClick={() => openRoom(invite.room)}
                      >
                        View
                      </Button>
                    ) : null}
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CalendarHeart}
              title={`No ${invitationTab} invitations`}
              description={
                invitationTab === "received"
                  ? "When someone invites you to their room, it will appear here."
                  : "Invite someone from inside your room and track it here."
              }
            />
          )}
        </>
      )}

      <Modal
        open={Boolean(overlayRoom)}
        onClose={closeRoom}
        eyebrow="Invite-only room"
        title={overlayRoom?.name || "Private room"}
        size="xl"
      >
        {overlayRoom ? (
          <div className={cx("rooms-overlay", overlayRoom.protected !== false && "rooms-overlay-protected")}>
            {overlayRoom.protected !== false && (
              <div className="rooms-overlay-watermark" aria-hidden="true">
                <span>AMORA</span>
                <span>Private room</span>
                <span>Keep it here</span>
              </div>
            )}
            <Notice tone="warning">
              This is a private room. Everything shared here stays between its members —
              please don&apos;t screenshot, record or forward it.
            </Notice>

            <header className="rooms-overlay-head">
              <div>
                <Badge tone="green" icon={LockKeyhole}>
                  {overlayRoom.status === "active" ? "Active room" : overlayRoom.status}
                </Badge>
                <p>{overlayRoom.description}</p>
              </div>
              <CapabilityBadges room={overlayRoom} />
            </header>

            <div className="rooms-overlay-grid">
              <section className="rooms-chat" aria-label="Room conversation">
                <div className="rooms-chat-head">
                  <h3>Room conversation</h3>
                  <small>
                    <UsersRound size={13} /> {roomMembers.length || overlayRoom.members || 0} inside
                  </small>
                </div>
                <div className="rooms-chat-scroll" ref={chatScrollRef} aria-live="polite">
                  {chatMessages.length ? (
                    chatMessages.map((message) => (
                      <article
                        className={cx(
                          "rooms-chat-message",
                          message.mine && "rooms-chat-message-mine",
                        )}
                        key={message.id || `${message.time}-${message.text}`}
                      >
                        <div className="rooms-chat-message-head">
                          <strong>{message.name || "Member"}</strong>
                          <small>{message.time}</small>
                        </div>
                        <p>{message.text}</p>
                      </article>
                    ))
                  ) : (
                    <EmptyState
                      icon={Send}
                      title="Quiet for now"
                      description="Say something kind to get the room talking."
                    />
                  )}
                </div>
                <form className="rooms-composer" onSubmit={sendRoomMessage}>
                  <Input
                    value={chatDraft}
                    onChange={(event) => setChatDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        sendRoomMessage(event);
                      }
                    }}
                    placeholder="Write to the room…"
                    aria-label="Room message"
                    autoComplete="off"
                  />
                  <Button type="submit" icon={Send} loading={busyAction === "room-message"} disabled={!chatDraft.trim()}>
                    Send
                  </Button>
                </form>
              </section>

              <aside className="rooms-sidebar" aria-label="Room members and invitations">
                <section className="rooms-members-section">
                  <h3>
                    <UsersRound size={15} /> Members inside
                  </h3>
                  <div className="rooms-member-list" role="list">
                    {roomMembers.length ? (
                      roomMembers.map((person) => (
                        <div className="rooms-member-row" role="listitem" key={person.id || person.display_name}>
                          <Avatar
                            name={person.display_name}
                            src={person.avatar_url}
                            size="sm"
                            online
                          />
                          <span>{person.display_name}</span>
                          {person.verified ? <ShieldCheck size={13} /> : null}
                        </div>
                      ))
                    ) : (
                      <small>No one else is here yet.</small>
                    )}
                  </div>
                </section>

                {capability(overlayRoom, "invites") && (
                  <section className="rooms-invite-section">
                    <h3>
                      <UserPlus size={15} /> Invite someone
                    </h3>
                    <SearchInput
                      value={inviteQuery}
                      onChange={setInviteQuery}
                      placeholder="Search members…"
                      aria-label="Search members to invite"
                    />
                    {inviteQuery.trim() ? (
                      <div className="rooms-invite-results" role="list">
                        {inviteResults.length ? (
                          inviteResults.map((person) => (
                            <button
                              type="button"
                              role="listitem"
                              className="rooms-invite-result"
                              key={person.id}
                              onClick={() => invitePerson(person)}
                              disabled={Boolean(busyAction)}
                            >
                              <Avatar
                                name={person.display_name}
                                src={person.avatar_url}
                                size="sm"
                              />
                              <span>
                                <strong>{person.display_name}</strong>
                                <small>{person.city || "AMORA member"}</small>
                              </span>
                              <Plus size={15} />
                            </button>
                          ))
                        ) : (
                          <small>No matching members.</small>
                        )}
                      </div>
                    ) : null}
                    {pendingInvites.length ? (
                      <div className="rooms-pending-invites">
                        <small>Pending invitations</small>
                        {pendingInvites.map((invite) => (
                          <div className="rooms-pending-row" key={invite.id}>
                            <Avatar
                              name={invite.person?.display_name}
                              src={invite.person?.avatar_url}
                              size="sm"
                            />
                            <span>
                              <strong>{invite.person?.display_name || "AMORA member"}</strong>
                              <small>
                                Expires{" "}
                                {invite.expires_at
                                  ? new Date(invite.expires_at).toLocaleDateString()
                                  : "in 7 days"}
                              </small>
                            </span>
                            <IconButton
                              icon={X}
                              label="Revoke invitation"
                              onClick={() => revokeInvite(invite)}
                              disabled={Boolean(busyAction)}
                            />
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </section>
                )}

                <section className="rooms-call-section">
                  <h3>Start a room call</h3>
                  <div className="rooms-call-actions">
                    <Button
                      size="sm"
                      variant="glass"
                      icon={Mic}
                      loading={busyAction === "call-voice"}
                      onClick={() => startRoomCall("voice")}
                    >
                      Voice
                    </Button>
                    <Button
                      size="sm"
                      variant="glass"
                      icon={Video}
                      loading={busyAction === "call-video"}
                      onClick={() => startRoomCall("video")}
                    >
                      Video
                    </Button>
                  </div>
                </section>

                <div className="rooms-overlay-safety">
                  <button
                    type="button"
                    onClick={() => {
                      setReportTarget({ id: overlayRoom.owner_id, name: overlayRoom.name });
                      setReportReason("");
                    }}
                  >
                    <Flag size={14} /> Report room
                  </button>
                  {roomMembers.filter((person) => person.id && person.id !== userId)[0] ? (
                    <button
                      type="button"
                      onClick={() => setBlockTarget(roomMembers.find((person) => person.id !== userId))}
                    >
                      <Ban size={14} /> Block member
                    </button>
                  ) : null}
                </div>
              </aside>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        eyebrow="Safety"
        title="Report this room"
        footer={
          <>
            <Button variant="text" onClick={() => setReportTarget(null)}>
              Cancel
            </Button>
            <Button loading={busyAction === "room-report"} onClick={submitReport}>
              Submit report
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          Reports are reviewed by moderators. Misusing reports is a community violation.
        </Notice>
        <Field label="What should our team know?" hint="Category: room_safety">
          <Textarea
            rows={4}
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            placeholder="Describe the safety concern…"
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
            <Button loading={busyAction === "room-block"} onClick={confirmBlock}>
              Block member
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          Blocking prevents this member from contacting you or joining your rooms again.
        </Notice>
      </Modal>
    </div>
  );
}

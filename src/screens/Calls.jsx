import { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock3,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  ShieldCheck,
  UsersRound,
  Video,
  VideoOff,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Notice,
  SectionHeader,
  Skeleton,
  Tabs,
  cx,
} from "../components/ui";
import { demoCalls, demoConnections, demoProfiles } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";
import { createMediaCall } from "../webrtc";

function relativeTime(value) {
  if (!value) return "Recently";
  const raw = String(value);
  if (/^(\d+\s*[smhd])$/i.test(raw) || /^(today|yesterday|,)/i.test(raw)) return raw;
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

function normalizeCall(row = {}, userId, profilesById = new Map()) {
  const incoming = row.callee_id === userId;
  const otherId = incoming ? row.caller_id : row.callee_id;
  return {
    id: row.id,
    person: personFrom(profilesById.get(otherId), { id: otherId }),
    type: (row.call_type || row.type || "voice") === "video" ? "video" : "voice",
    direction: incoming ? "incoming" : "outgoing",
    time: relativeTime(row.created_at || row.started_at),
    status: row.status || "completed",
    created_at: row.created_at || row.started_at || null,
    caller_id: row.caller_id,
    callee_id: row.callee_id,
  };
}

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function connectionPerson(row, userId) {
  const outgoing = row.requester_id === userId;
  const profile = outgoing ? row.addressee : row.requester;
  return personFrom(profile, { id: profile?.id || row.id });
}

export default function Calls({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [calls, setCalls] = useState(() =>
    demoMode ? demoCalls.map((call) => ({ ...call, person: { ...call.person } })) : [],
  );
  const [members, setMembers] = useState(() =>
    demoMode
      ? demoConnections
          .filter((item) => item.direction === "connected")
          .map((item) => item.person)
      : [],
  );
  const [activeCall, setActiveCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [mediaError, setMediaError] = useState("");
  const [mediaState, setMediaState] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const [historyTab, setHistoryTab] = useState("all");
  const [loading, setLoading] = useState(!demoMode);
  const [busyId, setBusyId] = useState(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const mediaRef = useRef(null);
  const profilesRef = useRef(new Map());

  const userId = session?.user?.id;
  const incomingCall =
    calls.find(
      (call) =>
        call.status === "ringing" &&
        call.direction === "incoming" &&
        call.id !== activeCall?.id,
    ) || null;

  const history = useMemo(
    () =>
      historyTab === "missed"
        ? calls.filter(
            (call) =>
              ["missed", "declined"].includes(call.status) ||
              (call.direction === "incoming" && call.status !== "completed"),
          )
        : calls,
    [calls, historyTab],
  );

  useEffect(() => {
    if (!activeCall) {
      setElapsed(0);
      return undefined;
    }
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCall?.id]);

  useEffect(() => {
    if (demoMode) {
      setCalls(demoCalls.map((call) => ({ ...call, person: { ...call.person } })));
      setMembers(
        demoConnections
          .filter((item) => item.direction === "connected")
          .map((item) => item.person),
      );
      setLoading(false);
      setActiveCall(null);
      return undefined;
    }
    if (!userId) {
      setLoading(false);
      return undefined;
    }

    let live = true;
    setLoading(true);
    const load = async () => {
      const { data: callRows, error: callError } = await supabase
        .from("calls")
        .select("*")
        .or(`caller_id.eq.${userId},callee_id.eq.${userId}`)
        .order("created_at", { ascending: false })
        .limit(50);
      if (!live) return;
      if (callError) {
        notify(errorMessage(callError, "Could not load your calls."), "error");
        setLoading(false);
        return;
      }

      const participantIds = new Set();
      (callRows || []).forEach((row) => {
        if (row.caller_id) participantIds.add(row.caller_id);
        if (row.callee_id) participantIds.add(row.callee_id);
      });
      const { data: profileRows } = participantIds.size
        ? await supabase
            .from("profiles")
            .select(
              "id,display_name,avatar_url,city,verification_status,show_online_status,last_seen_at",
            )
            .in("id", [...participantIds])
        : { data: [] };
      const byId = new Map((profileRows || []).map((row) => [row.id, row]));
      profilesRef.current = byId;
      setCalls((callRows || []).map((row) => normalizeCall(row, userId, byId)));

      const { data: links, error: linksError } = await supabase
        .from("connections")
        .select(
          "id,requester_id,addressee_id," +
            "requester:profiles!connections_requester_id_fkey(id,display_name,avatar_url,verification_status,show_online_status,last_seen_at)," +
            "addressee:profiles!connections_addressee_id_fkey(id,display_name,avatar_url,verification_status,show_online_status,last_seen_at)",
        )
        .eq("status", "accepted")
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
      if (!live) return;
      if (linksError) {
        const fallback = await supabase
          .from("connections")
          .select("id,requester_id,addressee_id")
          .eq("status", "accepted")
          .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
        if (!live) return;
        const ids = new Set();
        (fallback.data || []).forEach((row) => {
          ids.add(row.requester_id);
          ids.add(row.addressee_id);
        });
        ids.delete(userId);
        const { data: extraProfiles } = ids.size
          ? await supabase
              .from("profiles")
              .select("id,display_name,avatar_url,verification_status,show_online_status,last_seen_at")
              .in("id", [...ids])
          : { data: [] };
        const extraById = new Map((extraProfiles || []).map((row) => [row.id, row]));
        setMembers(
          (fallback.data || []).map((row) =>
            connectionPerson(
              {
                ...row,
                requester: extraById.get(row.requester_id),
                addressee: extraById.get(row.addressee_id),
              },
              userId,
            ),
          ),
        );
      } else {
        setMembers((links || []).map((row) => connectionPerson(row, userId)));
      }
      setLoading(false);
    };
    load();

    const channel = supabase.channel(`calls-${userId}`);
    const events = ["INSERT", "UPDATE"];
    const filters = [`caller_id=eq.${userId}`, `callee_id=eq.${userId}`];
    events.forEach((event) =>
      filters.forEach((filter) => {
        channel.on(
          "postgres_changes",
          { event, schema: "public", table: "calls", filter },
          (payload) => {
            if (!payload.new) return;
            const next = normalizeCall(payload.new, userId, profilesRef.current);
            setCalls((current) => {
              const exists = current.some((call) => call.id === next.id);
              const updated = exists
                ? current.map((call) => (call.id === next.id ? next : call))
                : [next, ...current];
              return updated.sort(
                (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0),
              );
            });
            if (
              next.id === activeCall?.id &&
              ["declined", "ended", "missed"].includes(next.status)
            ) {
              setActiveCall(null);
            }
          },
        );
      }),
    );
    channel.subscribe();

    return () => {
      live = false;
      supabase.removeChannel(channel);
    };
  }, [demoMode, userId, notify]);

  useEffect(
    () => () => {
      mediaRef.current?.close?.().catch?.(() => {});
    },
    [],
  );

  const canUseMedia = async (type) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      const message = "This browser does not provide microphone or camera access.";
      setMediaError(message);
      notify(message, "error");
      return false;
    }
    if (navigator.permissions?.query) {
      try {
        const microphone = await navigator.permissions.query({ name: "microphone" });
        if (microphone.state === "denied") {
          const message = "Microphone permission is blocked. Allow it in your browser settings.";
          setMediaError(message);
          notify(message, "error");
          return false;
        }
        if (type === "video") {
          const camera = await navigator.permissions.query({ name: "camera" });
          if (camera.state === "denied") {
            const message = "Camera permission is blocked. Allow it in your browser settings.";
            setMediaError(message);
            notify(message, "error");
            return false;
          }
        }
      } catch {
        // Permission API is not available everywhere — getUserMedia will decide.
      }
    }
    return true;
  };

  const startMedia = async (call, isCaller) => {
    setMediaError("");
    setMediaState("starting");
    if (!(await canUseMedia(call.type))) {
      setMediaState("unavailable");
      return;
    }
    try {
      const media = createMediaCall({
        callId: call.id,
        isCaller,
        callType: call.type,
        onRemoteStream: (stream) => {
          if (!remoteVideoRef.current) return;
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play?.().catch(() => {});
        },
        onState: (state) => setMediaState(state),
        onError: (message) => {
          setMediaError(message);
          notify(message, "error");
        },
      });
      mediaRef.current = media;
      await media.connect();
      const localStream = await media.startLocalMedia();
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
        localVideoRef.current.play?.().catch(() => {});
      }
      setMediaState("connected");
    } catch (error) {
      const message = errorMessage(error, "Could not start media for this call.");
      setMediaError(message);
      setMediaState("error");
      notify(message, "error");
      await mediaRef.current?.close?.().catch?.(() => {});
      mediaRef.current = null;
    }
  };

  useEffect(() => {
    if (!activeCall || demoMode) return undefined;
    startMedia(activeCall, Boolean(activeCall.isCaller));
    return () => {
      mediaRef.current?.close?.().catch?.(() => {});
      mediaRef.current = null;
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall?.id, demoMode]);

  const updateCallStatus = async (call, status) => {
    if (!call?.id || demoMode || !userId) return;
    const { error } = await supabase
      .from("calls")
      .update({ status })
      .eq("id", call.id);
    if (error) notify(errorMessage(error, `Could not mark the call as ${status}.`), "error");
  };

  const startCall = async (person, type = "voice") => {
    if (!person?.id) return;
    if (activeCall) {
      notify("Finish your current call before starting another.", "info");
      return;
    }
    const id = `local-${Date.now()}`;
    if (demoMode) {
      setActiveCall({
        id,
        person,
        type,
        direction: "outgoing",
        status: "accepted",
        isCaller: true,
        demo: true,
      });
      setMuted(false);
      setCameraOn(type === "video");
      notify(`${type === "video" ? "Video" : "Voice"} call started with ${person.display_name} in preview.`, "info");
      return;
    }
    if (!userId) return;
    setBusyId(`${person.id}-${type}`);
    const candidates = [
      { callee_id: person.id, call_type: type },
      { p_callee_id: person.id, call_type: type },
      { target_user_id: person.id, type },
    ];
    let callRow = null;
    for (const args of candidates) {
      const { data, error } = await supabase.rpc("start_direct_call", args);
      if (!error) {
        callRow = typeof data === "string" ? { id: data } : data;
        break;
      }
      if (!/parameter|argument|function/i.test(error.message || "")) {
        notify(errorMessage(error, "Could not start this call."), "error");
        setBusyId(null);
        return;
      }
    }
    setBusyId(null);
    if (!callRow?.id) {
      notify("The call could not be started. Please try again.", "error");
      return;
    }
    const call = normalizeCall(callRow, userId, profilesRef.current);
    setCalls((current) => [call, ...current.filter((item) => item.id !== call.id)]);
    setActiveCall({ ...call, status: "accepted", isCaller: true });
    setMuted(false);
    setCameraOn(type === "video");
    notify(`Calling ${person.display_name}…`, "info");
  };

  const acceptCall = async (call) => {
    if (!call) return;
    setCalls((current) =>
      current.map((item) => (item.id === call.id ? { ...item, status: "accepted" } : item)),
    );
    setActiveCall({ ...call, status: "accepted", isCaller: false });
    setMuted(false);
    setCameraOn(call.type === "video");
    await updateCallStatus(call, "accepted");
    notify(`Connected with ${call.person?.display_name || "your member"}.`, "info");
  };

  const declineCall = async (call) => {
    if (!call) return;
    setCalls((current) =>
      current.map((item) => (item.id === call.id ? { ...item, status: "declined" } : item)),
    );
    await updateCallStatus(call, "declined");
    notify("Call declined.", "info");
  };

  const endCall = async () => {
    const call = activeCall;
    if (!call) return;
    await mediaRef.current?.close?.().catch?.(() => {});
    mediaRef.current = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    setActiveCall(null);
    setMediaError("");
    setMediaState("idle");
    setMuted(false);
    setCameraOn(true);

    if (demoMode) {
      setCalls((current) =>
        current.map((item) =>
          item.id === call.id ? { ...item, status: "completed", time: "Ended just now" } : item,
        ),
      );
      notify("Call ended in preview.", "info");
      return;
    }
    setCalls((current) =>
      current.map((item) =>
        item.id === call.id ? { ...item, status: "ended", time: "Ended just now" } : item,
      ),
    );
    await updateCallStatus(call, "ended");
    notify("Call ended.", "info");
  };

  const toggleMute = () => {
    const stream = localVideoRef.current?.srcObject;
    stream?.getAudioTracks?.().forEach((track) => {
      track.enabled = muted;
    });
    setMuted(!muted);
    if (demoMode) notify(muted ? "Microphone on in preview." : "Microphone muted in preview.", "info");
  };

  const toggleCamera = () => {
    const stream = localVideoRef.current?.srcObject;
    stream?.getVideoTracks?.().forEach((track) => {
      track.enabled = !cameraOn;
    });
    setCameraOn(!cameraOn);
    if (demoMode) notify(cameraOn ? "Camera off in preview." : "Camera on in preview.", "info");
  };

  return (
    <div className="calls-screen calls-page" data-screen={active}>
      <SectionHeader
        eyebrow="Voice & video"
        title="Calls"
        description="Face-to-face when you're ready, voice only when you're not."
        action={
          <Badge tone={activeCall ? "green" : "neutral"} icon={Phone}>
            {activeCall ? "Call in progress" : `${members.length} people to call`}
          </Badge>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: call actions and controls update locally. Live media starts only when
          browser permission is available.
        </Notice>
      )}

      {incomingCall && (
        <Card className="calls-incoming" padded>
          <div className="calls-incoming-icon">
            <PhoneIncoming size={22} />
          </div>
          <div className="calls-incoming-copy">
            <p className="calls-eyebrow">Incoming {incomingCall.type} call</p>
            <h2>{incomingCall.person?.display_name || "AMORA member"}</h2>
            <p>
              {incomingCall.person?.online ? "Online now" : "Recently active"} ·{" "}
              {incomingCall.time}
            </p>
          </div>
          <div className="calls-incoming-actions">
            <Button
              icon={Phone}
              loading={busyId === incomingCall.id}
              onClick={() => acceptCall(incomingCall)}
            >
              Accept
            </Button>
            <Button
              variant="glass"
              icon={PhoneOff}
              disabled={Boolean(busyId)}
              onClick={() => declineCall(incomingCall)}
            >
              Decline
            </Button>
          </div>
        </Card>
      )}

      {activeCall && (
        <Card className="calls-stage" padded>
          <header className="calls-stage-head">
            <div className="calls-stage-person">
              <Avatar
                name={activeCall.person?.display_name}
                src={activeCall.person?.avatar_url}
                size="lg"
                online
                verified={activeCall.person?.verified}
              />
              <div>
                <p className="calls-eyebrow">
                  {activeCall.type === "video" ? "Video call" : "Voice call"} ·{" "}
                  {activeCall.isCaller ? "Outgoing" : "Incoming"}
                </p>
                <h2>{activeCall.person?.display_name || "AMORA member"}</h2>
                <small>
                  <Clock3 size={13} /> {formatDuration(elapsed)} ·{" "}
                  {demoMode ? "Preview" : mediaState}
                </small>
              </div>
            </div>
            <Badge tone={activeCall.type === "video" ? "rose" : "green"} icon={activeCall.type === "video" ? Video : Phone}>
              {activeCall.type === "video" ? "Video" : "Voice"}
            </Badge>
          </header>

          {mediaError && <Notice tone="warning">{mediaError}</Notice>}

          {activeCall.type === "video" ? (
            <div className="calls-video-stage">
              <video
                ref={remoteVideoRef}
                className="calls-remote-video"
                autoPlay
                playsInline
                aria-label="Remote participant video"
              />
              <video
                ref={localVideoRef}
                className="calls-local-video"
                autoPlay
                playsInline
                muted
                aria-label="Your video preview"
              />
              {!cameraOn && (
                <div className="calls-camera-off" role="status">
                  <VideoOff size={18} /> Camera off
                </div>
              )}
            </div>
          ) : (
            <div className="calls-voice-stage">
              <Avatar
                name={activeCall.person?.display_name}
                src={activeCall.person?.avatar_url}
                size="lg"
                online
                className="calls-voice-avatar"
              />
              <strong>{activeCall.person?.display_name || "AMORA member"}</strong>
              <small>{demoMode ? "Connected in preview" : `Connection: ${mediaState}`}</small>
              <Badge tone="green" icon={Mic}>
                Voice connected
              </Badge>
            </div>
          )}

          <div className="calls-controls" role="group" aria-label="Call controls">
            <IconButton
              icon={muted ? MicOff : Mic}
              label={muted ? "Unmute microphone" : "Mute microphone"}
              variant="glass"
              onClick={toggleMute}
            />
            {activeCall.type === "video" ? (
              <IconButton
                icon={cameraOn ? Video : VideoOff}
                label={cameraOn ? "Turn camera off" : "Turn camera on"}
                variant="glass"
                onClick={toggleCamera}
              />
            ) : null}
            <IconButton
              icon={PhoneOff}
              label="End call"
              variant="danger"
              onClick={endCall}
            />
          </div>
        </Card>
      )}

      <div className="calls-grid">
        <Card className="calls-members" padded>
          <header className="calls-section-head">
            <div>
              <p className="calls-eyebrow">Your circle</p>
              <h3>Connected members</h3>
            </div>
            <UsersRound size={18} />
          </header>
          {loading ? (
            <div className="calls-members-loading" aria-busy="true">
              <Skeleton className="calls-skeleton-row" />
              <Skeleton className="calls-skeleton-row" />
            </div>
          ) : members.length ? (
            <div className="calls-member-list" role="list">
              {members.map((person) => (
                <article className="calls-member-row" role="listitem" key={person.id}>
                  <Avatar
                    name={person.display_name}
                    src={person.avatar_url}
                    size="md"
                    online={person.online}
                    verified={person.verified}
                  />
                  <div className="calls-member-copy">
                    <strong>{person.display_name}</strong>
                    <small>{person.city || "AMORA member"}</small>
                  </div>
                  <div className="calls-member-actions">
                    <IconButton
                      icon={Phone}
                      label={`Start voice call with ${person.display_name}`}
                      variant="glass"
                      disabled={Boolean(activeCall) || Boolean(busyId)}
                      onClick={() => startCall(person, "voice")}
                    />
                    <IconButton
                      icon={Video}
                      label={`Start video call with ${person.display_name}`}
                      variant="glass"
                      disabled={Boolean(activeCall) || Boolean(busyId)}
                      onClick={() => startCall(person, "video")}
                    />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={UsersRound}
              title="No one to call yet"
              description="Connect with someone first, then voice and video become available."
              action={
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => setActive("Connections")}
                >
                  Find connections
                </Button>
              }
            />
          )}
        </Card>

        <Card className="calls-history" padded>
          <header className="calls-section-head">
            <div>
              <p className="calls-eyebrow">Recent activity</p>
              <h3>Call history</h3>
            </div>
            <Tabs
              tabs={[
                { id: "all", label: "All" },
                { id: "missed", label: "Missed" },
              ]}
              value={historyTab}
              onChange={setHistoryTab}
              className="calls-history-tabs"
            />
          </header>
          {loading ? (
            <div className="calls-history-list" aria-busy="true">
              <Skeleton className="calls-skeleton-row" />
              <Skeleton className="calls-skeleton-row" />
            </div>
          ) : history.length ? (
            <div className="calls-history-list" role="list">
              {history.map((call) => {
                const Icon =
                  call.type === "video"
                    ? Video
                    : call.direction === "incoming"
                      ? PhoneIncoming
                      : PhoneOutgoing;
                return (
                  <article className="calls-history-row" role="listitem" key={call.id}>
                    <span className="calls-history-icon">
                      <Icon size={16} />
                    </span>
                    <div className="calls-history-copy">
                      <strong>{call.person?.display_name || "AMORA member"}</strong>
                      <small>
                        {call.direction === "incoming" ? "Incoming" : "Outgoing"} ·{" "}
                        {call.type} · {call.time}
                      </small>
                    </div>
                    <Badge
                      tone={
                        call.status === "completed" || call.status === "ended"
                          ? "green"
                          : ["declined", "missed"].includes(call.status)
                            ? "rose"
                            : "gold"
                      }
                    >
                      {call.status === "ended" ? "Completed" : call.status}
                    </Badge>
                    <IconButton
                      icon={PhoneCall}
                      label={`Call back ${call.person?.display_name || "member"}`}
                      variant="ghost"
                      disabled={Boolean(activeCall) || !call.person?.id}
                      onClick={() => startCall(call.person, call.type)}
                    />
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Phone}
              title="No calls here"
              description={
                historyTab === "missed"
                  ? "Missed and declined calls will be listed here."
                  : "Your voice and video calls will appear here."
              }
            />
          )}
        </Card>
      </div>

      <Card className="calls-privacy-note calls-preview-note" padded>
        <ShieldCheck size={19} />
        <div>
          <strong>Calls are consensual</strong>
          <p>
            Only call people who have chosen to connect with you. If anyone makes you
            uncomfortable, end the call and use the safety center to report or block them.
          </p>
        </div>
        <Button variant="text" size="sm" onClick={() => setActive("Safety")}>
          Safety center
        </Button>
      </Card>
    </div>
  );
}

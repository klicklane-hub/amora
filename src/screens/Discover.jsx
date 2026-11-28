import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Ban,
  CalendarHeart,
  Eye,
  Flag,
  Heart,
  Languages,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  UserRound,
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
  Modal,
  Notice,
  Progress,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
  Verified,
} from "../components/ui";
import { demoProfiles, demoRooms } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const AGE_RANGES = [
  { id: "all", label: "Any age" },
  { id: "25-29", label: "25 – 29" },
  { id: "30-34", label: "30 – 34" },
  { id: "35-39", label: "35 – 39" },
  { id: "40+", label: "40 and over" },
];

const ageMatches = (age, range) => {
  if (range === "all") return true;
  const value = Number(age);
  if (!Number.isFinite(value)) return false;
  if (range === "40+") return value >= 40;
  const [min, max] = range.split("-").map(Number);
  return value >= min && value <= max;
};

const isVerified = (person) =>
  person?.verified === true || person?.verification_status === "verified";

const isOnline = (person) => {
  if (typeof person?.online === "boolean") return person.online;
  if (!person?.last_seen_at || person?.show_online_status === false) return false;
  return Date.now() - new Date(person.last_seen_at).getTime() < 15 * 60 * 1000;
};

const compatibilityFor = (person, me) => {
  if (typeof person?.compatibility === "number") return person.compatibility;
  const mine = new Set((me?.interests || []).map((item) => String(item).toLowerCase()));
  const shared = Array.isArray(person?.interests)
    ? person.interests.filter((item) => mine.has(String(item).toLowerCase())).length
    : 0;
  return Math.min(98, 78 + shared * 6);
};

const lastSeenLabel = (person) => {
  if (isOnline(person)) return "Online now";
  if (!person?.last_seen_at) return "Recently active";
  const diff = Date.now() - new Date(person.last_seen_at).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "Recently active";
  const hours = Math.floor(diff / (60 * 60 * 1000));
  if (hours < 1) return "Active today";
  if (hours < 24) return `Active ${hours}h ago`;
  return `Active ${Math.floor(hours / 24)}d ago`;
};

function CompatibilityRing({ value = 0, label = "match" }) {
  const score = Math.min(100, Math.max(0, Number(value) || 0));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const filled = (score / 100) * circumference;
  return (
    <div className="discover-ring" role="img" aria-label={`${score}% compatibility`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <circle className="discover-ring-track" cx="50" cy="50" r={radius} />
        <circle
          className="discover-ring-value"
          cx="50"
          cy="50"
          r={radius}
          strokeDasharray={`${filled} ${circumference}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="discover-ring-copy">
        <strong>{score}%</strong>
        <small>{label}</small>
      </span>
    </div>
  );
}

export default function Discover({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [deck, setDeck] = useState(() => (demoMode ? [...demoProfiles] : []));
  const [connectedIds, setConnectedIds] = useState([]);
  const [filters, setFilters] = useState({
    query: "",
    age: "all",
    verifiedOnly: false,
    onlineOnly: false,
  });
  const [view, setView] = useState("cards");
  const [detailId, setDetailId] = useState(null);
  const [reportId, setReportId] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [ownRoom, setOwnRoom] = useState(() =>
    demoMode ? demoRooms.find((room) => room.status === "active") || null : null,
  );
  const [loading, setLoading] = useState(!demoMode);
  const [busyAction, setBusyAction] = useState(null);

  const userId = session?.user?.id;

  useEffect(() => {
    if (demoMode) {
      setDeck([...demoProfiles]);
      setConnectedIds([]);
      setOwnRoom(demoRooms.find((room) => room.status === "active") || null);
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
      const [peopleResult, linksResult, roomResult] = await Promise.all([
        supabase
          .from("discoverable_profiles")
          .select(
            "id,display_name,age,bio,country_code,city,interests,languages,avatar_url,role,show_online_status,allow_messages,allow_calls,allow_invitations,verification_status,last_seen_at",
          )
          .neq("id", userId)
          .order("last_seen_at", { ascending: false })
          .limit(60),
        supabase
          .from("connections")
          .select("requester_id,addressee_id,status")
          .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
        supabase
          .from("rooms")
          .select("id,name,status")
          .eq("owner_id", userId)
          .eq("status", "active")
          .maybeSingle(),
      ]);

      if (!live) return;
      const errors = [peopleResult.error, linksResult.error, roomResult.error].filter(Boolean);
      if (errors.length) notify(errorMessage(errors[0], "Could not load discovery."), "error");

      setDeck(peopleResult.data || []);
      setConnectedIds(
        (linksResult.data || [])
          .filter((row) => row.status === "pending" || row.status === "accepted")
          .map((row) => (row.requester_id === userId ? row.addressee_id : row.requester_id)),
      );
      setOwnRoom(roomResult.data || null);
      setLoading(false);
    };
    load();
    return () => {
      live = false;
    };
  }, [demoMode, userId, notify]);

  const updateFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));

  const scoredDeck = useMemo(
    () =>
      deck.map((person) => ({
        ...person,
        score: compatibilityFor(person, profile),
        online: isOnline(person),
        verified: isVerified(person),
      })),
    [deck, profile],
  );

  const filtered = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    return scoredDeck.filter((person) => {
      if (query) {
        const haystack = [
          person.display_name,
          person.city,
          person.bio,
          ...(Array.isArray(person.interests) ? person.interests : []),
          ...(Array.isArray(person.languages) ? person.languages : []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (!ageMatches(person.age, filters.age)) return false;
      if (filters.verifiedOnly && !person.verified) return false;
      if (filters.onlineOnly && !person.online) return false;
      return true;
    });
  }, [scoredDeck, filters]);

  const cardCandidates = filtered.filter((person) => !connectedIds.includes(person.id));
  const current = cardCandidates[0];
  const upNext = cardCandidates.slice(1, 4);
  const detailPerson = deck.find((person) => person.id === detailId) || null;
  const reportPerson = deck.find((person) => person.id === reportId) || null;
  const activeFilterCount = Number(Boolean(filters.query)) + Number(filters.age !== "all") +
    Number(filters.verifiedOnly) + Number(filters.onlineOnly);

  const pass = (person) => {
    if (!person) return;
    setDeck((people) => people.filter((item) => item.id !== person.id));
    if (detailId === person.id) setDetailId(null);
    notify(`Passed on ${person.display_name}.`, "info");
  };

  const connect = async (person) => {
    if (!person) return;
    if (connectedIds.includes(person.id)) {
      notify(`You already reached out to ${person.display_name}.`, "info");
      return;
    }
    if (demoMode) {
      setConnectedIds((ids) => [...ids, person.id]);
      notify(`Connection request sent to ${person.display_name}.`, "success");
      return;
    }
    if (!userId) return;
    setBusyAction(`connect-${person.id}`);
    try {
      const { error } = await supabase.from("connections").insert({
        requester_id: userId,
        addressee_id: person.id,
        status: "pending",
      });
      if (error) {
        notify(errorMessage(error, "Could not send that connection request."), "error");
        return;
      }
      setConnectedIds((ids) => [...ids, person.id]);
      notify(`Connection request sent to ${person.display_name}.`);
    } finally {
      setBusyAction(null);
    }
  };

  const invite = async (person) => {
    if (!person) return;
    if (demoMode) {
      const room = ownRoom || demoRooms.find((item) => item.status === "active");
      if (!room) {
        notify("Create an active room before sending invitations.", "error");
        return;
      }
      notify(`${person.display_name} was invited to ${room.name}. Invite lasts 7 days.`);
      return;
    }
    if (!userId) return;
    setBusyAction(`invite-${person.id}`);
    try {
      const { data: room, error: roomError } = await supabase
        .from("rooms")
        .select("id,name")
        .eq("owner_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (roomError) {
        notify(errorMessage(roomError, "Could not check your active room."), "error");
        return;
      }
      if (!room) {
        notify("You need an active room before sending invitations.", "error");
        return;
      }
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from("room_invitations").insert({
        room_id: room.id,
        inviter_id: userId,
        invitee_id: person.id,
        expires_at: expiresAt,
      });
      if (error) {
        notify(errorMessage(error, "Could not send the room invitation."), "error");
        return;
      }
      notify(`${person.display_name} was invited to ${room.name} for 7 days.`);
    } finally {
      setBusyAction(null);
    }
  };

  const submitReport = async () => {
    if (!reportPerson) return;
    const detail = reportReason.trim() || "Profile safety concern";
    if (demoMode) {
      setReportId(null);
      setReportReason("");
      notify(`Report received. Our safety team will review ${reportPerson.display_name}.`);
      return;
    }
    if (!userId) return;
    setBusyAction(`report-${reportPerson.id}`);
    try {
      const { error } = await supabase.from("reports").insert({
        reporter_id: userId,
        reported_id: reportPerson.id,
        category: "profile_safety",
        description: detail,
      });
      if (error) {
        notify(errorMessage(error, "Could not submit your report."), "error");
        return;
      }
      setReportId(null);
      setReportReason("");
      notify("Report submitted. Thank you for keeping AMORA safe.");
    } finally {
      setBusyAction(null);
    }
  };

  const block = async (person) => {
    if (!person) return;
    if (demoMode) {
      setDeck((people) => people.filter((item) => item.id !== person.id));
      setDetailId(null);
      notify(`${person.display_name} was blocked in this preview.`, "info");
      return;
    }
    if (!userId) return;
    setBusyAction(`block-${person.id}`);
    try {
      const { error } = await supabase.from("blocks").insert({
        blocker_id: userId,
        blocked_id: person.id,
      });
      if (error) {
        notify(errorMessage(error, "Could not block this member."), "error");
        return;
      }
      setDeck((people) => people.filter((item) => item.id !== person.id));
      setDetailId(null);
      notify(`${person.display_name} has been blocked.`);
    } finally {
      setBusyAction(null);
    }
  };

  const detailActions = (person) => (
    <>
      <Button
        variant="text"
        onClick={() => {
          setDetailId(null);
          setReportId(person.id);
          setReportReason("");
        }}
      >
        Report
      </Button>
      <Button variant="text" onClick={() => block(person)} loading={busyAction === `block-${person.id}`}>
        Block
      </Button>
    </>
  );

  return (
    <div className="discover-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Intentional discovery"
        title="Find someone worth knowing"
        description="Take your time. Every profile below is here for a real connection."
        action={
          <Badge tone="rose" icon={Sparkles}>
            {filtered.length} people
          </Badge>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: passes, requests and invitations update this deck locally.
        </Notice>
      )}

      <div className="discover-filters" role="search" aria-label="Discovery filters">
        <SearchInput
          value={filters.query}
          onChange={(value) => updateFilter("query", value)}
          placeholder="Search name, city or interest…"
          className="discover-filter-search"
        />
        <Select
          aria-label="Age range"
          value={filters.age}
          onChange={(event) => updateFilter("age", event.target.value)}
        >
          {AGE_RANGES.map((range) => (
            <option key={range.id} value={range.id}>
              {range.label}
            </option>
          ))}
        </Select>
        <div className="discover-filter-toggles">
          <Toggle
            label="Verified only"
            checked={filters.verifiedOnly}
            onChange={(checked) => updateFilter("verifiedOnly", checked)}
          />
          <Toggle
            label="Online now"
            checked={filters.onlineOnly}
            onChange={(checked) => updateFilter("onlineOnly", checked)}
          />
        </div>
        <Tabs
          tabs={[
            { id: "cards", label: "Cards" },
            { id: "grid", label: "Grid" },
          ]}
          value={view}
          onChange={setView}
          className="discover-view-tabs"
        />
      </div>

      {activeFilterCount > 0 && view === "cards" ? (
        <p className="discover-filter-summary">
          {activeFilterCount} {activeFilterCount === 1 ? "filter" : "filters"} applied ·{" "}
          {cardCandidates.length} remaining in your deck
        </p>
      ) : null}

      {loading ? (
        <div className="discover-loading" aria-busy="true">
          <Skeleton className="discover-skeleton-card" />
          <p>Preparing your curated deck…</p>
        </div>
      ) : view === "cards" ? (
        <div className="discover-cards-view">
          {current ? (
            <>
              <Card className="discover-card" padded={false}>
                <div className="discover-card-photo">
                  <Avatar
                    name={current.display_name}
                    src={current.avatar_url}
                    size="lg"
                    online={current.online}
                    className="discover-card-avatar"
                  />
                  <div className="discover-card-photo-top">
                    <Badge tone="neutral" icon={MapPin}>
                      {current.city || current.country_code || "Nearby"}
                    </Badge>
                    {current.online ? <Badge tone="green">Online now</Badge> : null}
                  </div>
                  <div className="discover-card-photo-bottom">
                    <CompatibilityRing value={current.score} />
                    <p>{lastSeenLabel(current)}</p>
                  </div>
                </div>

                <div className="discover-card-body">
                  <header className="discover-card-heading">
                    <div>
                      <p className="discover-card-eyebrow">Suggested for you</p>
                      <h3>
                        {current.display_name}
                        {current.age ? <span>, {current.age}</span> : null}
                      </h3>
                      <span className="discover-card-location">
                        <MapPin size={13} /> {current.city || "Nearby"}
                        {current.distance ? ` · ${current.distance}` : ""}
                      </span>
                    </div>
                    {current.verified ? (
                      <Verified />
                    ) : (
                      <Badge tone="neutral" icon={ShieldCheck}>
                        Unverified
                      </Badge>
                    )}
                  </header>

                  <div className="discover-match-bar">
                    <span>Compatibility</span>
                    <Progress value={current.score} className="discover-match-progress" />
                    <strong>{current.score}%</strong>
                  </div>

                  <p className="discover-card-bio">
                    {current.bio || "A thoughtful member who is new to AMORA."}
                  </p>

                  {current.prompt ? (
                    <div className="discover-prompt">
                      <span>{current.prompt}</span>
                      <p>“{current.answer}”</p>
                    </div>
                  ) : null}

                  <div className="discover-interests" aria-label="Interests">
                    {(current.interests || []).map((interest) => (
                      <span key={interest}>{interest}</span>
                    ))}
                  </div>

                  <div className="discover-card-actions">
                    <Button variant="glass" icon={X} onClick={() => pass(current)}>
                      Pass
                    </Button>
                    <Button
                      icon={Heart}
                      loading={busyAction === `connect-${current.id}`}
                      onClick={() => connect(current)}
                    >
                      Connect
                    </Button>
                    <Button
                      variant="glass"
                      icon={CalendarHeart}
                      loading={busyAction === `invite-${current.id}`}
                      onClick={() => invite(current)}
                    >
                      Invite
                    </Button>
                    <Button
                      variant="text"
                      icon={Eye}
                      iconRight={ArrowRight}
                      onClick={() => setDetailId(current.id)}
                    >
                      View details
                    </Button>
                  </div>

                  <div className="discover-card-safety">
                    <button type="button" onClick={() => { setDetailId(null); setReportId(current.id); setReportReason(""); }}>
                      <Flag size={14} /> Report profile
                    </button>
                    <button type="button" onClick={() => block(current)}>
                      <Ban size={14} /> Block
                    </button>
                  </div>
                </div>
              </Card>

              <div className="discover-deck-footer">
                <div className="discover-up-next">
                  <span>Up next</span>
                  {upNext.map((person) => (
                    <button
                      type="button"
                      key={person.id}
                      onClick={() => setDetailId(person.id)}
                      aria-label={`View ${person.display_name}`}
                    >
                      <Avatar name={person.display_name} src={person.avatar_url} size="sm" />
                    </button>
                  ))}
                  {!upNext.length ? <small>You&apos;re at the end of your deck.</small> : null}
                </div>
                <p className="discover-deck-count">
                  Card {cardCandidates.length ? 1 : 0} of {cardCandidates.length}
                </p>
              </div>
            </>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="You're all caught up"
              description="Try widening your filters, or check back later for new members."
              action={
                <Button
                  variant="glass"
                  onClick={() =>
                    setFilters({ query: "", age: "all", verifiedOnly: false, onlineOnly: false })
                  }
                >
                  Clear filters
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <div className="discover-grid-view">
          {filtered.length ? (
            <div className="discover-grid">
              {filtered.map((person) => (
                <article className="discover-grid-card" key={person.id}>
                  <div className="discover-grid-photo">
                    <Avatar
                      name={person.display_name}
                      src={person.avatar_url}
                      size="lg"
                      online={person.online}
                    />
                    <CompatibilityRing value={person.score} label="match" />
                  </div>
                  <div className="discover-grid-body">
                    <div className="discover-grid-heading">
                      <h3>
                        {person.display_name}
                        {person.age ? <span>, {person.age}</span> : null}
                      </h3>
                      {person.verified ? <Verified compact /> : null}
                    </div>
                    <p className="discover-grid-location">
                      <MapPin size={12} /> {person.city || person.country_code || "Nearby"}
                    </p>
                    <p className="discover-grid-bio">
                      {person.bio || "A thoughtful member waiting to say hello."}
                    </p>
                    <div className="discover-interests" aria-label="Interests">
                      {(person.interests || []).slice(0, 3).map((interest) => (
                        <span key={interest}>{interest}</span>
                      ))}
                    </div>
                    <div className="discover-grid-actions">
                      <Button
                        size="sm"
                        icon={Heart}
                        loading={busyAction === `connect-${person.id}`}
                        disabled={connectedIds.includes(person.id)}
                        onClick={() => connect(person)}
                      >
                        {connectedIds.includes(person.id) ? "Requested" : "Connect"}
                      </Button>
                      <Button size="sm" variant="text" icon={Eye} onClick={() => setDetailId(person.id)}>
                        Details
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={UserRound}
              title="No one matches those filters"
              description="Adjust your search or age range to see more members."
              action={
                <Button variant="glass" onClick={() => setFilters({ query: "", age: "all", verifiedOnly: false, onlineOnly: false })}>
                  Reset filters
                </Button>
              }
            />
          )}
        </div>
      )}

      <Modal
        open={Boolean(detailPerson)}
        onClose={() => setDetailId(null)}
        eyebrow="Member profile"
        title={detailPerson ? `${detailPerson.display_name}${detailPerson.age ? `, ${detailPerson.age}` : ""}` : "Profile"}
        size="md"
        footer={detailPerson ? (
          <>
            <Button variant="text" onClick={() => setDetailId(null)}>
              Close
            </Button>
            <Button
              variant="glass"
              icon={CalendarHeart}
              loading={busyAction === `invite-${detailPerson.id}`}
              onClick={() => invite(detailPerson)}
            >
              Invite to room
            </Button>
            <Button
              icon={Heart}
              loading={busyAction === `connect-${detailPerson.id}`}
              disabled={connectedIds.includes(detailPerson.id)}
              onClick={() => connect(detailPerson)}
            >
              {connectedIds.includes(detailPerson.id) ? "Requested" : "Connect"}
            </Button>
          </>
        ) : null}
      >
        {detailPerson ? (
          <div className="discover-detail">
            <div className="discover-detail-head">
              <Avatar
                name={detailPerson.display_name}
                src={detailPerson.avatar_url}
                size="lg"
                online={isOnline(detailPerson)}
              />
              <div>
                <div className="discover-detail-badges">
                  {isVerified(detailPerson) ? <Verified /> : <Badge tone="neutral">Not verified</Badge>}
                  <Badge tone="gold" icon={Sparkles}>
                    {compatibilityFor(detailPerson, profile)}% compatible
                  </Badge>
                </div>
                <p>
                  <MapPin size={13} /> {detailPerson.city || detailPerson.country_code || "Nearby"} ·{" "}
                  {lastSeenLabel(detailPerson)}
                </p>
              </div>
            </div>
            <p className="discover-detail-bio">
              {detailPerson.bio || "This member hasn't written a bio yet."}
            </p>
            {detailPerson.prompt ? (
              <div className="discover-prompt">
                <span>{detailPerson.prompt}</span>
                <p>“{detailPerson.answer}”</p>
              </div>
            ) : null}
            <div className="discover-interests" aria-label="Interests">
              {(detailPerson.interests || []).map((interest) => (
                <span key={interest}>{interest}</span>
              ))}
            </div>
            <div className="discover-detail-permissions">
              <span>
                <MessageCircle size={14} /> {detailPerson.allow_messages === false ? "Messages off" : "Messages on"}
              </span>
              <span>
                <Phone size={14} /> {detailPerson.allow_calls === false ? "Calls off" : "Calls on"}
              </span>
              <span>
                <CalendarHeart size={14} />{" "}
                {detailPerson.allow_invitations === false ? "Invites off" : "Invites on"}
              </span>
              <span>
                <Languages size={14} />{" "}
                {(detailPerson.languages || []).join(", ") || "Languages not listed"}
              </span>
            </div>
            <div className="discover-detail-safety">
              {detailActions(detailPerson)}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(reportPerson)}
        onClose={() => setReportId(null)}
        eyebrow="Safety"
        title={`Report ${reportPerson?.display_name || "member"}`}
        footer={
          <>
            <Button variant="text" onClick={() => setReportId(null)}>
              Cancel
            </Button>
            <Button
              loading={Boolean(reportPerson && busyAction === `report-${reportPerson.id}`)}
              onClick={submitReport}
            >
              Submit report
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          Reports are reviewed by moderators. Misuse of reporting is a community violation.
        </Notice>
        <Field label="What should our team know?" hint="Category: profile_safety">
          <Textarea
            rows={4}
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            placeholder="Describe the safety concern with this profile…"
          />
        </Field>
        <div className="discover-report-actions">
          {reportPerson ? (
            <IconButton
              icon={Ban}
              label={`Block ${reportPerson.display_name}`}
              variant="glass"
              onClick={() => block(reportPerson)}
            />
          ) : null}
          <span>Blocking also removes this profile from your discovery deck.</span>
        </div>
      </Modal>
    </div>
  );
}

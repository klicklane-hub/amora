import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarHeart,
  CheckCircle2,
  Compass,
  Crown,
  HeartHandshake,
  LockKeyhole,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  KeyValue,
  Notice,
  Progress,
  SectionHeader,
  Skeleton,
  Stat,
  Verified,
  cx,
} from "../components/ui";
import {
  demoConnections,
  demoConversations,
  demoProfile,
  demoProfiles,
  demoRooms,
} from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const greetingName = (value) => String(value || "there").trim().split(/\s+/)[0] || "there";

const compatibilityFor = (person, me) => {
  if (typeof person?.compatibility === "number") return person.compatibility;
  const mine = new Set((me?.interests || []).map((item) => String(item).toLowerCase()));
  const shared = Array.isArray(person?.interests)
    ? person.interests.filter((item) => mine.has(String(item).toLowerCase())).length
    : 0;
  return Math.min(98, 78 + shared * 6);
};

const isFresh = (person) => {
  if (typeof person?.online === "boolean") return person.online;
  if (!person?.last_seen_at || person.show_online_status === false) return false;
  return Date.now() - new Date(person.last_seen_at).getTime() < 15 * 60 * 1000;
};

export default function Home({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [picks, setPicks] = useState(() => (demoMode ? demoProfiles.slice(0, 3) : []));
  const [connectionStats, setConnectionStats] = useState({
    total: demoMode ? demoConnections.length : 0,
    accepted: demoMode
      ? demoConnections.filter((item) => item.direction === "connected").length
      : 0,
    pending: demoMode
      ? demoConnections.filter((item) => item.direction !== "connected").length
      : 0,
  });
  const [subscription, setSubscription] = useState(() =>
    demoMode ? { status: demoProfile.role === "premium" ? "active" : "none" } : null,
  );
  const [loading, setLoading] = useState(!demoMode);

  const userId = session?.user?.id;

  useEffect(() => {
    if (demoMode) {
      setPicks(demoProfiles.slice(0, 3));
      setConnectionStats({
        total: demoConnections.length,
        accepted: demoConnections.filter((item) => item.direction === "connected").length,
        pending: demoConnections.filter((item) => item.direction !== "connected").length,
      });
      setSubscription({ status: demoProfile.role === "premium" ? "active" : "none" });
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
      const [picksResult, connectionsResult, subscriptionResult] = await Promise.all([
        supabase
          .from("discoverable_profiles")
          .select(
            "id,display_name,age,avatar_url,verification_status,city,interests,last_seen_at",
          )
          .neq("id", userId)
          .limit(3),
        supabase
          .from("connections")
          .select("id,status", { count: "exact" })
          .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
        supabase
          .from("subscriptions")
          .select("id,status")
          .eq("user_id", userId)
          .eq("status", "active")
          .maybeSingle(),
      ]);

      if (!live) return;
      const errors = [picksResult.error, connectionsResult.error, subscriptionResult.error].filter(
        Boolean,
      );
      if (errors.length) notify(errorMessage(errors[0], "Could not refresh your dashboard."), "error");

      const links = connectionsResult.data || [];
      setPicks(picksResult.data || []);
      setConnectionStats({
        total: connectionsResult.count ?? links.length,
        accepted: links.filter((row) => row.status === "accepted").length,
        pending: links.filter((row) => row.status === "pending").length,
      });
      setSubscription(subscriptionResult.data || null);
      setLoading(false);
    };
    load();
    return () => {
      live = false;
    };
  }, [demoMode, userId, notify]);

  const scoredPicks = useMemo(
    () =>
      picks.map((person) => ({
        ...person,
        score: compatibilityFor(person, profile || demoProfile),
      })),
    [picks, profile],
  );

  const averageScore = scoredPicks.length
    ? Math.round(
        scoredPicks.reduce((sum, person) => sum + person.score, 0) / scoredPicks.length,
      )
    : 0;
  const membershipActive = isPremium || subscription?.status === "active";

  const quickActions = [
    {
      id: "Discover",
      icon: Compass,
      label: "Discover",
      copy: "Meet thoughtful people who share your rhythm.",
      meta: `${scoredPicks.length} fresh picks today`,
    },
    {
      id: "Messages",
      icon: MessageCircle,
      label: "Messages",
      copy: "Pick up where your best conversations left off.",
      meta: demoMode ? `${demoConversations.length} active threads` : "Your private threads",
    },
    {
      id: "Rooms",
      icon: CalendarHeart,
      label: "Rooms",
      copy: "Host or join a calm, private space for conversation.",
      meta: demoMode ? `${demoRooms.length} rooms available` : "Private rooms",
    },
    {
      id: "Subscription",
      icon: Crown,
      label: "Premium",
      copy: membershipActive
        ? "Manage your membership and premium benefits."
        : "Unlock insights, rooms and priority placement.",
      meta: membershipActive ? "Membership active" : "Upgrade your experience",
    },
  ];

  const safetyItems = [
    {
      label: "Adults-only community",
      detail: "Every member confirms they are 18 or older.",
      done: true,
    },
    {
      label: "Verified identity",
      detail:
        profile?.verification_status === "verified" || demoMode
          ? "Your verified badge is visible to others."
          : "Finish verification to earn your badge.",
      done: profile?.verification_status === "verified" || demoMode,
    },
    {
      label: "Blocking and reporting",
      detail: "You control who can reach you, at any time.",
      done: true,
    },
    {
      label: "Private by default",
      detail: "You decide what appears on your profile.",
      done: true,
    },
  ];

  return (
    <div className="home-screen" data-screen={active}>
      <section className="home-hero" aria-labelledby="home-greeting">
        <div className="home-hero-copy">
          <Badge tone="gold" icon={Sparkles}>
            Your AMORA space
          </Badge>
          <p className="home-hero-eyebrow">Welcome back</p>
          <h2 id="home-greeting">
            Good to see you, <em>{greetingName(profile?.display_name || session?.user?.email)}</em>.
          </h2>
          <p className="home-hero-lead">
            Real connections start with a little intention. Your curated picks are ready, and
            there are new people worth meeting today.
          </p>
          <div className="home-hero-actions">
            <Button icon={Compass} onClick={() => setActive("Discover")}>
              Explore new people
            </Button>
            <Button
              variant="glass"
              icon={isPremium ? TrendingUp : Crown}
              onClick={() => setActive(isPremium ? "Profile Analytics" : "Subscription")}
            >
              {isPremium ? "See your insights" : "Explore Premium"}
            </Button>
          </div>
          <div className="home-hero-trust" aria-label="Trust signals">
            <span>
              <ShieldCheck size={15} /> Verified community
            </span>
            <span>
              <LockKeyhole size={15} /> Private conversations
            </span>
            <span>
              <UsersRound size={15} /> 18+ only
            </span>
          </div>
        </div>

        <Card className="home-compatibility" padded>
          <div className="home-compatibility-head">
            <span className="home-compatibility-icon">
              <Sparkles size={20} />
            </span>
            <Badge tone="green">Live</Badge>
          </div>
          <p className="home-compat-label">Your compatibility pulse</p>
          <strong className="home-compat-score">{averageScore || "--"}%</strong>
          <Progress value={averageScore} className="home-compat-progress" />
          <p className="home-compat-copy">
            Based on shared interests across today&apos;s most compatible members.
          </p>
          <div className="home-compatibility-meta">
            <KeyValue label="Top pick" value={scoredPicks[0]?.display_name || "—"} />
            <KeyValue label="New matches" value={connectionStats.pending} />
          </div>
          <Button
            variant="text"
            size="sm"
            iconRight={ArrowRight}
            onClick={() => setActive("Discover")}
          >
            Review your picks
          </Button>
        </Card>
      </section>

      <div className="home-stat-grid" aria-label="Your AMORA snapshot">
        <Stat
          label="Compatibility score"
          value={`${averageScore || "--"}%`}
          icon={Sparkles}
          delta="Updated today"
          tone="rose"
        />
        <Stat
          label="Connections"
          value={connectionStats.total}
          icon={HeartHandshake}
          delta={`${connectionStats.accepted} mutually connected`}
          tone="ruby"
        />
        <Stat
          label="Pending requests"
          value={connectionStats.pending}
          icon={UsersRound}
          delta="Awaiting your response"
          tone="gold"
        />
      </div>

      <section className="home-section" aria-labelledby="home-actions-title">
        <SectionHeader
          eyebrow="Jump back in"
          title="Quick actions"
          description="Everything you need to keep your connections moving."
        />
        <div className="home-action-grid" id="home-actions-title">
          {quickActions.map(({ id, icon: Icon, label, copy, meta }) => (
            <button
              type="button"
              key={id}
              className="home-action-card"
              onClick={() => setActive(id)}
            >
              <span className="home-action-icon">
                <Icon size={20} />
              </span>
              <span className="home-action-body">
                <strong>{label}</strong>
                <small>{copy}</small>
              </span>
              <span className="home-action-meta">{meta}</span>
              <ArrowRight size={16} className="home-action-arrow" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-picks-title">
        <SectionHeader
          eyebrow="Handpicked for you"
          title="Today's top picks"
          description="A small, thoughtful selection based on your interests and activity."
          action={
            <Button
              variant="text"
              size="sm"
              iconRight={ArrowRight}
              onClick={() => setActive("Discover")}
            >
              See everyone
            </Button>
          }
        />
        {loading ? (
          <div className="home-pick-grid" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="home-pick-skeleton" />
            ))}
          </div>
        ) : scoredPicks.length ? (
          <div className="home-pick-grid" id="home-picks-title">
            {scoredPicks.map((person) => (
              <article className="home-pick-card" key={person.id}>
                <div className="home-pick-head">
                  <Avatar
                    name={person.display_name}
                    src={person.avatar_url}
                    size="lg"
                    online={isFresh(person)}
                    className="home-pick-avatar"
                  />
                  <div className="home-pick-identity">
                    <h3>
                      {person.display_name}
                      {person.age ? <span>, {person.age}</span> : null}
                    </h3>
                    <span className="home-pick-location">
                      <MapPin size={12} /> {person.city || "Nearby"}
                    </span>
                  </div>
                  <Badge tone="gold" icon={Sparkles}>
                    {person.score}%
                  </Badge>
                </div>
                {person.verification_status === "verified" || person.verified ? (
                  <Verified compact />
                ) : null}
                <p className="home-pick-bio">
                  {person.bio || "A thoughtful member waiting to say hello."}
                </p>
                <div className="home-pick-tags" aria-label="Interests">
                  {(person.interests || []).slice(0, 3).map((interest) => (
                    <span key={interest}>{interest}</span>
                  ))}
                </div>
                <Button
                  variant="text"
                  size="sm"
                  iconRight={ArrowRight}
                  onClick={() => setActive("Discover")}
                >
                  View profile
                </Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Compass}
            title="No picks just yet"
            description="Check back soon — new members become discoverable every day."
            action={
              <Button variant="glass" onClick={() => setActive("Discover")}>
                Open discovery
              </Button>
            }
          />
        )}
      </section>

      <div className="home-bottom-grid">
        <Card className="home-safety" padded>
          <SectionHeader
            eyebrow="Your protection"
            title="Safety checklist"
            description="The controls that keep AMORA intentional and respectful."
            action={
              <Button variant="text" size="sm" onClick={() => setActive("Safety")}>
                Safety center
              </Button>
            }
          />
          <ul className="home-safety-list">
            {safetyItems.map((item) => (
              <li key={item.label} className={cx("home-safety-item", !item.done && "pending")}>
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.detail}</small>
                </span>
              </li>
            ))}
          </ul>
          <Notice tone="info">You can report or block any member from their profile at any time.</Notice>
        </Card>

        <Card className="home-membership" padded>
          <div className="home-membership-head">
            <span className="home-membership-mark">
              <Crown size={22} />
            </span>
            <div>
              <p className="home-membership-eyebrow">Membership</p>
              <h3>{membershipActive ? "Premium member" : "Regular member"}</h3>
            </div>
            <Badge tone={membershipActive ? "gold" : "neutral"}>
              {membershipActive ? "ACTIVE" : "FREE"}
            </Badge>
          </div>
          <p className="home-membership-copy">
            {membershipActive
              ? "Your premium benefits are live: private rooms, invitations, and profile insights."
              : "Upgrade for private rooms, invitations, and a closer look at your profile insights."}
          </p>
          <div className="home-membership-details">
            <KeyValue label="Plan" value={membershipActive ? "AMORA Premium" : "Free access"} />
            <KeyValue
              label="Status"
              value={membershipActive ? "Active" : subscription?.status || "No active plan"}
            />
            <KeyValue label="Renewal" value={demoMode ? "12 Dec 2026" : "Managed by billing"} />
            {isAdmin ? <KeyValue label="Operations" value="Admin access enabled" /> : null}
          </div>
          <Button
            variant={membershipActive ? "glass" : "primary"}
            icon={membershipActive ? undefined : Crown}
            iconRight={membershipActive ? ArrowRight : undefined}
            onClick={() => setActive("Subscription")}
          >
            {membershipActive ? "Manage membership" : "Go Premium"}
          </Button>
        </Card>
      </div>
    </div>
  );
}

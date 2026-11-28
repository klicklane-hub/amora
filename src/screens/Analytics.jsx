import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Crown,
  Eye,
  HeartHandshake,
  LockKeyhole,
  MessageCircle,
  Sparkles,
  TrendingUp,
  UsersRound,
  Video,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Field,
  KeyValue,
  Notice,
  Progress,
  SectionHeader,
  Select,
  Skeleton,
  Stat,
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

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const formatNumber = (value) => new Intl.NumberFormat("en-US").format(Number(value) || 0);

const strengthFor = (currentProfile) => {
  if (!currentProfile) return 0;
  const checks = [
    Boolean(currentProfile.avatar_url),
    Boolean(currentProfile.bio),
    (currentProfile.interests || []).length >= 3,
    Boolean(currentProfile.city),
    currentProfile.verification_status === "verified",
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
};

const demoStats = () => ({
  views: 1284,
  connectionRate: 34,
  messages: demoConversations.reduce((sum, conversation) => sum + conversation.messages.length, 0) * 18,
  roomVisits: demoRooms.length * 14 + 13,
  weekly: [12, 18, 14, 26, 21, 9, 6],
  funnel: [
    { label: "Profile views", value: 1284 },
    { label: "Profiles explored", value: 312 },
    { label: "Requests sent", value: demoConnections.length * 17 },
    { label: "Conversations started", value: demoConversations.length * 11 },
  ],
  responseRate: 82,
  profileStrength: 92,
  peak: "Thursday, 8 – 10 PM",
  avgReply: "11 min",
  topInterest: demoProfile.interests[0],
  verifiedBoost: "+28%",
});

const emptyStats = (currentProfile) => ({
  views: 0,
  connectionRate: 0,
  messages: 0,
  roomVisits: 0,
  weekly: WEEKDAYS.map(() => 0),
  funnel: [
    { label: "Profile views", value: 0 },
    { label: "Profiles explored", value: 0 },
    { label: "Requests sent", value: 0 },
    { label: "Conversations started", value: 0 },
  ],
  responseRate: 0,
  profileStrength: strengthFor(currentProfile),
  peak: "Collecting activity",
  avgReply: "—",
  topInterest: currentProfile?.interests?.[0] || "—",
  verifiedBoost: "—",
});

export default function Analytics({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [period, setPeriod] = useState("7d");
  const [stats, setStats] = useState(() => (demoMode ? demoStats() : emptyStats(profile)));
  const [loading, setLoading] = useState(!demoMode);

  const userId = session?.user?.id;

  useEffect(() => {
    if (demoMode) {
      setStats(demoStats());
      setLoading(false);
      return undefined;
    }
    if (!userId) {
      setStats(emptyStats(profile));
      setLoading(false);
      return undefined;
    }

    let live = true;
    setLoading(true);
    const scope = `requester_id.eq.${userId},addressee_id.eq.${userId}`;
    const load = async () => {
      const [allLinks, acceptedLinks, messages, roomMessages] = await Promise.all([
        supabase.from("connections").select("id", { count: "exact", head: true }).or(scope),
        supabase
          .from("connections")
          .select("id", { count: "exact", head: true })
          .eq("status", "accepted")
          .or(scope),
        supabase.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", userId),
        supabase.from("room_messages").select("id", { count: "exact", head: true }).eq("user_id", userId),
      ]);

      if (!live) return;
      const errors = [
        allLinks.error,
        acceptedLinks.error,
        messages.error,
        roomMessages.error,
      ].filter(Boolean);
      if (errors.length) notify(errorMessage(errors[0], "Could not load all of your insights."), "error");

      const total = allLinks.count || 0;
      const accepted = acceptedLinks.count || 0;
      const messageCount = messages.count || 0;
      setStats({
        ...emptyStats(profile),
        connectionRate: total ? Math.round((accepted / total) * 100) : 0,
        messages: messageCount,
        roomVisits: roomMessages.count || 0,
        responseRate: total ? Math.round((accepted / total) * 100) : 0,
        funnel: [
          { label: "Profile views", value: 0 },
          { label: "Connection requests", value: total },
          { label: "Connections made", value: accepted },
          { label: "Messages sent", value: messageCount },
        ],
      });
      setLoading(false);
    };
    load();
    return () => {
      live = false;
    };
  }, [demoMode, userId, profile, notify]);

  const multiplier = period === "30d" ? 4 : 1;
  const scale = (value) => (demoMode ? Math.round((value || 0) * multiplier) : value || 0);
  const weekly = useMemo(
    () => stats.weekly.map((value, index) => ({ day: WEEKDAYS[index], value: scale(value) })),
    [stats.weekly, demoMode, multiplier],
  );
  const weeklyMax = Math.max(1, ...weekly.map((day) => day.value));
  const funnelMax = Math.max(1, ...stats.funnel.map((step) => step.value));

  const highlights = [
    {
      label: "Peak engagement",
      value: stats.peak,
      detail: "When your profile gets the most attention.",
      icon: TrendingUp,
    },
    {
      label: "Average first reply",
      value: stats.avgReply,
      detail: "Based on your accepted conversations.",
      icon: MessageCircle,
    },
    {
      label: "Top shared interest",
      value: stats.topInterest,
      detail: "The topic most likely to start a conversation.",
      icon: Sparkles,
    },
    {
      label: "Verified profile lift",
      value: stats.verifiedBoost,
      detail: "How verification changes your visibility.",
      icon: Crown,
    },
  ];

  return (
    <div className="analytics-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Premium insights"
        title="Your profile analytics"
        description="A clear view of how people find you, reach out, and start conversations."
        action={
          <div className="analytics-head-actions">
            <Badge tone="gold" icon={Crown}>
              {demoMode || isPremium ? "Premium" : "Preview"}
            </Badge>
            <Field label="Reporting period">
              <Select value={period} onChange={(event) => setPeriod(event.target.value)}>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
              </Select>
            </Field>
          </div>
        }
      />

      {demoMode ? (
        <Notice tone="info">Preview mode: charts use sample data so you can explore the experience.</Notice>
      ) : null}
      {!demoMode && !isPremium ? (
        <Notice tone="warning">
          Profile analytics is a Premium benefit. You&apos;re seeing a limited view.{" "}
          <button type="button" onClick={() => setActive("Subscription")}>
            See plans
          </button>
        </Notice>
      ) : null}

      {loading ? (
        <div className="analytics-summary" aria-busy="true">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="analytics-skeleton" />
          ))}
        </div>
      ) : (
        <div className="analytics-summary">
          <Stat
            label="Profile views"
            value={formatNumber(scale(stats.views))}
            icon={Eye}
            delta={demoMode ? "+18.4% vs last period" : "Live count"}
            tone="rose"
          />
          <Stat
            label="Connection rate"
            value={`${stats.connectionRate}%`}
            icon={HeartHandshake}
            delta={demoMode ? "Above average" : "Accepted / requests"}
            tone="ruby"
          />
          <Stat
            label="Messages sent"
            value={formatNumber(scale(stats.messages))}
            icon={MessageCircle}
            delta={demoMode ? "+9 this week" : "Live count"}
            tone="gold"
          />
          <Stat
            label="Room visits"
            value={formatNumber(scale(stats.roomVisits))}
            icon={Video}
            delta={demoMode ? "Private rooms" : "Live count"}
            tone="green"
          />
        </div>
      )}

      <div className="analytics-main-grid">
        <Card className="analytics-chart" padded>
          <div className="analytics-card-head">
            <div>
              <p className="analytics-card-eyebrow">Engagement</p>
              <h3>Weekly activity</h3>
            </div>
            <Badge tone="neutral" icon={Activity}>
              {period === "7d" ? "7 days" : "30 days"}
            </Badge>
          </div>
          <p className="analytics-card-copy">
            A snapshot of your views, replies and room visits across the week.
          </p>
          <div className="analytics-week" aria-label="Weekly activity chart">
            {weekly.map((day) => (
              <div className="analytics-week-day" key={day.day}>
                <b>{day.value ? formatNumber(day.value) : "0"}</b>
                <div className="analytics-bar-track">
                  <span
                    className="analytics-bar-fill"
                    style={{ height: `${Math.max(4, (day.value / weeklyMax) * 100)}%` }}
                  />
                </div>
                <small>{day.day}</small>
              </div>
            ))}
          </div>
          <div className="analytics-chart-footer">
            <span>
              <i className="analytics-legend-dot" /> Your activity
            </span>
            <span>Peak day: {stats.peak}</span>
          </div>
        </Card>

        <Card className="analytics-funnel" padded>
          <div className="analytics-card-head">
            <div>
              <p className="analytics-card-eyebrow">Journey</p>
              <h3>From view to conversation</h3>
            </div>
            <Badge tone="gold" icon={ArrowUpRight}>
              {stats.connectionRate}% rate
            </Badge>
          </div>
          <p className="analytics-card-copy">
            See where interest turns into real connection on AMORA.
          </p>
          <div className="analytics-funnel-list">
            {stats.funnel.map((step, index) => (
              <div className="analytics-funnel-step" key={step.label}>
                <div className="analytics-funnel-label">
                  <span>{index + 1}. {step.label}</span>
                  <strong>{formatNumber(step.value)}</strong>
                </div>
                <div className="analytics-funnel-track">
                  <span
                    className={cx("analytics-funnel-fill", index === 0 && "analytics-funnel-fill-first")}
                    style={{ width: `${Math.max(2, (step.value / funnelMax) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <Notice tone="success">Complete your profile to improve every step of this funnel.</Notice>
        </Card>
      </div>

      <div className="analytics-detail-grid">
        <Card className="analytics-strength" padded>
          <div className="analytics-card-head">
            <div>
              <p className="analytics-card-eyebrow">Profile quality</p>
              <h3>Your profile strength</h3>
            </div>
            <UsersRound size={20} />
          </div>
          <strong className="analytics-strength-value">{stats.profileStrength}%</strong>
          <Progress value={stats.profileStrength} className="analytics-strength-progress" />
          <p className="analytics-card-copy">
            Profiles with a photo, bio, interests and verification get the most meaningful replies.
          </p>
          <div className="analytics-strength-list">
            <div><CheckRow done={Boolean(profile?.avatar_url || demoMode)} label="Profile photo" /></div>
            <div><CheckRow done={Boolean(profile?.bio || demoMode)} label="About you" /></div>
            <div><CheckRow done={(profile?.interests || demoProfile.interests).length >= 3} label="Three or more interests" /></div>
            <div><CheckRow done={profile?.verification_status === "verified" || demoMode} label="Verified identity" /></div>
          </div>
          <Button variant="text" size="sm" iconRight={ArrowUpRight} onClick={() => setActive("Profile")}>
            Edit your profile
          </Button>
        </Card>

        <Card className="analytics-highlights" padded>
          <div className="analytics-card-head">
            <div>
              <p className="analytics-card-eyebrow">What stands out</p>
              <h3>Highlights</h3>
            </div>
            <Sparkles size={20} />
          </div>
          <div className="analytics-highlight-grid">
            {highlights.map(({ label, value, detail, icon: Icon }) => (
              <article className="analytics-highlight" key={label}>
                <span className="analytics-highlight-icon"><Icon size={17} /></span>
                <strong>{value}</strong>
                <small>{label}</small>
                <p>{detail}</p>
              </article>
            ))}
          </div>
          <div className="analytics-key-values">
            <KeyValue label="View trend" value={demoMode ? "Steady growth" : "Not enough data"} />
            <KeyValue label="Best performing prompt" value={demoProfiles[0]?.prompt || "—"} />
            <KeyValue label="Response rate" value={`${stats.responseRate}%`} />
          </div>
        </Card>
      </div>

      <Card className="analytics-privacy" padded>
        <span className="analytics-privacy-icon"><LockKeyhole size={19} /></span>
        <div>
          <strong>Your insights stay yours</strong>
          <p>
            Analytics are private to your account. Other members never see your viewing activity,
            response rates or charts — only the profile details you choose to share.
          </p>
        </div>
        <Button variant="text" size="sm" onClick={() => setActive("Safety")}>
          Privacy controls
        </Button>
      </Card>
    </div>
  );
}

function CheckRow({ done, label }) {
  return (
    <span className={cx("analytics-check-row", done && "analytics-check-row-done")}>
      <i aria-hidden="true">{done ? "✓" : "○"}</i>
      {label}
    </span>
  );
}

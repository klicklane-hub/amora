import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  BadgeCheck,
  Check,
  Clock3,
  Copy,
  Gift,
  Link2,
  Share2,
  Sparkles,
  UsersRound,
} from "lucide-react";
import {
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
  cx,
} from "../components/ui";
import { demoReferrals } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const DEFAULT_CODE = "AMORA";
const DEFAULT_TARGET = 3;

const TIERS = [
  { count: 1, label: "First friend", reward: "1 week of Regular Access" },
  { count: 3, label: "Trusted circle", reward: "1 month of Premium" },
  { count: 5, label: "AMORA ambassador", reward: "3 months of Premium" },
];

const isQualified = (row) =>
  row?.status === "qualified" || row?.qualified === true || row?.state === "qualified";

const displayName = (row) =>
  row?.display_name ||
  row?.referred_display_name ||
  row?.referred?.display_name ||
  row?.profile?.display_name ||
  (row?.referred_id ? `Member ${String(row.referred_id).slice(0, 6)}` : "AMORA member");

const formattedDate = (row) => {
  const value = row?.created_at || row?.qualified_at || row?.date;
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const statusFor = (row) =>
  isQualified(row)
    ? { label: "Qualified", tone: "green" }
    : { label: "Pending", tone: "gold" };

export default function Referrals({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [code, setCode] = useState(demoMode ? DEFAULT_CODE : "");
  const [referrals, setReferrals] = useState(() =>
    demoMode ? demoReferrals.map((row) => ({ ...row })) : [],
  );
  const [cycle, setCycle] = useState(null);
  const [loading, setLoading] = useState(!demoMode);
  const [sharing, setSharing] = useState(false);

  const userId = session?.user?.id;
  const link = useMemo(
    () => `${window.location.origin}/?ref=${encodeURIComponent(code || DEFAULT_CODE)}`,
    [code],
  );

  const reload = useCallback(async () => {
    if (demoMode) {
      setCode(DEFAULT_CODE);
      setReferrals(demoReferrals.map((row) => ({ ...row })));
      setCycle(null);
      setLoading(false);
      return;
    }
    if (!userId) {
      setLoading(false);
      return;
    }

    let live = true;
    setLoading(true);
    const [codesResult, referralsResult, cyclesResult] = await Promise.all([
      supabase.from("referral_codes").select("*").eq("user_id", userId).maybeSingle(),
      supabase
        .from("referrals")
        .select("*")
        .eq("referrer_id", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("free_access_cycles")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);
    if (!live) return;

    const errors = [codesResult.error, referralsResult.error, cyclesResult.error].filter(Boolean);
    if (errors.length) notify(errorMessage(errors[0], "Could not load your referral details."), "error");

    const codeRow = codesResult.data;
    setCode(codeRow?.code || codeRow?.referral_code || DEFAULT_CODE);
    setReferrals(referralsResult.data || []);
    setCycle((cyclesResult.data || [])[0] || null);
    setLoading(false);
    return () => {
      live = false;
    };
  }, [demoMode, userId, notify]);

  useEffect(() => {
    let live = true;
    reload().then((cleanup) => {
      if (!live) cleanup?.();
    });
    return () => {
      live = false;
    };
  }, [reload]);

  const qualified = useMemo(() => referrals.filter(isQualified).length, [referrals]);
  const pending = referrals.length - qualified;
  const target = Number(cycle?.target_referrals || cycle?.qualified_target) || DEFAULT_TARGET;
  const progress = Math.min(100, Math.round((qualified / target) * 100));
  const nextTier = TIERS.find((tier) => qualified < tier.count);

  const copyLink = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard is unavailable");
      await navigator.clipboard.writeText(link);
      notify("Referral link copied. Share it with someone who'd love AMORA.");
    } catch {
      notify("Couldn't copy automatically. Select the link and copy it manually.", "error");
    }
  };

  const shareLink = async () => {
    if (!navigator.share) {
      notify("Sharing isn't available in this browser. Copy the link instead.", "info");
      return;
    }
    setSharing(true);
    try {
      await navigator.share({
        title: "Join me on AMORA",
        text: `I think you'd love AMORA. Use my invite link: ${code || DEFAULT_CODE}`,
        url: link,
      });
      notify("Invitation shared.");
    } catch (error) {
      if (error?.name !== "AbortError") notify("Sharing was cancelled or unavailable.", "info");
    } finally {
      setSharing(false);
    }
  };

  const rewardText = cycle?.reward_description || cycle?.reward || nextTier?.reward || "Your next reward";

  return (
    <div className="referrals-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Invite & Earn"
        title="Good company is worth sharing"
        description="Invite people you trust. When a friend signs up and qualifies, both of you unlock something good."
        action={
          <Badge tone="gold" icon={Gift}>
            Earn free access
          </Badge>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: your referral link, copy action and progress are simulated locally.
        </Notice>
      )}

      <Card className="referrals-hero" padded>
        <div className="referrals-hero-copy">
          <span className="referrals-hero-icon"><Sparkles size={22} /></span>
          <div>
            <div className="eyebrow">Your personal invitation</div>
            <h2>Give an invitation, get a little extra</h2>
            <p>
              Share your unique link with friends. You&apos;ll earn free access when they create an
              account and complete the qualifying steps.
            </p>
          </div>
        </div>
        <div className="referrals-link-box">
          <label htmlFor="referral-link">Your referral link</label>
          <div className="referrals-link-field">
            <Link2 size={16} aria-hidden="true" />
            <input id="referral-link" readOnly value={link} onFocus={(event) => event.target.select()} />
            <Button size="sm" icon={Copy} onClick={copyLink}>Copy</Button>
            <Button size="sm" variant="glass" icon={Share2} loading={sharing} onClick={shareLink}>
              Share
            </Button>
          </div>
          <small>
            Referral code: <strong>{code || DEFAULT_CODE}</strong>
          </small>
        </div>
      </Card>

      <div className="referrals-summary">
        <Stat label="Friends invited" value={loading ? "…" : referrals.length} icon={UsersRound} tone="ruby" />
        <Stat label="Qualified" value={loading ? "…" : qualified} icon={BadgeCheck} tone="green" />
        <Stat label="Pending" value={loading ? "…" : pending} icon={Clock3} tone="gold" />
        <Stat label="Reward tier" value={TIERS.filter((tier) => qualified >= tier.count).length || "—"} icon={Award} tone="rose" />
      </div>

      <div className="referrals-progress-grid">
        <Card className="referrals-progress" padded>
          <div className="subscription-block-head referrals-block-head">
            <div>
              <div className="eyebrow">Your progress</div>
              <h3>{qualified} of {target} qualified referrals</h3>
            </div>
            <Badge tone="green">{progress}%</Badge>
          </div>
          {loading ? (
            <Skeleton className="referrals-skeleton" />
          ) : (
            <>
              <Progress value={progress} className="referrals-progress-bar" />
              <p>
                {nextTier
                  ? `${nextTier.count - qualified} more qualified ${nextTier.count - qualified === 1 ? "friend" : "friends"} until ${nextTier.reward.toLowerCase()}.`
                  : "You've unlocked every referral reward. Thank you for growing AMORA."}
              </p>
              <div className="referrals-key-values">
                <KeyValue label="Current reward" value={rewardText} />
                <KeyValue label="Cycle status" value={cycle?.status || (qualified >= target ? "Ready" : "In progress")} />
              </div>
            </>
          )}
        </Card>

        <Card className="referrals-tiers" padded>
          <div className="subscription-block-head referrals-block-head">
            <div>
              <div className="eyebrow">Reward ladder</div>
              <h3>More friends, more AMORA</h3>
            </div>
            <Gift size={20} aria-hidden="true" />
          </div>
          <ol className="referrals-tier-list">
            {TIERS.map((tier) => {
              const unlocked = qualified >= tier.count;
              return (
                <li
                  key={tier.count}
                  className={cx("referrals-tier", unlocked && "referrals-tier-unlocked")}
                >
                  <span className="referrals-tier-icon">
                    {unlocked ? <Check size={16} /> : <Award size={16} />}
                  </span>
                  <div>
                    <strong>{tier.label}</strong>
                    <small>{tier.count} qualified {tier.count === 1 ? "referral" : "referrals"}</small>
                  </div>
                  <span className="referrals-tier-reward">{tier.reward}</span>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>

      <Card className="referrals-activity" padded>
        <div className="subscription-block-head referrals-block-head">
          <div>
            <div className="eyebrow">Activity</div>
            <h3>Your referred friends</h3>
          </div>
          <Badge tone="neutral">{referrals.length} total</Badge>
        </div>
        {loading ? (
          <div className="referrals-list" aria-busy="true">
            {[0, 1, 2].map((key) => <Skeleton key={key} className="referrals-skeleton" />)}
          </div>
        ) : referrals.length ? (
          <ul className="referrals-list">
            {referrals.map((row) => {
              const status = statusFor(row);
              return (
                <li className="referrals-row" key={row.id || `${row.name}-${row.date}`}>
                  <span className="referrals-row-icon">
                    {isQualified(row) ? <BadgeCheck size={17} /> : <Clock3 size={17} />}
                  </span>
                  <div>
                    <strong>{row.name || displayName(row)}</strong>
                    <small>{formattedDate(row)}</small>
                  </div>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={UsersRound}
            title="No referrals yet"
            description="Share your link with a friend to see their progress here."
            action={<Button icon={Copy} onClick={copyLink}>Copy your link</Button>}
          />
        )}
      </Card>

      <Card className="referrals-note" padded>
        <ShieldNote />
        <div>
          <strong>Fair play matters</strong>
          <p>
            Qualified referrals are real people who create a genuine account. Self-referrals,
            duplicate accounts and incentive abuse are not eligible for rewards.
          </p>
        </div>
        <Button variant="text" size="sm" onClick={() => setActive("Safety")}>
          Safety center
        </Button>
      </Card>
    </div>
  );
}

function ShieldNote() {
  return (
    <span className="referrals-note-icon" aria-hidden="true">
      <BadgeCheck size={19} />
    </span>
  );
}

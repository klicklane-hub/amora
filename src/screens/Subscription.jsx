import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Crown,
  LockKeyhole,
  Minus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  KeyValue,
  Notice,
  SectionHeader,
  Skeleton,
  cx,
} from "../components/ui";
import { demoPlans, demoProfile } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const COMPARISON = [
  { label: "Browse discoverable profiles", values: [true, true, true] },
  { label: "Connection requests", values: [true, true, true] },
  { label: "Unlimited private messages", values: [false, true, true] },
  { label: "Read receipts", values: [false, true, true] },
  { label: "Priority discovery", values: [false, true, true] },
  { label: "Private room ownership", values: [false, false, true] },
  { label: "Room invitations & calls", values: [false, false, true] },
  { label: "Profile insights", values: [false, false, true] },
  { label: "Verified priority placement", values: [false, false, true] },
];

const FAQ = [
  {
    question: "Can I cancel at any time?",
    answer:
      "Yes. Cancel from the subscriptions list below and your membership stays active until the end of the current billing period. You can resume before that date with no interruption.",
  },
  {
    question: "When will I be charged?",
    answer:
      "Paystack processes the payment when you choose a plan. Memberships renew monthly on the same date unless you cancel before the renewal date shown above.",
  },
  {
    question: "Is my card information stored by AMORA?",
    answer:
      "No. Card details are handled securely by Paystack. AMORA only receives a payment reference and your membership status, never raw card numbers.",
  },
  {
    question: "What happens when I upgrade or switch plans?",
    answer:
      "Your new tier takes effect as soon as payment is confirmed. Any remaining benefits from a cancelled plan end at the next renewal date.",
  },
  {
    question: "Do referrals affect my membership?",
    answer:
      "Qualified referrals can unlock free access cycles. Visit Invite & Earn to see your current progress and rewards.",
  },
];

const freePlan = demoPlans[0];

const demoSubscriptions = (currentProfile) => {
  const role = currentProfile?.role;
  if (role !== "premium" && role !== "regular") return [];
  return [
    {
      id: "demo-subscription",
      subscription_type: role === "premium" ? "premium_profile" : "regular_access",
      status: "active",
      current_period_end: "2026-12-12T00:00:00Z",
      cancel_at_period_end: false,
    },
  ];
};

const subscriptionType = (row) =>
  row?.subscription_type || row?.plan_type || row?.type || row?.plan || row?.billing_plan?.subscription_type;

const subscriptionName = (row, plans) => {
  const type = subscriptionType(row);
  const plan = plans.find((item) => item.id === type || item.subscription_type === type);
  return plan?.name || (type === "regular_access" ? "Regular Access" : "Premium");
};

const renewalDate = (row) => {
  const value = row?.current_period_end || row?.expires_at || row?.renews_at || row?.period_end;
  if (!value) return "Monthly";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Monthly";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const mapLivePlan = (row) => {
  const type = row.subscription_type;
  const sample = demoPlans.find((plan) => plan.id === type) || {};
  const amount = Number(row.amount_minor || 0) / 100;
  const price = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: row.currency || "USD",
    maximumFractionDigits: 0,
  }).format(amount);
  return {
    id: type,
    subscription_type: type,
    name: row.name || sample.name || "AMORA membership",
    price,
    period: row.interval === "monthly" ? "month" : row.interval || "month",
    description: sample.description || "More room to build meaningful connections.",
    features: sample.features || demoPlans[0].features,
    cta: sample.cta || "Choose plan",
    featured: type === "premium_profile",
  };
};

export default function Subscription({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [plans, setPlans] = useState(demoMode ? demoPlans : [freePlan]);
  const [subscriptions, setSubscriptions] = useState(() =>
    demoMode ? demoSubscriptions(demoProfile) : [],
  );
  const [loading, setLoading] = useState(!demoMode);
  const [busy, setBusy] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  const userId = session?.user?.id;

  const reload = useCallback(async () => {
    if (demoMode) {
      setPlans(demoPlans);
      setSubscriptions(demoSubscriptions(demoProfile));
      setLoading(false);
      return;
    }
    if (!userId) {
      setLoading(false);
      return;
    }

    let live = true;
    setLoading(true);
    const [plansResult, subsResult] = await Promise.all([
      supabase
        .from("billing_plans")
        .select("id,subscription_type,name,currency,amount_minor,interval,active")
        .eq("active", true)
        .order("amount_minor", { ascending: true }),
      supabase
        .from("subscriptions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    ]);
    if (!live) return;

    const errors = [plansResult.error, subsResult.error].filter(Boolean);
    if (errors.length) notify(errorMessage(errors[0], "Could not load membership details."), "error");
    setPlans([freePlan, ...(plansResult.data || []).map(mapLivePlan)]);
    setSubscriptions(subsResult.data || []);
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

  useEffect(() => {
    if (demoMode) return undefined;
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("paystack_reference");
    if (!reference) return undefined;

    let live = true;
    setVerifying(true);
    supabase
      .functions.invoke("paystack-verify", { body: { reference } })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) {
          notify(errorMessage(error, "We could not verify this payment."), "error");
          return;
        }
        notify("Payment verified. Your membership is being updated.");
        window.history.replaceState({}, document.title, window.location.pathname);
        reload();
      })
      .catch((error) => {
        if (live) notify(errorMessage(error, "We could not verify this payment."), "error");
      })
      .finally(() => {
        if (live) setVerifying(false);
      });
    return () => {
      live = false;
    };
  }, [demoMode, notify, reload]);

  const activeSubscription = useMemo(
    () =>
      subscriptions.find(
        (row) => row.status === "active" && !row.cancel_at_period_end,
      ) || subscriptions.find((row) => row.status === "active") || subscriptions[0],
    [subscriptions],
  );
  const currentType = subscriptionType(activeSubscription) || "free";
  const currentPlan = plans.find(
    (plan) => plan.id === currentType || plan.subscription_type === currentType,
  ) || freePlan;
  const isCurrentlyPaid = currentType !== "free" && activeSubscription?.status === "active";

  const checkout = async (plan) => {
    const type = plan.subscription_type || plan.id;
    if (type === "free") return;

    if (demoMode) {
      setBusy(type);
      const end = new Date(Date.now() + 30 * 86_400_000).toISOString();
      setSubscriptions([
        {
          id: "demo-subscription",
          subscription_type: type,
          status: "active",
          current_period_end: end,
          cancel_at_period_end: false,
        },
      ]);
      notify(`${plan.name} is active in preview mode. No payment was taken.`);
      setBusy(null);
      return;
    }
    if (!userId) return;

    setBusy(type);
    try {
      const { data, error } = await supabase.functions.invoke("paystack-initialize", {
        body: { subscription_type: type },
      });
      if (error) {
        notify(errorMessage(error, "Could not start checkout. Please try again."), "error");
        return;
      }
      const url = data?.authorization_url || data?.data?.authorization_url;
      if (!url) {
        notify("The payment provider did not return a checkout link.", "error");
        return;
      }
      notify("Redirecting you to secure payment…", "info");
      window.location.assign(url);
    } catch (error) {
      notify(errorMessage(error, "Could not start checkout. Please try again."), "error");
    } finally {
      setBusy(null);
    }
  };

  const toggleSubscription = async (row) => {
    const cancelling = row.status === "active" && !row.cancel_at_period_end;
    const name = subscriptionName(row, plans);

    if (demoMode) {
      setSubscriptions((current) =>
        current.map((item) =>
          item.id === row.id
            ? { ...item, cancel_at_period_end: cancelling }
            : item,
        ),
      );
      notify(
        cancelling
          ? `${name} will end at the next renewal date in this preview.`
          : `${name} will continue renewing in this preview.`,
        "info",
      );
      return;
    }
    if (!userId) return;

    setBusy(row.id);
    const rpc = cancelling ? "cancel_own_subscription" : "resume_own_subscription";
    const candidates = [{ subscription_id: row.id }, { p_subscription_id: row.id }, {}];
    let succeeded = false;
    let lastError = null;
    for (const args of candidates) {
      const { error } = await supabase.rpc(rpc, args);
      if (!error) {
        succeeded = true;
        break;
      }
      lastError = error;
      if (!/parameter|argument|function/i.test(error.message || "")) break;
    }
    if (!succeeded) {
      notify(errorMessage(lastError, `Could not ${cancelling ? "cancel" : "resume"} this membership.`), "error");
    } else {
      setSubscriptions((current) =>
        current.map((item) =>
          item.id === row.id
            ? { ...item, cancel_at_period_end: cancelling, status: cancelling ? item.status : "active" }
            : item,
        ),
      );
      notify(
        cancelling
          ? `${name} will end at the next renewal date.`
          : `${name} will continue renewing.`,
      );
    }
    setBusy(null);
  };

  return (
    <div className="subscription-page" data-screen={active}>
      <SectionHeader
        eyebrow="Membership"
        title="Subscription"
        description="Choose the AMORA experience that fits how you want to connect."
        action={
          <Badge tone={isPremium || isCurrentlyPaid ? "gold" : "neutral"} icon={Crown}>
            {isCurrentlyPaid ? currentPlan.name : "Free member"}
          </Badge>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: checkout, cancellation and renewal are simulated locally. No payment is taken.
        </Notice>
      )}
      {verifying && <Notice tone="info">Verifying your payment with Paystack…</Notice>}

      <section className="subscription-hero" aria-labelledby="subscription-status-heading">
        <div className="subscription-hero-head">
          <div>
            <div className="eyebrow">Your current status</div>
            <h2 id="subscription-status-heading">
              {isCurrentlyPaid ? `You're on ${currentPlan.name}` : "You're on the Free plan"}
            </h2>
            <p>
              {isCurrentlyPaid
                ? "Your membership unlocks the full AMORA experience. Manage it any time from this page."
                : "Explore AMORA for free, then upgrade whenever you're ready for more meaningful connections."}
            </p>
          </div>
          <Badge tone={isCurrentlyPaid ? "green" : "neutral"} icon={isCurrentlyPaid ? Check : Sparkles}>
            {isCurrentlyPaid ? "Active" : "No paid plan"}
          </Badge>
        </div>
        <div className="subscription-hero-meta">
          <KeyValue label="Plan" value={loading ? "…" : currentPlan.name} />
          <KeyValue
            label="Billing"
            value={isCurrentlyPaid ? `$${currentPlan.price.replace(/[^0-9.]/g, "")}/month` : "Free forever"}
          />
          <KeyValue
            label="Renewal"
            value={isCurrentlyPaid ? renewalDate(activeSubscription) : "Not applicable"}
          />
          <KeyValue
            label="Next charge"
            value={
              activeSubscription?.cancel_at_period_end
                ? "Cancelled at renewal"
                : isCurrentlyPaid
                  ? renewalDate(activeSubscription)
                  : "None"
            }
          />
        </div>
      </section>

      <section>
        <SectionHeader
          eyebrow="Plans"
          title="Find your pace"
          description="Every plan protects your privacy and includes the core AMORA experience."
        />
        <div className="subscription-grid">
          {loading && plans.length <= 1 ? (
            [0, 1, 2].map((key) => <Skeleton key={key} className="subscription-skeleton" />)
          ) : (
            plans.map((plan) => {
              const type = plan.subscription_type || plan.id;
              const isCurrent = type === currentType && isCurrentlyPaid;
              return (
                <Card
                  key={plan.id}
                  padded
                  className={cx("subscription-card", plan.featured && "subscription-card-featured")}
                >
                  <div className="subscription-card-head">
                    <span className="subscription-card-icon">
                      {plan.featured ? <Crown size={19} /> : type === "free" ? <Sparkles size={19} /> : <ShieldCheck size={19} />}
                    </span>
                    {plan.featured && <Badge tone="gold">Most loved</Badge>}
                    {isCurrent && <Badge tone="green" icon={Check}>Your plan</Badge>}
                  </div>
                  <h3>{plan.name}</h3>
                  <p>{plan.description}</p>
                  <div className="subscription-price">
                    <strong>{plan.price}</strong>
                    <span>/{plan.period}</span>
                  </div>
                  <ul className="subscription-features">
                    {(plan.features || []).map((feature) => (
                      <li key={feature}>
                        <Check size={15} aria-hidden="true" /> {feature}
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="subscription-choose"
                    variant={plan.featured ? "primary" : "glass"}
                    icon={plan.featured ? Crown : ArrowRight}
                    loading={busy === type}
                    disabled={type === "free"}
                    onClick={() => checkout(plan)}
                  >
                    {type === "free" ? "Always free" : isCurrent ? "Switch plan" : plan.cta}
                  </Button>
                </Card>
              );
            })
          )}
        </div>
      </section>

      <Card className="subscription-compare" padded>
        <div className="subscription-block-head">
          <div>
            <div className="eyebrow">At a glance</div>
            <h3>Compare every feature</h3>
          </div>
          <ShieldCheck size={20} aria-hidden="true" />
        </div>
        <div className="subscription-table-wrap">
          <table className="subscription-table">
            <caption className="subscription-table-caption">Features included with each membership</caption>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">Free</th>
                <th scope="col">Regular Access</th>
                <th scope="col">Premium</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {row.values.map((included, index) => (
                    <td key={index}>
                      {included ? (
                        <span className="subscription-included" aria-label="Included">
                          <Check size={16} />
                        </span>
                      ) : (
                        <span className="subscription-excluded" aria-label="Not included">
                          <Minus size={16} />
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="subscription-current" padded>
        <div className="subscription-block-head">
          <div>
            <div className="eyebrow">Your billing</div>
            <h3>Current subscriptions</h3>
          </div>
          <CalendarDays size={20} aria-hidden="true" />
        </div>
        {loading ? (
          <Skeleton className="subscription-skeleton" />
        ) : subscriptions.length ? (
          <div className="subscription-current-list">
            {subscriptions.map((row) => {
              const cancelled = Boolean(row.cancel_at_period_end);
              return (
                <article className="subscription-current-row" key={row.id}>
                  <div>
                    <strong>{subscriptionName(row, plans)}</strong>
                    <small>
                      {cancelled
                        ? `Ends ${renewalDate(row)}`
                        : `Renews ${renewalDate(row)}`}
                    </small>
                  </div>
                  <Badge tone={row.status === "active" ? (cancelled ? "gold" : "green") : "neutral"}>
                    {row.status === "active" ? (cancelled ? "Ending soon" : "Active") : row.status || "Pending"}
                  </Badge>
                  <Button
                    size="sm"
                    variant={cancelled ? "primary" : "glass"}
                    icon={cancelled ? RefreshCw : X}
                    loading={busy === row.id}
                    onClick={() => toggleSubscription(row)}
                  >
                    {cancelled ? "Resume" : "Cancel"}
                  </Button>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="No active subscriptions"
            description="Choose a paid plan above to unlock additional AMORA features."
          />
        )}
      </Card>

      <div className="subscription-bottom-grid">
        <Card className="subscription-security" padded>
          <div className="subscription-block-head">
            <div>
              <div className="eyebrow">Secure payments</div>
              <h3>Your details stay protected</h3>
            </div>
            <LockKeyhole size={20} aria-hidden="true" />
          </div>
          <p>
            Payments are processed by Paystack using encrypted checkout. AMORA never stores your
            card number, and you can cancel or resume your membership at any time.
          </p>
          <Notice tone="success">Paystack-verified payments · No raw card details on AMORA</Notice>
        </Card>

        <Card className="subscription-faq" padded>
          <div className="subscription-block-head">
            <div>
              <div className="eyebrow">Good to know</div>
              <h3>Frequently asked questions</h3>
            </div>
            <CircleHelp size={20} aria-hidden="true" />
          </div>
          <div className="subscription-faq-list">
            {FAQ.map((item, index) => {
              const isOpen = openFaq === index;
              return (
                <div className={cx("subscription-faq-item", isOpen && "is-open")} key={item.question}>
                  <h4>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`subscription-faq-${index}`}
                      onClick={() => setOpenFaq(isOpen ? -1 : index)}
                    >
                      {item.question}
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>
                  </h4>
                  {isOpen && (
                    <div id={`subscription-faq-${index}`} className="subscription-faq-answer">
                      <p>{item.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="subscription-footer">
        <p>Need help with a payment or membership?</p>
        <Button variant="text" size="sm" icon={ArrowRight} onClick={() => setActive("Safety")}>
          Visit the safety center
        </Button>
      </div>
    </div>
  );
}

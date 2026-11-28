import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  Crown,
  FileText,
  Flag,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  UserCheck,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Notice,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  Stat,
  Tabs,
  Textarea,
} from "../components/ui";
import { demoAdmin, demoNotifications, demoProfile } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const TABS = [
  "Overview",
  "Users",
  "Reports",
  "Privacy",
  "Verifications",
  "Subscriptions",
  "Payments",
];

const REASONS = [
  ["safety_concern", "Safety concern"],
  ["harassment", "Harassment"],
  ["impersonation", "Impersonation"],
  ["spam", "Spam or scam"],
  ["other", "Other"],
];

const SIGNATURE_ERROR = /parameter|argument|function|column|schema cache/i;

const asRows = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.rows)) return data.rows;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const overviewFrom = (data) => (Array.isArray(data) ? data[0] : data) || {};

function labelize(value) {
  if (!value) return "—";
  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const formatWhen = (value) => {
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatCount = (value) => new Intl.NumberFormat("en-US").format(Number(value) || 0);

const formatMoney = (row) => {
  if (!row) return "—";
  const minor = row.amount_minor ?? row.minor_amount;
  const amount = row.amount ?? row.total ?? row.revenue_usd;
  const numeric = minor != null ? Number(minor) / 100 : Number(amount);
  if (!Number.isFinite(numeric)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: row.currency || "USD",
    maximumFractionDigits: Number.isInteger(numeric) ? 0 : 2,
  }).format(numeric);
};

async function rpcWithFallback(name, attempts) {
  let lastError = null;
  for (const args of attempts) {
    const { error } = await supabase.rpc(name, args);
    if (!error) return null;
    lastError = error;
    if (!SIGNATURE_ERROR.test(error.message || "")) break;
  }
  return lastError;
}

const normalizeUser = (row) => ({
  ...row,
  display_name: row.display_name || row.name || row.email || "AMORA member",
  email: row.email || "—",
  role: row.role || "regular",
  status: row.status || "active",
  location: row.location || [row.city, row.country_code].filter(Boolean).join(", ") || "—",
});

const normalizeReport = (row) => ({
  ...row,
  category: row.category || "other",
  status: row.status || "open",
  reported_display_name:
    row.reported_display_name || row.reported_name || row.reported_user?.display_name || "AMORA member",
  description: row.description || row.details || "No description provided.",
});

const normalizePrivacy = (row) => ({
  ...row,
  request_type: row.request_type || row.type || "access",
  status: row.status || "open",
  details: row.details || row.description || "No details provided.",
  privacy_request_actions: Array.isArray(row.privacy_request_actions)
    ? row.privacy_request_actions
    : [],
});

const demoUsers = () => demoAdmin.users.map((row) => ({ ...row }));
const demoReports = () => demoAdmin.reports.map((row) => ({ ...row }));

const demoPrivacyRequests = () => [
  {
    id: "priv-demo-1",
    user_id: "u1",
    display_name: demoAdmin.users[0]?.display_name || "Sofia Bennett",
    email: demoAdmin.users[0]?.email || "sofia@example.com",
    request_type: "access",
    status: "open",
    details: "Requesting a copy of all personal data associated with my account.",
    created_at: "2026-11-27T11:24:00Z",
    privacy_request_actions: [],
  },
  {
    id: "priv-demo-2",
    user_id: "u3",
    display_name: demoAdmin.users[2]?.display_name || "Jordan Vale",
    email: demoAdmin.users[2]?.email || "jordan@example.com",
    request_type: "erase",
    status: "reviewing",
    details: "Requesting erasure of profile and message history.",
    created_at: "2026-11-25T16:02:00Z",
    privacy_request_actions: [
      {
        action: "reviewing",
        actor: "moderator@amora.example",
        note: "Identity check requested.",
        created_at: "2026-11-26T09:15:00Z",
      },
    ],
  },
];

const demoVerifications = () => [
  {
    id: "ver-demo-1",
    user_id: "u3",
    display_name: "Jordan Vale",
    email: "jordan@example.com",
    method: "selfie",
    status: "pending",
    created_at: "2026-11-27T15:40:00Z",
  },
  {
    id: "ver-demo-2",
    user_id: "u1",
    display_name: "Sofia Bennett",
    email: "sofia@example.com",
    method: "document",
    status: "pending",
    created_at: "2026-11-26T12:05:00Z",
  },
];

const demoSubscriptions = () => [
  {
    id: "sub-demo-1",
    user_id: "u2",
    display_name: "Marcus Lee",
    email: "marcus@example.com",
    subscription_type: "premium_profile",
    status: "active",
    current_period_end: "2026-12-12T00:00:00Z",
    amount_minor: 1900,
    currency: "USD",
  },
  {
    id: "sub-demo-2",
    user_id: "u1",
    display_name: "Sofia Bennett",
    email: "sofia@example.com",
    subscription_type: "regular_access",
    status: "active",
    current_period_end: "2026-12-03T00:00:00Z",
    amount_minor: 900,
    currency: "USD",
  },
  {
    id: "sub-demo-3",
    user_id: "u3",
    display_name: "Jordan Vale",
    email: "jordan@example.com",
    subscription_type: "premium_profile",
    status: "cancelled",
    current_period_end: "2026-11-30T00:00:00Z",
    amount_minor: 1900,
    currency: "USD",
  },
];

const demoPayments = () => [
  {
    id: "pay-demo-1",
    reference: "AMR-2291-8840",
    display_name: "Marcus Lee",
    email: "marcus@example.com",
    subscription_type: "premium_profile",
    status: "success",
    amount_minor: 1900,
    currency: "USD",
    created_at: "2026-11-12T08:22:00Z",
  },
  {
    id: "pay-demo-2",
    reference: "AMR-2290-1176",
    display_name: "Sofia Bennett",
    email: "sofia@example.com",
    subscription_type: "regular_access",
    status: "success",
    amount_minor: 900,
    currency: "USD",
    created_at: "2026-11-11T19:45:00Z",
  },
  {
    id: "pay-demo-3",
    reference: "AMR-2289-4032",
    display_name: "Jordan Vale",
    email: "jordan@example.com",
    subscription_type: "premium_profile",
    status: "failed",
    amount_minor: 1900,
    currency: "USD",
    created_at: "2026-11-10T13:05:00Z",
  },
];

const toneForStatus = (status) => {
  if (/active|success|approved|resolved|verified|paid/.test(status || "")) return "green";
  if (/suspended|pending|reviewing|processing/.test(status || "")) return "gold";
  if (/ban|rejected|dismissed|failed|cancelled|expired|paused/.test(status || "")) return "rose";
  return "neutral";
};

function RequestActions({ actions }) {
  if (!actions?.length) return null;
  return (
    <ul className="admin-request-actions">
      {actions.map((entry, index) => {
        const action = typeof entry === "string" ? entry : entry.action || entry.status || "Updated";
        const actor = typeof entry === "string" ? "Moderator" : entry.actor || entry.by || "Moderator";
        const note = typeof entry === "string" ? "" : entry.note || entry.description || "";
        const at = typeof entry === "string" ? "" : entry.created_at || entry.at;
        return (
          <li key={`${action}-${index}`}>
            <strong>{labelize(action)}</strong>
            <small>
              {actor}
              {at ? ` · ${formatWhen(at)}` : ""}
            </small>
            {note && <span>{note}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function Admin({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [tab, setTab] = useState("Overview");
  const [query, setQuery] = useState("");
  const [reason, setReason] = useState("safety_concern");
  const [reviewNote, setReviewNote] = useState("");
  const [review, setReview] = useState(null);
  const [overview, setOverview] = useState(() => (demoMode ? demoAdmin.overview : {}));
  const [users, setUsers] = useState(() => (demoMode ? demoUsers() : []));
  const [reports, setReports] = useState(() => (demoMode ? demoReports().map(normalizeReport) : []));
  const [requests, setRequests] = useState(() => (demoMode ? demoPrivacyRequests() : []));
  const [verifications, setVerifications] = useState(() => (demoMode ? demoVerifications() : []));
  const [subscriptions, setSubscriptions] = useState(() => (demoMode ? demoSubscriptions() : []));
  const [payments, setPayments] = useState(() => (demoMode ? demoPayments() : []));
  const [busy, setBusy] = useState(null);
  const [loading, setLoading] = useState(!demoMode);

  const reload = useCallback(async () => {
    if (demoMode) {
      setOverview(demoAdmin.overview);
      setUsers(demoUsers());
      setReports(demoReports().map(normalizeReport));
      setRequests(demoPrivacyRequests());
      setVerifications(demoVerifications());
      setSubscriptions(demoSubscriptions());
      setPayments(demoPayments());
      setLoading(false);
      return;
    }
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    let live = true;
    setLoading(true);
    const results = await Promise.allSettled([
      supabase.rpc("admin_overview"),
      supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(100),
      supabase.from("reports").select("*").order("created_at", { ascending: false }).limit(100),
      supabase.from("privacy_requests").select("*").order("created_at", { ascending: false }).limit(100),
      supabase.rpc("admin_list_verification_requests"),
      supabase.rpc("admin_list_subscriptions"),
      supabase.rpc("admin_list_payments"),
    ]);
    if (!live) return;

    const valueAt = (index, fallback) =>
      results[index]?.status === "fulfilled" ? results[index].value : fallback;
    const firstError =
      results.find((result) => result.status === "fulfilled" && result.value.error)?.value.error ||
      results.find((result) => result.status === "rejected")?.reason;
    if (firstError) notify(errorMessage(firstError, "Could not load every admin list."), "error");

    setOverview(overviewFrom(valueAt(0, { data: null }).data));
    setUsers(asRows(valueAt(1, { data: [] }).data).map(normalizeUser));
    setReports(asRows(valueAt(2, { data: [] }).data).map(normalizeReport));
    setRequests(asRows(valueAt(3, { data: [] }).data).map(normalizePrivacy));
    setVerifications(asRows(valueAt(4, { data: [] }).data));
    setSubscriptions(asRows(valueAt(5, { data: [] }).data));
    setPayments(asRows(valueAt(6, { data: [] }).data));
    setLoading(false);
    return () => {
      live = false;
    };
  }, [demoMode, isAdmin, notify]);

  useEffect(() => {
    let live = true;
    reload().then((cleanup) => {
      if (!live) cleanup?.();
    });
    return () => {
      live = false;
    };
  }, [reload]);

  const runRpc = async (key, calls, apply, message) => {
    setBusy(key);
    let lastError = null;
    for (const [name, args] of calls) {
      const { error } = await supabase.rpc(name, args);
      if (!error) {
        apply();
        notify(message);
        setBusy(null);
        return;
      }
      lastError = error;
      if (!SIGNATURE_ERROR.test(error.message || "")) break;
    }
    notify(errorMessage(lastError, "That admin action could not be completed."), "error");
    setBusy(null);
  };

  const moderateUser = async (row, action) => {
    const key = `${row.id}:${action}`;
    const label = labelize(action);
    if (demoMode) {
      setUsers((current) =>
        current.map((item) =>
          item.id === row.id
            ? {
                ...item,
                status: action === "suspend" ? "suspended" : action === "ban" ? "banned" : "active",
              }
            : item,
        ),
      );
      notify(`${row.display_name} ${action === "restore" ? "restored" : `${label}d`} in this preview.`, "info");
      return;
    }
    if (!isAdmin) return;
    await runRpc(
      key,
      [
        ["admin_moderate_user", { p_user_id: row.id, p_action: action, p_reason: reason }],
        ["admin_moderate_user", { p_target_user_id: row.id, p_action: action, p_reason: reason }],
        ["admin_moderate_user", { user_id: row.id, action, reason }],
        ["admin_moderate_user", { p_user_id: row.id, p_action: action }],
      ],
      () => {
        setUsers((current) =>
          current.map((item) =>
            item.id === row.id
              ? {
                  ...item,
                  status: action === "suspend" ? "suspended" : action === "ban" ? "banned" : "active",
                }
              : item,
          ),
        );
        setReason("safety_concern");
      },
      `${row.display_name} ${action === "restore" ? "restored" : `${label}d`}.`,
    );
  };

  const setUserRole = async (row, role) => {
    const key = `${row.id}:role:${role}`;
    if (demoMode) {
      setUsers((current) =>
        current.map((item) => (item.id === row.id ? { ...item, role } : item)),
      );
      notify(`${row.display_name} is now ${role === "premium" ? "Premium" : "regular"} in this preview.`, "info");
      return;
    }
    if (!isAdmin) return;
    await runRpc(
      key,
      [
        ["admin_set_user_role", { p_user_id: row.id, p_role: role }],
        ["admin_set_user_role", { p_target_user_id: row.id, p_role: role }],
        ["admin_set_user_role", { user_id: row.id, role }],
      ],
      () =>
        setUsers((current) =>
          current.map((item) => (item.id === row.id ? { ...item, role } : item)),
        ),
      `${row.display_name} is now ${role === "premium" ? "Premium" : "regular"}.`,
    );
  };

  const updateReport = async (row, status) => {
    const key = `${row.id}:${status}`;
    if (demoMode) {
      setReports((current) =>
        current.map((item) => (item.id === row.id ? { ...item, status } : item)),
      );
      notify(`Report marked ${status} in this preview.`, "info");
      return;
    }
    if (!isAdmin) return;
    await runRpc(
      key,
      [
        ["admin_update_report", { p_report_id: row.id, p_status: status, p_note: "" }],
        ["admin_update_report", { p_report_id: row.id, p_status: status }],
        ["admin_update_report", { report_id: row.id, status }],
        ["admin_update_report", { p_id: row.id, p_status: status }],
      ],
      () =>
        setReports((current) =>
          current.map((item) => (item.id === row.id ? { ...item, status } : item)),
        ),
      `Report marked ${status}.`,
    );
  };

  const appendRequestAction = (row, status, note) => [
    ...(row.privacy_request_actions || []),
    {
      action: status,
      actor: profile?.display_name || "Admin",
      note: note || "",
      created_at: new Date().toISOString(),
    },
  ];

  const updatePrivacyRequest = async (row, status, note = "") => {
    const key = `${row.id}:${status}`;
    if (demoMode) {
      setRequests((current) =>
        current.map((item) =>
          item.id === row.id
            ? { ...item, status, privacy_request_actions: appendRequestAction(item, status, note) }
            : item,
        ),
      );
      setReview(null);
      setReviewNote("");
      notify(`Privacy request marked ${status} in this preview.`, "info");
      return;
    }
    if (!isAdmin) return;
    await runRpc(
      key,
      [
        ["admin_update_privacy_request", { p_request_id: row.id, p_status: status, p_note: note }],
        ["admin_update_privacy_request", { p_request_id: row.id, p_status: status }],
        ["admin_update_privacy_request", { request_id: row.id, status, note }],
        ["admin_update_privacy_request", { p_id: row.id, p_status: status }],
      ],
      () => {
        setRequests((current) =>
          current.map((item) =>
            item.id === row.id
              ? { ...item, status, privacy_request_actions: appendRequestAction(item, status, note) }
              : item,
          ),
        );
        setReview(null);
        setReviewNote("");
      },
      `Privacy request marked ${status}.`,
    );
  };

  const reviewVerification = async (row, decision, note = "") => {
    const status = decision === "approve" ? "approved" : "rejected";
    const key = `${row.id}:${decision}`;
    if (demoMode) {
      setVerifications((current) =>
        current.map((item) => (item.id === row.id ? { ...item, status } : item)),
      );
      setReview(null);
      setReviewNote("");
      notify(`Verification ${status} in this preview.`, "info");
      return;
    }
    if (!isAdmin) return;
    await runRpc(
      key,
      [
        ["admin_review_verification", { p_request_id: row.id, p_decision: decision, p_note: note }],
        ["admin_review_verification", { p_request_id: row.id, p_decision: decision }],
        ["admin_review_verification", { request_id: row.id, decision, note }],
        ["admin_review_verification", { p_verification_id: row.id, p_decision: decision }],
      ],
      () => {
        setVerifications((current) =>
          current.map((item) => (item.id === row.id ? { ...item, status } : item)),
        );
        setReview(null);
        setReviewNote("");
      },
      `Verification request ${status}.`,
    );
  };

  const setSubscriptionStatus = async (row, status) => {
    const key = `${row.id}:${status}`;
    if (demoMode) {
      setSubscriptions((current) =>
        current.map((item) => (item.id === row.id ? { ...item, status } : item)),
      );
      notify(`Subscription marked ${status} in this preview.`, "info");
      return;
    }
    if (!isAdmin) return;
    await runRpc(
      key,
      [
        ["admin_set_subscription_status", { p_subscription_id: row.id, p_status: status }],
        ["admin_set_subscription_status", { subscription_id: row.id, status }],
        ["admin_set_subscription_status", { p_id: row.id, p_status: status }],
      ],
      () =>
        setSubscriptions((current) =>
          current.map((item) => (item.id === row.id ? { ...item, status } : item)),
        ),
      `Subscription marked ${status}.`,
    );
  };

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((row) =>
      [row.display_name, row.email, row.id, row.location]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [users, query]);

  const activity = useMemo(() => {
    const items = [];
    reports.slice(0, 3).forEach((row) =>
      items.push({
        id: `report-${row.id}`,
        kind: "Report",
        title: `${labelize(row.category)} report`,
        detail: row.description,
        status: row.status,
        at: row.created_at,
      }),
    );
    requests.slice(0, 2).forEach((row) =>
      items.push({
        id: `privacy-${row.id}`,
        kind: "Privacy",
        title: `${labelize(row.request_type)} request`,
        detail: row.details,
        status: row.status,
        at: row.created_at,
      }),
    );
    verifications.slice(0, 2).forEach((row) =>
      items.push({
        id: `verification-${row.id}`,
        kind: "Verification",
        title: `${row.display_name || "Member"} verification`,
        detail: `${labelize(row.method || "identity")} review`,
        status: row.status,
        at: row.created_at,
      }),
    );
    if (!items.length && demoMode) {
      demoNotifications.slice(0, 3).forEach((item) =>
        items.push({
          id: `notification-${item.id}`,
          kind: "Activity",
          title: item.title,
          detail: item.body,
          status: "open",
          at: item.time,
        }),
      );
    }
    return items
      .sort((a, b) => {
        const left = new Date(a.at).getTime() || 0;
        const right = new Date(b.at).getTime() || 0;
        return right - left;
      })
      .slice(0, 6);
  }, [reports, requests, verifications, demoMode]);

  const tabs = [
    { id: "Overview", label: "Overview" },
    { id: "Users", label: "Users", count: users.length },
    { id: "Reports", label: "Reports", count: reports.length },
    { id: "Privacy", label: "Privacy", count: requests.length },
    { id: "Verifications", label: "Verifications", count: verifications.length },
    { id: "Subscriptions", label: "Subscriptions", count: subscriptions.length },
    { id: "Payments", label: "Payments", count: payments.length },
  ];

  const overviewCards = [
    { label: "Total members", value: formatCount(overview.total_users), icon: UsersRound, tone: "ruby" },
    { label: "Active members", value: formatCount(overview.active_users), icon: Activity, tone: "green" },
    { label: "Premium members", value: formatCount(overview.premium_users), icon: Crown, tone: "gold" },
    { label: "Open reports", value: formatCount(overview.open_reports), icon: Flag, tone: "rose" },
    {
      label: "Paid subscriptions",
      value: formatCount(overview.premium_subscriptions ?? overview.total_subscriptions),
      icon: BadgeCheck,
      tone: "rose",
    },
    {
      label: "New today",
      value: formatCount(overview.registrations_today),
      icon: UserCheck,
      tone: "green",
    },
    {
      label: "New this week",
      value: formatCount(overview.registrations_7_days),
      icon: CalendarDays,
      tone: "gold",
    },
    {
      label: "Revenue",
      value: overview.revenue_usd != null ? formatMoney({ revenue_usd: overview.revenue_usd }) : "—",
      icon: CreditCard,
      tone: "green",
    },
  ];

  const confirmReview = () => {
    if (!review) return;
    if (review.kind === "verification") {
      reviewVerification(review.row, review.decision, reviewNote);
    } else {
      const status =
        review.decision === "approve"
          ? "resolved"
          : review.decision === "reject"
            ? "rejected"
            : "reviewing";
      updatePrivacyRequest(review.row, status, reviewNote);
    }
  };

  const reviewTone = review?.decision === "reject" ? "error" : "success";
  const isAllowed = demoMode || isAdmin;

  return (
    <div className="admin-page" data-screen={active}>
      <SectionHeader
        eyebrow="Operations"
        title="Admin console"
        description="Review members, reports, privacy requests, verifications and billing from one secure place."
        action={
          <div className="admin-security-badges">
            <Badge tone={demoMode ? "gold" : "green"} icon={demoMode ? Activity : LockKeyhole}>
              {demoMode ? "Preview data" : "Live data"}
            </Badge>
            <Badge tone={isAdmin || demoMode ? "green" : "rose"} icon={isAdmin || demoMode ? ShieldCheck : ShieldX}>
              {isAdmin || demoMode ? "Admin access" : "No admin access"}
            </Badge>
          </div>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: {demoProfile.display_name} is viewing sample operations data. Decisions are applied locally only.
        </Notice>
      )}
      {!demoMode && !isAdmin && (
        <Notice tone="warning">
          This console is restricted to AMORA administrators. Ask an administrator to grant your account access.
        </Notice>
      )}

      {isAllowed && (
        <>
          <Tabs tabs={tabs} value={tab} onChange={setTab} className="admin-tabs" />

          {tab === "Overview" && (
            <div className="admin-overview">
              {loading ? (
                <div className="admin-summary" aria-busy="true">
                  {[0, 1, 2, 3].map((key) => (
                    <Skeleton key={key} className="admin-skeleton" />
                  ))}
                </div>
              ) : (
                <div className="admin-summary">
                  {overviewCards.map(({ label, value, icon, tone }) => (
                    <Stat key={label} label={label} value={value} icon={icon} tone={tone} />
                  ))}
                </div>
              )}

              <Card className="admin-activity" padded>
                <div className="admin-section-head">
                  <div>
                    <div className="eyebrow">Moderation activity</div>
                    <h3>Latest review queue</h3>
                    <p>Recent reports, privacy requests and verification submissions.</p>
                  </div>
                  <Button
                    variant="glass"
                    size="sm"
                    icon={RefreshCw}
                    loading={loading}
                    onClick={reload}
                  >
                    Refresh
                  </Button>
                </div>
                {loading ? (
                  <div className="admin-queue" aria-busy="true">
                    <Skeleton className="admin-skeleton" />
                    <Skeleton className="admin-skeleton" />
                  </div>
                ) : activity.length ? (
                  <div className="admin-queue">
                    {activity.map((item, index) => (
                      <div key={item.id}>
                        <span className="queue-count">{String(index + 1).padStart(2, "0")}</span>
                        <p>
                          <strong>{item.title}</strong>
                          <small>{item.detail}</small>
                        </p>
                        <span className="queue-label">
                          {item.kind} · {labelize(item.status)} · {formatWhen(item.at)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={CheckCircle2}
                    title="The queue is clear"
                    description="No recent reports or review requests need attention."
                  />
                )}
              </Card>
            </div>
          )}

          {tab === "Users" && (
            <Card className="admin-users" padded>
              <div className="admin-section-head">
                <div>
                  <div className="eyebrow">Membership</div>
                  <h3>Manage users</h3>
                  <p>Suspend, ban or restore accounts, and change membership roles.</p>
                </div>
                <Field label="Action reason" className="admin-reason-field">
                  <Select value={reason} onChange={(event) => setReason(event.target.value)}>
                    {REASONS.map(([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search by name, email or ID…"
                className="admin-search"
              />
              {loading ? (
                <div className="admin-list" aria-busy="true">
                  <Skeleton className="admin-skeleton" />
                  <Skeleton className="admin-skeleton" />
                </div>
              ) : filteredUsers.length ? (
                <div className="admin-list">
                  {filteredUsers.map((row) => (
                    <article className="admin-row" key={row.id}>
                      <div>
                        <Avatar name={row.display_name} src={row.avatar_url} size="md" />
                        <p>
                          <strong>{row.display_name}</strong>
                          <small>
                            {row.email} · {row.location}
                          </small>
                        </p>
                        <Badge tone={toneForStatus(row.status)}>{labelize(row.status)}</Badge>
                        <Badge tone={row.role === "premium" ? "gold" : "neutral"} icon={row.role === "premium" ? Crown : UserRound}>
                          {labelize(row.role)}
                        </Badge>
                      </div>
                      <div className="admin-actions">
                        <Button
                          size="sm"
                          variant="glass"
                          icon={LockKeyhole}
                          loading={busy === `${row.id}:suspend`}
                          disabled={row.status === "suspended"}
                          onClick={() => moderateUser(row, "suspend")}
                        >
                          Suspend
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          className="danger"
                          icon={Ban}
                          loading={busy === `${row.id}:ban`}
                          disabled={row.status === "banned"}
                          onClick={() => moderateUser(row, "ban")}
                        >
                          Ban
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          icon={RotateCcw}
                          loading={busy === `${row.id}:restore`}
                          disabled={row.status === "active"}
                          onClick={() => moderateUser(row, "restore")}
                        >
                          Restore
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          icon={UserRound}
                          loading={busy === `${row.id}:role:regular`}
                          disabled={row.role === "regular"}
                          onClick={() => setUserRole(row, "regular")}
                        >
                          Make regular
                        </Button>
                        <Button
                          size="sm"
                          icon={Crown}
                          loading={busy === `${row.id}:role:premium`}
                          disabled={row.role === "premium"}
                          onClick={() => setUserRole(row, "premium")}
                        >
                          Make premium
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={UsersRound}
                  title="No matching members"
                  description="Try a different name, email address or user ID."
                />
              )}
            </Card>
          )}

          {tab === "Reports" && (
            <Card className="admin-reports" padded>
              <div className="admin-section-head">
                <div>
                  <div className="eyebrow">Safety</div>
                  <h3>Member reports</h3>
                  <p>Move each report through reviewing, resolution or dismissal.</p>
                </div>
                <Badge tone="neutral">{reports.length} total</Badge>
              </div>
              {loading ? (
                <div className="admin-list" aria-busy="true">
                  <Skeleton className="admin-skeleton" />
                </div>
              ) : reports.length ? (
                <div className="admin-list">
                  {reports.map((row) => (
                    <article className="admin-row" key={row.id}>
                      <div>
                        <p>
                          <strong>{labelize(row.category)} · {row.reported_display_name}</strong>
                          <small>{row.description}</small>
                          <small>Submitted {formatWhen(row.created_at)}</small>
                        </p>
                        <Badge tone={toneForStatus(row.status)} icon={Flag}>
                          {labelize(row.status)}
                        </Badge>
                      </div>
                      <div className="admin-actions">
                        <Button
                          size="sm"
                          variant="glass"
                          icon={Clock3}
                          loading={busy === `${row.id}:reviewing`}
                          disabled={row.status === "reviewing"}
                          onClick={() => updateReport(row, "reviewing")}
                        >
                          Reviewing
                        </Button>
                        <Button
                          size="sm"
                          icon={Check}
                          loading={busy === `${row.id}:resolved`}
                          disabled={row.status === "resolved"}
                          onClick={() => updateReport(row, "resolved")}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          icon={X}
                          loading={busy === `${row.id}:dismissed`}
                          disabled={row.status === "dismissed"}
                          onClick={() => updateReport(row, "dismissed")}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon={Flag} title="No reports to review" description="New member reports will appear here." />
              )}
            </Card>
          )}

          {tab === "Privacy" && (
            <Card className="admin-privacy" padded>
              <div className="admin-section-head">
                <div>
                  <div className="eyebrow">Data rights</div>
                  <h3>Privacy requests</h3>
                  <p>Review access, correction and erasure requests with a full action trail.</p>
                </div>
                <Badge tone="neutral">{requests.length} total</Badge>
              </div>
              {loading ? (
                <div className="admin-list" aria-busy="true">
                  <Skeleton className="admin-skeleton" />
                </div>
              ) : requests.length ? (
                <div className="admin-list">
                  {requests.map((row) => (
                    <article className="admin-row" key={row.id}>
                      <div>
                        <p>
                          <strong>
                            {labelize(row.request_type)} · {row.display_name || row.email || "AMORA member"}
                          </strong>
                          <small>{row.email || "—"}</small>
                          <small>{row.details}</small>
                          <small>Submitted {formatWhen(row.created_at)}</small>
                        </p>
                        <Badge tone={toneForStatus(row.status)} icon={FileText}>
                          {labelize(row.status)}
                        </Badge>
                        <RequestActions actions={row.privacy_request_actions} />
                      </div>
                      <div className="admin-actions">
                        <Button
                          size="sm"
                          variant="glass"
                          icon={Clock3}
                          disabled={row.status === "reviewing"}
                          onClick={() =>
                            setReview({ kind: "privacy", row, decision: "reviewing" })
                          }
                        >
                          Reviewing
                        </Button>
                        <Button
                          size="sm"
                          icon={Check}
                          disabled={row.status === "resolved"}
                          onClick={() => setReview({ kind: "privacy", row, decision: "approve" })}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          className="danger"
                          icon={X}
                          disabled={row.status === "rejected"}
                          onClick={() => setReview({ kind: "privacy", row, decision: "reject" })}
                        >
                          Reject
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon={FileText} title="No privacy requests" description="Member data-rights requests will appear here." />
              )}
            </Card>
          )}

          {tab === "Verifications" && (
            <Card className="admin-verifications" padded>
              <div className="admin-section-head">
                <div>
                  <div className="eyebrow">Identity</div>
                  <h3>Verification requests</h3>
                  <p>Approve or reject identity submissions after a careful review.</p>
                </div>
                <Badge tone="neutral">{verifications.length} submissions</Badge>
              </div>
              {loading ? (
                <div className="admin-list" aria-busy="true">
                  <Skeleton className="admin-skeleton" />
                </div>
              ) : verifications.length ? (
                <div className="admin-list">
                  {verifications.map((row) => (
                    <article className="admin-row" key={row.id}>
                      <div>
                        <Avatar name={row.display_name || "Member"} src={row.avatar_url} size="md" />
                        <p>
                          <strong>{row.display_name || row.email || "AMORA member"}</strong>
                          <small>
                            {row.email || "—"} · {labelize(row.method || "identity")}
                          </small>
                          <small>Submitted {formatWhen(row.created_at || row.submitted_at)}</small>
                        </p>
                        <Badge tone={toneForStatus(row.status)} icon={BadgeCheck}>
                          {labelize(row.status || "pending")}
                        </Badge>
                      </div>
                      <div className="admin-actions">
                        <Button
                          size="sm"
                          icon={Check}
                          disabled={row.status === "approved"}
                          onClick={() => setReview({ kind: "verification", row, decision: "approve" })}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="glass"
                          className="danger"
                          icon={X}
                          disabled={row.status === "rejected"}
                          onClick={() => setReview({ kind: "verification", row, decision: "reject" })}
                        >
                          Reject
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon={BadgeCheck} title="No verification requests" description="New identity submissions will appear here." />
              )}
            </Card>
          )}

          {tab === "Subscriptions" && (
            <Card className="admin-subscriptions" padded>
              <div className="admin-section-head">
                <div>
                  <div className="eyebrow">Membership billing</div>
                  <h3>Subscriptions</h3>
                  <p>Activate, pause or cancel member plans.</p>
                </div>
                <Badge tone="neutral">{subscriptions.length} records</Badge>
              </div>
              {loading ? (
                <div className="admin-list" aria-busy="true">
                  <Skeleton className="admin-skeleton" />
                </div>
              ) : subscriptions.length ? (
                <div className="admin-list">
                  {subscriptions.map((row) => {
                    const plan = row.subscription_type || row.plan_type || row.plan || "membership";
                    const owner = row.display_name || row.email || row.user_id || "AMORA member";
                    return (
                      <article className="admin-row" key={row.id}>
                        <div>
                          <p>
                            <strong>{labelize(plan)} · {owner}</strong>
                            <small>
                              {formatMoney(row)} · Renews {formatWhen(row.current_period_end || row.expires_at)}
                            </small>
                            <small className="admin-action-meta">{row.email || row.user_id || "—"}</small>
                          </p>
                          <Badge tone={toneForStatus(row.status)} icon={Crown}>
                            {labelize(row.status || "active")}
                          </Badge>
                        </div>
                        <div className="admin-actions">
                          <Button
                            size="sm"
                            icon={Check}
                            loading={busy === `${row.id}:active`}
                            disabled={row.status === "active"}
                            onClick={() => setSubscriptionStatus(row, "active")}
                          >
                            Activate
                          </Button>
                          <Button
                            size="sm"
                            variant="glass"
                            icon={Clock3}
                            loading={busy === `${row.id}:paused`}
                            disabled={row.status === "paused"}
                            onClick={() => setSubscriptionStatus(row, "paused")}
                          >
                            Pause
                          </Button>
                          <Button
                            size="sm"
                            variant="glass"
                            className="danger"
                            icon={Ban}
                            loading={busy === `${row.id}:cancelled`}
                            disabled={row.status === "cancelled"}
                            onClick={() => setSubscriptionStatus(row, "cancelled")}
                          >
                            Cancel
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState icon={Crown} title="No subscriptions" description="Paid memberships will be listed here." />
              )}
            </Card>
          )}

          {tab === "Payments" && (
            <Card className="admin-payments" padded>
              <div className="admin-section-head">
                <div>
                  <div className="eyebrow">Paystack</div>
                  <h3>Payment history</h3>
                  <p>Read-only payment records. Raw card details are never stored on AMORA.</p>
                </div>
                <Badge tone="neutral">{payments.length} transactions</Badge>
              </div>
              {loading ? (
                <div className="admin-list" aria-busy="true">
                  <Skeleton className="admin-skeleton" />
                </div>
              ) : payments.length ? (
                <div className="admin-list">
                  {payments.map((row) => (
                    <article className="admin-row" key={row.id}>
                      <div>
                        <p>
                          <strong>{row.reference || row.id}</strong>
                          <small>
                            {row.display_name || row.email || "AMORA member"} ·{" "}
                            {labelize(row.subscription_type || row.plan_type || "membership")}
                          </small>
                          <small>{formatWhen(row.created_at || row.paid_at)}</small>
                        </p>
                        <strong>{formatMoney(row)}</strong>
                        <Badge tone={toneForStatus(row.status)} icon={CreditCard}>
                          {labelize(row.status || "success")}
                        </Badge>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon={CreditCard} title="No payments yet" description="Confirmed Paystack transactions will appear here." />
              )}
            </Card>
          )}

          <Notice tone="info">
            Administrative actions are recorded in the audit log. Use them only in line with AMORA&apos;s privacy and community policies.
          </Notice>
        </>
      )}

      <Modal
        open={Boolean(review)}
        onClose={() => {
          setReview(null);
          setReviewNote("");
        }}
        eyebrow={review?.kind === "verification" ? "Identity review" : "Privacy review"}
        title={
          review?.kind === "verification"
            ? `${labelize(review?.decision)} verification?`
            : `${labelize(review?.decision)} privacy request?`
        }
        footer={
          <>
            <Button
              variant="glass"
              onClick={() => {
                setReview(null);
                setReviewNote("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant={review?.decision === "reject" ? "glass" : "primary"}
              className={review?.decision === "reject" ? "danger" : undefined}
              icon={review?.decision === "reject" ? X : Check}
              loading={review ? busy === `${review.row.id}:${review.decision}` : false}
              onClick={confirmReview}
            >
              Confirm {review?.decision || "decision"}
            </Button>
          </>
        }
      >
        <Notice tone={reviewTone}>
          {review?.kind === "verification"
            ? "Confirm that the submitted identity evidence matches the member before approving."
            : "Your decision and note will be added to the privacy request action history."}
        </Notice>
        {review?.row && (
          <div className="admin-review-summary">
            <p>
              <strong>{review.row.display_name || review.row.email || "AMORA member"}</strong>
              <small>
                {review.kind === "verification"
                  ? labelize(review.row.method || "identity")
                  : labelize(review.row.request_type)}
              </small>
            </p>
          </div>
        )}
        <Field label="Internal note" hint="Optional — visible to other administrators only.">
          <Textarea
            rows={3}
            maxLength={500}
            value={reviewNote}
            placeholder="Add context for the audit trail…"
            onChange={(event) => setReviewNote(event.target.value)}
          />
        </Field>
      </Modal>
    </div>
  );
}

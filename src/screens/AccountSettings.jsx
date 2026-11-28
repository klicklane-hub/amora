import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Check,
  Clock3,
  FileText,
  KeyRound,
  Laptop,
  LockKeyhole,
  LogOut,
  Mail,
  MailCheck,
  Monitor,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserRoundCheck,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  KeyValue,
  Modal,
  Notice,
  SectionHeader,
  Select,
  Skeleton,
  Textarea,
  Toggle,
  Verified,
  cx,
} from "../components/ui";
import { demoNotifications, demoProfile } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const PRIVACY_TYPES = [
  ["access", "Access a copy of my data"],
  ["correct", "Correct inaccurate information"],
  ["erase", "Erase my data"],
  ["restrict", "Restrict processing"],
  ["object", "Object to processing"],
  ["portability", "Data portability"],
  ["withdraw_consent", "Withdraw consent"],
  ["automated_decision", "Review an automated decision"],
  ["complaint", "Make a complaint"],
];

const PREFERENCES = [
  ["connection_emails", "Connection requests", "Email me when someone wants to connect."],
  ["message_emails", "New messages", "Email me when a conversation gets a reply."],
  ["room_invite_emails", "Room invitations", "Email me when I'm invited to a private room."],
  ["security_alerts", "Security alerts", "Important notices about sign-ins and account changes."],
  ["product_updates", "Product news", "Occasional updates about new AMORA features."],
  ["weekly_digest", "Weekly digest", "A short summary of your AMORA activity."],
];

const DEFAULT_PREFERENCES = PREFERENCES.reduce((all, [key]) => ({ ...all, [key]: key !== "product_updates" && key !== "weekly_digest" }), {});

const SIGNATURE_ERROR = /parameter|argument|function|column|schema cache/i;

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

const privacyLabel = (value) =>
  PRIVACY_TYPES.find(([key]) => key === value)?.[1] || labelize(value);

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

const demoEventSeeds = () =>
  demoNotifications
    .filter((item) => item.type === "safety" || item.type === "billing")
    .map((item, index) => ({
      id: `demo-event-${index}`,
      event_type: item.type === "safety" ? "verification_complete" : "billing_update",
      description: item.title,
      created_at: new Date(Date.now() - (index + 1) * 86_400_000).toISOString(),
    }));

const demoSeedSessions = () => [
  {
    id: "demo-current",
    current: true,
    label: "This device",
    agent: "Chrome on Windows",
    location: demoProfile.city || "New York",
    last_active: "Now",
  },
  {
    id: "demo-phone",
    current: false,
    label: "iPhone",
    agent: "Safari on iOS",
    location: "New York, US",
    last_active: "2 hours ago",
  },
  {
    id: "demo-laptop",
    current: false,
    label: "MacBook Air",
    agent: "Firefox on macOS",
    location: "Austin, US",
    last_active: "Yesterday",
  },
];

const liveSeedSessions = () => [
  {
    id: "current",
    current: true,
    label: "This device",
    agent: "Current browser session",
    location: "—",
    last_active: "Now",
  },
];

const preferencesFromRow = (row) => {
  const next = { ...DEFAULT_PREFERENCES };
  if (!row) return next;
  PREFERENCES.forEach(([key]) => {
    if (typeof row[key] === "boolean") next[key] = row[key];
  });
  return next;
};

const eventIcon = (type) => {
  if (/mfa|two.step|verification/i.test(type || "")) return ShieldCheck;
  if (/password|sign.in|login/i.test(type || "")) return KeyRound;
  if (/email/i.test(type || "")) return Mail;
  if (/billing|payment/i.test(type || "")) return Check;
  return ShieldAlert;
};

export default function AccountSettings({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [email, setEmail] = useState(session?.user?.email || "demo@amora.example");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [emailVerified, setEmailVerified] = useState(Boolean(session?.user?.email_confirmed_at) || demoMode);
  const [resetSent, setResetSent] = useState(false);
  const [sessions, setSessions] = useState(() => (demoMode ? demoSeedSessions() : liveSeedSessions()));
  const [factors, setFactors] = useState([]);
  const [pendingEnrollment, setPendingEnrollment] = useState(null);
  const [enrollCode, setEnrollCode] = useState("");
  const [mfaModal, setMfaModal] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [events, setEvents] = useState(() => (demoMode ? demoEventSeeds() : []));
  const [preferences, setPreferences] = useState({ ...DEFAULT_PREFERENCES });
  const [privacyType, setPrivacyType] = useState("access");
  const [privacyDetails, setPrivacyDetails] = useState("");
  const [requests, setRequests] = useState(() =>
    demoMode
      ? [
          {
            id: "demo-privacy-1",
            request_type: "access",
            status: "reviewing",
            details: "Requesting a copy of my account and profile data.",
            created_at: "2026-11-20T10:30:00Z",
          },
        ]
      : [],
  );
  const [busy, setBusy] = useState(null);
  const [loading, setLoading] = useState(!demoMode);

  const userId = session?.user?.id;
  const displayName = profile?.display_name || demoProfile.display_name;
  const currentRole = profile?.role || (demoMode ? demoProfile.role : "regular");

  const logSecurityEvent = useCallback(
    async (eventType, description) => {
      if (demoMode) {
        setEvents((current) => [
          {
            id: `local-event-${Date.now()}`,
            event_type: eventType,
            description,
            created_at: new Date().toISOString(),
          },
          ...current,
        ]);
        return;
      }
      if (!userId) return;
      const error = await rpcWithFallback("log_security_event", [
        { p_user_id: userId, p_event_type: eventType, p_details: description },
        { p_user_id: userId, p_event_type: eventType, p_description: description },
        { p_event_type: eventType, p_details: description },
        { event_type: eventType, details: description },
        { p_event: eventType, p_details: description },
        { p_event_type: eventType },
        { event_type: eventType },
      ]);
      if (error) notify(errorMessage(error, "Could not record this security event."), "error");
    },
    [demoMode, notify, userId],
  );

  const reload = useCallback(async () => {
    if (demoMode) {
      setFactors([]);
      setSessions(demoSeedSessions());
      setEvents(demoEventSeeds());
      setRequests([
        {
          id: "demo-privacy-1",
          request_type: "access",
          status: "reviewing",
          details: "Requesting a copy of my account and profile data.",
          created_at: "2026-11-20T10:30:00Z",
        },
      ]);
      setLoading(false);
      return;
    }
    if (!userId) {
      setLoading(false);
      return;
    }

    let live = true;
    setLoading(true);
    const [factorsResult, eventsResult, requestsResult, prefsResult] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase
        .from("security_events")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("privacy_requests")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      supabase.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    if (!live) return;

    const errors = [factorsResult.error, eventsResult.error, requestsResult.error, prefsResult.error].filter(
      Boolean,
    );
    if (errors.length) notify(errorMessage(errors[0], "Could not load all account settings."), "error");

    setFactors((factorsResult.data?.totp || []).filter((factor) => factor.status !== "unenrolled"));
    setEvents(eventsResult.data || []);
    setRequests(requestsResult.data || []);
    setPreferences(preferencesFromRow(prefsResult.data));
    setSessions(liveSeedSessions());
    setLoading(false);
    return () => {
      live = false;
    };
  }, [demoMode, notify, userId]);

  useEffect(() => {
    let live = true;
    reload().then((cleanup) => {
      if (!live) cleanup?.();
    });
    return () => {
      live = false;
    };
  }, [reload]);

  const resendVerification = async () => {
    setBusy("resend");
    if (demoMode) {
      notify("Verification email sent in this preview.", "info");
      setBusy(null);
      return;
    }
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) notify(errorMessage(error, "Could not resend the verification email."), "error");
    else notify("Verification email sent. Check your inbox.");
    setBusy(null);
  };

  const changeEmail = async (event) => {
    event.preventDefault();
    const target = newEmail.trim();
    if (!target) {
      notify("Enter the new email address first.", "error");
      return;
    }
    setBusy("email");
    if (demoMode) {
      setEmail(target);
      setEmailVerified(false);
      setNewEmail("");
      notify(`Email changed to ${target} in this preview.`, "info");
      setBusy(null);
      return;
    }
    const { error } = await supabase.auth.updateUser({ email: target });
    if (error) notify(errorMessage(error, "Could not update your email address."), "error");
    else {
      setEmailVerified(false);
      setNewEmail("");
      notify("Check your new inbox to confirm this email change.");
      logSecurityEvent("email_change_requested", `Confirmation sent to ${target}`);
    }
    setBusy(null);
  };

  const sendReset = async () => {
    setBusy("reset");
    if (demoMode) {
      setResetSent(true);
      notify("Password reset link sent in this preview.", "info");
      setBusy(null);
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) notify(errorMessage(error, "Could not send the reset link."), "error");
    else {
      setResetSent(true);
      notify("Password reset link sent. Check your email.");
    }
    setBusy(null);
  };

  const updatePassword = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      notify("Use at least 8 characters for your new password.", "error");
      return;
    }
    setBusy("password");
    if (demoMode) {
      setNewPassword("");
      notify("Password updated in this preview.", "info");
      setBusy(null);
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) notify(errorMessage(error, "Could not update your password."), "error");
    else {
      setNewPassword("");
      notify("Your password has been updated.");
      logSecurityEvent("password_changed", "Account password updated");
    }
    setBusy(null);
  };

  const signOutScoped = async (scope, label) => {
    setBusy(`session-${scope}`);
    if (demoMode) {
      setSessions((current) =>
        scope === "local"
          ? current.filter((item) => !item.current)
          : scope === "others"
            ? current.filter((item) => item.current)
            : [],
      );
      notify(`${label} in this preview.`, "info");
      setBusy(null);
      return;
    }
    await logSecurityEvent("sign_out", label);
    const { error } = await supabase.auth.signOut({ scope });
    if (error) notify(errorMessage(error, `Could not ${label.toLowerCase()}.`), "error");
    else {
      if (scope !== "local") {
        setSessions((current) =>
          scope === "others" ? current.filter((item) => item.current) : [],
        );
      }
      notify(scope === "local" ? "This device has been signed out." : `${label} complete.`);
    }
    setBusy(null);
  };

  const startEnrollment = async () => {
    setBusy("mfa-enroll");
    if (demoMode) {
      const factor = {
        id: `demo-factor-${Date.now()}`,
        friendly_name: "AMORA authenticator",
        factor_type: "totp",
        status: "unverified",
        created_at: new Date().toISOString(),
        totp: { secret: "JBSWY3DPEHPK3PXPZQ7A" },
      };
      setPendingEnrollment(factor);
      setEnrollCode("");
      setMfaModal("enroll");
      setBusy(null);
      return;
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "AMORA authenticator",
    });
    if (error) {
      notify(errorMessage(error, "Could not start two-step verification setup."), "error");
    } else if (data) {
      setPendingEnrollment(data);
      setEnrollCode("");
      setMfaModal("enroll");
      logSecurityEvent("mfa_enrollment_started", "Authenticator enrollment started");
    }
    setBusy(null);
  };

  const verifyEnrollment = async () => {
    const code = enrollCode.trim();
    if (!/^\d{6}$/.test(code)) {
      notify("Enter the 6-digit code from your authenticator app.", "error");
      return;
    }
    if (!pendingEnrollment) return;
    setBusy("mfa-verify");
    if (demoMode) {
      const verified = { ...pendingEnrollment, status: "verified" };
      setFactors((current) => [
        verified,
        ...current.filter((factor) => factor.id !== verified.id),
      ]);
      setMfaModal(null);
      setPendingEnrollment(null);
      setEnrollCode("");
      notify("Two-step verification is active in this preview.");
      logSecurityEvent("mfa_enabled", "Two-step verification enabled");
      setBusy(null);
      return;
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: pendingEnrollment.id,
      code,
    });
    if (error) {
      notify(errorMessage(error, "That code could not be verified."), "error");
    } else {
      setFactors((current) => [
        { ...pendingEnrollment, status: "verified" },
        ...current.filter((factor) => factor.id !== pendingEnrollment.id),
      ]);
      setMfaModal(null);
      setPendingEnrollment(null);
      setEnrollCode("");
      notify("Two-step verification is now enabled.");
      logSecurityEvent("mfa_enabled", "Two-step verification enabled");
    }
    setBusy(null);
  };

  const verifyExisting = async (factor) => {
    setPendingEnrollment(factor);
    setEnrollCode("");
    setMfaModal("enroll");
  };

  const removeFactor = async () => {
    if (!removeTarget) return;
    setBusy("mfa-remove");
    if (demoMode) {
      setFactors((current) => current.filter((factor) => factor.id !== removeTarget.id));
      setMfaModal(null);
      setRemoveTarget(null);
      notify("Authenticator removed in this preview.", "info");
      logSecurityEvent("mfa_removed", "Authenticator removed");
      setBusy(null);
      return;
    }
    const { error } = await supabase.auth.mfa.unenroll({ factorId: removeTarget.id });
    if (error) {
      notify(errorMessage(error, "Could not remove this authenticator."), "error");
    } else {
      setFactors((current) => current.filter((factor) => factor.id !== removeTarget.id));
      setMfaModal(null);
      setRemoveTarget(null);
      notify("Authenticator removed.");
      logSecurityEvent("mfa_removed", "Authenticator removed");
    }
    setBusy(null);
  };

  const setPreference = async (key, value) => {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    const label = PREFERENCES.find(([item]) => item === key)?.[1] || "Preference";

    if (demoMode) {
      notify(`${label} ${value ? "enabled" : "disabled"} in this preview.`, "info");
      return;
    }
    if (!userId) return;
    const payload = { user_id: userId, ...next };
    let { error } = await supabase
      .from("notification_preferences")
      .upsert(payload, { onConflict: "user_id" });
    if (error && /constraint|on conflict/i.test(error.message || "")) {
      error = (await supabase.from("notification_preferences").upsert(payload)).error;
    }
    if (error) {
      setPreferences(preferences);
      notify(errorMessage(error, "Could not save your notification preferences."), "error");
    } else {
      notify("Notification preferences saved.");
    }
  };

  const submitPrivacyRequest = async (event) => {
    event.preventDefault();
    const details = privacyDetails.trim();
    if (!details) {
      notify("Add a short description of what you need.", "error");
      return;
    }
    const localRow = {
      id: `local-privacy-${Date.now()}`,
      request_type: privacyType,
      status: "open",
      details,
      created_at: new Date().toISOString(),
    };

    setBusy("privacy");
    if (demoMode) {
      setRequests((current) => [localRow, ...current]);
      setPrivacyDetails("");
      notify("Privacy request submitted in this preview.");
      setBusy(null);
      return;
    }
    if (!userId) {
      setBusy(null);
      return;
    }

    let inserted = null;
    let error = null;
    for (const payload of [
      { user_id: userId, request_type: privacyType, details },
      { user_id: userId, type: privacyType, details },
    ]) {
      const result = await supabase.from("privacy_requests").insert(payload).select();
      if (!result.error) {
        inserted = result.data?.[0] || null;
        break;
      }
      error = result.error;
      if (!SIGNATURE_ERROR.test(error.message || "")) break;
    }
    if (error) {
      notify(errorMessage(error, "Could not submit your privacy request."), "error");
    } else {
      setRequests((current) => [inserted || localRow, ...current]);
      setPrivacyDetails("");
      notify("Privacy request submitted. Our team will review it.");
      logSecurityEvent("privacy_request", `${privacyLabel(privacyType)} request submitted`);
    }
    setBusy(null);
  };

  return (
    <div className="settings-screen account-settings-page" data-screen={active}>
      <SectionHeader
        eyebrow="Account"
        title="Account settings"
        description="Manage your login, devices, security, notifications and privacy requests in one place."
        action={
          <div className="account-security-badges">
            <Badge tone={emailVerified ? "green" : "gold"} icon={emailVerified ? Check : Mail}>
              {emailVerified ? "Email verified" : "Verify email"}
            </Badge>
            <Badge tone={factors.length ? "green" : "neutral"} icon={ShieldCheck}>
              {factors.length ? "Two-step enabled" : "Two-step off"}
            </Badge>
            <Badge tone="gold" icon={UserRoundCheck}>
              {labelize(currentRole)}
            </Badge>
          </div>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: account actions are simulated locally. No emails are sent and no Supabase data is changed.
        </Notice>
      )}

      <Card className="account-settings-hero" padded>
        <div className="account-setting-row">
          <div className="settings-profile-head">
            <Avatar name={displayName} src={profile?.avatar_url || demoProfile.avatar_url} size="lg" online />
            <div>
              <div className="eyebrow">Signed in as</div>
              <h3>{displayName}</h3>
              <p>{email}</p>
            </div>
          </div>
          {profile?.verification_status === "verified" || demoMode ? <Verified /> : <Badge tone="gold">Unverified</Badge>}
        </div>
        <div className="settings-meta-grid">
          <KeyValue label="Account ID" value={userId || "Preview account"} />
          <KeyValue label="Profile status" value={labelize(profile?.status || "active")} />
          <KeyValue label="Membership" value={isPremium ? "Premium" : "Standard"} />
          <KeyValue label="Security events" value={loading ? "…" : events.length} />
        </div>
      </Card>

      <div className="settings-grid">
        <Card className="account-setting-card" padded>
          <div className="settings-card-heading">
            <span className="settings-icon"><MailCheck size={19} /></span>
            <div>
              <div className="eyebrow">Identity</div>
              <h3>Email verification</h3>
            </div>
          </div>
          <p className="setting-note">
            A verified address protects your account and makes account recovery possible.
          </p>
          <div className="account-setting-row">
            <div>
              <strong>{email}</strong>
              <small>
                {emailVerified ? "Confirmed" : "Waiting for confirmation"}
              </small>
            </div>
            <Badge tone={emailVerified ? "green" : "gold"} icon={emailVerified ? Check : Clock3}>
              {emailVerified ? "Verified" : "Pending"}
            </Badge>
          </div>
          <Button
            variant="glass"
            size="sm"
            icon={RefreshCw}
            loading={busy === "resend"}
            onClick={resendVerification}
          >
            Resend verification email
          </Button>
        </Card>

        <Card className="account-setting-card" padded>
          <div className="settings-card-heading">
            <span className="settings-icon"><KeyRound size={19} /></span>
            <div>
              <div className="eyebrow">Login</div>
              <h3>Change email address</h3>
            </div>
          </div>
          <p className="setting-note">
            We'll send a confirmation link to the new address before it becomes active.
          </p>
          <form className="settings-form" onSubmit={changeEmail}>
            <Field label="New email address">
              <Input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
              />
            </Field>
            <Button type="submit" size="sm" icon={Mail} loading={busy === "email"}>
              Update email
            </Button>
          </form>
        </Card>

        <Card className="account-setting-card" padded>
          <div className="settings-card-heading">
            <span className="settings-icon"><LockKeyhole size={19} /></span>
            <div>
              <div className="eyebrow">Password</div>
              <h3>Reset your password</h3>
            </div>
          </div>
          <p className="setting-note">
            Send a secure reset link, or set a new password while you're signed in.
          </p>
          <div className="account-actions">
            <Button
              variant="glass"
              size="sm"
              icon={Mail}
              loading={busy === "reset"}
              onClick={sendReset}
            >
              {resetSent ? "Resend reset link" : "Email me a reset link"}
            </Button>
          </div>
          <form className="settings-form" onSubmit={updatePassword}>
            <Field label="New password" hint="At least 8 characters.">
              <Input
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="Choose a strong password"
              />
            </Field>
            <Button type="submit" size="sm" variant="glass" icon={KeyRound} loading={busy === "password"}>
              Save new password
            </Button>
          </form>
        </Card>

        <Card className="account-setting-card" padded>
          <div className="settings-card-heading">
            <span className="settings-icon"><Monitor size={19} /></span>
            <div>
              <div className="eyebrow">Devices</div>
              <h3>Active sessions</h3>
            </div>
          </div>
          <p className="setting-note">
            Sign out from this device, everywhere else, or from every device at once.
          </p>
          {loading ? (
            <div className="session-preview-list" aria-busy="true">
              <Skeleton className="settings-skeleton" />
              <Skeleton className="settings-skeleton" />
            </div>
          ) : (
            <div className="session-preview-list">
              {sessions.map((item) => (
                <div key={item.id}>
                  <strong>
                    {item.current ? <Laptop size={14} aria-hidden="true" /> : <Smartphone size={14} aria-hidden="true" />}{" "}
                    {item.label}
                  </strong>
                  <span>
                    {item.agent} · {item.location} · {item.last_active}
                  </span>
                </div>
              ))}
              {!sessions.length && <small className="setting-note">No active sessions in this preview.</small>}
            </div>
          )}
          <div className="session-actions">
            <Button
              size="sm"
              variant="glass"
              icon={LogOut}
              loading={busy === "session-local"}
              onClick={() => signOutScoped("local", "Signed out of this device")}
            >
              This device
            </Button>
            <Button
              size="sm"
              variant="glass"
              icon={Smartphone}
              loading={busy === "session-others"}
              onClick={() => signOutScoped("others", "Other devices signed out")}
            >
              Other devices
            </Button>
            <Button
              size="sm"
              variant="glass"
              icon={LogOut}
              loading={busy === "session-global"}
              onClick={() => signOutScoped("global", "All devices signed out")}
            >
              All devices
            </Button>
          </div>
        </Card>
      </div>

      <Card className="account-setting-card settings-section" padded>
        <div className="settings-card-heading">
          <span className="settings-icon"><ShieldCheck size={19} /></span>
          <div>
            <div className="eyebrow">Extra protection</div>
            <h3>Two-step verification</h3>
          </div>
          <Button
            size="sm"
            icon={ShieldCheck}
            loading={busy === "mfa-enroll"}
            onClick={startEnrollment}
          >
            Add authenticator
          </Button>
        </div>
        <p className="setting-note">
          Require a one-time code from your authenticator app in addition to your password.
        </p>

        {loading && !demoMode ? (
          <div className="mfa-card" aria-busy="true">
            <Skeleton className="settings-skeleton" />
          </div>
        ) : factors.length ? (
          <div className="mfa-list">
            {factors.map((factor) => (
              <article className="mfa-card" key={factor.id}>
                <div className="account-setting-row">
                  <div>
                    <strong>{factor.friendly_name || "Authenticator app"}</strong>
                    <small>
                      {labelize(factor.factor_type || "totp")} · Added {formatWhen(factor.created_at)}
                    </small>
                  </div>
                  <Badge
                    tone={factor.status === "verified" ? "green" : "gold"}
                    icon={factor.status === "verified" ? Check : Clock3}
                  >
                    {factor.status === "verified" ? "Active" : "Needs verification"}
                  </Badge>
                </div>
                <div className="mfa-actions">
                  {factor.status !== "verified" && (
                    <Button size="sm" variant="glass" icon={Check} onClick={() => verifyExisting(factor)}>
                      Verify code
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="glass"
                    icon={Trash2}
                    onClick={() => {
                      setRemoveTarget(factor);
                      setMfaModal("remove");
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={ShieldAlert}
            title="No authenticator connected"
            description="Add an authenticator app to protect your account even if your password is compromised."
            action={
              <Button size="sm" icon={ShieldCheck} onClick={startEnrollment}>
                Set up two-step verification
              </Button>
            }
          />
        )}
      </Card>

      <Card className="account-setting-card settings-section" padded>
        <div className="settings-card-heading">
          <span className="settings-icon"><ShieldAlert size={19} /></span>
          <div>
            <div className="eyebrow">Audit trail</div>
            <h3>Security activity</h3>
          </div>
          <Badge tone="neutral">{events.length} recent events</Badge>
        </div>
        <p className="setting-note">
          Review recent sign-ins and security changes. Tell us if you ever see something you don't recognise.
        </p>
        {loading ? (
          <div className="security-event-list" aria-busy="true">
            <Skeleton className="settings-skeleton" />
            <Skeleton className="settings-skeleton" />
          </div>
        ) : events.length ? (
          <div className="security-event-list">
            {events.map((item) => {
              const Icon = eventIcon(item.event_type);
              return (
                <article key={item.id}>
                  <span className="security-event-icon"><Icon size={17} /></span>
                  <div>
                    <strong>{labelize(item.event_type)}</strong>
                    <small>
                      {item.description || "Account activity"} · {formatWhen(item.created_at || item.at)}
                    </small>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={ShieldCheck}
            title="No security events yet"
            description="New sign-ins and account changes will appear here."
          />
        )}
      </Card>

      <Card className="account-setting-card settings-section" padded>
        <div className="settings-card-heading">
          <span className="settings-icon"><BellRing size={19} /></span>
          <div>
            <div className="eyebrow">Notifications</div>
            <h3>Notification preferences</h3>
          </div>
        </div>
        <p className="setting-note">
          Choose what AMORA can email you about. Critical security alerts are always recommended.
        </p>
        <div className="preference-grid">
          {PREFERENCES.map(([key, label, description]) => (
            <Toggle
              key={key}
              label={label}
              description={description}
              checked={Boolean(preferences[key])}
              disabled={loading}
              onChange={(value) => setPreference(key, value)}
            />
          ))}
        </div>
      </Card>

      <Card className="account-setting-card settings-section" padded>
        <div className="settings-card-heading">
          <span className="settings-icon"><FileText size={18} /></span>
          <div>
            <div className="eyebrow">Your data</div>
            <h3>Privacy request</h3>
          </div>
        </div>
        <p className="setting-note">
          Exercise your rights over the information AMORA holds. Every request is reviewed by our privacy team.
        </p>
        <form className="settings-form" onSubmit={submitPrivacyRequest}>
          <Field label="Request type">
            <Select
              value={privacyType}
              onChange={(event) => setPrivacyType(event.target.value)}
            >
              {PRIVACY_TYPES.map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Details" hint="Tell us what you need so we can find the right records.">
            <Textarea
              rows={3}
              maxLength={1000}
              value={privacyDetails}
              placeholder="Describe your request…"
              onChange={(event) => setPrivacyDetails(event.target.value)}
            />
          </Field>
          <Button type="submit" size="sm" icon={ShieldCheck} loading={busy === "privacy"}>
            Submit request
          </Button>
        </form>

        <div className="settings-section">
          <h3>Request history</h3>
          <small>Track the status of everything you've asked us to do with your data.</small>
        </div>
        {loading ? (
          <div className="security-event-list" aria-busy="true">
            <Skeleton className="settings-skeleton" />
          </div>
        ) : requests.length ? (
          <div className="security-event-list">
            {requests.map((row) => (
              <article key={row.id}>
                <span className="security-event-icon"><FileText size={18} /></span>
                <div>
                  <strong>{privacyLabel(row.request_type || row.type)}</strong>
                  <small>
                    {(row.details || "Privacy request") + " · " + formatWhen(row.created_at)}
                  </small>
                </div>
                <Badge
                  tone={row.status === "resolved" ? "green" : row.status === "rejected" ? "rose" : "gold"}
                >
                  {labelize(row.status || "open")}
                </Badge>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FileText}
            title="No privacy requests"
            description="Requests you submit will appear here with their current status."
          />
        )}
      </Card>

      <Card className="account-setting-card account-danger-zone" padded>
        <div className="settings-card-heading">
          <span className="settings-icon"><LockKeyhole size={19} /></span>
          <div>
            <div className="eyebrow">Need more control?</div>
            <h3>Safety & privacy tools</h3>
          </div>
        </div>
        <div className="account-actions">
          <Button variant="glass" size="sm" onClick={() => setActive("Safety")}>
            Open safety centre
          </Button>
          <Button variant="text" size="sm" onClick={() => setActive("Profile")}>
            Edit profile visibility
          </Button>
          <Button variant="text" size="sm" onClick={() => setActive("Subscription")}>
            Manage membership
          </Button>
        </div>
      </Card>

      <Modal
        open={mfaModal === "enroll" && Boolean(pendingEnrollment)}
        onClose={() => {
          setMfaModal(null);
          setPendingEnrollment(null);
          setEnrollCode("");
        }}
        eyebrow="Two-step verification"
        title={pendingEnrollment?.status === "unverified" ? "Verify your authenticator" : "Add an authenticator"}
        footer={
          <>
            <Button
              variant="glass"
              onClick={() => {
                setMfaModal(null);
                setPendingEnrollment(null);
                setEnrollCode("");
              }}
            >
              Cancel
            </Button>
            <Button icon={Check} loading={busy === "mfa-verify"} onClick={verifyEnrollment}>
              Verify & enable
            </Button>
          </>
        }
      >
        <Notice tone="info">
          Scan the setup code with your authenticator app, then enter the 6-digit code it shows.
        </Notice>
        <div className="mfa-qr" role="img" aria-label="Authenticator setup code">
          {pendingEnrollment?.totp?.qr_code ? (
            <img src={pendingEnrollment.totp.qr_code} alt="" />
          ) : (
            <QrCode size={96} aria-hidden="true" />
          )}
        </div>
        {pendingEnrollment?.totp?.secret && (
          <p className="mfa-secret">Manual entry key: {pendingEnrollment.totp.secret}</p>
        )}
        <Field label="6-digit code">
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={enrollCode}
            onChange={(event) => setEnrollCode(event.target.value.replace(/\D/g, ""))}
          />
        </Field>
      </Modal>

      <Modal
        open={mfaModal === "remove" && Boolean(removeTarget)}
        onClose={() => {
          setMfaModal(null);
          setRemoveTarget(null);
        }}
        eyebrow="Two-step verification"
        title="Remove this authenticator?"
        footer={
          <>
            <Button
              variant="glass"
              onClick={() => {
                setMfaModal(null);
                setRemoveTarget(null);
              }}
            >
              Keep it
            </Button>
            <Button variant="glass" className="danger" icon={Trash2} loading={busy === "mfa-remove"} onClick={removeFactor}>
              Remove authenticator
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          {removeTarget?.friendly_name || "This authenticator"} will stop generating codes immediately. You can add a new one at any time.
        </Notice>
      </Modal>
    </div>
  );
}


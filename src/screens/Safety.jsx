import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  BookOpen,
  Check,
  FileText,
  Flag,
  HeartHandshake,
  LifeBuoy,
  LockKeyhole,
  Mail,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserRoundX,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  KeyValue,
  Modal,
  Notice,
  SectionHeader,
  Select,
  Skeleton,
  Stat,
  Textarea,
  Verified,
  cx,
} from "../components/ui";
import { demoConnections, demoProfile, demoProfiles, legalPages } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const CATEGORIES = [
  ["profile_safety", "Profile or impersonation"],
  ["message_safety", "Harassment or unwanted messages"],
  ["room_safety", "Room or call behaviour"],
  ["other", "Something else"],
];

const demoBlocks = () =>
  demoConnections.slice(0, 2).map((item, index) => ({
    id: `demo-block-${index}`,
    blocked_id: item.person.id,
    person: item.person,
    created_at: item.at,
  }));

const demoReports = () =>
  demoConnections.slice(2).map((item, index) => ({
    id: `demo-report-${index}`,
    reported_id: item.person.id,
    person: item.person,
    category: index % 2 ? "message_safety" : "profile_safety",
    description:
      index % 2
        ? "An unwanted message made me uncomfortable."
        : "Profile details did not match the person I met.",
    status: index === 0 ? "open" : "reviewing",
    created_at: item.at,
  }));

const categoryLabel = (category) =>
  CATEGORIES.find(([value]) => value === category)?.[1] || "Safety concern";

const formatWhen = (value) => {
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export default function Safety({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [blocked, setBlocked] = useState(() => (demoMode ? demoBlocks() : []));
  const [reports, setReports] = useState(() => (demoMode ? demoReports() : []));
  const [people, setPeople] = useState(() => (demoMode ? demoProfiles : []));
  const [loading, setLoading] = useState(!demoMode);
  const [busyId, setBusyId] = useState(null);
  const [legalPage, setLegalPage] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportForm, setReportForm] = useState({ reported_id: "", category: "profile_safety", description: "" });

  const userId = session?.user?.id;
  const verification = profile?.verification_status || demoProfile.verification_status;
  const isVerified = verification === "verified";
  const legal = legalPage ? legalPages[legalPage] : null;

  const reload = useCallback(async () => {
    if (demoMode) {
      setBlocked(demoBlocks());
      setReports(demoReports());
      setPeople(demoProfiles);
      setLoading(false);
      return;
    }
    if (!userId) {
      setLoading(false);
      return;
    }

    let live = true;
    setLoading(true);
    const [blocksResult, reportsResult, profilesResult] = await Promise.all([
      supabase
        .from("blocks")
        .select("*")
        .eq("blocker_id", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("reports")
        .select("*")
        .eq("reporter_id", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id,display_name,avatar_url,verification_status,city")
        .neq("id", userId)
        .limit(50),
    ]);
    if (!live) return;

    const errors = [blocksResult.error, reportsResult.error, profilesResult.error].filter(Boolean);
    if (errors.length) notify(errorMessage(errors[0], "Could not load your safety centre."), "error");

    const list = profilesResult.data || [];
    const byId = new Map(list.map((row) => [row.id, row]));
    const fallback = (id) => ({ id, display_name: id ? `Member ${String(id).slice(0, 6)}` : "AMORA member" });
    setPeople(list);
    setBlocked(
      (blocksResult.data || []).map((row) => ({
        ...row,
        person: byId.get(row.blocked_id) || fallback(row.blocked_id),
      })),
    );
    setReports(
      (reportsResult.data || []).map((row) => ({
        ...row,
        person: byId.get(row.reported_id) || fallback(row.reported_id),
      })),
    );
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

  const openReport = () => {
    setReportForm({ reported_id: "", category: "profile_safety", description: "" });
    setReportOpen(true);
  };

  const unblock = async (row) => {
    const name = row.person?.display_name || "this member";
    if (demoMode) {
      setBlocked((current) => current.filter((item) => item.id !== row.id));
      notify(`${name} was unblocked in this preview.`, "info");
      return;
    }
    if (!userId || !row.blocked_id) return;

    setBusyId(row.id);
    const { error } = await supabase
      .from("blocks")
      .delete()
      .eq("blocker_id", userId)
      .eq("blocked_id", row.blocked_id);
    if (error) {
      notify(errorMessage(error, "Could not unblock this member."), "error");
    } else {
      setBlocked((current) => current.filter((item) => item.id !== row.id));
      notify(`${name} has been unblocked.`);
    }
    setBusyId(null);
  };

  const submitReport = async (event) => {
    event.preventDefault();
    const { reported_id: reportedId, category, description } = reportForm;
    if (!reportedId) {
      notify("Choose the member you want to report.", "error");
      return;
    }
    if (!description.trim()) {
      notify("Add a short description so moderators can review the report.", "error");
      return;
    }

    const person = people.find((item) => item.id === reportedId) || { id: reportedId, display_name: "AMORA member" };
    const nextReport = {
      id: `local-${Date.now()}`,
      reported_id: reportedId,
      person,
      category,
      description: description.trim(),
      status: "open",
      created_at: new Date().toISOString(),
    };

    if (demoMode) {
      setReports((current) => [nextReport, ...current]);
      setReportOpen(false);
      notify(`Report added in preview mode. Our team would review ${person.display_name}.`);
      return;
    }
    if (!userId) return;

    setBusyId("report");
    const { error } = await supabase.from("reports").insert({
      reporter_id: userId,
      reported_id: reportedId,
      category,
      description: description.trim(),
    });
    if (error) {
      notify(errorMessage(error, "Could not submit your report."), "error");
    } else {
      setReports((current) => [nextReport, ...current]);
      setReportOpen(false);
      notify("Report submitted. Thank you for keeping AMORA safe.");
    }
    setBusyId(null);
  };

  const rules = useMemo(
    () => (legalPages.rules?.sections || []).slice(0, 4),
    [],
  );

  return (
    <div className="safety-screen safety-page" data-screen={active}>
      <SectionHeader
        eyebrow="Safety centre"
        title="Your safety, your terms"
        description="Control who reaches you, review your reports, and find clear guidance when something doesn't feel right."
        action={
          <Button variant="glass" size="sm" icon={Flag} onClick={openReport}>
            Report a concern
          </Button>
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: blocks and reports are sample data, and actions are recorded locally only.
        </Notice>
      )}

      <Card className="safety-banner safety-verification" padded>
        <div className="safety-banner-head">
          <span className={cx("safety-icon", isVerified && "safety-icon-verified")}>
            {isVerified ? <BadgeCheck size={20} /> : <ShieldCheck size={20} />}
          </span>
          <div>
            <div className="eyebrow">Verification status</div>
            <h2>{isVerified ? "You're AMORA verified" : "Verification is in review"}</h2>
            <p>
              {isVerified
                ? "Your badge tells other members you're a real person. Keep your account secure and report anything suspicious."
                : "We're checking your account signals. You can explore AMORA while the review is in progress."}
            </p>
          </div>
          <Badge tone={isVerified ? "green" : "gold"} icon={isVerified ? Check : ShieldAlert}>
            {isVerified ? <Verified compact /> : "Pending"}
          </Badge>
        </div>
        <div className="safety-verification-meta">
          <KeyValue label="Status" value={verification || "pending"} />
          <KeyValue label="Discoverability" value="Controlled in your profile" />
          <KeyValue label="Blocked members" value={loading ? "…" : blocked.length} />
          <KeyValue label="Reports filed" value={loading ? "…" : reports.length} />
        </div>
        <div className="safety-actions">
          <Button variant="glass" size="sm" iconRight={ArrowRight} onClick={() => setActive("Profile")}>
            Manage privacy controls
          </Button>
          <Button variant="text" size="sm" onClick={() => setLegalPage("age")}>
            Read our 18+ policy
          </Button>
        </div>
      </Card>

      <div className="safety-summary-grid">
        <Stat
          label="Verification"
          value={isVerified ? "Complete" : "In review"}
          icon={BadgeCheck}
          tone={isVerified ? "green" : "gold"}
        />
        <Stat label="Blocked members" value={loading ? "…" : blocked.length} icon={Ban} tone="rose" />
        <Stat label="Reports filed" value={loading ? "…" : reports.length} icon={Flag} tone="ruby" />
      </div>

      <div className="safety-grid">
        <Card className="safety-card" padded>
          <div className="safety-card-head">
            <div>
              <div className="eyebrow">Your boundaries</div>
              <h3>Blocked members</h3>
            </div>
            <span className="safety-count">{blocked.length}</span>
          </div>
          <p className="safety-card-copy">
            Blocked people cannot message you, see your profile or invite you to rooms.
          </p>
          {loading ? (
            <div className="safety-list" aria-busy="true">
              {[0, 1].map((key) => <Skeleton key={key} className="safety-skeleton" />)}
            </div>
          ) : blocked.length ? (
            <ul className="safety-list">
              {blocked.map((row) => (
                <li className="safety-row" key={row.id}>
                  <Avatar
                    name={row.person?.display_name || "Member"}
                    src={row.person?.avatar_url}
                    size="md"
                  />
                  <div>
                    <strong>{row.person?.display_name || "AMORA member"}</strong>
                    <small>
                      {row.person?.city ? `${row.person.city} · ` : ""}
                      Blocked {formatWhen(row.created_at)}
                    </small>
                  </div>
                  <Button
                    size="sm"
                    variant="glass"
                    icon={UserRoundX}
                    loading={busyId === row.id}
                    onClick={() => unblock(row)}
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Ban}
              title="Nobody is blocked"
              description="You can block any member from their profile or a conversation at any time."
            />
          )}
        </Card>

        <Card className="safety-card" padded>
          <div className="safety-card-head">
            <div>
              <div className="eyebrow">Your history</div>
              <h3>My reports</h3>
            </div>
            <span className="safety-count">{reports.length}</span>
          </div>
          <p className="safety-card-copy">
            Our moderators review every report confidentially. You won't be told about outcomes involving another member.
          </p>
          {loading ? (
            <div className="safety-list" aria-busy="true">
              {[0, 1].map((key) => <Skeleton key={key} className="safety-skeleton" />)}
            </div>
          ) : reports.length ? (
            <ul className="safety-list">
              {reports.map((row) => (
                <li className="safety-row" key={row.id}>
                  <span className="safety-row-icon"><Flag size={16} /></span>
                  <div>
                    <strong>{categoryLabel(row.category)}</strong>
                    <small>
                      {row.person?.display_name || "AMORA member"} · {formatWhen(row.created_at)}
                      {row.description ? ` — ${row.description}` : ""}
                    </small>
                  </div>
                  <span className={cx("safety-status", row.status)}>
                    {row.status || "open"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Flag}
              title="No reports filed"
              description="If something feels wrong, report it. You never need to explain yourself."
              action={<Button size="sm" variant="glass" icon={Flag} onClick={openReport}>Report a concern</Button>}
            />
          )}
        </Card>
      </div>

      <Card className="safety-controls" padded>
        <div className="safety-card-head">
          <div>
            <div className="eyebrow">In your hands</div>
            <h3>Safety controls</h3>
          </div>
          <LockKeyhole size={20} aria-hidden="true" />
        </div>
        <div className="safety-control-grid">
          <article className="safety-tool">
            <span className="safety-tool-number">01</span>
            <h4>Choose who finds you</h4>
            <p>Turn discovery on or off and control what details appear on your profile.</p>
            <Button variant="text" size="sm" iconRight={ArrowRight} onClick={() => setActive("Profile")}>
              Edit visibility
            </Button>
          </article>
          <article className="safety-tool">
            <span className="safety-tool-number">02</span>
            <h4>Limit contact</h4>
            <p>Decide who can message, call or invite you into a private room.</p>
            <Button variant="text" size="sm" iconRight={ArrowRight} onClick={() => setActive("Profile")}>
              Set permissions
            </Button>
          </article>
          <article className="safety-tool">
            <span className="safety-tool-number">03</span>
            <h4>Speak up</h4>
            <p>Report a profile, message, room or call. Every report is reviewed by a moderator.</p>
            <Button variant="text" size="sm" iconRight={ArrowRight} onClick={openReport}>
              File a report
            </Button>
          </article>
        </div>
        <div className="safety-reminders">
          <p><Check size={14} /> Never share passwords, one-time codes or payment details with another member.</p>
          <p><Check size={14} /> Move conversations to another platform only when you feel ready — and trust your instincts.</p>
          <p><Check size={14} /> Blocking is instant and private. The other member is not notified.</p>
        </div>
      </Card>

      <Card className="safety-prohibited" padded>
        <div className="safety-card-head">
          <div>
            <div className="eyebrow">Community standards</div>
            <h3>What AMORA prohibits</h3>
          </div>
          <Scale size={20} aria-hidden="true" />
        </div>
        <ol className="safety-prohibited-list">
          {rules.map(([title, body], index) => (
            <li className="safety-tool" key={title}>
              <span className="safety-tool-number">{String(index + 1).padStart(2, "0")}</span>
              <h4>{title}</h4>
              <p>{body}</p>
            </li>
          ))}
        </ol>
        <Notice tone="warning">
          AMORA is for adults 18+ and does not facilitate or advertise sexual services. Violations can lead to limits, suspension or removal.
        </Notice>
        <div className="safety-actions">
          <Button variant="glass" size="sm" icon={BookOpen} onClick={() => setLegalPage("rules")}>
            Read community rules
          </Button>
          <Button variant="text" size="sm" icon={ShieldCheck} onClick={() => setLegalPage("age")}>
            18+ safety policy
          </Button>
        </div>
      </Card>

      <Card className="safety-help" padded>
        <div className="safety-card-head">
          <div>
            <div className="eyebrow">Need help now?</div>
            <h3>Emergency & legal information</h3>
          </div>
          <LifeBuoy size={20} aria-hidden="true" />
        </div>
        <p>
          If you're in immediate danger, contact your local emergency services first. For platform
          safety concerns, reach our team and we'll respond as quickly as we can.
        </p>
        <div className="safety-help-links">
          <a href="mailto:safety@amora.example">
            <Mail size={15} /> Email the safety team
          </a>
          {[
            ["rules", "Community rules", FileText],
            ["age", "18+ policy", ShieldCheck],
            ["privacy", "Privacy notice", LockKeyhole],
            ["terms", "Terms of use", Sparkles],
          ].map(([key, label, Icon]) => (
            <button type="button" key={key} onClick={() => setLegalPage(key)}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
        <div className="safety-help-footer">
          <HeartHandshake size={18} />
          <span>Dating should feel good. If it doesn't, step back and tell someone you trust.</span>
        </div>
      </Card>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        eyebrow="Safety"
        title="Report a concern"
      >
        <Notice tone="info">
          Reports are private. Choose the member and tell us what happened — a moderator will review it.
        </Notice>
        <form className="safety-report-form" onSubmit={submitReport}>
          <Field label="Member to report">
            <Select
              value={reportForm.reported_id}
              onChange={(event) => setReportForm((current) => ({ ...current, reported_id: event.target.value }))}
            >
              <option value="">Choose a member…</option>
              {(people || []).map((person) => (
                <option value={person.id} key={person.id}>
                  {person.display_name || "AMORA member"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category">
            <Select
              value={reportForm.category}
              onChange={(event) => setReportForm((current) => ({ ...current, category: event.target.value }))}
            >
              {CATEGORIES.map(([value, label]) => (
                <option value={value} key={value}>{label}</option>
              ))}
            </Select>
          </Field>
          <Field label="What happened?" hint="Include only details relevant to the concern.">
            <Textarea
              value={reportForm.description}
              rows={4}
              maxLength={1000}
              placeholder="Describe the issue so our moderators can review it…"
              onChange={(event) => setReportForm((current) => ({ ...current, description: event.target.value }))}
            />
          </Field>
          <div className="safety-report-actions">
            <Button type="button" variant="glass" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" icon={Flag} loading={busyId === "report"}>
              Submit report
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(legal)}
        onClose={() => setLegalPage(null)}
        eyebrow={legal?.eyebrow}
        title={legal?.title}
        size="legal"
      >
        {legal && (
          <div className="safety-legal">
            <small>{legal.updated}</small>
            {legal.sections.map(([title, body]) => (
              <section key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </section>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

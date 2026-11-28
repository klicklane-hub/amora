import { useEffect, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Globe2,
  Image as ImageIcon,
  LockKeyhole,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  IconButton,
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
import { demoProfile } from "../data/demo";
import { errorMessage, supabase } from "../lib/supabase";

const COUNTRIES = [
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["CA", "Canada"],
  ["AU", "Australia"],
  ["FR", "France"],
  ["DE", "Germany"],
  ["NG", "Nigeria"],
  ["ZA", "South Africa"],
  ["OTHER", "Other"],
];

const TOGGLE_FIELDS = [
  {
    key: "discoverable",
    label: "Discoverable",
    description: "Let other members find your profile in discovery.",
    icon: Globe2,
  },
  {
    key: "show_online_status",
    label: "Show online status",
    description: "Let people you connect with see when you're online.",
    icon: Sparkles,
  },
  {
    key: "allow_messages",
    label: "Allow messages",
    description: "Let other members start a private conversation with you.",
    icon: UserRound,
  },
  {
    key: "allow_calls",
    label: "Allow calls",
    description: "Accept voice and video call requests from connections.",
    icon: Camera,
  },
  {
    key: "allow_invitations",
    label: "Allow room invitations",
    description: "Receive invitations to private AMORA rooms.",
    icon: MapPin,
  },
];

const ageFrom = (source) => {
  if (source?.age) return Number(source.age);
  if (!source?.date_of_birth) return "";
  const date = new Date(source.date_of_birth);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const monthDiff = now.getMonth() - date.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < date.getDate())) age -= 1;
  return age;
};

const seedForm = (source, settings) => ({
  display_name: source?.display_name || "",
  avatar_url: source?.avatar_url || "",
  cover_url: source?.cover_url || "",
  bio: source?.bio || "",
  city: source?.city || "",
  country_code: source?.country_code || "US",
  age: ageFrom(source),
  interests: Array.isArray(source?.interests) ? [...source.interests] : [],
  discoverable: settings
    ? settings.discoverable_by_default !== false
    : source?.visibility !== "hidden",
  show_online_status: source?.show_online_status !== false,
  allow_messages: source?.allow_messages !== false,
  allow_calls: source?.allow_calls !== false,
  allow_invitations: source?.allow_invitations !== false,
});

export default function Profile({
  session,
  profile,
  isPremium,
  isAdmin,
  demoMode,
  notify,
  setActive,
  active,
}) {
  const [source, setSource] = useState(() => (demoMode ? demoProfile : profile));
  const [settings, setSettings] = useState(null);
  const [hasSettingsRow, setHasSettingsRow] = useState(false);
  const [form, setForm] = useState(() => seedForm(demoMode ? demoProfile : profile, null));
  const [interest, setInterest] = useState("");
  const [loading, setLoading] = useState(!demoMode);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const userId = session?.user?.id;
  const verification = source?.verification_status || profile?.verification_status;
  const isVerified = verification === "verified";

  useEffect(() => {
    if (demoMode) {
      setSource(demoProfile);
      setForm(seedForm(demoProfile, null));
      setSettings(null);
      setHasSettingsRow(false);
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
      const [profileResult, settingsResult] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("privacy_settings").select("*").eq("user_id", userId).maybeSingle(),
      ]);
      if (!live) return;
      const errors = [profileResult.error, settingsResult.error].filter(Boolean);
      if (errors.length) notify(errorMessage(errors[0], "Could not load your profile."), "error");

      const nextProfile = profileResult.data || profile || null;
      const nextSettings = settingsResult.data || null;
      setSource(nextProfile);
      setSettings(nextSettings);
      setHasSettingsRow(Boolean(nextSettings));
      setForm(seedForm(nextProfile, nextSettings));
      setLoading(false);
    };
    load();
    return () => {
      live = false;
    };
  }, [demoMode, userId, profile, notify]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const addInterest = () => {
    const value = interest.trim();
    if (!value) return;
    if (form.interests.some((item) => item.toLowerCase() === value.toLowerCase())) {
      notify("That interest is already on your profile.", "info");
      return;
    }
    setForm((current) => ({ ...current, interests: [...current.interests, value] }));
    setInterest("");
  };

  const removeInterest = (value) =>
    setForm((current) => ({
      ...current,
      interests: current.interests.filter((item) => item !== value),
    }));

  const reset = () => {
    setForm(seedForm(source, settings));
    setInterest("");
    notify("Changes reset to your saved profile.", "info");
  };

  const save = async (event) => {
    event?.preventDefault();
    if (!form.display_name.trim()) {
      notify("Add a display name before saving.", "error");
      return;
    }

    if (demoMode) {
      const saved = {
        ...(source || demoProfile),
        display_name: form.display_name.trim(),
        bio: form.bio.trim(),
        city: form.city.trim(),
        country_code: form.country_code,
        avatar_url: form.avatar_url.trim(),
        cover_url: form.cover_url.trim(),
        interests: [...form.interests],
        show_online_status: form.show_online_status,
        allow_messages: form.allow_messages,
        allow_calls: form.allow_calls,
        allow_invitations: form.allow_invitations,
      };
      setSource(saved);
      setForm(seedForm(saved, settings));
      notify("Profile and privacy settings saved in this preview.");
      return;
    }
    if (!userId) return;

    setBusy(true);
    const patch = {
      display_name: form.display_name.trim(),
      bio: form.bio.trim(),
      city: form.city.trim(),
      country_code: form.country_code,
      interests: form.interests,
      show_online_status: form.show_online_status,
      allow_messages: form.allow_messages,
      allow_calls: form.allow_calls,
      allow_invitations: form.allow_invitations,
    };
    if (source && "cover_url" in source) patch.cover_url = form.cover_url.trim();
    if (source && "visibility" in source) {
      patch.visibility = form.discoverable ? "discoverable" : "hidden";
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", userId);
    if (profileError) {
      notify(errorMessage(profileError, "Could not save your profile."), "error");
      setBusy(false);
      return;
    }

    const settingsPatch = { discoverable_by_default: form.discoverable };
    TOGGLE_FIELDS.forEach(({ key }) => {
      if (key !== "discoverable" && settings && key in settings) settingsPatch[key] = form[key];
    });

    let settingsError = null;
    if (hasSettingsRow) {
      const { error } = await supabase
        .from("privacy_settings")
        .update(settingsPatch)
        .eq("user_id", userId);
      settingsError = error;
    } else {
      const { error } = await supabase
        .from("privacy_settings")
        .insert({ user_id: userId, ...settingsPatch });
      settingsError = error;
    }

    if (settingsError) {
      notify(
        `${errorMessage(settingsError, "Could not save your privacy settings.")} Your profile details were saved.`,
        "error",
      );
    } else {
      setSettings((current) => ({ ...(current || {}), ...settingsPatch }));
      setHasSettingsRow(true);
      notify("Profile and privacy settings saved.");
    }
    setSource((current) => ({ ...(current || {}), ...patch }));
    setBusy(false);
  };

  const requestDeletion = async () => {
    if (confirmText.trim().toUpperCase() !== "DELETE") {
      notify("Type DELETE to confirm account deletion.", "error");
      return;
    }
    if (demoMode) {
      notify("Deletion requested in preview mode. No account was changed.", "info");
      setDeleteOpen(false);
      setConfirmText("");
      return;
    }
    if (!userId) return;

    setBusy(true);
    let succeeded = false;
    let lastError = null;
    for (const args of [{}, { p_reason: "Requested from profile settings" }]) {
      const { error } = await supabase.rpc("request_account_deletion", args);
      if (!error) {
        succeeded = true;
        break;
      }
      lastError = error;
      if (!/parameter|argument|function/i.test(error.message || "")) break;
    }
    if (!succeeded) {
      notify(errorMessage(lastError, "Could not submit your deletion request."), "error");
      setBusy(false);
      return;
    }
    notify("Deletion request submitted. You have been signed out.", "info");
    setDeleteOpen(false);
    setConfirmText("");
    await supabase.auth.signOut({ scope: "global" });
    setBusy(false);
  };

  if (loading) {
    return (
      <div className="profile-screen profile-loading" data-screen={active} aria-busy="true">
        <SectionHeader eyebrow="Your profile" title="Edit profile" description="Loading your details…" />
        <Skeleton className="profile-skeleton" />
        <Skeleton className="profile-skeleton" />
      </div>
    );
  }

  return (
    <div className="profile-screen" data-screen={active}>
      <SectionHeader
        eyebrow="Your profile"
        title="Edit profile"
        description="Shape how AMORA members see you, and decide what you're comfortable sharing."
        action={
          isVerified ? (
            <Verified compact />
          ) : (
            <Badge tone="gold" icon={ShieldCheck}>
              Verification pending
            </Badge>
          )
        }
      />

      {demoMode && (
        <Notice tone="info">
          Preview mode: your edits and privacy choices are saved locally in this session.
        </Notice>
      )}

      <form className="profile-editor" onSubmit={save}>
        <Card className="profile-editor-photos" padded>
          <div className="profile-editor-cover" aria-label="Profile cover preview">
            {form.cover_url && <img src={form.cover_url} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
            <span className="profile-editor-photo-label">
              <ImageIcon size={14} /> Cover photo
            </span>
          </div>
          <div className="profile-editor-identity">
            <Avatar name={form.display_name || "AMORA member"} src={form.avatar_url} size="lg" />
            <div>
              <strong>{form.display_name || "Your name"}</strong>
              <small>
                {form.city || "Add your city"}
                {form.country_code ? `, ${form.country_code}` : ""}
              </small>
            </div>
          </div>
          <div className="profile-editor-photo-fields">
            <Field label="Profile photo URL" hint="Use a link to a photo you're comfortable sharing.">
              <Input
                type="url"
                value={form.avatar_url}
                placeholder="https://…"
                onChange={(event) => update("avatar_url", event.target.value)}
              />
            </Field>
            <Field label="Cover photo URL" hint="Optional — leave blank for the AMORA gradient.">
              <Input
                type="url"
                value={form.cover_url}
                placeholder="https://…"
                onChange={(event) => update("cover_url", event.target.value)}
              />
            </Field>
          </div>
        </Card>

        <Card className="profile-editor-section" padded>
          <div className="profile-section-head">
            <div>
              <div className="eyebrow">The basics</div>
              <h3>About you</h3>
            </div>
            <UserRound size={19} aria-hidden="true" />
          </div>
          <div className="profile-fields-grid">
            <Field label="Display name">
              <Input
                value={form.display_name}
                maxLength={60}
                placeholder="How members will see you"
                onChange={(event) => update("display_name", event.target.value)}
              />
            </Field>
            <Field label="Age" hint="Age comes from your verified date of birth and cannot be changed here.">
              <Input value={form.age || "—"} readOnly aria-readonly="true" />
            </Field>
            <Field label="City">
              <Input
                value={form.city}
                maxLength={80}
                placeholder="e.g. Brooklyn"
                onChange={(event) => update("city", event.target.value)}
              />
            </Field>
            <Field label="Country">
              <Select
                value={form.country_code}
                onChange={(event) => update("country_code", event.target.value)}
              >
                {COUNTRIES.map(([code, label]) => (
                  <option value={code} key={code}>{label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Bio" hint={`${form.bio.length}/500 characters. A few honest lines go a long way.`}>
            <Textarea
              value={form.bio}
              maxLength={500}
              rows={4}
              placeholder="Tell members what makes you you…"
              onChange={(event) => update("bio", event.target.value)}
            />
          </Field>
        </Card>

        <Card className="profile-editor-section" padded>
          <div className="profile-section-head">
            <div>
              <div className="eyebrow">Conversation starters</div>
              <h3>Interests</h3>
            </div>
            <Sparkles size={19} aria-hidden="true" />
          </div>
          <p className="profile-section-copy">
            Add a few things you love. Interests help AMORA suggest people you'll actually click with.
          </p>
          {form.interests.length ? (
            <ul className="profile-interest-list">
              {form.interests.map((item) => (
                <li className="profile-interest-chip" key={item}>
                  <span>{item}</span>
                  <IconButton icon={X} label={`Remove ${item}`} onClick={() => removeInterest(item)} />
                </li>
              ))}
            </ul>
          ) : (
            <Notice tone="info">No interests yet — add at least three to help your profile stand out.</Notice>
          )}
          <div className="profile-interest-add">
            <Input
              value={interest}
              maxLength={40}
              placeholder="Add an interest…"
              aria-label="New interest"
              onChange={(event) => setInterest(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addInterest();
                }
              }}
            />
            <Button type="button" variant="glass" icon={Plus} onClick={addInterest}>
              Add interest
            </Button>
          </div>
        </Card>

        <Card className="profile-editor-section" padded>
          <div className="profile-section-head">
            <div>
              <div className="eyebrow">Your comfort</div>
              <h3>Visibility & permissions</h3>
            </div>
            <LockKeyhole size={19} aria-hidden="true" />
          </div>
          <div className="profile-toggles">
            {TOGGLE_FIELDS.map(({ key, label, description, icon: Icon }) => (
              <div className="profile-toggle-row" key={key}>
                <span className="profile-toggle-icon"><Icon size={16} /></span>
                <Toggle
                  checked={Boolean(form[key])}
                  label={label}
                  description={description}
                  onChange={(value) => update(key, value)}
                />
              </div>
            ))}
          </div>
          <Notice tone="info">
            Even when discoverable, you control who can message, call or invite you. Blocked members
            can never see your profile.
          </Notice>
        </Card>

        <Card className="profile-verification" padded>
          <div className="profile-section-head">
            <div>
              <div className="eyebrow">Trust</div>
              <h3>Identity verification</h3>
            </div>
            <ShieldCheck size={20} aria-hidden="true" />
          </div>
          <div className="profile-verification-body">
            <span className={cx("profile-verification-icon", isVerified && "is-verified")}>
              {isVerified ? <Check size={20} /> : <ShieldCheck size={20} />}
            </span>
            <div>
              <strong>{isVerified ? "Your profile is verified" : "Verification in progress"}</strong>
              <p>
                {isVerified
                  ? "Members can see your verified badge. It helps people feel safer starting a conversation."
                  : "We're reviewing your verification signals. You can keep editing your profile while we check."}
              </p>
              <div className="profile-verification-meta">
                <KeyValue label="Status" value={verification || "pending"} />
                <KeyValue label="Badge" value={isVerified ? "Visible" : "Hidden"} />
              </div>
            </div>
          </div>
          <Button type="button" variant="text" size="sm" iconRight={ArrowRight} onClick={() => setActive("Safety")}>
            How verification works
          </Button>
        </Card>

        <div className="profile-save-bar">
          <Button type="button" variant="glass" onClick={reset} disabled={busy}>
            Discard changes
          </Button>
          <Button type="submit" icon={Save} loading={busy}>
            Save changes
          </Button>
        </div>
      </form>

      <Card className="profile-danger" padded>
        <div className="profile-section-head">
          <div>
            <div className="eyebrow">Danger zone</div>
            <h3>Delete your account</h3>
          </div>
          <Trash2 size={19} aria-hidden="true" />
        </div>
        <p>
          This starts a deletion request and signs you out. Your profile will be removed from
          discovery and your data handled in line with our privacy notice.
        </p>
        <Button
          type="button"
          variant="glass"
          className="danger-button"
          icon={Trash2}
          onClick={() => {
            setConfirmText("");
            setDeleteOpen(true);
          }}
        >
          Delete account
        </Button>
      </Card>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        eyebrow="Danger zone"
        title="Delete your AMORA account?"
        footer={
          <>
            <Button variant="glass" onClick={() => setDeleteOpen(false)} disabled={busy}>
              Keep my account
            </Button>
            <Button variant="glass" className="danger-button" icon={Trash2} loading={busy} onClick={requestDeletion}>
              Request deletion
            </Button>
          </>
        }
      >
        <Notice tone="warning">
          This cannot be undone once the deletion is processed. You'll be signed out immediately.
        </Notice>
        <Field label="Type DELETE to confirm" hint="This extra step helps prevent accidental deletion.">
          <Input
            value={confirmText}
            placeholder="DELETE"
            onChange={(event) => setConfirmText(event.target.value)}
          />
        </Field>
      </Modal>
    </div>
  );
}

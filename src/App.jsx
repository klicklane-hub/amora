import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import AppShell from "./components/AppShell";
import Landing, {
  AuthModal,
  LegalCenter,
  MFAChallenge,
  PasswordRecovery,
} from "./components/Public";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { demoProfile, demoSession } from "./data/demo";

import HomeScreen from "./screens/Home";
import DiscoverScreen from "./screens/Discover";
import ConnectionsScreen from "./screens/Connections";
import MessagesScreen from "./screens/Messages";
import RoomsScreen from "./screens/Rooms";
import NotificationsScreen from "./screens/Notifications";
import CallsScreen from "./screens/Calls";
import SubscriptionScreen from "./screens/Subscription";
import ReferralsScreen from "./screens/Referrals";
import ProfileScreen from "./screens/Profile";
import SafetyScreen from "./screens/Safety";
import AccountSettingsScreen from "./screens/AccountSettings";
import AdminScreen from "./screens/Admin";
import AnalyticsScreen from "./screens/Analytics";

const referralFromUrl = () =>
  new URLSearchParams(window.location.search).get("ref") || "";

function Screen({ active, demoMode, ...props }) {
  const screens = {
    Home: HomeScreen,
    Discover: DiscoverScreen,
    Connections: ConnectionsScreen,
    Messages: MessagesScreen,
    Rooms: RoomsScreen,
    Notifications: NotificationsScreen,
    Calls: CallsScreen,
    Subscription: SubscriptionScreen,
    "Invite & Earn": ReferralsScreen,
    Profile: ProfileScreen,
    Safety: SafetyScreen,
    "Account Settings": AccountSettingsScreen,
    Admin: AdminScreen,
    "Profile Analytics": AnalyticsScreen,
    "My Room": RoomsScreen,
    "Room Settings": RoomsScreen,
    Invitations: RoomsScreen,
  };
  const Component = screens[active] || HomeScreen;
  return <Component demoMode={demoMode} active={active} {...props} />;
}

function Toast({ toast, onClose }) {
  if (!toast) return null;
  const Icon = toast.tone === "error" ? TriangleAlert : toast.tone === "info" ? Info : CheckCircle2;
  return (
    <div className={`toast toast-${toast.tone || "success"}`} role="status">
      <Icon size={18} />
      <span>{toast.text}</span>
      <button onClick={onClose} aria-label="Dismiss notification">
        <X size={15} />
      </button>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mode, setMode] = useState(referralFromUrl() ? "signup" : null);
  const [demoMode, setDemoMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [active, setActive] = useState("Home");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [referralCode] = useState(referralFromUrl());
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, tone = "success") => {
    setToast({ text, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(nextSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setMfaRequired(false);
      return;
    }
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(({ data }) =>
        setMfaRequired(data?.nextLevel === "aal2" && data?.currentLevel !== "aal2"),
      )
      .catch(() => setMfaRequired(false));
  }, [session]);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      setIsAdmin(false);
      return undefined;
    }
    let live = true;
    const loadProfile = async () => {
      const [{ data, error }, { data: admin }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,display_name,role,status,verification_status,avatar_url")
          .eq("id", session.user.id)
          .maybeSingle(),
        supabase.rpc("is_current_user_admin"),
      ]);
      if (!live) return;
      setIsAdmin(admin === true);
      if (error || !data) {
        setProfile(null);
        return;
      }
      if (data.status !== "active") {
        setProfile(null);
        await supabase.auth.signOut({ scope: "global" });
        notify(
          data.status === "deleted"
            ? "This AMORA account has been deleted."
            : "This AMORA account is not currently active.",
          "error",
        );
        return;
      }
      setProfile(data);
    };
    loadProfile();
    const channel = supabase
      .channel("amora-account-status-" + session.user.id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: "id=eq." + session.user.id,
        },
        (payload) => {
          if (payload.new?.status !== "active") {
            setProfile(null);
            supabase.auth.signOut({ scope: "global" });
            notify("This AMORA account is no longer active.", "error");
          } else setProfile(payload.new);
        },
      )
      .subscribe();
    const onFocus = () => loadProfile();
    window.addEventListener("focus", onFocus);
    return () => {
      live = false;
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
    };
  }, [session, notify]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    if (!isSupabaseConfigured) {
      setMessage("Live accounts are not configured. Choose “Preview the app” instead.");
      setBusy(false);
      return;
    }
    if (mode === "signup") {
      if (!ageConfirmed || !terms) {
        setMessage("Confirm that you are 18+ and accept the terms and privacy notice.");
        setBusy(false);
        return;
      }
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: name,
            date_of_birth: dob,
            is_age_confirmed: true,
            terms_accepted: true,
            privacy_accepted: true,
            terms_version: "1.0",
            privacy_version: "1.0",
            community_rules_version: "1.0",
            age_safety_version: "1.0",
            referral_code: referralCode || undefined,
          },
        },
      });
      setMessage(
        error
          ? error.message
          : "Account created. Check your email to verify your address before signing in.",
      );
      if (!error) setMode("signin");
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
      else if (data.user && !data.user.email_confirmed_at) {
        await supabase.auth.signOut({ scope: "global" });
        setMessage("Please verify your email address before using AMORA.");
      } else {
        setMessage("Signed in.");
        notify("Welcome back to AMORA.");
      }
    }
    setBusy(false);
  };

  const forgot = async (value) => {
    if (!value) {
      setMessage("Enter your email address first.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(value, {
      redirectTo: window.location.origin,
    });
    if (error) {
      setMessage(error.message);
      notify(error.message, "error");
      return;
    }
    setMessage(`Password reset link sent to ${value}. Check your inbox and spam folder.`);
    notify("Password reset link sent. Check your email.");
  };

  const signout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) notify(error.message, "error");
    else {
      notify("Signed out.");
      setActive("Home");
    }
  };

  if (recovery) return <PasswordRecovery onDone={() => setRecovery(false)} />;
  if (session && mfaRequired && !demoMode)
    return <MFAChallenge onVerified={() => setMfaRequired(false)} />;

  const currentSession = demoMode ? demoSession : session;
  const currentProfile = demoMode ? demoProfile : profile;
  const isPremium = currentProfile?.role === "premium";

  if (currentSession) {
    return (
      <>
        <AppShell
          session={currentSession}
          profile={currentProfile}
          isPremium={isPremium}
          isAdmin={demoMode ? false : isAdmin}
          active={active}
          setActive={setActive}
          signout={() => {
            if (demoMode) {
              setDemoMode(false);
              setActive("Home");
              notify("Preview closed.");
            } else signout();
          }}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
          demoMode={demoMode}
        >
          <Screen
            active={active}
            session={currentSession}
            profile={currentProfile}
            isPremium={isPremium}
            isAdmin={demoMode ? false : isAdmin}
            demoMode={demoMode}
            notify={notify}
            setActive={setActive}
          />
        </AppShell>
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  return (
    <>
      <Landing
        mode={mode}
        setMode={setMode}
        demo={setDemoMode}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        name={name}
        setName={setName}
        dob={dob}
        setDob={setDob}
        ageConfirmed={ageConfirmed}
        setAgeConfirmed={setAgeConfirmed}
        terms={terms}
        setTerms={setTerms}
        busy={busy}
        message={message}
        setMessage={setMessage}
        submit={submit}
        forgot={forgot}
        referralCode={referralCode}
        configured={isSupabaseConfigured}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

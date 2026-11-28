import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Crown,
  EyeOff,
  Heart,
  LockKeyhole,
  MessageCircleHeart,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";
import { legalPages } from "../data/demo";
import { supabase } from "../lib/supabase";
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Notice,
  Verified,
  cx,
} from "./ui";

export function Brand({ light = false }) {
  return (
    <span className={cx("landing-brand", light && "light")}>
      <span className="brand-mark">A</span>
      <span className="brand-word">AMORA</span>
    </span>
  );
}

export default function Landing(props) {
  const [legal, setLegal] = useState(null);
  const openLegal = (page) => {
    setLegal(page);
    props.setMode?.(null);
  };

  return (
    <div className="landing">
      <div className="landing-glow landing-glow-one" />
      <div className="landing-glow landing-glow-two" />

      <header className="landing-header">
        <Brand />
        <nav>
          <a href="#experience">Experience</a>
          <a href="#how">How it works</a>
          <a href="#safety">Safety</a>
          <a href="#membership">Membership</a>
        </nav>
        <div className="landing-header-actions">
          <Button variant="text" onClick={() => props.setMode("signin")}>Sign in</Button>
          <Button variant="primary" iconRight={ArrowRight} onClick={() => props.setMode("signup")}>
            Join AMORA
          </Button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="hero-badge">
              <span className="pulse-dot" />
              Adults only · Private by design
            </div>
            <h1>
              Meet with intention.
              <br />
              <em>Connect privately.</em>
            </h1>
            <p>
              AMORA is a premium adult social and dating space for people who value real conversation,
              clear consent, and beautifully private connections.
            </p>
            <div className="hero-actions">
              <Button size="lg" iconRight={ArrowRight} onClick={() => props.setMode("signup")}>
                Create your profile
              </Button>
              <Button size="lg" variant="glass" icon={Play} onClick={() => props.demo(true)}>
                Preview the app
              </Button>
            </div>
            <div className="hero-trust">
              <span><ShieldCheck size={15} /> 18+ verified community</span>
              <span><LockKeyhole size={15} /> Private rooms</span>
              <span><Star size={15} /> No paid escort services</span>
            </div>
          </div>

          <div className="hero-visual" aria-label="AMORA preview">
            <div className="hero-orb" />
            <div className="hero-photo main">
              <img
                src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1000&q=90"
                alt="Two adults sharing an intimate conversation"
              />
              <div className="hero-photo-caption">
                <Badge tone="rose"><Heart size={12} /> New match</Badge>
                <strong>Sofia · 31</strong>
                <span>Brooklyn · 3 km away</span>
              </div>
            </div>
            <div className="hero-photo side">
              <img
                src="https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=700&q=85"
                alt="A couple holding hands"
              />
            </div>
            <div className="floating-card room">
              <span className="float-icon"><LockKeyhole size={17} /></span>
              <div>
                <small>PRIVATE ROOM</small>
                <strong>Only invited people enter</strong>
              </div>
            </div>
            <div className="floating-card message">
              <span className="float-icon rose"><MessageCircleHeart size={17} /></span>
              <div>
                <small>NEW MESSAGE</small>
                <strong>“I knew you'd love this place.”</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="proof-strip">
          <span><UserRoundCheck size={16} /> Verified profiles</span>
          <span><LockKeyhole size={16} /> Invite-only rooms</span>
          <span><ShieldCheck size={16} /> Active moderation</span>
          <span><Sparkles size={16} /> Intentional matching</span>
        </section>

        <section className="landing-section" id="experience">
          <div className="section-intro">
            <div className="eyebrow">THE EXPERIENCE</div>
            <h2>Designed for the connection you actually want.</h2>
            <p>
              No noise. No pressure. Just a refined space to meet interesting adults and take the next step
              on your own terms.
            </p>
          </div>
          <div className="feature-grid">
            <Card className="feature-card">
              <span className="feature-icon"><Sparkles size={22} /></span>
              <small>01 / DISCOVERY</small>
              <h3>People with intention</h3>
              <p>Thoughtful profiles, compatibility signals, and filters that help you find the right kind of interesting.</p>
            </Card>
            <Card className="feature-card featured">
              <span className="feature-icon"><MessageCircleHeart size={22} /></span>
              <small>02 / CONVERSATION</small>
              <h3>Private from the start</h3>
              <p>Move from a connection to a conversation, then into an invite-only room when the trust is there.</p>
            </Card>
            <Card className="feature-card">
              <span className="feature-icon"><ShieldCheck size={22} /></span>
              <small>03 / SAFETY</small>
              <h3>You stay in control</h3>
              <p>Verification, blocking, reporting, privacy settings, and moderation are built into every layer.</p>
            </Card>
          </div>
        </section>

        <section className="how-section" id="how">
          <div className="how-copy">
            <div className="eyebrow">HOW IT WORKS</div>
            <h2>A slower, more deliberate way to meet.</h2>
            <p>Every step gives you more context and more control — because the best connections are not rushed.</p>
            <Button variant="text" iconRight={ArrowRight} onClick={() => props.demo(true)}>
              Explore the preview
            </Button>
          </div>
          <div className="steps">
            {[
              ["01", "Create a real profile", "Share what matters, set your boundaries, and choose who can find you."],
              ["02", "Discover with clarity", "Browse thoughtful profiles and connect only when it feels right."],
              ["03", "Move into private", "Chat one-to-one, then open or enter an invitation-only room."],
            ].map(([num, title, copy]) => (
              <div className="step" key={num}>
                <span>{num}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="safety-section" id="safety">
          <div className="safety-panel">
            <div className="eyebrow">SAFETY FIRST</div>
            <h2>Trust is the whole foundation.</h2>
            <p>
              AMORA is for adults 18 and older. We do not facilitate, arrange, advertise, or sell sexual
              services. Consent, privacy, and moderation are product requirements, not afterthoughts.
            </p>
            <div className="safety-pills">
              <Badge tone="green"><Check size={12} /> Age confirmation</Badge>
              <Badge tone="green"><Check size={12} /> Verification</Badge>
              <Badge tone="green"><Check size={12} /> Reporting & blocking</Badge>
              <Badge tone="green"><Check size={12} /> Moderation</Badge>
            </div>
          </div>
          <div className="safety-visual">
            <div className="safety-card">
              <ShieldCheck size={24} />
              <strong>Protected by design</strong>
              <p>Your privacy settings travel with you across discovery, messages, rooms, and calls.</p>
              <div className="safety-lines">
                <span /><span /><span />
              </div>
            </div>
          </div>
        </section>

        <section className="membership-section" id="membership">
          <div className="section-intro compact">
            <div className="eyebrow">MEMBERSHIP</div>
            <h2>Start free. Upgrade when it feels worth it.</h2>
            <p>Simple plans with no gimmicks. Payments are securely processed by Paystack.</p>
          </div>
          <div className="price-preview">
            <Card>
              <small>FREE</small>
              <h3>Explore AMORA</h3>
              <strong>$0</strong>
              <p>Discover profiles, connect, and chat.</p>
            </Card>
            <Card className="hot">
              <Badge tone="gold"><Crown size={12} /> MOST POPULAR</Badge>
              <small>PREMIUM</small>
              <h3>The full experience</h3>
              <strong>$19<span>/month</span></strong>
              <p>Private rooms, invitations, insights, and priority placement.</p>
              <Button full onClick={() => props.setMode("signup")}>Become a member</Button>
            </Card>
          </div>
        </section>

        <section className="final-cta">
          <div>
            <div className="eyebrow">READY WHEN YOU ARE</div>
            <h2>Your next real connection starts here.</h2>
            <p>Join a community built around intention, privacy, and trust.</p>
          </div>
          <div className="final-actions">
            <Button size="lg" iconRight={ArrowRight} onClick={() => props.setMode("signup")}>Create your account</Button>
            <Button size="lg" variant="glass" onClick={() => props.demo(true)}>Preview the app</Button>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <Brand />
        <p>Adult-only platform. Safety-first architecture.</p>
        <div>
          <button onClick={() => openLegal("terms")}>Terms</button>
          <button onClick={() => openLegal("privacy")}>Privacy</button>
          <button onClick={() => openLegal("rules")}>Community Rules</button>
          <button onClick={() => openLegal("age")}>18+ Safety</button>
        </div>
        <small>© {new Date().getFullYear()} AMORA. All rights reserved.</small>
      </footer>

      <AuthModal {...props} onLegal={openLegal} />
      <LegalCenter page={legal} onClose={() => setLegal(null)} />
    </div>
  );
}

export function AuthModal({
  mode,
  setMode,
  email,
  setEmail,
  password,
  setPassword,
  name,
  setName,
  dob,
  setDob,
  ageConfirmed,
  setAgeConfirmed,
  terms,
  setTerms,
  busy,
  message,
  setMessage,
  submit,
  forgot,
  referralCode,
  onLegal,
  configured,
}) {
  const signup = mode === "signup";
  return (
    <Modal open={Boolean(mode)} onClose={() => { setMode(null); setMessage?.(""); }} size="auth">
      <div className="auth-modal">
        <div className="auth-aside">
          <Brand light />
          <h3>{signup ? "A better kind of connection." : "Welcome back."}</h3>
          <p>
            {signup
              ? "Create a profile built around who you are and what you want."
              : "Your private AMORA space is waiting."}
          </p>
          <div className="auth-aside-points">
            <span><ShieldCheck size={15} /> 18+ only, always</span>
            <span><LockKeyhole size={15} /> Private by default</span>
            <span><UsersRound size={15} /> Verified community</span>
          </div>
          <div className="auth-quote">
            <Star size={14} /> “Intentional, elegant, and refreshingly private.”
          </div>
        </div>

        <div className="auth-form-side">
          <div className="eyebrow">{signup ? "CREATE YOUR ACCOUNT" : "SIGN IN TO AMORA"}</div>
          <h2>{signup ? "Join AMORA" : "Welcome back"}</h2>
          <p className="auth-sub">
            {signup ? "Adults 18 and older only." : "Continue to your private member space."}
          </p>

          {!configured && (
            <Notice tone="warning">
              Live accounts are unavailable until Supabase is configured. Use “Preview the app” to explore.
            </Notice>
          )}
          <Notice tone={message?.toLowerCase().includes("created") ? "success" : "error"} onClose={() => setMessage?.("")}>
            {message}
          </Notice>

          <form onSubmit={submit}>
            {signup && (
              <label className="field">
                <span className="field-label">Display name</span>
                <Input required placeholder="How should we call you?" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            {signup && (
              <label className="field">
                <span className="field-label">Date of birth</span>
                <Input required type="date" value={dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDob(e.target.value)} />
              </label>
            )}
            <label className="field">
              <span className="field-label">Email address</span>
              <Input required type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Password</span>
              <Input required type="password" minLength={8} autoComplete={signup ? "new-password" : "current-password"} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>

            {signup && (
              <>
                <label className="check-row">
                  <input type="checkbox" checked={ageConfirmed} onChange={(e) => setAgeConfirmed(e.target.checked)} />
                  <span>I confirm I am 18 or older.</span>
                </label>
                <label className="check-row">
                  <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                  <span>
                    I accept AMORA&apos;s{" "}
                    <button type="button" onClick={() => onLegal("terms")}>Terms</button> and{" "}
                    <button type="button" onClick={() => onLegal("privacy")}>Privacy Notice</button>.
                  </span>
                </label>
                {referralCode && (
                  <div className="referral-hint"><Sparkles size={14} /> Referral code <strong>{referralCode}</strong> will be applied.</div>
                )}
              </>
            )}

            <Button type="submit" size="lg" full loading={busy}>
              {signup ? "Create account" : "Sign in"}
            </Button>
          </form>

          <div className="auth-links">
            {!signup && (
              <button onClick={() => { setMode(null); forgot?.(email); }}>Forgot your password?</button>
            )}
            <button onClick={() => setMode(signup ? "signin" : "signup")}>
              {signup ? "Already have an account? Sign in" : "Need an account? Create one"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function LegalCenter({ page, onClose }) {
  const data = page ? legalPages[page] : null;
  return (
    <Modal open={Boolean(data)} onClose={onClose} size="legal">
      {data && (
        <div className="legal-center">
          <Button variant="text" icon={ChevronLeft} onClick={onClose}>Back</Button>
          <div className="eyebrow">{data.eyebrow}</div>
          <h2>{data.title}</h2>
          <small>{data.updated}</small>
          <div className="legal-sections">
            {data.sections.map(([title, body]) => (
              <section key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </section>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function PasswordRecovery({ onDone }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const save = async (event) => {
    event.preventDefault();
    setNotice("");
    if (password !== confirm) return setNotice("Passwords do not match.");
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) {
      return setNotice("Use 8+ characters with upper, lower, number and symbol.");
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setNotice(error.message);
    else {
      setNotice("Password updated successfully.");
      setTimeout(onDone, 900);
    }
  };
  return (
    <div className="standalone-auth">
      <Brand />
      <Card className="standalone-card">
        <div className="eyebrow">ACCOUNT SECURITY</div>
        <h2>Set a new password</h2>
        <p>Choose a strong password for your AMORA account.</p>
        <Notice tone={notice ? "error" : null}>{notice}</Notice>
        <form onSubmit={save}>
          <Field label="New password">
            <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm new password">
            <Input required type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" full loading={busy}>Update password</Button>
        </form>
        <small>Use at least 8 characters with lowercase, uppercase, number and symbol.</small>
      </Card>
    </div>
  );
}

export function MFAChallenge({ onVerified }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [factorId, setFactorId] = useState("");
  const [factors, setFactors] = useState([]);
  useEffect(() => {
    supabase.auth.mfa
      .listFactors()
      .then(({ data }) => {
        const verified = (data?.totp || []).filter((factor) => factor.status === "verified");
        setFactors(verified);
        setFactorId(verified[0]?.id || "");
      })
      .catch(() => setFactors([]));
  }, []);
  const verify = async (event) => {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (error) setNotice(error.message);
    else onVerified();
  };
  return (
    <div className="standalone-auth">
      <Brand />
      <Card className="standalone-card">
        <div className="eyebrow">ACCOUNT SECURITY</div>
        <h2>Two-step verification</h2>
        <p>Enter the 6-digit code from your authenticator app to continue.</p>
        <Notice tone={notice ? "error" : null}>{notice}</Notice>
        <form onSubmit={verify}>
          {factors.length > 1 && (
            <label className="field">
              <span className="field-label">Authenticator</span>
              <select className="input select" value={factorId} onChange={(e) => setFactorId(e.target.value)}>
                {factors.map((factor) => (
                  <option key={factor.id} value={factor.id}>{factor.friendly_name}</option>
                ))}
              </select>
            </label>
          )}
          <Field label="6-digit code">
            <Input required inputMode="numeric" pattern="\d{6}" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <Button type="submit" full loading={busy}>Verify and continue</Button>
        </form>
      </Card>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

export function DemoNotice({ onClose }) {
  return (
    <Notice tone="info" onClose={onClose}>
      You&apos;re exploring a live preview. Actions are local until you connect a Supabase backend.
    </Notice>
  );
}

export function HeroMini({ title, subtitle }) {
  return (
    <div className="hero-mini">
      <Verified />
      <h2>{title}</h2>
      <p>{subtitle}</p>
      <ArrowUpRight size={20} />
    </div>
  );
}

export function EyeOffIcon(props) {
  return <EyeOff {...props} />;
}

import { useEffect, useState } from "react";
import {
  Bell,
  CalendarHeart,
  ChevronRight,
  Crown,
  HeartHandshake,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { Avatar, Badge, cx } from "./ui";

const navGroups = [
  {
    label: "Connect",
    items: [
      { id: "Home", icon: Home },
      { id: "Discover", icon: Search },
      { id: "Connections", icon: HeartHandshake },
      { id: "Messages", icon: MessageCircle },
      { id: "Rooms", icon: CalendarHeart },
      { id: "Notifications", icon: Bell },
      { id: "Calls", icon: Phone },
    ],
  },
  {
    label: "Membership",
    items: [
      { id: "Subscription", icon: Crown },
      { id: "Invite & Earn", icon: Sparkles },
    ],
  },
  {
    label: "Your space",
    items: [
      { id: "Profile", icon: UserRound },
      { id: "Safety", icon: ShieldCheck },
      { id: "Account Settings", icon: KeyRound },
    ],
  },
];

const premiumItems = [
  { id: "My Room", icon: Crown },
  { id: "Room Settings", icon: LayoutDashboard },
  { id: "Invitations", icon: CalendarHeart },
  { id: "Profile Analytics", icon: LayoutDashboard },
];

export default function AppShell({
  session,
  profile,
  isPremium,
  isAdmin,
  active,
  setActive,
  signout,
  mobileOpen,
  setMobileOpen,
  demoMode,
  children,
}) {
  const [counts, setCounts] = useState({ Messages: 0, Notifications: 0 });
  const name = profile?.display_name || session?.user?.email || "AMORA member";

  useEffect(() => {
    if (demoMode || !session?.user?.id) return undefined;
    let live = true;
    const load = async () => {
      const [messages, notifications] = await Promise.all([
        supabase
          .from("conversation_members")
          .select("conversation_id,messages!inner(read_at,sender_id)")
          .eq("user_id", session.user.id)
          .is("messages.read_at", null)
          .neq("messages.sender_id", session.user.id),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", session.user.id)
          .is("read_at", null),
      ]);
      if (live) {
        setCounts({
          Messages: messages.data?.length || 0,
          Notifications: notifications.count || 0,
        });
      }
    };
    load();
    return () => {
      live = false;
    };
  }, [session?.user?.id, demoMode]);

  const groups = [
    ...navGroups,
    ...(isPremium || isAdmin ? [{ label: "Premium", items: premiumItems }] : []),
    ...(isAdmin ? [{ label: "Operations", items: [{ id: "Admin", icon: LayoutDashboard }] }] : []),
  ];

  const go = (id) => {
    setActive(id);
    setMobileOpen(false);
  };

  return (
    <div className="app-shell">
      {mobileOpen && (
        <button className="sidebar-overlay" aria-label="Close menu" onClick={() => setMobileOpen(false)} />
      )}
      <aside className={cx("sidebar", mobileOpen && "open")}>
        <div className="sidebar-head">
          <button className="brand" onClick={() => go("Home")} aria-label="AMORA home">
            <span className="brand-mark">A</span>
            <span className="brand-word">AMORA</span>
          </button>
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="profile-mini">
          <Avatar name={name} src={profile?.avatar_url} size="lg" online />
          <div className="profile-mini-copy">
            <strong>{name}</strong>
            <span>{isPremium ? "Premium member" : "Member"}</span>
          </div>
          <ChevronRight size={16} />
        </div>

        {demoMode && (
          <div className="demo-chip">
            <Sparkles size={14} />
            <span>Preview workspace</span>
          </div>
        )}

        <nav className="side-nav">
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <small>{group.label}</small>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  className={cx("nav-item", active === item.id && "active")}
                  onClick={() => go(item.id)}
                >
                  <item.icon size={18} />
                  <span>{item.id}</span>
                  {counts[item.id] > 0 && <em>{counts[item.id]}</em>}
                  {item.id === "Subscription" && isPremium && <Badge tone="gold">PRO</Badge>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <button className="sidebar-signout" onClick={signout}>
          <LogOut size={17} />
          Sign out
        </button>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className="topbar-title">
            <span className="topbar-eyebrow">AMORA / {active.toUpperCase()}</span>
            <h1>{active}</h1>
          </div>
          <div className="topbar-actions">
            <button className="topbar-icon" onClick={() => go("Discover")} aria-label="Quick discovery">
              <Search size={18} />
            </button>
            <button
              className={cx("topbar-icon", "has-dot")}
              onClick={() => go("Notifications")}
              aria-label="Notifications"
            >
              <Bell size={18} />
              {counts.Notifications > 0 && <i />}
            </button>
            <button className="topbar-profile" onClick={() => go("Profile")}>
              <Avatar name={name} src={profile?.avatar_url} size="sm" />
              <span>{name.split(" ")[0]}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </header>
        <main className="app-content">{children}</main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[
          { id: "Home", icon: Home },
          { id: "Discover", icon: Search },
          { id: "Messages", icon: MessageCircle },
          { id: "Rooms", icon: CalendarHeart },
          { id: "Profile", icon: UserRound },
        ].map((item) => (
          <button
            key={item.id}
            className={cx(active === item.id && "active")}
            onClick={() => go(item.id)}
          >
            <item.icon size={19} />
            <span>{item.id}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

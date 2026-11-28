const photo = (id, w = 900) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=85`;

export const demoSession = {
  user: { id: "demo-user", email: "demo@amora.example", email_confirmed_at: "2026-01-01T00:00:00Z" },
};

export const demoProfile = {
  id: "demo-user",
  display_name: "Alex Morgan",
  role: "premium",
  status: "active",
  verification_status: "verified",
  avatar_url: photo("1534528741775-53994a69daeb", 240),
  bio: "Designer, late-night vinyl collector, and a firm believer that the right conversation can change a whole week.",
  city: "New York",
  country_code: "US",
  age: 29,
  interests: ["Design", "Live music", "Travel", "Coffee", "Film"],
  show_online_status: true,
  allow_messages: true,
  allow_calls: true,
  allow_invitations: true,
};

export const demoProfiles = [
  {
    id: "p1", display_name: "Sofia", age: 31, city: "Brooklyn", country_code: "US",
    avatar_url: photo("1494790108377-be9c29b29330"), verified: true, online: true,
    bio: "Curious, warm, and always looking for a new gallery or a better espresso. I value honesty and a good sense of humor.",
    interests: ["Art", "Coffee", "Travel", "Jazz"], distance: "3 km", compatibility: 96,
    prompt: "A perfect Sunday is…", answer: "Slow breakfast, a long walk, and nowhere to be.",
  },
  {
    id: "p2", display_name: "Marcus", age: 34, city: "Manhattan", country_code: "US",
    avatar_url: photo("1500648767791-00dcc994a43e"), verified: true, online: false,
    bio: "Founder by day, amateur chef by night. I'm here for something real, thoughtful, and a little bit unexpected.",
    interests: ["Cooking", "Running", "Books", "Wine"], distance: "7 km", compatibility: 92,
    prompt: "I geek out on…", answer: "Cookbooks with beautiful photography and old maps.",
  },
  {
    id: "p3", display_name: "Leila", age: 28, city: "Queens", country_code: "US",
    avatar_url: photo("1531123897727-8f129e1688ce"), verified: false, online: true,
    bio: "Photographer and city wanderer. I love deep conversations, quiet rooms, and spontaneous weekend plans.",
    interests: ["Photography", "Music", "Nature", "Film"], distance: "11 km", compatibility: 89,
    prompt: "The way to my heart…", answer: "Ask me about the last photograph that made me cry.",
  },
  {
    id: "p4", display_name: "Daniel", age: 37, city: "Brooklyn", country_code: "US",
    avatar_url: photo("1507003211169-0a1dd7228f2d"), verified: true, online: true,
    bio: "Architect, cyclist, and someone who still believes in handwritten letters. Looking for a genuine connection.",
    interests: ["Architecture", "Cycling", "Travel", "Design"], distance: "5 km", compatibility: 87,
    prompt: "A small thing that makes me smile…", answer: "The first cold sip of coffee on a warm morning.",
  },
  {
    id: "p5", display_name: "Noah", age: 30, city: "Jersey City", country_code: "US",
    avatar_url: photo("1506794778202-cad84cf45f1d"), verified: false, online: false,
    bio: "Music producer with a soft spot for old bookshops. I'm direct, kind, and ready to meet someone who feels like a teammate.",
    interests: ["Music", "Books", "Dogs", "Travel"], distance: "14 km", compatibility: 84,
    prompt: "I'm looking for…", answer: "Someone I can be completely myself around.",
  },
  {
    id: "p6", display_name: "Amara", age: 33, city: "Manhattan", country_code: "US",
    avatar_url: photo("1544005313-94ddf0286df2"), verified: true, online: true,
    bio: "Strategy consultant, runner, and hopeless romantic about cities. I appreciate ambition balanced with real intimacy.",
    interests: ["Running", "Wine", "Travel", "Startups"], distance: "9 km", compatibility: 91,
    prompt: "My love language…", answer: "Thoughtful questions and undivided attention.",
  },
];

export const demoConversations = [
  {
    id: "c1", person: demoProfiles[0], unread: 2, lastAt: "2m",
    messages: [
      { id: "m1", from: "them", text: "That gallery opening was exactly my kind of chaos 😄", time: "10:24" },
      { id: "m2", from: "me", text: "I knew you'd love it. The rooftop afterward was the real highlight.", time: "10:26" },
      { id: "m3", from: "them", text: "Next time we should get dinner first. I know a place with an incredible tasting menu.", time: "10:31" },
    ],
  },
  {
    id: "c2", person: demoProfiles[3], unread: 0, lastAt: "1h",
    messages: [
      { id: "m4", from: "me", text: "Send me the book title when you remember it.", time: "09:12" },
      { id: "m5", from: "them", text: "Found it — it's 'The Creative Act'. Should be right up your alley.", time: "09:40" },
    ],
  },
  {
    id: "c3", person: demoProfiles[5], unread: 1, lastAt: "Yesterday",
    messages: [
      { id: "m6", from: "them", text: "Are you still up for a call this weekend?", time: "Yesterday" },
    ],
  },
];

export const demoConnections = [
  { id: "k1", person: demoProfiles[0], direction: "incoming", at: "12 min ago" },
  { id: "k2", person: demoProfiles[3], direction: "sent", at: "2 hours ago" },
  { id: "k3", person: demoProfiles[5], direction: "connected", at: "Today" },
  { id: "k4", person: demoProfiles[1], direction: "connected", at: "Yesterday" },
  { id: "k5", person: demoProfiles[2], direction: "incoming", at: "2 days ago" },
];

export const demoRooms = [
  {
    id: "r1", name: "The Velvet Room", owner: "You", status: "active", members: 6,
    description: "A calm, private space for good conversation and shared playlists.",
    chat: true, voice: true, video: true, invites: true,
    avatar_url: photo("1519677100203-a0e668c92439", 600),
    membersDetail: [demoProfiles[0], demoProfiles[3], demoProfiles[5]],
  },
  {
    id: "r2", name: "Leila's Private Room", owner: "Leila", status: "invited", members: 4,
    description: "An invite-only room for late-night talks and music finds.",
    chat: true, voice: true, video: false, invites: true,
    avatar_url: photo("1519681393784-d120267933ba", 600),
    membersDetail: [demoProfiles[2], demoProfiles[1]],
  },
];

export const demoRoomMessages = [
  { id: "rm1", from: "them", name: "Sofia", text: "This room has such a good vibe.", time: "20:14" },
  { id: "rm2", from: "me", name: "You", text: "Right? The lighting is doing something special.", time: "20:15" },
  { id: "rm3", from: "them", name: "Daniel", text: "Play that track again — I need the name.", time: "20:18" },
];

export const demoNotifications = [
  { id: "n1", type: "connection", title: "Sofia accepted your connection", body: "You can now start a private conversation.", time: "2m", unread: true },
  { id: "n2", type: "message", title: "New message from Marcus", body: "Found it — it's 'The Creative Act'.", time: "18m", unread: true },
  { id: "n3", type: "room", title: "Invitation to Leila's Private Room", body: "Your invitation is valid for 7 days.", time: "1h", unread: true },
  { id: "n4", type: "safety", title: "Your verification is complete", body: "Your AMORA verified badge is now visible.", time: "Yesterday", unread: false },
  { id: "n5", type: "billing", title: "Premium membership renewed", body: "Your next billing date is December 12.", time: "3d", unread: false },
];

export const demoCalls = [
  { id: "call1", person: demoProfiles[0], type: "video", direction: "incoming", time: "Ringing now", status: "ringing" },
  { id: "call2", person: demoProfiles[3], type: "voice", direction: "outgoing", time: "Yesterday, 21:04", status: "completed" },
  { id: "call3", person: demoProfiles[5], type: "video", direction: "incoming", time: "Monday, 19:22", status: "completed" },
];

export const demoPlans = [
  {
    id: "free", name: "Free", price: "$0", period: "forever",
    description: "A thoughtful start with the essential AMORA experience.",
    features: ["Browse discoverable profiles", "Send connection requests", "Basic safety controls", "Private messaging"],
    cta: "Current plan", featured: false,
  },
  {
    id: "regular_access", name: "Regular Access", price: "$9", period: "month",
    description: "More room to connect, with expanded access to conversations.",
    features: ["Everything in Free", "Unlimited messages", "Priority discovery", "Read receipts"],
    cta: "Choose Regular", featured: false,
  },
  {
    id: "premium_profile", name: "Premium", price: "$19", period: "month",
    description: "The full AMORA experience, built for intentional connections.",
    features: ["Everything in Regular", "Private room ownership", "Invitations & room calls", "Profile insights", "Verified priority placement"],
    cta: "Go Premium", featured: true,
  },
];

export const demoReferrals = [
  { id: "ref1", name: "Jamie R.", status: "qualified", date: "Nov 22" },
  { id: "ref2", name: "Taylor S.", status: "pending", date: "Nov 18" },
  { id: "ref3", name: "Morgan K.", status: "qualified", date: "Nov 11" },
];

export const demoAdmin = {
  overview: {
    total_users: 12840, active_users: 8210, premium_users: 2140,
    open_reports: 18, premium_subscriptions: 2140, regular_subscriptions: 3380,
    registrations_today: 74, registrations_7_days: 512, revenue_usd: 42860,
  },
  users: [
    { id: "u1", display_name: "Sofia Bennett", email: "sofia@example.com", role: "regular", status: "active", location: "Brooklyn" },
    { id: "u2", display_name: "Marcus Lee", email: "marcus@example.com", role: "premium", status: "active", location: "Manhattan" },
    { id: "u3", display_name: "Jordan Vale", email: "jordan@example.com", role: "regular", status: "suspended", location: "Queens" },
  ],
  reports: [
    { id: "rep1", category: "profile_safety", status: "open", reported_display_name: "Jordan Vale", description: "Misleading profile information.", created_at: "2026-11-27T18:20:00Z" },
    { id: "rep2", category: "message_safety", status: "reviewing", reported_display_name: "Unknown member", description: "Unwanted message reported by member.", created_at: "2026-11-26T09:10:00Z" },
  ],
};

export const legalPages = {
  terms: {
    eyebrow: "Legal", title: "Terms of Use", updated: "Last updated 1 November 2026",
    sections: [
      ["Eligibility", "AMORA is strictly for adults 18 and older. By creating an account you confirm that you meet this requirement and that the information you provide is accurate."],
      ["Your account", "You are responsible for safeguarding your credentials and for all activity that occurs under your account. Notify us immediately if you suspect unauthorized access."],
      ["Permitted use", "AMORA is a social connection platform. It does not facilitate, arrange, advertise, or sell sexual services. Harassment, impersonation, spam, coercive behavior, and unlawful activity are prohibited."],
      ["Membership", "Paid memberships renew automatically unless cancelled before the next billing date. Payments are processed by Paystack; AMORA does not store raw card details."],
    ],
  },
  privacy: {
    eyebrow: "Legal", title: "Privacy Notice", updated: "Last updated 1 November 2026",
    sections: [
      ["What we collect", "We collect account details, profile information you choose to share, usage data, communication metadata, and safety reports needed to operate and protect the platform."],
      ["How we use it", "Information is used to provide the service, personalize discovery, process memberships, prevent abuse, and respond to lawful requests."],
      ["Your controls", "You can adjust discoverability, online status, message and call permissions, request access to your data, correct information, or request erasure from Account Settings."],
      ["Retention", "We retain information only as long as necessary for the purposes described here or as required by law."],
    ],
  },
  rules: {
    eyebrow: "Community", title: "Community Rules", updated: "Last updated 1 November 2026",
    sections: [
      ["Consent is everything", "Respect boundaries immediately and without argument. A lack of response is a no."],
      ["Be authentic", "Represent yourself honestly. Do not impersonate another person or mislead members about your intentions."],
      ["Protect privacy", "Never share another member's private information, images, or conversations without explicit permission."],
      ["No commerce", "Do not use AMORA to advertise or arrange paid sexual services, escort services, or any unlawful activity."],
    ],
  },
  age: {
    eyebrow: "Safety", title: "18+ Safety Policy", updated: "Last updated 1 November 2026",
    sections: [
      ["Adults only", "AMORA is not intended for minors. Accounts require date-of-birth confirmation and explicit age attestation."],
      ["Verification", "We use verification signals and moderation review to reduce the number of inauthentic accounts."],
      ["Reporting", "Members can report profiles, messages, and room activity. Reports are reviewed by trained moderators."],
      ["Consequences", "Accounts that violate these rules may be limited, suspended, or permanently removed."],
    ],
  },
};

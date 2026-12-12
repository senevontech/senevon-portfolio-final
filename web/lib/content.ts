// Site content, taken from the existing Senevon site (senevon.in/Code/lib/content.ts).
// Kept static for now; careers and contact move to Supabase in a later step.

export const site = {
  name: "Senevon",
  shortName: "SNV7",
  tagline: "Design, engineering and consultancy.",
  description:
    "Senevon builds custom software, websites, web apps, business platforms and design systems for teams that need momentum without losing polish.",
  careersEmail: "careers@senevon.in",
  // public address of the site: canonical links, the sitemap and social previews use it
  url: "https://senevon.in"
};

export const nav = [
  { label: "About", href: "/about/" },
  { label: "Careers", href: "/careers/" }
];

export const socials = [
  { label: "X", href: "https://x.com/senevon_tech" },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/senevon-tech/" },
  { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61585962131769" },
  { label: "Instagram", href: "https://www.instagram.com/senevon_tech/" }
];

export const metrics = [
  { value: "18+", label: "Products shipped" },
  { value: "65+", label: "Clients supported" },
  { value: "21d", label: "Average delivery cycle" },
  { value: "96.9%", label: "Uptime focus" }
];

export type Service = {
  title: string;
  summary: string;
  brief: string;
  capabilities: { title: string; brief: string }[];
};

export const services: Service[] = [
  {
    title: "Design Studio",
    summary: "Brand, interface, and product storytelling systems for teams that need to look inevitable.",
    brief:
      "We shape identities, conversion surfaces, and design systems with the restraint of a premium product team and the urgency of a launch partner.",
    capabilities: [
      { title: "Brand Identity", brief: "Naming, logos, visual systems, decks, and launch-ready brand kits." },
      {
        title: "UI/UX Systems",
        brief: "Research-backed web and app experiences with polished flows and reusable components."
      }
    ]
  },
  {
    title: "Engineering",
    summary: "Fast, secure, production-grade platforms across web apps, commerce, ERP, LMS, and internal tools.",
    brief:
      "We build with pragmatic architecture, readable code, and deployment paths that can survive real traffic and real teams.",
    capabilities: [
      {
        title: "Web Platforms",
        brief: "Next.js, React, Node, Supabase, and cloud-native systems for public and internal products."
      },
      {
        title: "Business Systems",
        brief: "ERP, LMS, POS, analytics, and automations for companies that need operational clarity."
      }
    ]
  },
  {
    title: "Consultancy",
    summary: "Technical direction, product strategy, launch planning, and scalable operating systems.",
    brief:
      "We help founders and teams decide what to build, how to stage it, and which systems will make the next phase easier.",
    capabilities: [
      { title: "Product Strategy", brief: "Discovery, technical planning, roadmap shaping, and launch sequencing." },
      {
        title: "Incubation",
        brief: "Hands-on support for ideas, MVPs, growth-stage teams, and enterprise product units."
      }
    ]
  }
];

// "What we build": the landing page's video cards. Clips are free Mixkit stock
// (mixkit.co, Mixkit License: free for commercial use, no attribution required),
// streamed from their CDN; `clip` is the Mixkit video id.
export type Build = { title: string; area: string; line: string; clip: number; source: string };

// Senevon Studio: the games brand (its own section, in electric lime)
export const studio = {
  name: "Senevon Studio",
  eyebrow: "A Senevon Inc company / Games",
  subtitle: "We make games worth losing sleep over.",
  site: { href: "https://games.senevon.in", label: "games.senevon.in", cta: "visit the game site" }
};

// Senevon Studio cards: free Mixkit stock clips (mixkit.co licence: free for commercial use,
// no attribution). Stand-ins until the studio has its own gameplay captures; free libraries
// carry almost no real gameplay footage, because games are copyrighted.
export type Game = { title: string; area: string; line: string; clip: number };

export const games: Game[] = [
  { title: "Racing", area: "Arcade racing", line: "Speed, drift and neon at a locked frame rate.", clip: 5399 },
  { title: "Retro", area: "Synthwave", line: "Eighties arcade feel with modern controls.", clip: 5384 },
  { title: "Worlds", area: "Real-time 3D", line: "Procedural spaces built to be explored.", clip: 35691 },
  { title: "Sci-fi", area: "Real-time 3D", line: "Abstract worlds rendered on the fly.", clip: 31497 },
  { title: "Console", area: "Controller", line: "Tight controller play for the living room.", clip: 23501 },
  { title: "PC", area: "Keyboard and mouse", line: "Precision play for desk setups.", clip: 51609 },
  { title: "Mobile", area: "Touch", line: "Short, satisfying sessions on the phone.", clip: 8868 },
  { title: "VR", area: "Immersive", line: "Room-scale play inside a headset.", clip: 40464 },
  { title: "Multiplayer", area: "Online", line: "Lobbies and matchmaking that hold up.", clip: 43541 },
  { title: "Co-op", area: "Local play", line: "Games friends share on one sofa.", clip: 42675 },
  { title: "Arcade", area: "Pick up and play", line: "Quick loops chasing a high score.", clip: 40447 },
  { title: "Competitive", area: "Esports", line: "Ranked play, replays and spectating.", clip: 45810 }
];

// Closing line of the "What we build" section (fades in after the cards)
// Senevon Studio design showcase: our best web, UI and product design. Free Mixkit stock clips
// (mixkit.co licence: free for commercial use, no attribution), stand-ins until the studio's
// own case-study captures replace them. Three rows: web, UI, product.
export const showcase = {
  eyebrow: "Senevon Studio / Design",
  title: "Design that earns a second look.",
  description:
    "Our best web, UI and product design: interfaces people come back to, made with the same care we put into our games."
};

export type Design = { title: string; area: string; line: string; clip: number };

export const designs: Design[] = [
  { title: "Websites", area: "Web design", line: "Marketing sites that load fast and read clearly.", clip: 13229 },
  { title: "E-commerce", area: "Web design", line: "Storefronts that make browsing feel easy.", clip: 6070 },
  { title: "Prototypes", area: "Web design", line: "Clickable flows before any production code.", clip: 13232 },
  { title: "Responsive", area: "Web design", line: "Layouts that hold from phone to wide screen.", clip: 28737 },
  { title: "Interfaces", area: "UI design", line: "Product UI drawn pixel by pixel.", clip: 799 },
  { title: "Visual design", area: "UI design", line: "Illustration and colour with a point of view.", clip: 921 },
  { title: "Typography", area: "UI design", line: "Type and colour systems that carry a brand.", clip: 50598 },
  { title: "Concepts", area: "UI design", line: "Ideas sketched fast, refined with care.", clip: 785 },
  { title: "Mobile apps", area: "Product design", line: "Apps that feel native in the hand.", clip: 5727 },
  { title: "Product", area: "Product design", line: "Workshops that turn problems into products.", clip: 13325 },
  { title: "3D & motion", area: "Product design", line: "Models, renders and motion for products.", clip: 29997 },
  { title: "Design systems", area: "Product design", line: "Components and rules teams build on.", clip: 33330 }
];

export const reelStatement = "We make software that connects to customers.";

export const builds: Build[] = [
  {
    title: "Websites",
    area: "Design Studio",
    line: "Public sites and conversion surfaces with polished flows and fast loads.",
    clip: 1781,
    source: "https://mixkit.co/free-stock-video/typing-on-a-laptop-close-up-1781/"
  },
  {
    title: "Web Apps",
    area: "Engineering",
    line: "Next.js, React, Node and Supabase products for public and internal use.",
    clip: 1728,
    source: "https://mixkit.co/free-stock-video/software-developer-working-on-code-screen-close-up-1728/"
  },
  {
    title: "Business Platforms",
    area: "Engineering",
    line: "Tailored platforms for teams that have outgrown templates.",
    clip: 918,
    source: "https://mixkit.co/free-stock-video/busy-office-space-918/"
  },
  {
    title: "E-commerce",
    area: "Engineering",
    line: "Storefronts and commerce systems built to survive real traffic.",
    clip: 42137,
    source: "https://mixkit.co/free-stock-video/hands-of-two-people-sealing-a-package-with-tape-42137/"
  },
  {
    title: "ERP",
    area: "Business Systems",
    line: "Inventory, billing and operations in one layer, for operational clarity.",
    clip: 45848,
    source: "https://mixkit.co/free-stock-video/view-of-a-forklift-driver-operating-in-a-warehouse-45848/"
  },
  {
    title: "LMS",
    area: "Business Systems",
    line: "Courses, cohorts and training workflows on one learning platform.",
    clip: 10443,
    source: "https://mixkit.co/free-stock-video/teacher-in-online-class-10443/"
  },
  {
    title: "Analytics",
    area: "Data",
    line: "Sales, inventory and KPI visibility for teams that decide with data.",
    clip: 5446,
    source: "https://mixkit.co/free-stock-video/orange-hud-style-animation-of-sales-graphs-5446/"
  },
  {
    title: "Design Systems",
    area: "Design Studio",
    line: "Consistent, reusable interface parts instead of one-off screens.",
    clip: 50602,
    source: "https://mixkit.co/free-stock-video/a-young-graphic-designer-is-working-on-a-graphic-typography-50602/"
  }
];

export const products = [
  {
    title: "Senevon Code Studio",
    category: "Developer Platform",
    description: "A guided workspace for shipping web systems, experiments, and production-ready interfaces faster."
  },
  {
    title: "Hospital Management System",
    category: "Healthcare",
    description: "Patient, appointment, billing, and operational workflows in one secure management layer."
  },
  {
    title: "Project Management Suite",
    category: "Operations",
    description: "A focused suite for tasks, timelines, teams, and project visibility without noisy bloat."
  },
  {
    title: "Retail / POS Analytics",
    category: "Retail",
    description: "Inventory, sales, and KPI visibility for shops and multi-branch retail teams."
  },
  {
    title: "Arcade Micro-Games",
    category: "Engagement",
    description: "Lightweight branded games for campaigns, events, onboarding, and delight moments."
  },
  {
    title: "Custom Systems",
    category: "Bespoke",
    description: "Tailored platforms for businesses that have outgrown templates and scattered tools."
  }
];

export const process = [
  {
    title: "Discover",
    text: "Clarify the business objective, user journey, technical constraints, and launch pressure."
  },
  {
    title: "Design",
    text: "Shape flows, visual direction, motion language, and the system that keeps the product coherent."
  },
  {
    title: "Build",
    text: "Ship production-ready interfaces, data flows, forms, CMS structures, and deployment foundations."
  },
  {
    title: "Scale",
    text: "Improve performance, automation, observability, and the roadmap as the product grows."
  }
];

export const pillars = [
  {
    title: "Engineering-first",
    text: "Architecture and code that stay readable as the product and the team grow."
  },
  {
    title: "Design systems",
    text: "Interfaces built from consistent, reusable parts instead of one-off screens."
  },
  {
    title: "Data-driven",
    text: "Decisions grounded in what users and operations actually show, not guesswork."
  },
  {
    title: "Security-aware",
    text: "Sensible defaults for auth, data handling, and deployment from the first sprint."
  }
];

export const faqs = [
  {
    question: "What does Senevon build?",
    answer:
      "Senevon builds custom software, websites, web apps, business platforms, e-commerce systems, ERP, LMS, analytics products, and design systems."
  },
  {
    question: "Can you handle design and development together?",
    answer:
      "Yes. Design Studio, Engineering, and Consultancy work together so brand, product, interface, and implementation stay aligned from the first sprint."
  },
  {
    question: "Do you support cloud, on-prem, and hybrid deployment?",
    answer:
      "Yes. We can design for cloud, on-premise, or hybrid deployment depending on compliance, budget, scale, and operating needs."
  },
  {
    question: "What happens after launch?",
    answer:
      "We can support maintenance, security improvements, performance tuning, feature releases, and long-term product evolution."
  }
];

export type Role = {
  id: string;
  team: string;
  title: string;
  type: string;
  location: string;
  level: string;
  tags: string[];
  description: string;
};

export const careers: Role[] = [
  {
    id: "frontend-engineer",
    team: "Engineering",
    title: "Frontend Engineer",
    type: "Full-time",
    location: "Remote / India",
    level: "Mid-Senior",
    tags: ["React", "Next.js", "Tailwind"],
    description: "Build polished interfaces, motion systems, and resilient frontend architecture."
  },
  {
    id: "backend-engineer",
    team: "Engineering",
    title: "Backend Engineer",
    type: "Full-time",
    location: "Remote",
    level: "Senior",
    tags: ["Node.js", "Supabase", "Security"],
    description: "Design APIs, data models, auth flows, and operational systems."
  },
  {
    id: "ui-ux-designer",
    team: "Design",
    title: "UI/UX Designer",
    type: "Contract",
    location: "Remote",
    level: "Mid",
    tags: ["Figma", "Design Systems", "Mobile-first"],
    description: "Create elegant product flows and visual systems for web and mobile platforms."
  },
  {
    id: "data-science-engineer",
    team: "Data Science",
    title: "Data Science Engineer",
    type: "Full-time",
    location: "Remote",
    level: "Mid",
    tags: ["Python", "Pandas", "ML"],
    description: "Turn messy business data into models, dashboards, and decision systems."
  },
  {
    id: "content-growth-associate",
    team: "Marketing",
    title: "Content + Growth Associate",
    type: "Intern / Part-time",
    location: "Remote",
    level: "Entry",
    tags: ["SEO", "Social", "Copywriting"],
    description: "Shape campaigns, social content, and organic growth experiments."
  }
];

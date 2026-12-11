// Portfolio content. Single source of truth for everything the city shows.
// Every fact here is backed by docs/PROJECT_RESEARCH.md or the owner's own résumé (Dec 2026) — do not add unverified claims.

export const profile = {
  name: 'Chirag Gour',
  roles: ['Full-Stack Product Engineer', 'Product Associate', 'Developer', 'Product Builder', 'Interactive Experience Creator'],
  headline: 'I build interactive learning products, dashboards and 3D web experiences.',
  github: 'https://github.com/CHIRAG-GOUR',
  // Contact + résumé published with the owner's approval (Dec 2026).
  email: 'gourchirag101@gmail.com',
  linkedin: 'https://www.linkedin.com/in/chirag-gour/',
  resume: '/chirag-gour-resume.pdf',
  education: {
    degree: 'B.Tech, Computer Science Engineering',
    school: 'Mohanlal Sukhadia University, Udaipur',
    years: '2021 – 2025',
  },
} as const;

export type CareerStop = {
  id: string;
  title: string;
  org: string;
  dates: string | null; // null = not verified, shown without dates
  summary: string;
  points: string[];
};

export const career: CareerStop[] = [
  {
    id: 'btech',
    title: 'B.Tech, Computer Science Engineering',
    org: 'Mohanlal Sukhadia University, Udaipur',
    dates: '2021 – 2025',
    summary: 'Computer science foundations: web development, databases and software engineering.',
    points: ['DBMS projects: Student Record System, Casino Management System', 'Full-stack website built during internship'],
  },
  {
    id: 'bsnl',
    title: 'Intern',
    org: 'Bharat Sanchar Nigam Limited (BSNL)',
    dates: 'Nov 2023 – Jan 2024',
    summary: "Hands-on experience inside one of India's largest and oldest telecom providers.",
    points: ['Monitored broadband switching systems and optical fibre routing', 'Regional telemetry and enterprise fault isolation across telecom exchange nodes'],
  },
  {
    id: 'birla',
    title: 'Full-Stack Intern',
    org: 'Birla White · UltraTech Cement (Aditya Birla Group)',
    dates: 'Jul 2024 – Aug 2024',
    summary: "Improved the internal plant portal's UI/UX for faster, smoother workflows.",
    points: [
      'Plant portal UI/UX across plant engineering workstations',
      'Maintained enterprise relational databases and automated daily validation pipelines',
      'SQL audit scripts for supply-chain log anomalies',
    ],
  },
  {
    id: 'skillizee-intern',
    title: 'Product Intern',
    org: 'SkilliZee',
    dates: null,
    summary: 'Started building interactive learning experiences for school programmes.',
    points: ['Classroom activities (POA) for smartboards and labs', 'Interactive 3D learning scenes'],
  },
  {
    id: 'skillizee-associate',
    title: 'Product Associate (Full-Stack Engineering)',
    org: 'SkilliZee · Cambridge Court Group',
    dates: 'Sep 2025 – Present',
    summary: 'Takes web and mobile products from 0 to 1 into production for 1,000+ students.',
    points: [
      'Company website skillizee.io and the live Competitions portal',
      'Led 4 virtual internship platforms: Eat Better, Salty, Gustora, Ar. Ravi Kumar Gupta',
      '3D web portals (React Three Fiber) holding 60 FPS on low-spec school machines',
      '10,000+ student records synced live across Google Sheets, Firebase and PostgreSQL',
    ],
  },
];

export type Project = {
  id: string;
  name: string;
  kind: 'dashboard' | 'learning' | 'mobile' | 'ai' | 'automation' | '3d' | 'web';
  tagline: string;
  overview: string;
  problem?: string;
  solution?: string;
  role: string;
  features: string[];
  stack: string[];
  repo?: string;
  live?: string;
  store?: string; // Google Play listing
  embed?: false; // never frame the live site inside the city (e.g. it shows private records)
  notes?: string; // honest caveats (AI-assisted, README boilerplate, …)
  media?: Media[]; // real captures from the live product / repository (public/projects/<id>/)
  impact?: Impact[]; // results stated on the owner's résumé, nothing else
};

export type Impact = { value: string; label: string };

/** Real project media only: live-site captures, repository assets, the project's own videos. */
export type Media = { kind: 'image' | 'video'; src: string; caption: string; poster?: string; portrait?: boolean };
const shot = (id: string, n: number, caption: string): Media => ({ kind: 'image', src: `/projects/${id}/shot-${n}.webp`, caption });

/** Scroll-through screen recording of the live site (public/projects/<id>/demo.mp4). */
const demo = (id: string, caption: string): Media => ({ kind: 'video', src: `/projects/${id}/demo.mp4`, poster: `/projects/${id}/demo.webp`, caption });

const gh = (r: string) => `https://github.com/CHIRAG-GOUR/${r}`;

export const projects: Project[] = [
  {
    id: 'olympiad',
    name: 'Olympiad Examination Dashboard',
    kind: 'dashboard',
    tagline: 'A digital examination platform for school olympiads.',
    overview: 'Next.js and Firebase platform for running olympiad examinations with interactive question types.',
    role: 'Built at SkilliZee',
    features: ['Drag-and-drop question mechanics (dnd-kit)', 'CSV and Excel import (PapaParse, SheetJS)', 'Schema validation (Zod)', '3D question prompts (React Three Fiber)', 'Cloud persistence and hosting (Firebase)'],
    stack: ['Next.js', 'TypeScript', 'Firebase', 'React Three Fiber', 'dnd-kit', 'Zod', 'Tailwind'],
    repo: gh('Olympiad-Activities'),
    live: 'https://the-olympiad-dashboard.web.app/',
    notes: 'Features listed are those proven by the codebase dependencies.',
    media: [demo('olympiad', 'Live: scrolling the dashboard'),
      shot('olympiad', 1, 'Live: sign-in with Super Admin, Teacher and Student roles'),
      shot('olympiad', 2, 'Live: student dashboard (public demo account)'),
      shot('olympiad', 3, 'Live: candidate examination hall'),
    ],
  },
  {
    id: 'podcast',
    name: 'Podcast AI Studio',
    kind: 'ai',
    tagline: 'Turns long-form podcasts into captioned short clips with AI.',
    overview: 'Analyses long videos, extracts viral moments, generates word-level captions and provides a full timeline editor for short-form content.',
    problem: 'Cutting shorts from hour-long recordings is slow, manual work.',
    solution: 'One Gemini upload drives clip discovery and transcription in parallel; a timeline editor finishes the job.',
    role: 'Built at SkilliZee',
    features: ['Client-side audio extraction (upload payload reduced by up to 85%)', 'Parallel AI pipeline from a single upload', 'Word-level captions with style presets', 'Context-aware social tab (hooks, captions)', 'Export to MP4, MOV, WEBM, GIF, MP3, WAV, AAC'],
    stack: ['Next.js', 'TypeScript', 'Gemini API', 'FFmpeg', 'WaveSurfer.js', 'Firebase Functions', 'Zustand'],
    repo: gh('Podcast-Tool-New'),
    live: 'https://podcast-tool-new.vercel.app',
    media: [demo('podcast', 'Live: the studio'), shot('podcast', 1, 'Live deployment: topic-to-podcast creation screen')],
  },
  {
    id: 'zeeprep',
    name: 'ZeePrep Mobile',
    kind: 'mobile',
    tagline: 'LMS and exam app, live on the Play Store and the web.',
    overview: 'Production LMS shipped to Google Play (com.skillizee.zeeprep) through Gradle/EAS release builds, with offline-resilient state, real-time exam telemetry and diagnostic report cards.',
    role: 'Built at SkilliZee',
    features: ['Assessments with audio and video', 'Diagnostic performance reports', 'Leaderboards and study resources', 'File-based navigation (Expo Router)', 'Secure session storage'],
    stack: ['React Native', 'Expo', 'TypeScript', 'Gradle', 'EAS', 'Firebase', 'Zustand'],
    repo: gh('ZeePrep-MobileApp'),
    live: 'https://zeeprep01.web.app/',
    store: 'https://play.google.com/store/apps/details?id=com.skillizee.zeeprep',
    media: [demo('zeeprep', 'Live: ZeePrep on the web'), { kind: 'image', src: '/projects/zeeprep/icon.webp', caption: 'App launcher icon (from the repository)' }],
    impact: [{ value: 'Play Store', label: 'shipped production LMS' }],
  },
  {
    id: 'skippi',
    name: 'Skippi Island',
    kind: 'learning',
    tagline: 'A 3D Shark-Tank case study for grades 4–9.',
    overview: 'Students hop a kangaroo around a 3D island to 13 places, one per lesson section, and learn by doing.',
    role: 'Built at SkilliZee',
    features: ['13 sections, 33 missions', 'Progress counts only real completions', 'Teacher deep links per grade and section', 'Mentor view with answer keys'],
    stack: ['React', 'TypeScript', 'React Three Fiber', 'Zustand', 'Recharts', 'Firebase Hosting'],
    repo: gh('POA-Skippi'),
    live: 'https://poa-skippi.web.app',
    media: [demo('skippi', 'Live: the island'), shot('skippi', 1, 'Live: the 3D island landing'), shot('skippi', 2, 'Live: choosing a grade group')],
  },
  {
    id: 'story-sprint',
    name: 'Story Sprint',
    kind: 'learning',
    tagline: 'Pass the baton, build the story.',
    overview: 'Classroom storytelling activity for smartboards: teams build a collective tale through baton passing, dilemmas and twists, ending in a class storybook.',
    role: 'Built at SkilliZee',
    features: ['Baton-passing handover mechanic', '3D parallax story world', 'Twist wheel and plot dilemmas', 'Digital class storybook PDF export'],
    stack: ['React', 'TypeScript', 'React Three Fiber', 'jsPDF', 'html2canvas', 'Framer Motion'],
    repo: gh('POA-StorySprint'),
    live: 'https://poa-story-sprint.vercel.app',
    media: [demo('story-sprint', 'Live: Story Island'), shot('story-sprint', 1, 'Live: welcome to Story Island')],
  },
  {
    id: 'eat-better',
    name: 'Eat Better Internship',
    kind: '3d',
    tagline: 'Internship platform with a 3D packaging customiser.',
    overview: 'Next.js internship experience with 3D viewports, GSAP motion and programmatic PDF output.',
    role: 'Built at SkilliZee',
    features: ['3D viewports (React Three Fiber)', 'GSAP motion', 'PDF generation (jsPDF)', 'State with Zustand'],
    stack: ['Next.js', 'TypeScript', 'Three.js', 'React Three Fiber', 'GSAP', 'Zustand', 'jsPDF'],
    repo: gh('Eat-Better-Internship'),
    live: 'https://eat-better-internship.web.app/1.1',
    notes: 'README is a template; features are those proven by the dependencies.',
    media: [demo('eat-better', 'Live: chapter 1.1'),
      { kind: 'video', src: '/projects/eat-better/explainer.mp4', poster: '/projects/eat-better/explainer-poster.webp', caption: 'Chapter explainer video (from the repository)' },
      shot('eat-better', 1, 'Live: chapter 1.1, About the Company'),
      shot('eat-better', 2, 'Live: meet the company'),
      shot('eat-better', 3, 'Live: business-model notes'),
    ],
    impact: [{ value: '1,000+', label: 'students across the 4 internship platforms' }, { value: '60 FPS', label: '3D on low-spec school PCs' }],
  },
  {
    id: 'salty',
    name: 'Salty × SkilliZee Virtual Internship',
    kind: 'learning',
    tagline: 'A D2C jewellery-brand internship simulation.',
    overview: 'Brand story, product innovation, Gen-Z marketing, pricing and supply chain, with experiential tasks and capstones.',
    role: 'Built at SkilliZee',
    features: ['Five modules with glossaries', 'Experiential activities', 'Two capstone projects', 'Light and dark themes'],
    stack: ['HTML', 'CSS', 'JavaScript', 'Tailwind'],
    repo: gh('SaltyRevamp'),
    media: [
      demo('salty', 'Live: chapter 1.1, scrolling through the lesson'),
      shot('salty', 1, 'Live: internship overview'),
      shot('salty', 2, 'Live: experiential activity, product cost calculator'),
      { kind: 'image', src: '/projects/salty/chapter-art.webp', caption: 'Chapter art (from the repository)' },
    ],
    live: 'https://salty-internship-2026.vercel.app/1.1',
    impact: [{ value: '1,000+', label: 'students across the 4 internship platforms' }],
  },
  {
    id: 'physics',
    name: 'Physics Motion Lab',
    kind: '3d',
    tagline: 'Interactive physics learning in 3D.',
    overview: 'A set of interactive physics experiences: motion, gravity, and work-energy-power.',
    role: 'Builder',
    features: ['Timeline-choreographed motion (Theatre.js)', 'AI problem help (Groq)', '3D scenes (React Three Fiber)'],
    stack: ['React', 'Three.js', 'React Three Fiber', 'Theatre.js', 'Groq SDK', 'GSAP'],
    repo: gh('physicsmotion2'),
    live: 'https://physicsmotion2.vercel.app',
    media: [demo('physics', 'Live: Chapter 1, Motion'), shot('physics', 1, 'Live: Chapter 1, Motion'), shot('physics', 2, 'Live: motion concepts lesson'), shot('physics', 3, 'Live: think-and-act prompt')],
  },
  {
    id: 'mood-mirror',
    name: 'Mood Mirror',
    kind: 'ai',
    tagline: 'In-browser expression detection for public speaking practice.',
    overview: 'Uses the camera and in-browser AI to detect facial expressions and identify emotions in real time, reflecting the mood back with friendly suggestions and a light joke.',
    role: 'Builder',
    features: ['On-device face and expression detection (face-api.js)', 'No server round trips'],
    stack: ['React', 'face-api.js', 'Framer Motion'],
    repo: gh('Mood-Mirror-2026'),
    live: 'https://mood-mirror-2026.vercel.app',
    media: [demo('mood-mirror', 'Live: how Mood Mirror works'), shot('mood-mirror', 1, 'Live: what Mood Mirror is'), shot('mood-mirror', 2, 'Live: the mirror waiting for the camera')],
  },

  {
    id: 'minty',
    name: 'Minty Finance',
    kind: 'mobile',
    tagline: 'Investment practice for students, with virtual money.',
    overview: 'An Android investment-practice app for students: virtual money, real market data.',
    role: 'Builder',
    features: ['Virtual money, real market data', 'Phone authentication', 'Published legal, privacy and data-safety hub'],
    stack: ['React Native', 'Expo', 'TypeScript'],
    repo: gh('Minty-Finance'),
    live: 'https://chirag-gour.github.io/Minty-Finance/',
    media: [demo('minty', 'Live: the compliance hub'),
      { kind: 'image', src: '/projects/minty/icon.webp', caption: 'App launcher icon (from the repository)' },
      shot('minty', 1, 'Live: legal and compliance hub'),
    ],
    notes: 'The public site is the app\'s legal and compliance hub; the app itself ships on Android.',
  },
  {
    id: 'celestial',
    name: 'Mangalyaan · Mars Orbiter Mission Simulator',
    kind: '3d',
    tagline: 'Command a Mars launch, from vehicle assembly to orbit.',
    overview: 'Assemble the launch vehicle, run the engineering checks, poll every department, authorise the launch and fly the mission to Mars orbit.',
    role: 'Builder (AI-assisted)',
    features: ['Launch-vehicle assembly', 'Engineering checks and department polls', 'Launch authorisation and flight to Mars orbit'],
    stack: ['React', 'TypeScript', 'React Three Fiber', 'Vite'],
    repo: gh('Mangalyan-India'),
    live: 'https://mangalyan-india.vercel.app',
    media: [demo('celestial', 'Live: mission briefing'), shot('celestial', 1, 'Live: mission briefing')],
    notes: 'Built with the Lovable AI app builder, as its README shows.',
  },
  {
    id: 'gemini-sentinel',
    name: 'Gemini Sentinel · AI API Security Gateway',
    kind: 'ai',
    tagline: 'Keeps Gemini API keys out of team apps.',
    overview: 'A gateway that holds every Gemini key envelope-encrypted and IP-locked; apps only get hashed project tokens, approved from an RBAC + 2FA dashboard.',
    problem: 'API keys copied into team apps leak, and stolen-key use goes unnoticed.',
    solution: 'Keys never leave the gateway; per-key request counts from Google are reconciled against gateway logs to catch stolen-key use.',
    role: 'Built at SkilliZee',
    features: ['AES-256-GCM envelope encryption (Cloud KMS)', 'HMAC-hashed project tokens', 'RBAC + 2FA approval dashboard', 'Canary tokens and email alerts', 'Load-tested at ~1.5k requests/s per gateway process'],
    stack: ['TypeScript', 'Node.js', 'Next.js', 'PostgreSQL', 'Cloud Run', 'Cloud KMS'],
    notes: 'Internal security tool: no public deployment.',
    impact: [{ value: '~1.5k', label: 'requests/s per gateway process (load-tested)' }, { value: 'AES-256', label: 'GCM envelope-encrypted keys' }],
  },
  {
    id: 'chronos',
    name: 'Chronos · Time-Table Generator',
    kind: 'automation',
    tagline: 'School timetables solved in under two seconds.',
    overview: 'An automated scheduling engine that balances teacher workload and resolves faculty capacity and overlapping periods.',
    role: 'Built at SkilliZee',
    features: ['Constraint solving with workload balancing', 'Resolves clashes in under 2 s', 'Excel, Neon PostgreSQL and Firestore sync'],
    stack: ['React', 'Python', 'Neon PostgreSQL', 'Firestore'],
    live: 'https://time-table-tool-ccws.vercel.app/',
    media: [demo('chronos', 'Live: Chronos')],
    impact: [{ value: '<2 s', label: 'to resolve a full school timetable' }],
  },
  {
    id: 'lessonforge',
    name: 'LessonForge AI',
    kind: 'ai',
    tagline: 'An AI curriculum engine for teachers.',
    overview: 'Ed-tech SaaS with 11 AI tools that cut teacher lesson and assessment prep time by 70%.',
    role: 'Built at SkilliZee',
    features: ['11 AI teaching tools (Gemini)', 'SHA-256 visual asset caching in Firestore', 'Role-based access with Firebase Custom Claims'],
    stack: ['Next.js', 'Gemini API', 'Firebase', 'Tailwind'],
    live: 'https://lesson-forge-ai.vercel.app/',
    media: [demo('lessonforge', 'Live: LessonForge AI')],
    impact: [{ value: '70%', label: 'less lesson + assessment prep time' }, { value: '11', label: 'AI tools' }],
  },
  {
    id: 'student-dashboard',
    name: 'Student Data Dashboard',
    kind: 'dashboard',
    tagline: 'Real-time analytics over 10,000+ student records.',
    overview: 'An analytics portal with conflict monitoring and automated PTM report cards, fed by Apps Script webhooks.',
    role: 'Built at SkilliZee',
    features: ['HTTP-only, XSS-protected session cookies', 'Two-character autocomplete search', 'Conflict monitoring', 'Automated PTM report cards'],
    stack: ['Next.js', 'Firebase Firestore', 'Apps Script'],
    live: 'https://student-data-dashboard-seven.vercel.app/',
    embed: false,
    notes: 'Holds real student records, so the city links out instead of showing it.',
    impact: [{ value: '10,000+', label: 'student records, in real time' }],
  },
  {
    id: 'voice-bridge',
    name: 'Voice Bridge · Dual-Glove IoT',
    kind: 'mobile',
    tagline: 'Sign language to speech, through a pair of gloves.',
    overview: 'An assistive dual glove that turns signs into bilingual speech, with a companion Android app.',
    role: 'Built at SkilliZee',
    features: ['Two ESP32 boards over 50 Hz ESP-NOW (<15 ms latency)', 'Flex sensors, IMU and haptic feedback', 'Bilingual voice output', 'Companion Android app'],
    stack: ['ESP32', 'ESP-NOW', 'IMU', 'TTS', 'Android'],
    live: 'https://voice-bridge-ideathon.web.app/',
    media: [demo('voice-bridge', 'Live: what the gloves do')],
    store: 'https://play.google.com/store/apps/details?id=com.skillizee.voicebridge',
    impact: [{ value: '<15 ms', label: 'glove-to-glove latency (50 Hz ESP-NOW)' }, { value: 'Play Store', label: 'companion Android app' }],
  },
  {
    id: 'ar-gesture',
    name: 'AR Gesture & CV',
    kind: 'ai',
    tagline: 'Hand-gesture control in the browser at 60 FPS.',
    overview: 'Computer-vision gesture control running live from the camera with MediaPipe.',
    role: 'Builder',
    features: ['MediaPipe hand tracking at 60 FPS', 'Runs in the browser from the camera'],
    stack: ['MediaPipe', 'JavaScript'],
    live: 'https://a-rgesturecontrol.vercel.app/',
    impact: [{ value: '60 FPS', label: 'MediaPipe hand tracking' }],
  },
  {
    id: 'architecture',
    name: 'Ar. Ravi Kumar Gupta Internship',
    kind: '3d',
    tagline: 'A virtual internship in 3D heritage architecture.',
    overview: 'One of the four flagship internship simulation platforms led at SkilliZee.',
    role: 'Built at SkilliZee',
    features: ['3D heritage architecture', 'Virtual internship simulation'],
    stack: ['React Three Fiber', 'Three.js'],
    live: 'https://architectureinternship.vercel.app/overview',
    media: [demo('architecture', 'Live: the internship overview')],
    impact: [{ value: '1,000+', label: 'students across the 4 internship platforms' }],
  },
  {
    id: 'skillizee',
    name: 'skillizee.io & Competitions',
    kind: 'web',
    tagline: 'The company website and its live competitions portal.',
    overview: 'Built the SkilliZee website and the Competitions portal with responsive UI/UX.',
    role: 'Built at SkilliZee',
    features: ['Company website', 'Live competitions portal (skillizee.io/competitions)', 'Responsive UI/UX'],
    stack: ['Next.js', 'React', 'TypeScript'],
    live: 'https://skillizee.io/',
    media: [demo('skillizee', 'Live: skillizee.io')],
    impact: [{ value: '2', label: 'sites shipped: company site + live competitions portal' }],
  },
];
export type SkillGroup = { id: string; name: string; items: string[] };

export const skills: SkillGroup[] = [
  { id: 'frontend', name: 'Frontend', items: ['React', 'Next.js', 'TypeScript', 'JavaScript', 'HTML5', 'CSS', 'Tailwind', 'Radix UI', 'Framer Motion', 'GSAP', 'Vite'] },
  { id: '3d', name: '3D & WebGL', items: ['Three.js', 'React Three Fiber', 'Drei', 'Post-processing', 'Theatre.js', 'three-mesh-bvh', 'OGL'] },
  { id: 'backend', name: 'Backend & APIs', items: ['Node.js', 'Python', 'FastAPI', 'Express', 'REST APIs', 'Puppeteer', 'Firebase Functions'] },
  { id: 'data', name: 'Data & Cloud', items: ['PostgreSQL (Neon, Cloud SQL)', 'MongoDB', 'Firebase (Firestore, Auth, Hosting)', 'Google Cloud Run', 'SQL', 'Vercel'] },
  { id: 'mobile', name: 'Mobile & IoT', items: ['React Native', 'Expo', 'Gradle / EAS', 'ESP32', 'ESP-NOW'] },
  { id: 'ai', name: 'AI & Security', items: ['Claude', 'Gemini API', 'MediaPipe (computer vision)', 'AES-256-GCM', 'RBAC + 2FA'] },
  { id: 'tools', name: 'Tools & Workflow', items: ['Git', 'GitHub', 'GitHub Actions', 'Vercel', 'Firebase Hosting', 'Python', 'Zustand'] },
];

// Every fact on the site lives here, so the copy can be edited without touching layout code.
// Numbers come from the resume and from each project's own README and benchmark files.
// Anything derived from them is computed, never typed in.

// The site has three pages. Paths follow Vite's base, so a subfolder deploy only changes vite.config.js.
const BASE = import.meta.env.BASE_URL;
export const routes = {
  home: BASE,
  experience: `${BASE}experience/`,
  resume: `${BASE}resume/`,
};

export const person = {
  name: 'Bharat Jassal',
  role: 'Software engineer',
  school: "Queen's University",
  program: 'Computing, Software Design',
  minor: 'Minor in Mathematics',
  location: 'Toronto, Ontario',
  email: 'jassal.bharat18@gmail.com',
  github: 'https://github.com/BharatJassal',
  githubLabel: 'github.com/BharatJassal',
  linkedin: 'https://www.linkedin.com/in/bharat-jassal',
  linkedinLabel: 'linkedin.com/in/bharat-jassal',
  // The resume is a page on this site; visitors print it or save it as a PDF from there.
  // No phone number anywhere: people book a call or email instead.
  resume: `${BASE}resume/`,
  // Edit this one line when your search changes. Set to '' to hide it.
  availability: 'Looking for 2027 internships',
};

// Booking a call through Calendly.
// Paste your event link into `url`, for example 'https://calendly.com/your-name/20min'
// (Calendly > Scheduling > your event type > Copy link). While it is '', every booking
// button stays hidden and the site falls back to email.
export const booking = {
  url: 'https://calendly.com/jassal-bharat18/30-minute-meet',
  label: 'Book a call',
  length: '30 minutes',
  blurb: 'Pick a time that suits you. Calendly sends the invite to both of us.',
};

// Measured results from the inference engine (GTX 1080 Ti, INT8 weights, batch 1).
export const engine = {
  tokPerSec: 285,
  vsLlamaCpp: 1.4,
  vsHuggingFace: 4,
  logitTolerance: '6e-5',
  gemvVsCublas: 3.5,
  sizeReduction: 4,
  perplexityDelta: '0.8%',
  kernelsBefore: 1100,
  kernelsAfter: 393,
  idleBefore: 80,
  idleAfter: 11,
  tokPerSecBefore: 53,
  graphSpeedup: 5.3,
  batchedTokPerSec: 521,
  concurrent: 8,
  lastDoneBatched: 2.9,
  lastDoneSerial: 6.8,
  repo: 'https://github.com/BharatJassal/Qwen_LLM_Inference',
};

// The engine's README tables, as measured. Used by the long write-up on the experience page.
export const engineDetail = {
  // 300 generated tokens, one request. Rows come from different sessions.
  climb: [
    ['PyTorch FP32 with a KV cache', 53.8],
    ['+ CUDA graph, one replay per token', 108.8],
    ['+ INT8 weights and kernel', 161.5],
    ['+ INT8 output layer', 195.7],
    ['+ merged projections, fused kernels', 293.4],
  ],
  // Same chat prompt, 300 greedy tokens, one request, median of 3.
  baselines: [
    ['This engine, INT8', 285.1, true],
    ['llama.cpp, Q8_0', 198.4],
    ['This engine, FP32', 130.4],
    ['Hugging Face transformers, FP16', 72.2],
    ['Hugging Face transformers, FP32', 71.2],
  ],
  // Microseconds per call on the 4864×896 gate/up projection, before projections were merged.
  kernel: [
    ['v1: one block per row', 73.37],
    ['v2: one warp per row, shuffle reduction', 31.19],
    ['v3: char4 and float4 vector loads', 18.76],
    ['cuBLAS FP32', 54.98, 'ref'],
  ],
  modelMbFp32: 1884.59,
  modelMbInt8: 473.09,
  pplFp32: 14.4113,
  pplInt8: 14.5206,
  // INT8 decode step under nvprof.
  stepMsBefore: 21.58,
  stepMsAfter: 3.16,
  // Combined throughput at 8 requests, INT8.
  serialAt8: 263.9,
};

// NephroRx, from bench/README.md: 50 public KiTS23 CT scans against expert ground-truth masks.
export const nephro = {
  scans: 50,
  dataset: 'KiTS23',
  meanErrBefore: 1.018,
  meanErrAfter: 0.027,
  medianErrBefore: 0.496,
  medianErrAfter: 0.018,
  maxErrBefore: 4.532,
  maxErrAfter: 0.092,
  medianSec: 0.58,
  medianSecBefore: 0.5,
  team: 3,
  days: 3,
  repo: 'https://github.com/NephroRx/NephroRx',
};

// Flowsheet, from src/backend/faceTracking.js and calculate.js.
export const flow = {
  hz: 10,
  windowS: 1,
  thresholdDeg: 15,
  cooldownS: 5,
  landmarks: 6,
  repo: 'https://github.com/BharatJassal/Flowsheet',
  demo: 'https://flowsheet-qafn.vercel.app/',
};

// The three projects, in the order both pages show them. `id` is the anchor on each page.
// start and end are 'YYYY-MM' and drive the timeline on the experience page.
export const projects = [
  {
    id: 'engine',
    n: '01',
    name: 'LLM inference engine',
    kind: 'CUDA, C++, PyTorch',
    year: '2026',
    when: 'June to November 2026',
    start: '2026-06',
    end: '2026-11',
  },
  {
    id: 'nephrorx',
    n: '02',
    name: 'NephroRx',
    kind: 'Medical imaging, 3D',
    year: '2025',
    when: 'November 2025',
    start: '2025-11',
    end: '2025-11',
  },
  {
    id: 'flowsheet',
    n: '03',
    name: 'Flowsheet',
    kind: 'Computer vision in the browser',
    year: '2025',
    when: 'May to July 2025',
    start: '2025-05',
    end: '2025-07',
  },
];

// Qwen2.5-0.5B configuration (from the model's published config.json).
export const qwen = [
  ['Layers', '24'],
  ['Hidden size', '896'],
  ['Query heads', '14'],
  ['Key/value heads', '2'],
  ['Head dimension', '64'],
  ['MLP width (SwiGLU)', '4,864'],
  ['Vocabulary', '151,936'],
  ['RoPE base', '1,000,000'],
];

export const experience = [
  {
    id: 'teaching',
    role: 'Teaching Assistant',
    detail: 'CISC 102, Discrete Structures',
    org: "Queen's University",
    place: 'Kingston, ON',
    when: 'Sept 2026 to present',
    start: '2026-09',
    end: null,
    figures: [
      ['20+', 'students in weekly tutorials'],
      ['200+', 'problem sets graded'],
    ],
    points: [
      'Lead weekly tutorials for 20+ students on proof techniques, combinatorics and graph theory, and grade 200+ problem sets for correctness and rigor.',
      'Wrote solution walkthroughs for induction and recurrence problems after office hours surfaced the same gaps again and again, and shared them with the whole section.',
    ],
    tags: ['Proof techniques', 'Combinatorics', 'Graph theory', 'Induction'],
  },
  {
    id: 'primetime',
    role: 'Frontend Developer',
    detail: 'Live events booking',
    org: 'Primetime Photobooth',
    place: 'Markham, ON (remote)',
    when: 'Apr to Jul 2023',
    start: '2023-04',
    end: '2023-07',
    figures: [['3', 'production pages shipped']],
    points: [
      'Shipped 3 production pages for a live events business, including a responsive booking flow, translating designer mockups into HTML, CSS and JavaScript.',
    ],
    tags: ['HTML', 'CSS', 'JavaScript', 'Responsive design'],
  },
];

export const education = {
  school: "Queen's University",
  place: 'Kingston, ON',
  degree: 'Bachelor of Computing, Software Design',
  minor: 'Minor in Mathematics',
  when: 'Sept 2024 to Apr 2028',
  start: '2024-09',
  end: '2028-04',
  gpa: '3.86',
  gpaScale: '4.3',
  honours: "Dean's List",
  coursework: [
    'Operating Systems',
    'Systems Programming',
    'Data Structures and Algorithms',
    'Software Architecture',
    'Computer Architecture',
    'Linear Algebra',
  ],
};

// Book-style index: every skill from the resume, pointing at the work that used it.
// Refs are anchors on the experience page. Skills with no ref are listed honestly with none.
export const refs = {
  engine: { label: 'Inference engine', href: '#engine' },
  nephro: { label: 'NephroRx', href: '#nephrorx' },
  flow: { label: 'Flowsheet', href: '#flowsheet' },
  prime: { label: 'Primetime', href: '#primetime' },
  teach: { label: 'Teaching', href: '#teaching' },
};

export const skills = [
  ['Bash', []],
  ['C', []],
  ['C++', ['engine']],
  ['Combinatorics', ['teach']],
  ['Computational geometry', ['nephro']],
  ['CUDA', ['engine']],
  ['Docker', ['engine', 'nephro']],
  ['FastAPI', ['engine']],
  ['Git', []],
  ['GPU programming', ['engine']],
  ['Graph theory', ['teach']],
  ['HTML and CSS', ['prime']],
  ['Java', []],
  ['JavaScript', ['flow', 'nephro', 'prime']],
  ['Jest', ['nephro']],
  ['Linux', []],
  ['Machine learning', ['engine', 'flow']],
  ['Node.js', []],
  ['NumPy', ['nephro']],
  ['nvprof', ['engine']],
  ['Object-oriented design', []],
  ['Performance profiling', ['engine']],
  ['Python', ['engine', 'nephro']],
  ['PyTorch', ['engine']],
  ['Quantization', ['engine']],
  ['React', ['nephro', 'flow']],
  ['React Native', []],
  ['REST APIs', ['engine', 'nephro']],
  ['scikit-learn', []],
  ['Supabase', ['flow']],
  ['TensorFlow', ['flow']],
  ['Three.js', ['nephro']],
];

// The resume page's skills, grouped as on the printed resume.
export const resumeSkills = [
  ['Languages', ['Python', 'C++', 'C', 'CUDA', 'Java', 'JavaScript', 'HTML and CSS']],
  ['Frameworks and libraries', ['PyTorch', 'FastAPI', 'React', 'React Native', 'Node.js', 'TensorFlow', 'scikit-learn', 'NumPy']],
  ['Developer tools', ['Git', 'Docker', 'Linux', 'Bash', 'nvprof', 'Jest']],
  ['Concepts', ['GPU programming', 'Quantization', 'Performance profiling', 'Machine learning', 'REST APIs', 'Object-oriented design']],
];

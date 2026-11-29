export type ToolCategory =
  | 'Study & Learning'
  | 'Research & Science'
  | 'Code & Engineering'
  | 'Image & Visual Arts'
  | 'Video & Cinema'
  | 'Writing & Editorial'
  | 'Business & Strategy'
  | 'Marketing & Growth'
  | 'Data & Analytics'
  | 'Productivity & Daily';

export type ToolExecutionMode = 'chat' | 'research';

export interface AiToolDefinition {
  id: string;
  name: string;
  category: ToolCategory;
  minAge: 0 | 20;
  mode: ToolExecutionMode;
  description: string;
  inputLabel: string;
  placeholder: string;
  systemPrompt: string;
}

interface ToolBlueprint {
  category: ToolCategory;
  minAge: 0 | 20;
  mode: ToolExecutionMode;
  items: Array<[string, string, string]>;
}

const TOOL_BLUEPRINTS: ToolBlueprint[] = [
  {
    category: 'Study & Learning',
    minAge: 0,
    mode: 'chat',
    items: [
      ['Step-by-Step Math Solver', 'Break down algebra, calculus, and geometry problems clearly.', 'Enter your math problem or equation'],
      ['Physics Problem Tutor', 'Solve mechanics, optics, and electromagnetism step by step.', 'Describe the physics scenario or formula question'],
      ['Chemistry Equation Balancer', 'Balance reactions and explain stoichiometry and molar mass.', 'Enter chemical equation or topic'],
      ['Biology Concept Coach', 'Master cell biology, genetics, and physiology with clear analogies.', 'Enter biology concept or question'],
      ['Flashcard Deck Builder', 'Turn lecture notes into active-recall Q&A flashcards.', 'Paste your notes or topic'],
      ['Exam Practice Quizzer', 'Generate multiple-choice and short-answer practice tests.', 'Enter subject and grade/university level'],
      ['Language Grammar Tutor', 'Learn grammar rules in any language with clear examples.', 'Enter target language and grammar topic'],
      ['Vocabulary Builder', 'Memorize high-frequency words with context sentences and roots.', 'Enter target language and theme'],
      ['Essay Outline Planner', 'Structure thesis statements, arguments, and topic sentences.', 'Enter essay prompt and word target'],
      ['Essay Proofreader & Coach', 'Receive constructive feedback on clarity, structure, and tone.', 'Paste your draft essay'],
      ['History Timeline Explorer', 'Understand cause-and-effect across historical eras.', 'Enter historical period or event'],
      ['Literature Theme Analyzer', 'Explore symbolism, character arcs, and literary devices.', 'Enter book title or passage'],
      ['Computer Science Basics Tutor', 'Learn algorithms, data structures, and logic gates from scratch.', 'Enter CS topic or homework concept'],
      ['Reading Comprehension Helper', 'Summarize dense textbook chapters into digestible study points.', 'Paste text or chapter summary'],
      ['Mnemonic Memory Coach', 'Create memorable acronyms and visual memory hooks for exams.', 'List terms or facts to memorize'],
      ['Pronunciation & Phonetics Guide', 'Master IPA and phonetic pronunciation in any world language.', 'Enter phrases and target language'],
      ['Geography & Earth Science Guide', 'Study plate tectonics, climate zones, and world regions.', 'Enter geography topic'],
      ['Homework Hint Guide', 'Get guided hints without skipping the learning process.', 'Paste your homework question and current attempt'],
      ['Study Schedule Planner', 'Build a balanced weekly revision calendar before exams.', 'List your subjects, exam dates, and daily hours'],
      ['Cornell Notes Formatter', 'Convert messy lecture transcripts into structured Cornell notes.', 'Paste raw class notes'],
      ['Trigonometry & Geometry Helper', 'Understand sine, cosine, proofs, and geometric theorems visually.', 'Enter angle, triangle, or proof question'],
      ['Coding Homework Debugger', 'Find mistakes in Python, Java, or C++ student assignments with hints.', 'Paste your assignment code and expected output'],
      ['Science Fair Project Coach', 'Plan methodology, variables, and presentation boards for school fairs.', 'Enter science fair idea or grade level'],
      ['Debate & Public Speaking Tutor', 'Build structured pro/con arguments and rebuttals for class debates.', 'Enter debate resolution'],
      ['Foreign Language Conversation Partner', 'Practice realistic everyday dialogues in any world language.', 'Enter target language and situation'],
    ],
  },
  {
    category: 'Research & Science',
    minAge: 0,
    mode: 'research',
    items: [
      ['Academic Literature Finder', 'Search verified web sources and synthesize scholarly insights.', 'Enter research topic or thesis question'],
      ['Citation Formatter (APA / MLA / IEEE)', 'Format references accurately and verify source details.', 'Paste source titles, URLs, or author details'],
      ['Fact-Check & Source Verifier', 'Cross-check claims against live search-grounded sources.', 'Enter statement or claim to verify'],
      ['Hypothesis & Experiment Designer', 'Design controlled scientific experiments with clear variables.', 'Describe your research question'],
      ['Lab Report Structurer', 'Organize abstract, methodology, results, and discussion.', 'Paste lab observations and measurements'],
      ['Primary Source Comparator', 'Compare differing viewpoints across cited articles.', 'Enter topic or two competing perspectives'],
      ['STEM Paper Plain-Language Explainer', 'Translate complex academic papers into clear explanations.', 'Paste abstract or paper topic'],
      ['Statistics Concept Helper', 'Understand p-values, distributions, and regression intuitively.', 'Describe dataset or statistical test'],
      ['Environmental Science Researcher', 'Explore climate data, ecology, and renewable energy studies.', 'Enter environmental research question'],
      ['Economics & Policy Researcher', 'Research macroeconomic indicators and historical policy outcomes.', 'Enter economic topic'],
      ['Astronomy & Space Researcher', 'Investigate astrophysics, missions, and planetary discoveries.', 'Enter space or astronomy topic'],
      ['Medical & Health Literacy Guide', 'Research anatomy, nutrition, and public health facts with citations.', 'Enter biology or health science topic'],
      ['World History Primary Archives', 'Explore documented historical treaties, speeches, and timelines.', 'Enter historical event or figure'],
      ['Renewable Energy Study Guide', 'Research solar, wind, battery storage, and grid science.', 'Enter clean energy topic'],
      ['Scholarly Abstract Summarizer', 'Condense multi-source findings into crisp study briefs.', 'Enter topic or paste research notes'],
    ],
  },
  {
    category: 'Code & Engineering',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Full-Stack Feature Architect', 'Design scalable TypeScript, React, and API architectures.', 'Describe the feature or system to architect'],
      ['SQL Query Optimizer', 'Write and tune complex PostgreSQL / SQLite queries and indexes.', 'Describe schema and query goal'],
      ['REST & GraphQL API Designer', 'Draft clean OpenAPI endpoints, schemas, and status codes.', 'Describe API resources and actions'],
      ['Root-Cause Bug Debugger', 'Trace stack traces, race conditions, and async edge cases.', 'Paste error stack trace and relevant code'],
      ['Unit & Integration Test Generator', 'Generate Vitest / Jest / Playwright test suites with edge cases.', 'Paste function or module to test'],
      ['Regex Pattern Builder', 'Craft readable regular expressions with test cases.', 'Describe string matching rules'],
      ['TypeScript Type Sculptor', 'Build strict generics, discriminated unions, and type guards.', 'Paste JS/TS data shape'],
      ['Docker & Kubernetes Configurator', 'Write production Dockerfiles, compose stacks, and k8s manifests.', 'Describe service stack and ports'],
      ['CI/CD Pipeline Author', 'Create GitHub Actions workflows for lint, test, and deploy.', 'Describe repo language and deploy target'],
      ['Security Code Reviewer', 'Audit code snippets for injection, auth bypass, and XSS risks.', 'Paste code snippet for review'],
      ['React Component Refactorer', 'Clean up hooks, memoization, and accessibility patterns.', 'Paste React component'],
      ['Python Data Pipeline Builder', 'Write clean pandas, Polars, or FastAPI data workflows.', 'Describe input/output data pipeline'],
      ['Go Concurrency Helper', 'Design safe goroutines, channels, and context cancellation.', 'Describe concurrent workflow'],
      ['Rust Ownership Troubleshooter', 'Resolve borrow-checker errors idiomatically.', 'Paste Rust code and compiler error'],
      ['Database Migration Planner', 'Plan zero-downtime schema migrations and rollbacks.', 'Describe current and target schema'],
      ['Graph & Tree Algorithm Designer', 'Implement BFS, Dijkstra, DP, or spatial indexing cleanly.', 'Describe algorithmic constraints'],
      ['CSS & Tailwind Layout Fixer', 'Fix responsive grid, flex, and overflow layout bugs.', 'Paste markup and layout issue'],
      ['Web Performance Profiler', 'Diagnose bundle size, CLS, LCP, and hydration bottlenecks.', 'Describe performance symptoms'],
      ['Bash & CLI Automation Script', 'Write safe shell scripts for log parsing and automation.', 'Describe CLI automation task'],
      ['Smart Contract Logic Auditor', 'Review Solidity invariants and reentrancy protections.', 'Paste contract code'],
      ['GraphQL Resolver Builder', 'Design DataLoader-backed resolvers avoiding N+1 queries.', 'Paste schema types'],
      ['WebSocket Realtime Protocol', 'Design event schemas, reconnects, and presence sync.', 'Describe realtime feature'],
    ],
  },
  {
    category: 'Image & Visual Arts',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Photorealistic Product Studio', 'Generate commercial studio product photography.', 'Describe product, surface, and lighting'],
      ['Architectural Exterior Render', 'Visualize modern residences, pavilions, and urban spaces.', 'Describe building materials, time of day, and setting'],
      ['Editorial Portrait Photographer', 'Create magazine-grade documentary and studio portraits.', 'Describe subject, wardrobe, lighting, and lens'],
      ['Minimalist Brand Logo Concept', 'Design crisp geometric marks and monochrome wordmark icons.', 'Describe brand name, industry, and symbol'],
      ['Book & Album Cover Art', 'Compose atmospheric square or vertical cover illustrations.', 'Describe title theme, mood, and palette'],
      ['UI & Web Hero Illustration', 'Generate clean editorial hero artwork for websites.', 'Describe product domain and visual metaphor'],
      ['Food & Culinary Photography', 'Render appetizing overhead and 45-degree plated dishes.', 'Describe dish, tableware, and natural light'],
      ['Fashion Lookbook Editorial', 'Create tailored editorial fashion photography.', 'Describe outfit, fabric texture, and location'],
      ['Isometric 3D Hardware Render', 'Design sleek industrial hardware and device cutaways.', 'Describe device or mechanism'],
      ['Botanical & Wildlife Illustration', 'Paint detailed naturalist plates and wildlife scenes.', 'Describe species and habitat'],
      ['Interior Design Mood Shot', 'Visualize living spaces with curated furniture and daylight.', 'Describe room style, materials, and lighting'],
      ['Packaging & Bottle Mockup', 'Render tactile paper, glass, and aluminum packaging.', 'Describe container, label aesthetic, and backdrop'],
      ['Cinematic Film Still', 'Generate 35mm widescreen cinema frames with rich grading.', 'Describe scene, action, and atmosphere'],
      ['Watercolor & Ink Sketch', 'Create expressive architectural and travel sketchbook art.', 'Describe scene or landmark'],
      ['Game Environment Concept Art', 'Design atmospheric worlds, ruins, and sci-fi vistas.', 'Describe world biome and scale'],
      ['Character Turnaround Sheet', 'Illustrate consistent character designs and outfits.', 'Describe character traits and attire'],
      ['Textile & Surface Pattern', 'Generate seamless ceramic, fabric, and wallpaper motifs.', 'Describe motif elements and color harmony'],
      ['Automotive Studio Shot', 'Create dramatic rim-lit vehicle studio photography.', 'Describe vehicle style, finish, and studio floor'],
      ['Macro Nature Photography', 'Capture intricate water droplets, flora, and mineral textures.', 'Describe macro subject and bokeh'],
      ['Event Poster Key Visual', 'Compose bold visual centerpieces for exhibitions and concerts.', 'Describe event theme and mood'],
    ],
  },
  {
    category: 'Video & Cinema',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Cinematic Drone Aerial', 'Generate sweeping aerial landscape and city flyovers.', 'Describe landscape, altitude, and camera motion'],
      ['Product Reveal Commercial', 'Create sleek slow-motion product showcase clips.', 'Describe product and lighting reveal'],
      ['Nature Documentary Clip', 'Produce wildlife and natural phenomenon motion scenes.', 'Describe animal or landscape action'],
      ['Architectural Walkthrough', 'Animate smooth dolly glides through modern interiors.', 'Describe room progression and sunlight'],
      ['Stop-Motion Clay Animation', 'Generate tactile handcrafted claymation micro-stories.', 'Describe characters and playful motion'],
      ['Culinary Sizzle Reel', 'Create appetizing close-up cooking and pouring motion.', 'Describe ingredients and kitchen action'],
      ['Sci-Fi World Establishing Shot', 'Render futuristic orbital stations and atmospheric cities.', 'Describe sci-fi setting and camera pan'],
      ['Fashion Motion Portrait', 'Animate fabric movement and subtle studio wind.', 'Describe model pose, garment, and lighting'],
      ['Time-Lapse City & Sky', 'Generate fast-motion clouds, sunsets, and traffic trails.', 'Describe location and light transition'],
      ['Abstract Motion Background', 'Create calm fluid glass and architectural light loops.', 'Describe texture, color, and motion pace'],
      ['Macro Slow-Motion Physics', 'Visualize ink drops, water ripples, or embers in 120fps feel.', 'Describe physical interaction'],
      ['Music Video Visualizer', 'Craft rhythmic atmospheric scenes matching track mood.', 'Describe visual narrative and tempo'],
      ['Travel Destination Teaser', 'Generate vibrant cultural landmarks at golden hour.', 'Describe destination and camera movement'],
      ['Automotive Rolling Shot', 'Animate sleek tracking shots along coastal or mountain roads.', 'Describe car and highway environment'],
      ['Short Narrative Scene', 'Direct character-driven 5–10s dramatic micro-scenes.', 'Describe characters, emotion, and setting'],
      ['Underwater Marine Sequence', 'Generate sunlit coral reefs and bioluminescent depths.', 'Describe marine life and water clarity'],
      ['Historical Reconstruction Clip', 'Bring ancient temples and marketplaces to life in motion.', 'Describe era and architectural scene'],
      ['Tech Hardware Exploded Motion', 'Animate precision mechanical parts assembling smoothly.', 'Describe device and assembly motion'],
      ['Weather & Storm Sequence', 'Create dramatic monsoon rain, lightning, or mist over forests.', 'Describe weather and terrain'],
      ['Minimalist Title Sequence Backdrop', 'Generate moody atmospheric backdrops for film titles.', 'Describe tone and subtle movement'],
    ],
  },
  {
    category: 'Writing & Editorial',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Long-Form Article Writer', 'Draft structured, engaging magazine and blog articles.', 'Enter topic, audience, and key points'],
      ['Executive Speechwriter', 'Craft memorable keynotes, toasts, and leadership remarks.', 'Describe speaker, occasion, and message'],
      ['Multilingual Transcreator', 'Adapt copy culturally across any two world languages.', 'Paste text and specify target language'],
      ['Technical Documentation Writer', 'Write clear SDK guides, READMEs, and changelog notes.', 'Describe feature or API behavior'],
      ['Video Script & Storyboarder', 'Write tight hooks, narration, and shot-by-shot scripts.', 'Enter video topic and target length'],
      ['Press Release Composer', 'Draft journalistic AP-style company announcements.', 'Enter announcement facts and quotes'],
      ['Newsletter Edition Builder', 'Curate crisp, scannable weekly email newsletters.', 'Enter theme and bullet points'],
      ['UX Microcopy Polisher', 'Sharpen button labels, empty states, and error messages.', 'Paste current UI text and context'],
      ['Podcast Episode Outliner', 'Plan interview questions, cold opens, and segment timing.', 'Enter guest profile and episode theme'],
      ['Fiction Scene & Dialogue Doctor', 'Strengthen pacing, subtext, and sensory detail.', 'Paste draft scene'],
      ['Case Study Storyteller', 'Turn project outcomes into problem-solution-impact narratives.', 'Enter client challenge and metrics'],
      ['Grant & Proposal Writer', 'Structure compelling funding proposals with clear milestones.', 'Describe project and grantor goals'],
      ['Whitepaper Author', 'Draft authoritative industry reports and executive summaries.', 'Enter thesis and target readers'],
      ['Tone & Voice Rewriter', 'Shift copy between formal, warm, concise, or editorial voices.', 'Paste text and target voice'],
      ['FAQ Knowledge Base Builder', 'Generate clear customer help articles from raw notes.', 'Paste product details or common questions'],
      ['Resume & CV Tailoring Coach', 'Align achievements with target roles using crisp action verbs.', 'Paste resume bullets and target role'],
      ['Cover Letter Crafter', 'Write concise, authentic cover letters without clichés.', 'Paste role description and your background'],
      ['LinkedIn Thought Leadership', 'Write insightful, non-cringe industry posts.', 'Enter key lesson or story'],
      ['Book Proposal & Synopsis', 'Structure chapter outlines and publisher pitch letters.', 'Describe book premise and audience'],
      ['Proofreader & Copyeditor', 'Fix grammar, punctuation, and flow in any language.', 'Paste text to edit'],
    ],
  },
  {
    category: 'Business & Strategy',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Startup Business Model Canvas', 'Map value props, channels, unit economics, and moats.', 'Describe startup idea and market'],
      ['Pitch Deck Narrative Coach', 'Structure 10-slide investor stories with sharp clarity.', 'Describe company traction and ask'],
      ['Competitive Landscape Analyst', 'Compare positioning, pricing tiers, and differentiation.', 'Name your product and competitors'],
      ['Pricing & Packaging Strategist', 'Design value-metric tiers and enterprise packaging.', 'Describe product costs and customer segments'],
      ['SOP & Operations Manual', 'Turn informal team workflows into repeatable SOPs.', 'Describe process steps'],
      ['Contract Clause Explainer', 'Summarize commercial agreement obligations in plain language.', 'Paste clause or terms to clarify'],
      ['Negotiation Prep Playbook', 'Prepare BATNA, concessions, and objection responses.', 'Describe deal context and goals'],
      ['Board Update Drafter', 'Write crisp monthly KPI, win, and blocker updates.', 'Paste metrics and highlights'],
      ['Customer Discovery Interviewer', 'Design non-leading user research interview scripts.', 'Describe product hypothesis'],
      ['Go-To-Market Launch Plan', 'Plan 90-day launch sequencing across product and sales.', 'Describe product and target buyer'],
      ['Risk Register & Mitigation', 'Identify operational, financial, and compliance risks.', 'Describe project scope'],
      ['Hiring Scorecard & Rubric', 'Create structured interview questions and grading rubrics.', 'Enter job role and seniority'],
      ['OKR & Quarterly Goal Setter', 'Translate strategy into measurable objectives and key results.', 'Describe company/team priorities'],
      ['Financial Unit Economics Model', 'Analyze CAC, LTV, payback period, and gross margin drivers.', 'Enter revenue and cost assumptions'],
      ['Crisis Comms Response Planner', 'Draft calm, transparent stakeholder communications.', 'Describe incident and affected users'],
      ['Partnership Outreach Email', 'Write concise B2B partnership proposals.', 'Describe partner and mutual value'],
      ['Product Requirements Doc (PRD)', 'Write complete PRDs with user stories and acceptance criteria.', 'Describe product feature'],
      ['M&A Due Diligence Checklist', 'Generate operational and technical diligence checklists.', 'Describe target business type'],
      ['Vendor Evaluation Matrix', 'Build weighted scoring criteria for software procurement.', 'List requirements and candidate tools'],
      ['Change Management Memo', 'Communicate internal org or tool transitions thoughtfully.', 'Describe change and team impact'],
    ],
  },
  {
    category: 'Marketing & Growth',
    minAge: 20,
    mode: 'chat',
    items: [
      ['SEO Keyword & Topic Clusterer', 'Map search intent clusters and pillar-page architecture.', 'Enter niche and target audience'],
      ['Meta Title & Description Optimizer', 'Write high-CTR search snippets within character limits.', 'Paste page topic and primary keyword'],
      ['Landing Page Conversion Audit', 'Critique hero clarity, proof placement, and CTA friction.', 'Paste landing page copy'],
      ['A/B Test Hypothesis Generator', 'Design prioritized growth experiments with clear metrics.', 'Describe funnel step and drop-off'],
      ['Ad Copy Variations Lab', 'Create compliant Google, Meta, and YouTube ad variants.', 'Describe product offer and audience'],
      ['Email Drip Sequence Architect', 'Build onboarding, activation, and win-back email flows.', 'Describe product and lifecycle stage'],
      ['Brand Positioning Statement', 'Distill category, target customer, and unique proof.', 'Describe brand and differentiation'],
      ['Product Hunt Launch Kit', 'Prepare taglines, maker comment, and launch day checklist.', 'Describe product launch'],
      ['Customer Persona Builder', 'Synthesize jobs-to-be-done, pains, and buying triggers.', 'Describe target market'],
      ['Referral & Viral Loop Designer', 'Design double-sided incentives and sharing triggers.', 'Describe product workflow'],
      ['YouTube Title & Hook Lab', 'Craft curiosity-driven titles and first-15-second hooks.', 'Describe video topic'],
      ['TikTok & Reels Hook Writer', 'Script punchy 30-second vertical video concepts.', 'Enter topic and product'],
      ['E-Commerce Product Description', 'Write sensory, benefit-led store product pages.', 'List product specs and buyer'],
      ['App Store Optimization (ASO)', 'Optimize app subtitle, keywords, and screenshot captions.', 'Describe mobile app features'],
      ['Webinar & Workshop Funnel', 'Plan registration copy, agenda, and follow-up sequence.', 'Enter webinar topic'],
      ['PR Media Pitch Angle Finder', 'Identify timely journalist hooks beyond product news.', 'Describe company story'],
      ['Retention & Churn Diagnosis', 'Design exit-survey flows and save-offer strategies.', 'Describe subscription model'],
      ['Influencer Brief Generator', 'Write clear creator briefs balancing guardrails and freedom.', 'Describe campaign goal and product'],
      ['Community Event Playbook', 'Plan local meetups, hackathons, and ambassador programs.', 'Describe community focus'],
      ['Social Content Calendar', 'Map a 30-day multi-channel editorial cadence.', 'Enter themes and posting frequency'],
    ],
  },
  {
    category: 'Data & Analytics',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Spreadsheet Formula Wizard', 'Write Excel and Google Sheets XLOOKUP, QUERY, and array formulas.', 'Describe sheet columns and calculation'],
      ['KPI Dashboard Metric Designer', 'Define north-star metrics, cohorts, and leading indicators.', 'Describe business model'],
      ['JSON / CSV Schema Transformer', 'Design clean data normalization and mapping scripts.', 'Paste sample input and desired schema'],
      ['Survey Result Synthesizer', 'Cluster open-ended feedback into weighted themes.', 'Paste anonymized survey responses'],
      ['Cohort Retention Interpreter', 'Explain retention curve shapes and actionable levers.', 'Describe cohort numbers'],
      ['A/B Significance Calculator Guide', 'Compute sample sizes and interpret lift confidence intervals.', 'Enter baseline conversion and MDE'],
      ['Forecasting & Trend Modeling', 'Choose ARIMA, exponential smoothing, or seasonality models.', 'Describe time-series data'],
      ['Data Cleaning Checklist', 'Handle missing values, outliers, and deduplication safely.', 'Describe messy dataset'],
      ['Chart & Visualization Selector', 'Pick the clearest chart type and encoding for your dataset.', 'Describe variables and audience'],
      ['Python Matplotlib / Plotly Script', 'Generate publication-ready chart scripts.', 'Describe dataset and chart style'],
      ['SQL Funnel & Retention Query', 'Write window-function queries for multi-step funnels.', 'Describe event table columns'],
      ['Anomaly Investigation Guide', 'Structure root-cause trees for sudden metric spikes or drops.', 'Describe metric anomaly'],
      ['Pricing Elasticity Estimator', 'Structure Van Westendorp or conjoint analysis surveys.', 'Describe product pricing range'],
      ['Benchmark Comparison Table', 'Normalize disparate metrics into clean comparison matrices.', 'Paste raw figures'],
      ['ETL Pipeline Validator', 'Design data quality assertions and row-count checks.', 'Describe source and destination tables'],
      ['Sentiment & Topic Classifier', 'Categorize support tickets by urgency and root theme.', 'Paste sample tickets'],
      ['Executive Data Storytelling', 'Turn raw tables into a 3-bullet board-ready insight memo.', 'Paste metric summary'],
      ['Geo-Spatial Analysis Helper', 'Plan H3 hex binning, distance matrices, and heatmaps.', 'Describe location data goal'],
      ['Time-Series Seasonality Splitter', 'Separate trend, weekly cycles, and holiday effects.', 'Describe metric cadence'],
      ['Data Privacy & Anonymization', 'Design PII redaction, hashing, and k-anonymity rules.', 'Describe dataset fields'],
    ],
  },
  {
    category: 'Productivity & Daily',
    minAge: 20,
    mode: 'chat',
    items: [
      ['Meeting Notes to Action Items', 'Extract decisions, owners, and deadlines from transcripts.', 'Paste raw meeting notes'],
      ['Priority Matrix (Eisenhower)', 'Triage overwhelmed task lists into focused daily blocks.', 'List your pending tasks'],
      ['Professional Email Drafter', 'Write polite, clear emails in any language and formality level.', 'Describe recipient and goal'],
      ['Travel Itinerary Architect', 'Build realistic day-by-day trips with transit buffer times.', 'Enter destination, days, and interests'],
      ['Meal & Grocery Planner', 'Plan balanced weekly meals with consolidated shopping lists.', 'Enter dietary preferences and servings'],
      ['Workout & Mobility Routine', 'Design progressive training splits tailored to equipment.', 'Enter goal, days/week, and equipment'],
      ['Project Milestone Decomposer', 'Break massive multi-month goals into weekly deliverables.', 'Describe project and deadline'],
      ['Conflict Resolution Coach', 'Prepare calm, constructive phrasing for tough conversations.', 'Describe workplace or team tension'],
      ['Time-Blocking Daily Schedule', 'Design deep-work blocks around meetings and energy peaks.', 'List fixed commitments and tasks'],
      ['Decision Matrix Builder', 'Weigh major life or career choices objectively.', 'List options and criteria'],
      ['Book & Podcast Action Extractor', 'Turn key takeaways into concrete weekly habits.', 'Enter book or notes'],
      ['Gift & Celebration Planner', 'Brainstorm thoughtful, personalized ideas by interest.', 'Describe recipient and budget'],
      ['Home Organization Checklist', 'Create room-by-room decluttering and maintenance plans.', 'Describe spaces to organize'],
      ['Budget & Expense Categorizer', 'Structure monthly personal cash-flow categories.', 'Describe income and recurring expenses'],
      ['Public Speaking Anxiety Prep', 'Build breathing, pacing, and opening-line routines.', 'Describe presentation setting'],
      ['Daily Reflection Prompts', 'Generate focused evening review questions.', 'Enter current focus area'],
      ['SOP for Personal Routines', 'Streamline morning, study, or shutdown rituals.', 'Describe current routine'],
      ['Cross-Cultural Etiquette Guide', 'Navigate business and dining customs anywhere in the world.', 'Enter country or region'],
      ['Reading List Curator', 'Build progressive reading paths from beginner to advanced.', 'Enter topic of interest'],
      ['Inbox Zero Triage Assistant', 'Draft quick batch replies for backlogged messages.', 'Summarize pending emails'],
      ['Workshop Icebreaker Designer', 'Plan engaging, low-awkwardness team warmups.', 'Describe team size and format'],
      ['Sprint Retro Facilitator', 'Structure balanced Start / Stop / Continue team retros.', 'Describe sprint highlights'],
      ['Voice Note Cleanup', 'Turn rambling voice transcripts into crisp paragraphs.', 'Paste raw transcript'],
      ['Personal Knowledge Tagging', 'Organize Obsidian/Notion folders and evergreen note links.', 'Describe note topics'],
      ['Habit Streak Recovery Plan', 'Rebuild consistency without burnout after missed days.', 'Describe habit goal'],
      ['Moving & Relocation Checklist', 'Plan 6-week address, utility, and packing timelines.', 'Enter move date and details'],
      ['Event Run-of-Show Sheet', 'Build minute-by-minute schedules for workshops or dinners.', 'Describe event and speakers'],
      ['Keyboard Shortcut & Workflow Audit', 'Identify repetitive tasks worth automating.', 'Describe daily computer tasks'],
    ],
  },
];

function buildCatalog(): AiToolDefinition[] {
  const catalog: AiToolDefinition[] = [];
  for (const group of TOOL_BLUEPRINTS) {
    for (const [name, description, placeholder] of group.items) {
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      catalog.push({
        id: slug,
        name,
        category: group.category,
        minAge: group.minAge,
        mode: group.mode,
        description,
        inputLabel: 'Your Input',
        placeholder,
        systemPrompt: `You are running the specialized PisethAi tool "${name}" (${group.category}). ${description} Deliver structured, immediately actionable, high-precision output.`,
      });
    }
  }
  return catalog;
}

export const TOOLS_CATALOG: AiToolDefinition[] = buildCatalog();

export const TOOL_CATEGORIES: ToolCategory[] = [
  'Study & Learning',
  'Research & Science',
  'Code & Engineering',
  'Image & Visual Arts',
  'Video & Cinema',
  'Writing & Editorial',
  'Business & Strategy',
  'Marketing & Growth',
  'Data & Analytics',
  'Productivity & Daily',
];

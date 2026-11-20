# ShunopsAI Core Engineering & Model Governance Invariants

## 1. AI Model Selection & Quota Guardrails
- **Banned for Code Debugging & Auditing:**
  - NEVER use `flash-lite` models (`gemini-2-flash-lite`, `gemini-2.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`) for debugging, code reviews, or security patches — they lack the reasoning capacity for reliable AST evaluation.
  - NEVER use `gemini-2.5-flash` for debugging.
  - NEVER configure models showing `0 / 0` or exhausted quota in AI Studio (e.g. `gemini-2-flash`, `gemini-2.5-pro`, `gemini-3.1-pro`).
- **Verified Active Gemini Flash Models (Active 1/5 Quota):**
  - Always select from:
    1. `gemini-3.8-flash` (Primary Active Flash Backbone)
    2. `gemini-3.6-flash` (Active Secondary Flash Fallback)
    3. `gemini-3-flash-preview` (Active Tertiary Flash Fallback)
  - Always rotate keys across the `GEMINI_KEYS` pool (up to 34 keys) with exponential backoff on 429/503 spikes.
- **Heavyweight Reasoning & AST Debugging Backbones:**
  - Groq LPUs: `openai/gpt-oss-120b` (120-Billion parameter reasoning model for deep AST code analysis and security auditing) and `qwen/qwen3.8-27b`.
  - OpenRouter Heavyweights: `nvidia/nemotron-3-ultra-550b-a55b:free`, `meta-llama/llama-3.3-70b-instruct:free`, `cohere/north-mini-code:free`.

## 2. Dual-Model Consensus Invariant (PRs & Code Alerts)
- **Zero Single-Model Merges:** No Pull Request can be approved or merged by a single AI agent alone.
- **Protocol:**
  - **Round 1 (Proposer):** Active Gemini Flash (`gemini-3.8-flash` / `gemini-3.6-flash` / `gemini-3-flash-preview`) analyzes the diff/alert and proposes the patch/verdict with technical rationale.
  - **Round 2 (Auditor):** Groq `openai/gpt-oss-120b` cross-audits the proposal, checking for hidden vulnerabilities, injection vectors, syntax breaks, or regressions.
  - **Consensus Lock:** Only unanimous approval allows merging.
- **Verification Rule:** Every code remediation must pass `npm run typecheck` (`tsc --noEmit`) before git commit and push.

## 3. Multi-Provider Fallback Cascade Rule
- Anywhere AI inference is invoked (`agent.ts`, `consensus.ts`, `video.ts`, `cloudflare-ai.ts`), a single model failure (404, 429, 503) must never crash the operation.
- Always cascade through the ordered chain:
  `Active Gemini Key Pool` -> `Groq LPUs (120B / 27B)` -> `OpenRouter High-Capacity (550B / 70B / Free Router)`.

## 4. Autonomous Proactive Code Healing
- Do not wait for external bots or GitHub alert webhooks to fix repository flaws.
- `src/tools/autonomous-repo-auditor.ts` must proactively scan and auto-heal:
  1. Insecure randomness (`Math.random` in auth/token/ID contexts -> `crypto.randomInt`)
  2. Command injection (`execSync` with template strings -> `execFileSync` argv arrays)
  3. Sensitive clear-text logging (unredacted tokens, keys, passwords, or raw `err.message`)
  4. Hardcoded filesystem paths
- Support multi-repository healing via `AUTONOMOUS_TARGET_REPOS`.

## 5. Smart Quota Guardrails & Duplicate Run Throttling
- When a target repository has no new commits, `autonomous-repo-auditor.ts` runs at most 2 consecutive 12-hour cycles on the exact same commit SHA for double verification.
- On run 3 and beyond, if the commit SHA is unchanged, it skips all LLM inference calls to conserve model quotas.
- As soon as a new commit is detected (pushed by user, bot, or PR merge), the audit cycle automatically resets to run 1.
- Capped flaw remediation: maximum 5 flaws per audit run to prevent token bursts.
- State persistence: distributed OCI Redis (`REDIS_URL` / `REDIS_HOST`) across cloud runners with local `.auditor-state.json` fallback.

## 6. Multi-Service API Key Pool Anti-Contention Invariant
- **Shared Key Permutation Rule:** Multiple services (`SaralGati`, `AI Predictor`, `AI Damage Inspector Pro`, `Flow State`, `ShunopsAI`) sharing the master `GEMINI_KEYS` / `GEMINI_API_KEY` pool must NEVER use identical key ordering.
- **Startup Offset Initialization:** Each service environment must initialize a randomized startup offset (or cryptographic permutation) ONCE at process/module launch so that separate services and runner instances start at different initial pool indices.
- **Zero-Latency Hot-Path Invariant:** On live user/elder query paths, NEVER execute per-request array shuffling, sorting, or cloning. Selection must strictly be $O(1)$ round-robin pointer advancement (`roundRobinIndex = (roundRobinIndex + 1) % keys.length`) to preserve sub-second response times.
- **Bounded Retries on 429:** When a key encounters a 429 rate-limit, advance the pointer to the next key in the pool immediately. Limit in-request key retries to at most 1–2 attempts before model fallback to prevent latency spikes.
- **Universal Key-Alias Resolution:** All services must uniformly support `process.env.GEMINI_KEYS || process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY` to guarantee 34-key pool interoperability across GitHub Actions, Cloud Run, and local environments.


## 7. Operational Cadence & Autonomous Sentinel Schedule
- Standard operational frequency across GitHub Actions (`ops.yml`), n8n orchestrator triggers, and sentinel health audits is strictly **12 hours** (`0 */12 * * *`).
- The duplicate commit SHA verification ceiling in `autonomous-repo-auditor.ts` is calibrated to 2 consecutive 12-hour cycles before skipping LLM inference.

## 8. Clear-Text Logging & CodeQL Sanitization
- Never pass raw API responses, error objects with stack traces, or external payloads (`rawAlert`, `data.result`, `healReport`) directly into `console.log` or logging formatters.
- Always redact sensitive variables with `[REDACTED]` or extract safe primitive strings to avoid GitHub CodeQL `js/clear-text-logging` alerts.

## 9. Multi-Tenant SaaS Auth, Registration & Account Linking Invariants
- **Strict Server-Side HTML Sanitization (Anti-XSS):**
  - Never interpolate raw user inputs (`username`, display names, emails) into server-rendered HTML template strings. Always pass through `escapeHtml()` escaping `&`, `<`, `>`, `"`, `'`.
- **Google OAuth Audience & Verification Lock:**
  - On Google ID token authentication, ALWAYS verify `googleData.aud === GOOGLE_CLIENT_ID` (never accept tokens minted for foreign OAuth client IDs) and ensure `email_verified === true`.
- **Canonical Multi-Provider Account Linking:**
  - When a user signs in via OAuth (Google/GitHub) with a verified email matching an existing account, link the OAuth ID into the existing user record rather than throwing duplicate errors or creating orphaned duplicate accounts.
- **Hashed Session Tokens at Rest:**
  - Session tokens stored in database tables (`shunops_sessions.token`) must ALWAYS be stored as cryptographic hashes (`SHA-256`) rather than plaintext cookies. A read-only database leak must never grant session hijacking.
- **OTP Replay Elimination & Strict Zero-Replay:**
  - One-Time Passwords (OTPs) must burn immediately upon first successful verification. Never provide grace periods or "recently used" replay windows where a consumed code remains valid.
- **Account Enumeration Prevention:**
  - Authentication and OTP endpoints (`/api/auth/email-otp/send`, `/api/auth/send-otp`) must return uniform success responses ("If an account exists, a code was sent") rather than distinct 404 vs 409 responses that reveal whether an email exists.
- **Edge Proxy IP Resolution (Anti-Spoofing):**
  - Never extract client IP via `x-forwarded-for.split(",")[0]` (which is client-controlled). Always read `CF-Connecting-IP` or the LAST hop appended by trusted reverse proxies / Google Cloud Run (`parts[parts.length - 1]`).
- **BYOK Isolation & Quota Drain Protection:**
  - When request-scoped BYOK keys (`x-groq-key`, `x-gemini-key`) are provided, validate format patterns strictly (`gsk_...`, `AIzaSy...`). When BYOK overrides are set, NEVER fall back to server owner pool keys if the user's key fails.
- **Constant-Time Crypto Checks:**
  - All HMAC challenges and signature comparisons must strictly use `crypto.timingSafeEqual` over buffers to prevent timing side-channel attacks.

## 10. Meta-Agent Principle: Empower ShunopsAI First (No Direct Manual Bypasses)
- **Zero Direct Manual Remediation:**
  - When an operational failure, external cloud incident (Kaggle GPU, Google Cloud Run, OCI Redis, Cloudflare Edge Worker), or pipeline failure occurs, NEVER manually patch or re-run the failed resource in isolation as an assistant.
- **Four-Step Autonomous Empowerment Protocol:**
  1. **Audit the Autonomous Blindspot:** First investigate why ShunopsAI's Sentinel (`check*Health`) or Auto-Healer (`heal*`) failed to catch or resolve the issue (e.g. shallow API checks without deep kernel inspection, missing log analysis, or placebo auto-heal handlers).
  2. **Architect Resilient Multi-Tier Fallbacks:** Patch the underlying system with robust degradation tiers (e.g., Primary Google Cloud TTS (Neural2) -> Secondary Edge-TTS with 3 retries -> Fail-Fast Abort to prevent rendering mute videos) so transient cloud blocks never waste GPU quota on broken jobs.
  3. **Equip Sentinel & Auto-Healer:** Upgrade ShunopsAI's Sentinel to detect degraded sub-statuses (`KernelWorkerStatus.ERROR`) and empower `autoHealService` / `heal*` to inspect logs, apply patches, and re-dispatch failed tasks autonomously.
  4. **Execute Through ShunopsAI:** Trigger the remediation through ShunopsAI's own autonomous tools (`npm run agent`, `sentinel-cron.ts`, or `autoHealService`) so the platform self-heals and validates its own autonomous loop.

## 11. Constructive Editorial Governance & Non-Partisan Content Invariant
- **Strictly Banned Content (Zero Aggressive Politics & Zero Bashing):**
  - NEVER generate topics, scripts, or videos centered on controversial politics, election fights, party clashes, or communal debates.
  - STRICTLY ZERO condemnation ("ninda"), fault-finding ("kamiyan"), accusations, corruption exposes, roasts, or attacks on any politician, political party, leader, or government.
- **Constructive Governance & Good Work Permitted:**
  - Videos MAY cover positive news and genuine achievements of politicians, ministries, or governments (e.g., mega infrastructure projects, successful welfare schemes, economic milestones, public health access, clean energy transitions, space missions, semiconductor fabs).
  - When covering such achievements, focus strictly on the engineering facts, implementation scale, and tangible public benefits in an objective, inspiring documentary tone. NEVER attack critics, rivals, or opposition parties.
- **Core Priority Domains:**
  - High-value knowledge domains must remain primary: Science, Space exploration, Deep Ocean / Nature, Technology / AI breakthroughs, Engineering marvels, History, and Inspiring Sports achievements.

## 12. Autonomous Video Production Quality & Aesthetic Invariants
- **Mandatory Character Visual Bible & 100% Actor DNA Lock:**
  - Every recurring character across any storyline, educational chapter, or historical dramatization must have a fixed, explicit Character Visual DNA established in research (exact age, facial structure, skin tone, hairstyle, facial hair, eyewear, signature period garments and fabrics).
  - Every scene visual prompt featuring the character MUST strictly prepend their exact DNA descriptor verbatim to ensure unbroken cross-shot model consistency.
  - STRICTLY FORBIDDEN: Introducing random unrelated characters, unscripted magazine readers, modern crowd extras, or shifting ethnicities across scene cuts.
- **Tone, Emotion & Period Setting Calibration:**
  - Visuals must strictly match the emotional tone and historical setting of the story or topic.
  - STRICTLY FORBIDDEN: Grotesque, violent, or horror depictions in lighthearted, educational, or satirical contexts (e.g. comic head-adjustments must never be depicted as choking, strangling, or physical distress).
  - Indoor settings must strictly match the authentic historical period and location (e.g. cozy Victorian parlors with dark wainscoting and brass bellows cameras; never modern industrial airplane hangars or empty warehouses).
- **Zero-Diffusion Text Rule (Elimination of Corrupt/Gibberish AI Glyphs):**
  - DiT and Diffusion models must NEVER be instructed to generate readable text, bulleted study cards, presentation slides, or infographic charts directly in diffusion latents.
  - Educational takeaways and summary chapters must be depicted exclusively through text-free cinematic visual metaphors (e.g., antique study desk with vintage leather-bound book, brass reading lamp, and fountain pen) with clean typography composited via 2D subtitle/motion graphics overlays in post-production.
- **Anti-Morphing Standard (Linear Blend vs MCI):**
  - Video interpolation in rendering pipelines must strictly employ linear frame blending (`minterpolate=mi_mode=blend`) rather than optical-flow block matching (`mi_mode=mci`), eliminating warped anatomy, melting skin, and distorted hands across adjacent frames.
  - Visual prompts for character dialogue must mandate locked static tripod camera framing, subtle natural breathing, and still hands to avoid complex hand-to-face interaction artifacts.
- **Calm Cinematic Camera Velocity & Anti-Hyperkinetic Invariant:**
  - Diffusion models (Wan2.1, AnimateDiff) must NEVER be instructed with hyper-kinetic motion commands like `"dynamic sweeping pan"`, `"kinetic forward push-in"`, `"continuous optical motion"`, or `"orbital tracking"`. Such phrasing induces dizzying high-velocity motion blur ("train window" effect).
  - All scene shot prompts must prioritize calm, grounded documentary grammar: locked tripod framing with subtle natural environmental drift, slow 1.01x forward drift on track, or gentle steadicam glide.
  - Video negative prompts must strictly enforce: `"fast camera, rapid panning, whip-pan, fast zoom, rushing camera, frantic motion, dizzying movement, camera shake"`.
  - OpenCV Ken Burns fallback zoom must strictly employ subtle documentary scaling ($\leq 1.8\%$, `scale = 1.018`), strictly eliminating jarring 8% snap-zooms.
- **Mathematical Outro Hold & Fade Timing Invariant:**
  - Videos must NEVER begin fading to black or attenuating narration audio while speech is still playing.
  - The fade-out must strictly be calculated from the conclusion of dialogue:
    `fade_start = speech_end_time + 2.0s` with a 1.0s fade duration.
  - The final scene visual and background music must hold at 100% brightness and full volume for a full 2.0 seconds AFTER the last spoken word ends before executing a 1.0s cinematic fade-out to black.

## 13. Principle of Semantic Intelligence over Brittle Hardcoding (No Hardcoded Topic Checks)
- **Zero Narrow Regex/Switch-Case Hardcoding:**
  - NEVER solve generative AI domain/topic defects with narrow, brittle hardcoded conditions (e.g. `if (topic.includes("cricket")) ... else if (topic.includes("airport"))`).
  - Hardcoded checks fail on the very next unseen topic (Formula 1, Deep Sea, Robotics, Ancient Rome, Space Telescopes).
- **Two-Phase Intelligent Synthesis Protocol:**
  - Always design systems to be fundamentally semantic, dynamically adaptive, and universally generalized.
  - Prior to generation or rendering, use LLM reasoning (Active Gemini Flash key pool with multi-provider fallbacks) to dynamically synthesize a bespoke domain/topic schema (such as `VisualBible` with `realWorldGrounding`, `organicSettings`, `latentTrapsToBan`, `characterGrammar`, `zeroTextRules`, and `soundscapeProfile`).
  - Downstream execution runners (Python GPU kernels, renderers, agents) must consume and apply this dynamically synthesized metadata directly, guaranteeing unbroken high-fidelity execution across any arbitrary real-world subject.

## 14. Real-Time Event Grounding & Pre-Generation Web Research Invariant
- **Mandatory Live Search on Real-World Entity Prompts:**
  - Whenever a topic relates to live/ongoing domains (Sports matchups, Tournaments, Breaking News, Tech Announcements, Geopolitics, or Entity battles like "Team A vs Team B"):
  - The pipeline must **NEVER** generate a script purely from LLM parametric memory.
  - It must strictly execute a real-time web search (e.g., via `executeWebSearch` grounded against the current system date) prior to script synthesis to discover breaking match results, real-world scores, tournament standings, and verified milestones.
- **Explicit Disambiguation between History vs Breaking Events:**
  - If a recent event (within the last 7–14 days) exists for the topic, the generator MUST center the script and Visual Bible on the fresh real-world event (with exact scores, venues, key players, and record milestones) rather than generic historical retrospectives, unless the prompt explicitly specifies "History of..." or "All-time retrospective".
- **Zero Late Search Anti-Pattern:**
  - Never search for event details after generation or rendering is complete. All grounding facts must be injected into the script context *before* the first scene or narration line is drafted.
- **Strict Zero Live / In-Progress Match Rule (Mandatory Concluded Milestone Invariant):**
  - The pipeline must **NEVER** generate a script or video for a sports match that is currently LIVE, ONGOING, or IN PROGRESS.
  - A sports match MUST be 100% finished, concluded, and officially decided with a final winner, full-time/final scorecard, and permanent result.
  - If web search or trend context indicates the match is currently underway (e.g. "live score", "in progress", "currently batting", "stumps day 1", "innings break", "toss won"), the pipeline must NEVER draft an unverified or speculative conclusion.
  - Only completed matches with definitive historical or breaking milestones qualify for video generation.

## 15. Gemini TTS Engine API Routing Invariant (Cloud TTS vs Gemini Enterprise API)
- **Strict Endpoint Separation:**
  - `gemini-3.8-flash-tts` and `gemini-3.8-flash-lite-tts` (including voice design and voice replication) are available in Preview **ONLY through the Gemini Enterprise / Developer API** (`generativelanguage.googleapis.com` using `responseModalities: ["AUDIO"]`).
  - They are **NOT available through the Cloud Text-to-Speech API** (`texttospeech.googleapis.com`).
  - NEVER pass `gemini-3.8-flash-tts` to `texttospeech.googleapis.com` payloads (doing so results in immediate 400/404 errors).
- **Canonical API Routing Architecture:**
  - **Cloud Text-to-Speech API (`src/tools/gcp-tts.ts`):** Synthesizes via `gemini-3.1-flash-tts-preview` (with `{ prompt, text }` parameter separation), Google Cloud Chirp 3 HD (`hi-IN-Chirp3-HD-Aoede` / `Fenrir`), and Neural2.
  - **Gemini Enterprise / Developer API (`src/tools/gemini-tts.ts`):** Synthesizes via `gemini-3.8-flash-tts` and `gemini-3.8-flash-lite-tts` across the 34-key `GEMINI_KEYS` pool with $O(1)$ round-robin pointer advancement and 60-second key cooldown maps.

## 16. Principle of Delta Remediation & Surgical Re-Execution (Zero Redundant Upstream Re-Generation)
- **Zero Full-Pipeline Restarts on Downstream/Kernel Defects:**
  - When an operational defect, missing library (e.g., `ftfy`), runtime script error, or single-scene defect occurs on an existing job:
  - NEVER re-trigger the entire generative pipeline from scratch (do NOT re-run chapter/topic research, re-draft scripts, re-synthesize TTS audio, or re-generate all keyframes).
- **Strict Preservation of Verified Assets:**
  - All verified upstream artifacts (`jobs/<id>/dataset/audio/*.mp3`, `dataset/images/*.png`, `dataset/script.json`) already produced for that topic MUST remain locked and reused verbatim.
- **Surgical Delta Execution:**
  - Remediate ONLY the undesired or defective layer:
    1. If the defect is in GPU runner execution: patch `render.py` and push a new kernel version via `kaggle kernels push -p jobs/<id>/kernel`.
    2. If a single scene image is flawed: re-generate exclusively that specific scene's keyframe, leaving the remaining $N-1$ keyframes and all audio untouched.
- **Quota, Latency & Consistency Guardrail:**
  - Prevents quota exhaustion across Gemini LLM, Gemini-TTS, and Cloudflare Workers AI pools while ensuring deterministic consistency across identical runs.

## 17. Prohibition of Placebo Buzzwords & Imaginary Model Claims (Zero-Hype Prompting)
- **Strict Elimination of Fake Resolution Tokens:**
  - Diffusion models (FLUX.1-schnell, SDXL, Wan2.1 DiT) possess fixed mathematical latent spaces. FLUX.1-schnell operates natively at $1024 \times 1024$ pixels (~1 MP, up to $2048 \times 2048$), and Wan2.1 renders at 480p/720p.
  - Adding imaginary buzzwords like `"8K"`, `"8K resolution"`, `"4K"`, `"masterpiece"`, or `"photorealistic 8k"` does NOT upscale latent resolution. It is prompt slop that burns token context, induces hallucination, and makes false technical claims.
  - STRICTLY FORBIDDEN: Writing `"8K"`, `"4K"`, `"8k resolution"`, or `"4k ultra-high definition"` in prompts, system instructions, or technical documentation.
- **Physical & Optical Descriptors Only:**
  - Visual quality must strictly be guided by grounded optical and lighting descriptors:
    - *Camera & Lens:* `35mm lens`, `shallow depth of field`, `locked static tripod framing`, `sharp focal point`.
    - *Lighting & Atmosphere:* `volumetric directional lighting`, `natural ambient light`, `subtle atmospheric haze`, `balanced dynamic contrast`.
    - *Surfaces & Materials:* `detailed photorealistic textures`, `authentic tactile materials`, `natural skin pores and wrinkles`.
- **Zero Imaginary Capabilities in Architectural Documentation:**
  - Never describe or market the system with exaggerated, scientifically false claims (e.g. claiming FLUX generates 8K images when its native tensor capacity is $1024 \times 1024$). Technical documentation and developer communications must strictly reflect true tensor limits and model capabilities.

## 18. Strict Prohibition on Unconfirmed Cloud Actions, Job Termination & Git Reverts
- **Zero Unprompted Resource Deletion or Termination:**
  - NEVER delete, cancel, abort, stop, or kill any cloud job, Kaggle kernel, Kaggle dataset, or rendered artifact without explicit, direct user instruction.
  - Even if a job or dataset appears redundant, unexpected, unprompted, or failed:
    1. Report the resource ID, status, and details clearly to the user.
    2. Wait for the user's explicit confirmation or command before issuing any `delete`, `stop`, or cleanup call.
- **Zero Unprompted Git Reverts & Kernel Re-Dispatch:**
  - NEVER automatically revert code commits or push/re-dispatch new Kaggle kernel versions without first reporting the exact root cause, presenting the fix proposal, and obtaining the user's explicit permission.
  - Always communicate the diagnostic findings to the user and wait for their confirmation before making destructive git branch changes or launching cloud GPU runs.
- **Data & GPU Quota Respect:**
  - Running and queued GPU jobs represent valuable compute time and quota. Premature cancellation or redundant kernel pushes without user consent are strictly forbidden.

## 19. Dual-Pipeline Synchronization & Mandatory Pre-Flight Verification Lock
- **Core Technology & Tool Parity (`chapter-pipeline.ts` <-> `job.ts` <-> `cricketTemplate.ts`):**
  - Any architectural advancement in video asset packaging, pre-flight verification, dynamic BGM streaming, SFX moments, robust font fitting (`fit_font`), motion interpolation (`minterpolate=mi_mode=blend`), or audio mixing (`normalize=0`) MUST simultaneously be applied across both pipelines.
  - Never leave one pipeline with legacy infrastructure or missing tools while upgrading the other.
- **Preservation of Domain-Specific Optimizations (Zero Placebo Flattening):**
  - Synchronization applies strictly to technologies, tools, and infrastructure standards. NEVER homogenize domain-optimized specializations:
    1. `render-ncert.py` is the domain-optimized engine for literature/chapters (preserving distinct character voices, British/historical Kokoro mapping `bf_emma`/`bm_george`, Exam Booster Q&A, and curriculum subtitle cues).
    2. `render.py` is the domain-optimized engine for general documentaries and sports (Fenrir/Aoede personas, fast sports pacing, and stadium acoustic soundscapes).
  - Sync the tools, dependencies, and rendering quality standards — preserve the domain-specific acoustic and aesthetic specializations.
- **Mandatory Pre-Flight Verification Lock:**
  - Prior to creating Kaggle datasets (`kaggle datasets create`) and dispatching kernels (`kaggle kernels push`), both pipelines must enforce an uncompromising pre-flight verification gate (`verifyPreFlightDataset`):
    1. 100% of scene audio tracks (`a000.mp3`, `a001.mp3`, ...) must exist on disk and meet size criteria (`>= 500` bytes).
    2. 100% of scene keyframe images (`scene_000.png`, `scene_001.png`, ...) must exist on disk and meet size criteria (`>= 5000` bytes).
    3. Background score (`bgm.ogg`) must be present in `audio/`.
  - If ANY asset is missing or corrupted, the pipeline MUST immediately abort with `[Pre-Flight Verification Gate Abort]` and throw an error. It is strictly forbidden to dispatch an empty, partial, or unverified dataset to Kaggle GPU.
- **Preservation of Kernel-Level T2V Fallback:**
  - The Kaggle GPU renderer retains its Wan2.1 T2V / AnimateDiff fallback as a last-resort safety net if runtime tensor decoding fails, but upstream runners must never rely on this as normal operation.
- **Mandatory Subdirectory Dataset Packaging (`--dir-mode zip`):**
  - Kaggle CLI's default directory mode is `skip`, which silences and omits `audio/` and `images/` directories unless `--dir-mode zip` (or `-r zip`) is specified.
  - In `src/tools/video/kaggle.ts`, `normalizeKaggleArgs` permanently and automatically injects `-r zip` for all `datasets create` and `datasets version` calls if omitted, and resolves folder paths to absolute paths to prevent Windows path-mangling bugs in Kaggle CLI.

## 20. Cloudflare Workers AI Quota Preservation & Health Probe Standard
- **Neuron Quota Preservation for Image Generation:**
  - Cloudflare Workers AI free tier quota (10,000 neurons/day) is strictly reserved for **FLUX.1-schnell** image generation (`src/tools/video/keyframes.ts`).
  - Text models (e.g. `@cf/meta/llama-3.3-70b-instruct-fp8-fast`) must NEVER be used in general agent reasoning or fallback chains, as large text models drain thousands of neurons per response.
- **Micro-Weight Health Probe Invariant (`@cf/meta/llama-3.2-1b-instruct`):**
  - Whenever checking Cloudflare Workers AI connectivity, quota availability, or operational status, ALWAYS send the probe exclusively to `@cf/meta/llama-3.2-1b-instruct` with a minimal prompt (`max_tokens <= 16`).
  - Never use 70B, 8B, or heavy models for health checks or status pings. The 1B model consumes near-zero neurons and instantly reveals whether the account is healthy (200 OK) or quota-limited (429 code 4006).

## 21. Modern 2026 YouTube S-Tier High-CTR Title & 1-2 Punch Architecture Invariant
- **Elimination of Formulaic Colon Anti-Pattern:**
  - STRICTLY FORBIDDEN: Generating rigid, boring titles following the formula `[Topic Name] : [Vague Question]?` (e.g. `Atmosphere Gone : 10 Seconds Mein Sab Kuch Khatam?`, `Delhi AQI Crisis : Shehar Gas Chamber Kaise Bana?`, `EPFO Pension Overhaul : Naye Rules Se Kya Badla?`).
  - These formulaic titles sound like academic textbooks or automated feeds and crater Click-Through Rate (CTR).
- **The Four Proven High-CTR Viral Archetypes:**
  - All documentary, science, tech, infrastructure, and sports titles must dynamically select from:
    1. *Archetype 1 (High-Stakes Conflict / Trade-off):* `The [X] Crisis: Why [A] Is Now Competing with [B]` (e.g. *The Sulphur Crisis: Why India's Food Supply Is Now Competing with EVs*).
    2. *Archetype 2 (The Hidden Truth / Curiosity Gap):* `Why The World Ignored [Entity]?` / `[Event]: What Really Happened?` / `What If [Shocking Event]? (The Terrifying Science)` (e.g. *NASA Rescued Voyager 1 from 24 Billion KM Away: What Really Happened?*).
    3. *Archetype 3 (Concrete Metric / Scale / Superlative):* `[Entity]: How [Exact Metric/Scale] Changes Everything` / `[Superlative Record] EVER! [Exact Margin]` (e.g. *Ashoknagar Oil: Is This India's Big 240-Million Barrel Energy Breakthrough?*).
    4. *Archetype 4 (Urgency & Direct Personal Consequence):* `HUGE: [Major Shift]! How It Actually Affects You` (e.g. *HUGE: New EPFO Pension Rules! Will Your Monthly Pension Double?*).
- **The 40-Character Mobile Viewport Safety Lock:**
  - Because 70%+ of YouTube views occur on mobile screens with ~45-50 character truncation limits, the high-curiosity hook, stakes, or primary entity MUST be front-loaded in the first 40 characters. Never bury the exciting punchline at the end.
- **The "1-2 Punch" Title-Thumbnail Complementary Mandate:**
  - Thumbnail text (2–4 words in ALL CAPS) is the visual billboard that arrests the scroll (e.g. `FOOD VS EVS`, `240M BARRELS`, `THE WEST COPIED INDIA?`, `10 SECONDS`).
  - Video title MUST NOT repeat the thumbnail text verbatim. The title completes the story, explains the consequence, and compels the tap.
- **Language & Style Guardrails:**
  - Pure English / Roman alphabet only, 45 to 75 characters. Zero Devanagari script in titles.
  - Strictly ban passive/academic buzzwords (`"Exploring..."`, `"A Study on..."`, `"Overview of..."`, `"Understanding..."`, `"Impact of..."`).


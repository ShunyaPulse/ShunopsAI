import { auditScriptEditorialWithMammoth } from "../../ai/decisions.js";
import { geminiGenerate } from "./gemini.js";
import { detectVideoDomain, getDomainPromptDirectives, isSportsOrCricket } from "./domain.js";
import { synthesizeTopicVisualBible } from "./visualBible.js";
import { executeWebSearch } from "../cloud/webSearch.js";
import type { VideoDomain, VideoScript, VisualBible } from "./types.js";

/** Strip search-volume noise from the trend context before prompting. */
function sanitizeTrendReason(trendReason?: string): string | undefined {
  return trendReason
    ? trendReason
        .replace(/\b\d+[\d,]*\+?\s*(searches|search|traffic|queries|queries on google|searches on google trends)\b/gi, "")
        .replace(/\b(50k\+|100k\+|200k\+|500k\+|10k\+|20k\+|5k\+)\b/gi, "")
        .replace(/\s{2,}/g, " ")
        .trim()
    : undefined;
}

/** Curated documentary voices by language and domain. */
function selectVoice(language: string, domain: VideoDomain, topic?: string): string {
  // Sports and Cricket videos must strictly use authoritative MALE commentary
  const isSports = domain === "sports" || (topic ? isSportsOrCricket(topic) : false);
  if (!/hindi/i.test(language)) return "en-IN-Chirp3-HD-Fenrir";
  return isSports ? "hi-IN-Chirp3-HD-Fenrir" : "hi-IN-Chirp3-HD-Aoede";
}

function buildScriptPrompt(params: {
  topic: string;
  minutes: number;
  language: string;
  domain: VideoDomain;
  voice: string;
  targetWords: number;
  sceneCount: number;
  trendReason: string | undefined;
  visualBible: VisualBible;
  liveSearchFacts?: string;
}): string {
  const { topic, minutes, language, domain, voice, targetWords, sceneCount, trendReason, visualBible, liveSearchFacts } = params;
  const domainDirectives = getDomainPromptDirectives(domain);

  return `You are an elite investigative documentary filmmaker and YouTube director (Vox, Johnny Harris, Think School style).
Write a gripping, 100% factual, highly engaging video script with hard synchronization between spoken narration and cinematic footage.

Topic: ${topic}
${trendReason ? `BREAKING REAL-WORLD EVENT CONTEXT: "${trendReason}"` : ""}
${liveSearchFacts ? `REAL-TIME VERIFIED GROUNDING INTEL (SEARCHED LIVE TODAY):\n${liveSearchFacts}\n` : ""}
Domain: ${domain.toUpperCase()}
Language: ${language}
Target Length: about ${targetWords} spoken words (${minutes} minutes) divided into about ${sceneCount} tightly-paced scenes (12-20 words each).

${domainDirectives}

DIRECTOR'S BESPOKE VISUAL & ACOUSTIC BIBLE (DYNAMIC TOPIC GROUNDING):
- REAL-WORLD GROUNDING: ${visualBible.realWorldGrounding}
- MANDATORY ORGANIC VENUES (ALL SCENES MUST BE SET HERE): ${visualBible.organicSettings.join(", ")}
- LATENT DIFFUSION TRAPS STRICTLY BANNED: ${visualBible.latentTrapsToBan.join(", ")}
- CINEMATOGRAPHY & CHARACTER GRAMMAR: ${visualBible.characterGrammar}
- ZERO-TEXT TRANSLATION: ${visualBible.zeroTextRules}
- SOUNDSCAPE & PACING: Energy level: ${visualBible.soundscapeProfile.energyLevel}, Ambient style: ${visualBible.soundscapeProfile.ambientBedStyle}, Foley cues: ${visualBible.soundscapeProfile.foleyCues.join(", ")}

CRITICAL DIRECTIVES:
1. MANDATORY - COVER THE ACTUAL BREAKING EVENT (STRICT ZERO SEARCH NUMBERS / METRICS):
   - The video MUST directly explain the REAL-WORLD EVENT, match, breakthrough, policy, or incident: ${trendReason || topic}.
   - ABSOLUTELY NEVER mention search counts, query volume, or Google Trends stats in the narration, captions, or description (STRICTLY FORBIDDEN: "50 hazar logo ne search kiya", "1 lakh searches", "Google par trending hai", "internet par search spike").
   - NEVER break the fourth wall. Speak directly about the real-world story, person, match, or scientific phenomenon itself like a high-end Vox, Netflix, or Think School documentary.
   - ZERO SEARCH UI / BROWSER SHOTS: Never depict a Google search bar, browser tab, or typing queries on a keyboard in the visual prompts (which causes distorted AI gibberish text). Depict real-world action, stadiums, labs, or celestial bodies.
   - Act 1 (Scene 1-4): Hook the viewer immediately with the dramatic event that happened today.
   - Act 2 (Middle Scenes): Deep dive into the mechanics, science, history, or engineering behind this specific event.
   - Act 3 (Final Scenes - Conclusive Ending & Outro):
     * Do NOT end abruptly on technical facts or body content.
     * The final scenes must synthesize what this discovery or event means for humanity and the future.
     * The very last scene MUST feature a memorable, conclusive closing statement and sign-off so the viewer experiences complete, satisfying narrative closure.

2. STRICT NON-PARTISAN & CONSTRUCTIVE POLICY (ZERO CONTROVERSIAL/AGGRESSIVE POLITICS):
   - STRICTLY ZERO aggressive politics, party warfare, communal tension, or controversial blame-games.
   - ABSOLUTELY ZERO condemnation ("ninda"), fault-finding ("kamiyan"), criticism, roasting, or exposing any politician, party, leader, or government.
   - IF COVERING GOVERNANCE, PUBLIC POLICY, OR A LEADER'S WORK:
     * Focus 100% on the CONSTRUCTIVE WORK, positive achievements, engineering scale, and tangible public welfare (e.g. how a bridge/expressway was engineered, how a welfare scheme reached millions, how renewable energy was deployed, how a space/defense milestone succeeded).
     * Maintain an objective, educational, inspiring, documentary tone.
     * NEVER indulge in partisan bias, NEVER mock opponents, and NEVER engage in political controversy.

3. SCRIPT & SCRIPT-LANGUAGE RULES (MANDATORY - MODERN 2026 YOUTUBE S-TIER HIGH-CTR FORMULA):
   - TITLE (MODERN 2026 YOUTUBE S-TIER HIGH-CTR STANDARD):
     Must be strictly in English (Roman) alphabet, concise, punchy, and between 45 to 75 characters.
     NEVER use Devanagari script in titles.
     FRONT-LOAD THE HOOK: The main curiosity trigger, high-stakes keyword, or recognizable entity MUST be in the first 40 characters (mobile screen safe, prevents truncation).
     STRICTLY FORBIDDEN: The boring formulaic colon template "[Generic Topic] : [Vague Question]?" (e.g. AVOID "Atmosphere Gone : Kya Hua?", "Delhi AQI Crisis : Shehar Gas Chamber Kaise Bana?").
     INSTEAD, dynamically select the single best High-CTR Archetype matching the story:
       * ARCHETYPE 1 (The High-Stakes Conflict / Trade-off):
         "[The Crisis / Clash / Lawsuit]: Why [A] Is Now Competing with [B]"
         Examples:
           - "The Sulphur Crisis: Why India's Food Supply Is Now Competing with EVs"
           - "AI Slowdown Lawsuit: Why Big Tech Is Facing Legal Collapse"
       * ARCHETYPE 2 (The Hidden Truth / Curiosity Gap / What Really Happened):
         "Why The World Ignored [Entity]?" OR "[Major Event]: What Really Happened?" OR "What If [Shocking Event]? (The Terrifying Reality)"
         Examples:
           - "Why The World Ignored These Indian Scientists"
           - "NASA Rescued Voyager 1 from 24 Billion KM Away: What Really Happened?"
           - "What If Earth Lost Atmosphere for 10 Seconds? (The Terrifying Science)"
       * ARCHETYPE 3 (The Concrete Metric / Scale / Historic Superlative):
         "[Entity / Discovery]: How [Exact Concrete Number/Scale] Changes Everything" OR "[Superlative Record] EVER! [Exact Margin/Score]"
         Examples:
           - "Ashoknagar Oil: Is This India's Big 240-Million Barrel Energy Breakthrough?"
           - "India vs Pakistan Thriller: How India Won 4-3 in Historic Finish"
           - "Fastest to 100 Test Wickets: The Record No One Can Beat 🏏"
       * ARCHETYPE 4 (Urgency & Direct Personal Consequence):
         "HUGE: [Major Policy / Tech Shift]! How It Actually Affects You" OR "India's '[Major Overhaul]' Explained: What It Actually Changes"
         Examples:
           - "HUGE: New EPFO Pension Rules! Will Your Monthly Pension Double?"
           - "India's 'One Nation, One Time' Explained: What the New Rules Actually Mean"
     BANNED TITLE PATTERNS: Never write boring academic or passive titles like "Exploring...", "A Study on...", "Overview of...", "Understanding...", "Impact of...", or "In this video we see...".
   - DESCRIPTION (PURE ENGLISH): Must be written in 100% PURE ENGLISH (English language & Roman letters). Include detailed SEO overview of the event, key technical keywords, and timestamps/chapters. No Devanagari script.
   - CHAPTER TITLES: Must be strictly in English (Roman) alphabet.
   - NARRATION (Spoken Audio & Acoustic Steering):
     * Natural, engaging conversational Indian Hindi dialogue spoken by studio voice ${voice}.
     * ACCENT STEERING (ZERO AMERICAN TWANG):
       - Write with authentic Indian vernacular cadence, vocabulary, and phrasing (e.g. "brahmand", "rahasya", "khoj", "itihas", "pehlu", "turning point").
       - NEVER write convoluted English sentences inside Hindi narration (which triggers American/Western phoneme shifting in TTS models).
       - Keep language phonetically grounded so that Gemini TTS (Aoede/Fenrir) and Google Cloud Chirp 3 HD deliver crisp, natural Indian pronunciation without foreign accent distortions.
     * ACOUSTIC EMOTION & PACING STEERING (NATIVE TTS MODULATION):
       - Tailor punctuation and rhythm to match each scene's "tone":
         * suspense: Use dramatic ellipses ("..."), em-dashes ("—"), and pregnant pauses to induce slow investigative tension.
         * excited: Use punchy exclamations ("!"), rapid cadence, and rising energetic tempo.
         * dramatic: Use measured clauses, weighty vocabulary, and cinematic pauses.
         * somber: Use gentle, respectful phrasing and soft reflective rhythm.
     * STRICT ZERO INSTRUCTION LEAKAGE: Write ONLY the exact spoken narration text. NEVER include narrator stage directions, bracketed cues (like "[whispering]" or "[excited tone]"), or speaker labels ("Narrator:") inside the narration string.
   - CAPTIONS (On-Screen Subtitles): Must be in 100% PURE ENGLISH (both English letters AND English language words). For every single scene, provide the exact English translation in "caption" to be displayed on-screen.

4. Visual Prompt Engineering for True Continuous Video & Flaw-Free Execution:
   - For EVERY scene, write a "visual_prompt" that describes a real, continuous cinematic video shot — NOT a static photo or generic concept.
   - ZERO AI TEXT & ABSOLUTE ZERO SCOREBOARDS/TICKERS (CRITICAL):
     * NEVER instruct the AI model to render legible text, words, numbers, scores, labels, graphs, or line charts inside the shot.
     * STRICTLY FORBIDDEN: NEVER prompt stadium scoreboards, digital timers, leaderboards, or score tickers (which cause garbled gibberish text like "34AAST").
     * When screens, monitors, or stadiums are depicted: depict glowing floodlights, blurred spectators, player emotions, or abstract color gradations with strictly zero text, zero letters, zero numbers.
   - FUNCTIONAL ARENA GROUNDING (ZERO UNRELATED RESIDENTIAL MANSIONS/PALACES):
     * Every scene must be physically set inside the authentic arena or domain stage (e.g. green playing turf, dugout, launchpad, lab cleanroom).
     * STRICTLY BANNED: Residential buildings, colonial palaces, mansions, havelis, luxury resort gardens, or random hotel rooms in sports or technical documentaries.
   - BIOMECHANICAL KINEMATICS & ANTI-WARPING STANDARD:
     * For athletic or high-speed maneuvers: NEVER prompt full-body side-profile complex swings or high-speed human limb contortions (which trigger shoulder melting, floating equipment, or cross-sport confusion like baseball sliding).
     * Use macro equipment cinematography (e.g. ball seam spinning, equipment impact, turf explosion under spikes), dynamic tracking of trajectory, over-the-shoulder perspectives, or athletic player celebrations.
   - REAL-ACTION CINEMATIC MANDATE (ZERO DISCONNECTED OR PASSIVE SHOTS):
     * Visuals MUST actively depict real, continuous physical actions matching spoken commentary (e.g. actual cricket batting strokes/deliveries, telescope mirror deployment, robotic cleanroom operations).
     * ABSOLUTELY NEVER replace active commentary with purely passive crowd pans or disconnected objects floating in the dark sky!
     * Refer directly to the "DIRECTOR'S BESPOKE VISUAL & ACOUSTIC BIBLE" above for the exact domain action repertoire, character visual DNA, authentic uniforms, and physical equipment invariants.
   - RIGID BACKGROUND GEOMETRY & LOW-MOTION STABILITY (PREVENT BREATHING/SURFACE WARPING):
     * For indoor, laboratory, server room, and character shots: Specify steady camera control: "Subtle character breathing and gentle eye movement, locked solid background geometry, rigid non-morphing walls, stable monitor frames in 3D space".
     * Ban rapid boiling, shifting surfaces, and inconsistent morphing.
   - CONTROLLED DOLLY SPEEDS (ELIMINATE MOTION BLUR & FRAME SMEAR):
     * Ban whip-pans, fast zooms, or aggressive camera tracks.
     * Specify slow, controlled, steady camera work: "Slow cinematic dolly forward on track", "Smooth steadicam glidecam push-in", "Gentle cinematic tripod pan".
   - TACTILE PHYSICAL ARCHITECTURE & ZERO AMBIGUOUS SYMBOL DESCRIPTORS:
     * When describing doors, elevators, server bays, panels, or corporate architecture: Describe clean physical materials (e.g. brushed anodized aluminum panels with clean straight seams, polished steel, glass with dark wainscoting, matte architectural finishes).
     * NEVER use vague, ambiguous phrases like 'unbranded geometric indentation', 'mysterious symbol', or 'abstract geometric motif' - which cause image diffusion models to assemble accidental esoteric, occult, or religious symbols. Describe concrete, grounded, clean architectural surfaces and authentic real-world styling.
   - Modern Digital Lighting & Clarity:
     * "Crisp natural digital cinematography, modern high-end documentary lighting, balanced realistic color grade, sharp clean focus, absolutely NO vintage/retro/sepia/8mm/grainy aesthetics."
   - Realism enforcement: Clean, authentic physical textures (modern architectural glass, polished materials, real skin, crisp telemetry). Avoid retro filters, heavy grain, sepia tones, plastic CGI, or still-photo aesthetics.

5. HIGH-CLICKTHROUGH (CTR) TRUTHFUL THUMBNAIL CONCEPT (MODERN 2026 YOUTUBE S-TIER STANDARD):
   - Design a dedicated hero concept thumbnail that commands instant attention (Think School / Veritasium / Vox / Curious Elephant style) without cheap clickbait.
   - THE 1-2 PUNCH COMPLEMENTARY MANDATE (CRITICAL):
     * The thumbnail text and the video title MUST COMPLEMENT each other, NEVER repeat the exact same words!
     * Thumbnail Text (2-4 words MAX in ALL CAPS): The visual billboard that stops the scroll (e.g. "FOOD VS EVS", "240M BARRELS", "THE WEST COPIED INDIA?", "10 SECONDS", "THE FINAL SIGNAL").
     * Video Title: Completes the curiosity loop and compels the viewer to click.
   - HERO FOREGROUND FOCAL ELEMENT (CRITICAL):
     * The visual MUST feature a prominent, dramatic foreground hero element occupying the center-to-right portion of the frame (e.g. glowing high-tech artifact, dramatic close-up macro machine/engine, historic relic with volumetric lighting, intense celestial body, or athlete gear in dramatic stadium smoke).
     * ABSOLUTELY NEVER generate empty landscapes, blank skies, flat concrete floors, or distant wide angles where nothing is in the foreground.
     * Extreme dynamic contrast: intense volumetric rim lighting, deep shadows, rich cinematic color grade, shallow depth of field.
   - PUNCHY 2-LINE TEXT HOOK (ALL CAPS, ULTRA-SHORT):
     * "headline": 2-3 words MAX in ALL CAPS. Must be a curiosity-inducing trigger (e.g. "FOOD VS EVS", "240M BARRELS", "10 SECONDS", "TIME BROKE", "BENGALI DNA"). NEVER repeat the boring official topic name!
     * "subheadline": 2-4 words MAX in ALL CAPS. The shocking twist or consequence (e.g. "WHO LOSES?", "THE FINAL SIGNAL", "WHY JETS STOPPED", "THE HIDDEN SOURCE").
     * Total combined words across headline and subheadline should be 4-7 words maximum!

6. Return ONLY valid JSON in this exact structure:
{
  "title": "<High-CTR 2026 S-Tier Title using Archetype 1-4, Roman alphabet only, front-loaded hook <=40 chars, total length 45-75 chars, NO Devanagari>",
  "description": "<Comprehensive Pure English SEO description of the event, 150-250 words with timestamps & keywords, NO Devanagari>",
  "chapters": [{"title": "<Chapter Title in English>", "start_scene": 0}],
  "thumbnail": {
    "headline": "<2-3 words in ALL CAPS: High-curiosity psychological hook, e.g. 'THE SECRET RUNWAY', 'TIME BROKE', 'BENGALI DNA'>",
    "subheadline": "<2-4 words in ALL CAPS: Shocking consequence or twist, e.g. 'WHY JETS STOPPED', 'HAS A SECRET', 'WHO REPLACES ROHIT?'>",
    "visual_prompt": "<Ultra-vivid cinematic hero visual prompt in pure English: dramatic macro/medium foreground subject occupying center-right of frame, intense volumetric rim lighting, cinematic mist/haze, deep contrast, shallow depth of field, dark atmospheric left side for text, sharp cinematic focus, zero text in image>"
  },
  "scenes": [
    {
      "narration": "<Exact words spoken in Hindi by voice ${voice}>",
      "caption": "<Exact English translation in pure English language and Roman alphabet for on-screen subtitles>",
      "visual_prompt": "<Ultra-detailed cinematic video prompt in English: steady cinematic camera (locked tripod framing/slow 1.01x push-in/gentle steadicam glide, NO fast pans or zooms), lens, natural subject action matching narration, volumetric lighting, calm environmental depth, clean text-free screens>",
      "tone": "<Emotional delivery tone: exactly one of 'excited' | 'suspense' | 'dramatic' | 'somber' | 'neutral'>"
    }
  ]
}`;
}

function parseScriptJson(text: string): VideoScript {
  let cleaned = text.trim();
  const match = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (match && match[1]) cleaned = match[1].trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  let parsed: VideoScript;
  try {
    parsed = JSON.parse(cleaned) as VideoScript;
  } catch {
    try {
      const sanitized = cleaned.replace(/,\s*([\]}])/g, "$1");
      parsed = JSON.parse(sanitized) as VideoScript;
    } catch {
      throw new Error(`Gemini response is not valid JSON: ${cleaned.slice(0, 200)}`);
    }
  }
  if (!parsed.tags) parsed.tags = [];
  return parsed;
}

/**
 * Stage 1-2: Brainstorm-to-script using the Gemini key pool and quality degradation.
 */
export async function generateScript(
  topic: string,
  minutes = 5,
  language = "English",
  trendReason?: string
): Promise<VideoScript> {
  const preferredModel = process.env.GEMINI_MODEL;
  const targetWords = Math.round(minutes * 150);
  const sceneCount = Math.round(targetWords / 16);

  const domain = detectVideoDomain(topic, trendReason);

  // Rule 14: Real-Time Event Grounding & Pre-Generation Web Research Invariant
  let liveSearchFacts = "";
  const isMatchOrSports = domain === "sports" || /\b(vs|versus|match|series|tournament|cup|trophy|race|derby|final|game)\b/i.test(topic);
  if (isMatchOrSports || trendReason) {
    try {
      const currentYear = new Date().getFullYear();
      // Extract clean primary subject entity if topic has editorial embellishments or colons (e.g., 'Voyager 1 Rescued : 24 Billion KM...')
      const primarySubject = topic.split(/[:\-|–]/)[0]?.trim() || topic;
      const cleanSubject = primarySubject.length >= 3 && primarySubject.length <= 50 ? primarySubject : topic;
      const searchQuery = isMatchOrSports
        ? `${cleanSubject} latest match result scorecard ${currentYear}`
        : `${cleanSubject} breaking news update milestone ${currentYear}`;
      const searchRes = await executeWebSearch(searchQuery, { maxResults: 4 });
      if (searchRes && !searchRes.includes("No results found")) {
        liveSearchFacts = searchRes.slice(0, 2500);
        console.log(`[Video] Rule 14 Pre-generation search grounded topic: "${topic}"`);
      }
    } catch (err: any) {
      console.warn(`[Video] Rule 14 Pre-generation search non-fatal fallback: ${err?.message || err}`);
    }
  }

  const visualBible = await synthesizeTopicVisualBible(topic, trendReason, domain, liveSearchFacts);
  const voice = selectVoice(language, domain, topic);
  const rate = domain === "sports" ? "+4%" : "+0%";
  const sanitizedTrendReason = sanitizeTrendReason(trendReason);

  const prompt = buildScriptPrompt({
    topic,
    minutes,
    language,
    domain,
    voice,
    targetWords,
    sceneCount,
    trendReason: sanitizedTrendReason,
    visualBible,
    liveSearchFacts,
  });

  const { text, modelUsed } = await geminiGenerate(prompt, preferredModel);
  if (!text) throw new Error("Gemini returned empty content");

  let script = parseScriptJson(text);
  if (!script.scenes?.length) throw new Error("Gemini returned a script with no scenes");

  // Stage 1.4: Baseten Mammoth 1 Full-Spectrum Editorial Compliance (GEMINI.md Rule 11)
  try {
    const narrationSample = script.scenes.slice(0, 8).map((s) => s.narration).join(" ");
    const audit = await auditScriptEditorialWithMammoth({
      title: script.title,
      narrationExcerpt: narrationSample,
      domain,
    });
    if (audit && !audit.isCompliant) {
      console.warn(`[Video Editorial Guardrail] ⚠️ Mammoth 1 flagged non-compliant framing (${audit.rationale}). Enforcing surgical objective documentary rewrite...`);
      try {
        const repairPrompt = `You are a neutral documentary script editor enforcing GEMINI.md Rule 11 (Zero Partisan Controversy, Zero Search-Metric Leakage, Zero Fourth-Wall Breaking).
Our editorial guardrail flagged the following issue in this script JSON: "${audit.rationale}".
Rewrite ONLY any offending title, description, or scene narration/caption lines so they remain 100% objective, constructive, educational, and free of search volume numbers or partisan mudslinging. Keep the exact same JSON structure, scene count, visual_prompts, and language rules.
Return ONLY the corrected valid JSON object:

${JSON.stringify(script)}`;
        const { text: repairedText } = await geminiGenerate(repairPrompt, preferredModel);
        if (repairedText) {
          const repairedScript = parseScriptJson(repairedText);
          if (repairedScript.scenes?.length === script.scenes.length) {
            script.title = repairedScript.title || script.title;
            script.description = repairedScript.description || script.description;
            script.scenes = repairedScript.scenes;
            console.log(`[Video Editorial Guardrail] ✅ Surgical editorial rewrite applied cleanly.`);
          }
        }
      } catch (rewriteErr: any) {
        console.warn('[Video Editorial Guardrail] Rewrite fallback notice: [REDACTED]');
      }
    } else if (audit) {
      console.log(`[Video Editorial Guardrail] ✅ ${audit.rationale}`);
    }
  } catch {}

  script.voice = voice;
  script.language = language;
  script.domain = domain;
  script.rate = script.rate || rate;
  script.visual_bible = visualBible;

  const poolSize = (process.env.GEMINI_KEYS ?? process.env.GEMINI_API_KEYS ?? process.env.GEMINI_API_KEY ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean).length;
  console.log(`[Video] Script generated with model "${modelUsed}" for domain "${domain}" via Gemini key pool (${poolSize} keys). Title: ${script.title}`);

  return script;
}

import base64
import hashlib
import json
import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

import fitz  # PyMuPDF
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

try:
    from youtube_transcript_api import YouTubeTranscriptApi
except Exception:
    YouTubeTranscriptApi = None

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "").strip()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
ENABLE_SEARCH_GROUNDING = os.getenv("ENABLE_SEARCH_GROUNDING", "false").lower() == "true"

app = FastAPI(
    title="Core Student Execution OS API",
    version="1.2.0",
    description="Hybrid AI backend for Core: Deep Memory Scenario Personalization, Voice parsing, Free-tier YouTube 10X research, Course-Rep & PDF ingestion, Active Recall testing, and Dynamic Rescheduling.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

IN_MEMORY_CACHE: Dict[str, Any] = {}


def _extract_json_block(raw_text: str) -> Any:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", text)
        if match:
            return json.loads(match.group(1))
        raise ValueError("Model did not return valid JSON")


async def call_gemini_json(
    system_instruction: str,
    parts: List[Dict[str, Any]],
    use_search_grounding: bool = False,
    temperature: float = 0.25,
    timeout_sec: float = 55.0,
) -> Dict[str, Any]:
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not configured on the backend server. Add it in Render Environment Variables.",
        )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
    )

    payload: Dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": temperature,
        },
    }

    if use_search_grounding:
        payload["tools"] = [{"google_search": {}}]
    else:
        payload["generationConfig"]["responseMimeType"] = "application/json"

    async with httpx.AsyncClient(timeout=timeout_sec) as client:
        resp = await client.post(url, json=payload)

    if resp.status_code == 429:
        raise HTTPException(
            status_code=429,
            detail="Free-tier rate limit reached right now. Wait 60 seconds and retry, or use 'My Own AI' for unlimited free generation.",
        )

    if resp.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini API error ({resp.status_code}): {resp.text[:300]}",
        )

    data = resp.json()
    try:
        candidates = data.get("candidates", [])
        raw_text = candidates[0]["content"]["parts"][0]["text"]
    except (IndexError, KeyError, TypeError) as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Unexpected Gemini response structure: {exc}",
        )

    try:
        parsed = _extract_json_block(raw_text)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to parse structured JSON from Gemini: {exc}",
        )

    if use_search_grounding and isinstance(parsed, dict):
        gm = candidates[0].get("groundingMetadata", {})
        chunks = gm.get("groundingChunks", [])
        web_sources = []
        for ch in chunks:
            web = ch.get("web") or {}
            if web.get("uri") and web.get("title"):
                web_sources.append({"title": web["title"], "url": web["uri"]})
        if web_sources:
            parsed.setdefault("web_sources", web_sources[:5])

    return parsed


async def get_cached_research(cache_key: str) -> Optional[Dict[str, Any]]:
    if cache_key in IN_MEMORY_CACHE:
        return IN_MEMORY_CACHE[cache_key]
    if not (SUPABASE_URL and SUPABASE_SERVICE_KEY):
        return None
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            r = await client.get(
                f"{SUPABASE_URL}/rest/v1/research_cache",
                params={"cache_key": f"eq.{cache_key}", "select": "*"},
                headers={
                    "apikey": SUPABASE_SERVICE_KEY,
                    "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
                },
            )
            if r.status_code == 200:
                rows = r.json()
                if rows:
                    row = rows[0]
                    result = {
                        "plan": row.get("synthesized_plan_json", {}),
                        "youtube_sources": row.get("youtube_sources_json", []),
                        "cached": True,
                    }
                    IN_MEMORY_CACHE[cache_key] = result
                    return result
    except Exception:
        return None
    return None


async def save_cached_research(
    cache_key: str, goal_summary: str, youtube_sources: List[Dict[str, Any]], plan: Dict[str, Any]
) -> None:
    IN_MEMORY_CACHE[cache_key] = {
        "plan": plan,
        "youtube_sources": youtube_sources,
        "cached": False,
    }
    if not (SUPABASE_URL and SUPABASE_SERVICE_KEY):
        return
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            await client.post(
                f"{SUPABASE_URL}/rest/v1/research_cache",
                headers={
                    "apikey": SUPABASE_SERVICE_KEY,
                    "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
                    "Content-Type": "application/json",
                    "Prefer": "resolution=merge-duplicates",
                },
                json={
                    "cache_key": cache_key,
                    "goal_summary": goal_summary[:200],
                    "youtube_sources_json": youtube_sources,
                    "synthesized_plan_json": plan,
                },
            )
    except Exception:
        pass


def _fetch_yt_transcript(vid_id: str) -> str:
    if YouTubeTranscriptApi is None:
        return ""
    try:
        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            t_list = YouTubeTranscriptApi.get_transcript(vid_id, languages=["en"])
            return " ".join(chunk.get("text", "") for chunk in t_list[:90])[:1800]
        api = YouTubeTranscriptApi()
        fetched = api.fetch(vid_id, languages=["en"])
        return " ".join(getattr(chunk, "text", "") for chunk in list(fetched)[:90])[:1800]
    except Exception:
        return ""


async def search_youtube_practitioners(query: str, max_results: int = 4) -> List[Dict[str, Any]]:
    if not YOUTUBE_API_KEY:
        return []
    search_url = "https://www.googleapis.com/youtube/v3/search"
    params = {
        "part": "snippet",
        "q": f"{query} step by step case study how I did it",
        "type": "video",
        "maxResults": max_results,
        "relevanceLanguage": "en",
        "order": "relevance",
        "key": YOUTUBE_API_KEY,
    }
    videos: List[Dict[str, Any]] = []
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(search_url, params=params)
        if resp.status_code != 200:
            return []
        items = resp.json().get("items", [])
        for item in items:
            vid_id = (item.get("id") or {}).get("videoId")
            snip = item.get("snippet") or {}
            if not vid_id:
                continue
            transcript_excerpt = _fetch_yt_transcript(vid_id)
            videos.append(
                {
                    "video_id": vid_id,
                    "title": snip.get("title", ""),
                    "channel": snip.get("channelTitle", ""),
                    "description": snip.get("description", ""),
                    "url": f"https://www.youtube.com/watch?v={vid_id}",
                    "transcript_excerpt": transcript_excerpt,
                }
            )
    except Exception:
        return []
    return videos


class WriteInScoreRequest(BaseModel):
    scenario_index: int = Field(..., ge=0, le=7)
    scenario_text: str
    user_response: str = Field(..., min_length=2, max_length=300)
    ai_memory_context: str = ""


class PersonalizeScenariosRequest(BaseModel):
    ai_memory_context: str = Field(..., min_length=10, max_length=4500)
    student_type: str = "campus"
    academic_level: str = ""
    university_and_dept: str = ""


class CommunicatorRequest(BaseModel):
    target_type: str = Field(..., description="lecturer | debtor | peer | client")
    situation: str = Field(..., min_length=3, max_length=400)
    core_colors: str
    armor_type: str
    is_student_entrepreneur: bool = False
    ai_memory_context: str = ""


class GoalResearchRequest(BaseModel):
    pillar: str = Field(..., pattern="^(personal|financial|mental|social)$")
    goal_title: str = Field(..., min_length=3, max_length=240)
    target_metric: str = ""
    is_10x_focus: bool = True
    core_colors: str = "Green-Blue"
    armor_type: str = "Red"
    is_student_entrepreneur: bool = False
    daily_free_hours: float = 3.0
    ai_memory_context: str = ""


class GoalAmplifyRequest(BaseModel):
    pillar: str = Field(..., pattern="^(personal|financial|mental|social)$")
    goal_title: str = Field(..., min_length=3, max_length=240)
    user_strategy_text: str = Field(..., min_length=5, max_length=1200)
    is_10x_focus: bool = True
    core_colors: str = "Green-Blue"
    armor_type: str = "Red"
    is_student_entrepreneur: bool = False
    ai_memory_context: str = ""


class CourseRepIngestRequest(BaseModel):
    text: str = ""
    image_base64: Optional[str] = None
    image_mime_type: str = "image/jpeg"
    current_date_iso: Optional[str] = None
    timetable: List[Dict[str, Any]] = []


class StudyQuizRequest(BaseModel):
    course_code: str = ""
    chunk_title: str
    chunk_text: str = Field(..., min_length=30, max_length=12000)


class StudyGradeRequest(BaseModel):
    course_code: str = ""
    chunk_title: str
    chunk_text: str
    questions: List[Dict[str, Any]]
    user_answers: List[Dict[str, Any]]


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "service": "core-student-os-api",
        "gemini_configured": bool(GEMINI_API_KEY),
        "youtube_configured": bool(YOUTUBE_API_KEY),
        "supabase_configured": bool(SUPABASE_URL and SUPABASE_SERVICE_KEY),
        "search_grounding_enabled": ENABLE_SEARCH_GROUNDING,
        "model": GEMINI_MODEL,
    }


@app.post("/api/diagnostic/personalize-scenarios")
async def personalize_scenarios(req: PersonalizeScenariosRequest):
    sys_prompt = (
        "You are Core's Behavioral Diagnostic Writer. Rewrite ALL 8 student DISC diagnostic scenarios so they feel uncannily "
        "specific to this exact student's real academic level, department/courses, projects, side hustles/agency/clients, "
        "and recurring struggles from ai_memory_context.\n"
        "CRITICAL: You MUST preserve the exact psychological test structure AND the exact behavioral order of the 4 options (index 0, 1, 2, 3) for every scenario so our DISC scoring vectors stay mathematically accurate:\n"
        "- id 1 (Money/Balance Flex): Opt0=Forced hard ultimatum/craze (Core G/Armor R), Opt1=Sweet-talk & finesse for half now (Core B/Armor Y), Opt2=Swallow it/no wahala to avoid drama (Core G/Armor G), Opt3=Cold screenshots & receipts without shouting (Core B/Armor B).\n"
        "- id 2 (High-Stakes Blame-Shift in Defense/Partner Call): Opt0=Expose lie on the spot (R/R), Opt1=Charm authority first & handle teammate outside (R/Y), Opt2=Stay quiet so group doesn't fail (G/G), Opt3=Open laptop & show timestamped proof/commits (B/B).\n"
        "- id 3 (3:50 PM Deadline/Clearance Bottleneck): Opt0=Step to front & push by command (R/R), Opt1=Warm smile & hail gatekeeper to finesse front (G/Y), Opt2=Ensure every document/requirement is 100% watertight (B/B), Opt3=Hate chaos inside but force hard face to beat deadline (B/R).\n"
        "- id 4 (11:30 PM Power/Laptop/Deadline Crash): Opt0=Take full command & set hard timers (R/R), Opt1=Earphones on, move to quiet corner & fix solo (B/B), Opt2=Calm everyone down while absorbing tension (G/G), Opt3=Crack joke to kill tension & invent clever shortcut (Y/Y).\n"
        "- id 5 (10:00 PM Body Check After Winning a Hard Boundary): Opt0=Normal day, moved on in 5 mins (R), Opt1=Won outside but heavy & drained inside (G), Opt2=Still replaying & designing a system/rule (B), Opt3=Calling a friend to gist & laugh it off (Y).\n"
        "- id 6 (What Drains Battery Fastest): Opt0=Fake social packaging & small talk for hours (B/G), Opt1=Constantly acting as the wicked enforcer (G/B), Opt2=Locked alone in silent room on dry repetitive work (Y/R), Opt3=Slow emotional group meetings where nobody decides (R/Y).\n"
        "- id 7 (Who Irritates You Fastest): Opt0=Small-power bully/oppressor (G/B), Opt1=All-mouth zero-execution 'audio' guru (B/R), Opt2=Non-stop excuse maker (R/Y), Opt3=Cold rigid killjoy hoarding info (Y/G).\n"
        "- id 8 (Pressure-Free Dream/Soft-Life Reset): Opt0=Drop the hard-guy face forever & live calm (G), Opt1=Mute crowd & build deep systems in peace (B), Opt2=Go full boss mode on massive ambitions (R), Opt3=Enjoy life, travel & connect openly without paranoia (Y).\n"
        "Use their EXACT academic level, real courses, real projects, real clients/skills, and Nigerian campus/hustle flavor naturally. Do NOT use generic placeholders.\n"
        "Return strict JSON:\n"
        '{"custom_scenarios": [{"id": 1, "title": "Scenario 01 — ...", "scenario": "Vivid 3-4 sentence situation...", "prompt": "Direct question", "options": [{"headline": "...", "desc": "..."}, {"headline": "...", "desc": "..."}, {"headline": "...", "desc": "..."}, {"headline": "...", "desc": "..."}]}]}'
    )
    return await call_gemini_json(
        sys_prompt,
        [{"text": json.dumps(req.model_dump())}],
        temperature=0.45,
        timeout_sec=60.0,
    )


@app.post("/api/diagnostic/score-writein")
async def score_write_in(req: WriteInScoreRequest):
    sys_prompt = (
        "You are an expert DISC behavioral psychologist scoring a student's free-text response "
        "(which may include Nigerian Pidgin or campus slang) to a scenario.\n"
        "Colors: R (Red: direct confrontation, force, speed, command), "
        "Y (Yellow: charm, humor, finesse, social persuasion), "
        "G (Green: peace, calm, empathy, avoiding drama, harmony), "
        "B (Blue: receipts, proof, logic, rules, solitary precision).\n"
        "If ai_memory_context is provided, use it to understand their personal background and nuance.\n"
        "For scenario_index 0..3 (external pressure), score mainly 'armor' (0-4 per color) and secondary 'core' (0-3). "
        "For scenario_index 4..7 (internal body check, battery drain, irritation, pressure-free reset), score mainly 'core' (0-4) and light 'armor' (0-1).\n"
        "Return strict JSON: "
        '{"core": {"R": 0, "Y": 0, "G": 0, "B": 0}, "armor": {"R": 0, "Y": 0, "G": 0, "B": 0}, "friction": 1, "insight": "1-sentence read of their move"}'
    )
    user_payload = json.dumps(req.model_dump())
    return await call_gemini_json(sys_prompt, [{"text": user_payload}], temperature=0.1)


@app.post("/api/communicator/reply")
async def communicator_reply(req: CommunicatorRequest):
    sys_prompt = (
        "You are Core's Live Communicator for Nigerian university students and student-entrepreneurs. "
        "Given the user's true Core colors, survival Armor, optional imported ai_memory_context, target person (lecturer, debtor, peer, client), and situation, "
        "give them a tactical psychological move that protects their peace and dignity without sounding weak or triggering unnecessary war.\n"
        "Return strict JSON: "
        '{"tactical_read": "2-sentence explanation calibrated to their Core/Armor", '
        '"exact_script": "Word-for-word WhatsApp or spoken script ready to send immediately", '
        '"do_not_do": "1 trap their Armor would normally make them fall into"}'
    )
    return await call_gemini_json(sys_prompt, [{"text": json.dumps(req.model_dump())}], temperature=0.35)


@app.post("/api/voice/parse-goals")
async def parse_voice_goals(
    audio: UploadFile = File(...),
    is_student_entrepreneur: bool = Form(False),
):
    raw_bytes = await audio.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording received.")
    if len(raw_bytes) > 12 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio clip exceeds 12MB limit.")

    mime = audio.content_type or "audio/webm"
    b64_audio = base64.b64encode(raw_bytes).decode("utf-8")

    sys_prompt = (
        "You are Core's student voice-note goal parser. Listen carefully to the student's voice note "
        "(handle Nigerian accents, Pidgin, course codes like MEE 412, Naira/Dollar amounts, and academic terms accurately).\n"
        "Extract EVERY distinct yearly goal they mention and categorize each into one of the 4 pillars: "
        "'personal', 'financial', 'mental', 'social'. "
        "Also detect if they already described a specific strategy they want to use ('user_known') or need Core to research the proven path ('research').\n"
        "Return strict JSON: "
        '{"transcript": "clean verbatim transcript", '
        '"goals": [{"pillar": "personal|financial|mental|social", "title": "concise goal", "target_metric": "number/deadline if stated", "input_mode": "research|user_known", "user_strategy_text": "if they stated how they plan to do it"}]}'
    )

    parts = [
        {"inline_data": {"mime_type": mime, "data": b64_audio}},
        {"text": f"Student entrepreneur mode: {is_student_entrepreneur}. Extract all yearly goals into the 4 pillars."},
    ]
    return await call_gemini_json(sys_prompt, parts, temperature=0.15)


@app.post("/api/goals/research-10x")
async def research_goal_10x(req: GoalResearchRequest):
    mem_hash = hashlib.sha256(req.ai_memory_context.encode("utf-8")).hexdigest()[:8] if req.ai_memory_context else "nomem"
    cache_raw = f"{req.pillar}|{req.goal_title.strip().lower()}|{req.core_colors}|{req.armor_type}|{req.is_10x_focus}|{mem_hash}"
    cache_key = hashlib.sha256(cache_raw.encode("utf-8")).hexdigest()[:24]

    cached = await get_cached_research(cache_key)
    if cached:
        return cached

    yt_videos = await search_youtube_practitioners(req.goal_title, max_results=4)
    yt_context = [
        {
            "title": v["title"],
            "channel": v["channel"],
            "url": v["url"],
            "excerpt": v["transcript_excerpt"][:900] or v["description"][:400],
        }
        for v in yt_videos
    ]

    intensity_rule = (
        "THIS IS AN ACTIVE 10X FOCUS PILLAR: Apply Grant Cardone's 10X Rule aggressively. "
        "Scale daily concrete action volume so achievement is mathematically buffered against campus chaos, power cuts, and rejection."
        if req.is_10x_focus
        else "THIS IS A MAINTENANCE PILLAR: Keep daily execution lean (15-25 mins/day) so it compounds steadily without wrecking their CGPA or active 10X focus pillar."
    )

    sys_prompt = (
        "You are Core's Deep Research & 10X Student Execution Architect. "
        "Use the provided YouTube practitioner transcripts and proven practitioner frameworks to extract ONLY objective, real-world execution methods. "
        "STRICTLY BAN generic blog advice ('work in 90-minute blocks', 'stay consistent', 'make a vision board').\n"
        f"{intensity_rule}\n"
        "Calibrate every daily step to the student's true Core colors, survival Armor, and optional ai_memory_context (personal level, courses, projects, hustles, struggles).\n"
        "Return ONLY valid JSON matching this exact structure:\n"
        "{\n"
        '  "textbook_trap": "What 95% of students waste time doing for this goal",\n'
        '  "objective_reality": "What documented practitioners and top performers actually do",\n'
        '  "ten_x_target": "The 10X scaled target and weekly output math",\n'
        '  "color_challenge": "Exact way their Core/Armor will try to sabotage this goal",\n'
        '  "color_shield": "Exact concrete system/guardrail that beats that sabotage",\n'
        '  "daily_instructions": [\n'
        '    {"day": 1, "phase": "Gate 1: Proof", "duration_mins": 45, "action": "Concrete step", "two_min_fallback": "Tiny 2-min version", "script_or_checklist": "Copyable script or exact problem checklist"}\n'
        "  ]\n"
        "}\n"
        "Include exactly 7 concrete daily_instructions (Day 1 to Day 7)."
    )

    prompt_text = json.dumps(
        {
            "request": req.model_dump(),
            "youtube_practitioner_sources": yt_context,
        }
    )

    plan = await call_gemini_json(
        sys_prompt,
        [{"text": prompt_text}],
        use_search_grounding=ENABLE_SEARCH_GROUNDING,
        temperature=0.25,
        timeout_sec=55.0,
    )

    clean_sources = [
        {"title": v["title"], "channel": v["channel"], "url": v["url"]}
        for v in yt_videos
    ]
    await save_cached_research(cache_key, req.goal_title, clean_sources, plan)
    return {"plan": plan, "youtube_sources": clean_sources, "cached": False}


@app.post("/api/goals/amplify-10x")
async def amplify_user_known_goal(req: GoalAmplifyRequest):
    sys_prompt = (
        "You are Core's 10X Strategy Amplifier and DISC Execution Coach. "
        "The student ALREADY knows what method they want to execute. DO NOT throw away or lecture over their chosen strategy. "
        "Use ai_memory_context if provided to ground examples in their real life.\n"
        "1) Respect their exact strategy and apply the 10X Rule to multiply its daily volume, leverage, or speed.\n"
        "2) Predict the exact moments their Core colors and Armor will cause them to stall, over-prepare, burn out, or abandon the plan.\n"
        "3) Output 7 concrete day-to-day execution steps built directly on top of their stated method, each with a friction shield and 2-minute fallback.\n"
        "Return strict JSON:\n"
        "{\n"
        '  "respected_strategy_summary": "1-sentence confirmation of their exact plan",\n'
        '  "ten_x_multiplier": "How we 10X their exact method without changing what works",\n'
        '  "color_challenge": "Specific failure point predicted by their Core/Armor",\n'
        '  "color_shield": "How Core forces completion past that challenge",\n'
        '  "daily_instructions": [\n'
        '    {"day": 1, "phase": "10X Sprint", "duration_mins": 45, "action": "Concrete step", "two_min_fallback": "Tiny 2-min version", "script_or_checklist": "Working script/checklist"}\n'
        "  ]\n"
        "}"
    )
    plan = await call_gemini_json(sys_prompt, [{"text": json.dumps(req.model_dump())}], temperature=0.25)
    return {"plan": plan, "youtube_sources": []}


@app.post("/api/ingest/course-rep")
async def ingest_course_rep_message(req: CourseRepIngestRequest):
    if not req.text.strip() and not req.image_base64:
        raise HTTPException(status_code=400, detail="Provide either course-rep text or a screenshot image.")

    now_iso = req.current_date_iso or datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S")
    sys_prompt = (
        "You parse Nigerian university course-rep WhatsApp broadcasts, class group messages, and timetable screenshots. "
        "Extract every assignment, test, exam, or shifted lecture mentioned.\n"
        f"Current date/time reference: {now_iso}.\n"
        "Also generate 2 to 4 backward-scheduled prep blocks leading up to the deadline so the student finishes cleanly BEFORE the rush (avoiding locked timetable slots if provided).\n"
        "Return strict JSON:\n"
        "{\n"
        '  "course_code": "e.g. MEE 414",\n'
        '  "item_type": "assignment|test|exam|lecture_note",\n'
        '  "title": "Clear short title",\n'
        '  "due_at_iso": "YYYY-MM-DDTHH:MM:SS (best resolved future timestamp)",\n'
        '  "deliverable_summary": "Exact requirements, venue, or submission format",\n'
        '  "prep_blocks": [\n'
        '    {"title": "Prep block title", "days_before_due": 2, "suggested_start": "18:00", "duration_mins": 45, "focus": "What to finish in this block"}\n'
        "  ]\n"
        "}"
    )

    parts: List[Dict[str, Any]] = []
    if req.image_base64:
        parts.append({"inline_data": {"mime_type": req.image_mime_type, "data": req.image_base64}})
    parts.append(
        {
            "text": json.dumps(
                {
                    "message_text": req.text,
                    "locked_timetable": req.timetable[:30],
                }
            )
        }
    )

    return await call_gemini_json(sys_prompt, parts, temperature=0.1)


@app.post("/api/ingest/pdf")
async def ingest_lecture_pdf(
    pdf_file: UploadFile = File(...),
    course_code: str = Form(""),
    exam_date: str = Form(""),
):
    raw_bytes = await pdf_file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")
    if len(raw_bytes) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF exceeds 20MB safety cap.")

    try:
        doc = fitz.open(stream=raw_bytes, filetype="pdf")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read PDF file: {exc}")

    total_pages = len(doc)
    page_texts: List[str] = []
    for i in range(min(total_pages, 150)):
        txt = doc[i].get_text("text").strip()
        if txt:
            page_texts.append(f"[Page {i + 1}]\n{txt}")
    doc.close()

    if not page_texts:
        raise HTTPException(
            status_code=422,
            detail="This PDF appears to be scanned images with no selectable text. Take a screenshot of the key page and use Course-Rep / Screenshot Scan instead.",
        )

    pages_per_chunk = max(2, min(6, (len(page_texts) + 5) // 6))
    chunks: List[Dict[str, Any]] = []
    for idx in range(0, len(page_texts), pages_per_chunk):
        slice_pages = page_texts[idx : idx + pages_per_chunk]
        start_p = idx + 1
        end_p = min(len(page_texts), idx + len(slice_pages))
        combined = "\n\n".join(slice_pages)
        est_mins = max(20, min(45, len(combined.split()) // 130 * 5 + 20))
        chunks.append(
            {
                "id": f"chunk_{len(chunks) + 1}",
                "title": f"{course_code or pdf_file.filename} — Pages {start_p}-{end_p}",
                "page_range": f"{start_p}-{end_p}",
                "duration_mins": est_mins,
                "excerpt": combined[:4500],
                "completed": False,
                "mastery_score": 0,
            }
        )
        if len(chunks) >= 10:
            break

    return {
        "file_name": pdf_file.filename,
        "course_code": course_code or re.sub(r"\.pdf$", "", pdf_file.filename or "Lecture Note", flags=re.I),
        "total_pages": total_pages,
        "exam_date": exam_date,
        "chunks": chunks,
    }


@app.post("/api/study/generate-quiz")
async def generate_active_recall_quiz(req: StudyQuizRequest):
    sys_prompt = (
        "You are a ruthless, high-standards university examiner creating a Closed-Book Active Recall test "
        "strictly from the provided lecture handout chunk. Do NOT invent material outside the text.\n"
        "Create 3 conceptual MCQs (testing understanding/application, not trivial word matching) "
        "and 2 short-answer recall questions.\n"
        "Return strict JSON:\n"
        "{\n"
        '  "questions": [\n'
        '    {"id": "q1", "type": "mcq", "prompt": "Question text", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "Why this is right"},\n'
        '    {"id": "q4", "type": "short", "prompt": "Explain ... in your own words", "key_points": ["point 1", "point 2"]}\n'
        "  ]\n"
        "}"
    )
    return await call_gemini_json(sys_prompt, [{"text": json.dumps(req.model_dump())}], temperature=0.2)


@app.post("/api/study/grade-answer")
async def grade_active_recall_answers(req: StudyGradeRequest):
    sys_prompt = (
        "You grade a student's Closed-Book Active Recall test strictly against the lecture chunk. "
        "Be honest, pinpoint exact weak concepts they missed, and recommend whether they need a 15-minute spaced-repetition review block tomorrow.\n"
        "Return strict JSON:\n"
        "{\n"
        '  "score_pct": 80,\n'
        '  "passed": true,\n'
        '  "feedback_items": [{"id": "q1", "correct": true, "comment": "Sharp explanation"}],\n'
        '  "weak_concepts": ["Concept A"],\n'
        '  "schedule_review_in_days": 2\n'
        "}"
    )
    return await call_gemini_json(sys_prompt, [{"text": json.dumps(req.model_dump())}], temperature=0.1)


@app.post("/api/schedule/reschedule")
async def dynamic_reschedule_day(
    disruption_text: str = Form(""),
    current_time_hhmm: str = Form("14:00"),
    sleep_time_hhmm: str = Form("23:00"),
    core_colors: str = Form("Green-Blue"),
    armor_type: str = Form("Red"),
    ai_memory_context: str = Form(""),
    current_blocks_json: str = Form("[]"),
    upcoming_deadlines_json: str = Form("[]"),
    audio: Optional[UploadFile] = File(None),
):
    parts: List[Dict[str, Any]] = []
    if audio is not None:
        raw_audio = await audio.read()
        if raw_audio:
            mime = audio.content_type or "audio/webm"
            parts.append({"inline_data": {"mime_type": mime, "data": base64.b64encode(raw_audio).decode("utf-8")}})

    try:
        current_blocks = json.loads(current_blocks_json)
        upcoming_deadlines = json.loads(upcoming_deadlines_json)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid schedule JSON payload.")

    sys_prompt = (
        "You are Core's Dynamic 'Something Came Up' Student Rescheduler.\n"
        "A student's day just got disrupted (lecture shifted, NEPA took light, urgent client fix, fatigue, etc.).\n"
        "Rules:\n"
        "1. Keep LOCKED blocks untouched unless the student explicitly says that lecture/event moved.\n"
        "2. Work strictly within the remaining hours between current_time_hhmm and sleep_time_hhmm.\n"
        "3. Protect in strict priority order: (a) deadlines within 48 hours, (b) active 10X focus pillar task, (c) priority lecture reading chunk.\n"
        "4. Compress remaining flexible tasks into sharp 20-35 minute sprints OR cleanly roll low-priority maintenance tasks to tomorrow so the student finishes today feeling victorious instead of defeated.\n"
        "5. Calibrate tone to their Core/Armor profile and optional ai_memory_context.\n"
        "Return strict JSON:\n"
        "{\n"
        '  "understood_disruption": "1-sentence summary of what happened",\n'
        '  "recovery_strategy": "Calm, practical explanation of what was protected vs rolled to tomorrow",\n'
        '  "updated_blocks": [\n'
        '    {"id": "blk_1", "start": "16:30", "end": "17:15", "title": "Task title", "category": "10x_focus|deadline|reading|locked_lecture|maintenance", "locked": false, "done": false, "alarm_recommended": true}\n'
        "  ],\n"
        '  "rolled_to_tomorrow": ["Task title rolled cleanly"]\n'
        "}"
    )

    parts.append(
        {
            "text": json.dumps(
                {
                    "disruption_text": disruption_text,
                    "current_time_hhmm": current_time_hhmm,
                    "sleep_time_hhmm": sleep_time_hhmm,
                    "core_colors": core_colors,
                    "armor_type": armor_type,
                    "ai_memory_context": ai_memory_context,
                    "current_blocks": current_blocks,
                    "upcoming_deadlines": upcoming_deadlines,
                }
            )
        }
    )

    return await call_gemini_json(sys_prompt, parts, temperature=0.2)

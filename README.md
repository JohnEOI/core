# Core — Student Execution OS (Vite + Capacitor Android APK + FastAPI + Supabase)

## Project Structure
- `src/` — React + TypeScript frontend (Carbon Black `#0F0F0F` & Electric Lime `#5DD62C` theme, `C[o]re` concentric wordmark, Student-Only 8-Scenario Diagnostic, 3-Second Unmasking Reveal, Deep Mirror + 1080×1920 Share Card, 4-Pillar 10X Yearly Goals with Voice Notes, Academic Timetable + Course-Rep & PDF Active Recall Tester, Today Cockpit + "Something Came Up" Dynamic Rescheduler).
- `android-native/` — Native Android manifest (`ACTION_SEND` WhatsApp text/screenshot/PDF Share Sheet, Calendar, Alarms, Mic) and `CoreNativePlugin.java`.
- `.github/workflows/build-apk.yml` — Cloud Android APK compiler (builds a downloadable `.apk` automatically on GitHub with zero local Android Studio setup).
- `backend/` — FastAPI server (`server.py`) powering Gemini 2.5 Flash multimodal audio/vision/PDF/Search Grounding and YouTube Data API v3 practitioner research.
- `supabase/schema.sql` — Complete 6-table PostgreSQL schema, Row Level Security policies, and `lecture-pdfs` bucket.

## Launch in 4 Steps
1. **Supabase:** Create a project, paste `supabase/schema.sql` into the SQL Editor, and click **Run**.
2. **Render Backend (`backend/`):** Create a Web Service on Render connected to your GitHub repo (`rootDir: backend`, build `pip install -r requirements.txt`, start `uvicorn server:app --host 0.0.0.0 --port $PORT`). Add `GEMINI_API_KEY`, `YOUTUBE_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_KEY` in Render Environment Variables.
3. **GitHub Secrets (For Cloud APK Build):** In your GitHub repo → **Settings → Secrets and variables → Actions**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_API_BASE_URL` (your Render URL)
4. **Download & Install APK:** Push to `main`, open the **Actions** tab on GitHub, click **Build Core Android APK**, and download `core-student-os-debug-apk`.

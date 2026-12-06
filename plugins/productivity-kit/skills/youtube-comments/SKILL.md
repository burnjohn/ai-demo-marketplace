---
name: youtube-comments
description: Fetch and analyze comments from YouTube videos using yt-dlp (no API key required). Use when the user asks to read, fetch, scrape, summarize, or analyze comments on a YouTube video — e.g., "get comments from this video", "what are people saying about <YouTube URL>", "summarize feedback on this video", or any request that combines a YouTube URL with comment-related verbs. Auto-installs yt-dlp if missing.
---

# YouTube Comments

Fetch all comments (top-level + replies) from any public YouTube video using `yt-dlp`. No API key required — yt-dlp scrapes YouTube's frontend the same way a browser does, with no quota.

## When to use this skill

Activate when the user asks to:
- Read, fetch, scrape, or download comments from a YouTube video
- Summarize, analyze, theme, or cluster YouTube comments
- Find specific feedback (complaints, praise, questions) in a video's comments
- Gauge viewer sentiment or reactions

**Do NOT use this for:**
- Video metadata only (use a YouTube Data API tool — faster and stable)
- Private videos requiring login — ask the user to authenticate via cookies first (see "Edge cases")
- Bulk scraping across many channels (against YouTube ToS — push back)

## Prerequisites — install yt-dlp if missing

Before fetching, check whether `yt-dlp` is available:

```bash
command -v yt-dlp >/dev/null 2>&1 && yt-dlp --version
```

If missing, install via the first method that succeeds. Try in this order:

```bash
# 1. Homebrew (Mac / Linux)
brew install yt-dlp

# 2. pipx (isolated install, recommended if no brew)
pipx install yt-dlp

# 3. pip (last resort)
pip install --user yt-dlp

# 4. uv (if user has uv installed)
uv tool install yt-dlp
```

If all four fail, stop and tell the user — do not proceed silently.

Also recommended: keep yt-dlp current. If you see JSON parse errors or extractor failures, update first:
```bash
brew upgrade yt-dlp   # or: pip install --upgrade yt-dlp
```

## Fetching comments

### Default: all comments + all replies, public video

```bash
mkdir -p /tmp/yt-comments
cd /tmp/yt-comments
yt-dlp \
  --write-comments \
  --skip-download \
  --write-info-json \
  --no-warnings \
  --extractor-args "youtube:max_comments=all,all,all,all" \
  -o "%(id)s" \
  "<VIDEO_URL>"
```

This produces `<VIDEO_ID>.info.json` with all metadata plus a `comments` array.

The `max_comments` tuple is `max_comments,max_replies_per_thread,max_threads,max_replies_total` — `all` for each removes every limit.

### Variants

**Limit count** (faster, safer for popular videos):
```bash
--extractor-args "youtube:max_comments=500,all,all,all"
```

**Sort by newest** (default is top):
```bash
--extractor-args "youtube:comment_sort=new"
```

**Private / age-restricted / members-only** — use the user's browser cookies:
```bash
--cookies-from-browser chrome
# or: firefox, safari, edge, brave, chromium
```

## Parsing the output

Comments live at `.comments[]` in the `.info.json` file. Each entry:

| Field | Description |
|---|---|
| `id` | Unique comment ID |
| `text` | Comment text (may contain emoji and newlines) |
| `author` | Display name |
| `author_id` | Channel ID (`UC...`) |
| `like_count` | Number of likes |
| `timestamp` | Unix timestamp |
| `parent` | `"root"` for top-level, else parent comment ID |
| `is_pinned` | Pinned by creator |
| `author_is_uploader` | Author is the video uploader |
| `is_favorited` | Hearted by the creator |

### Quick recipes (require `jq`)

Extract just the comments array:
```bash
jq '.comments' "<VIDEO_ID>.info.json" > comments.json
```

Count comments:
```bash
jq '.comments | length' "<VIDEO_ID>.info.json"
```

Plain-text export sorted by likes:
```bash
jq -r '.comments | sort_by(-(.like_count // 0))[] |
  "[\(.like_count // 0)👍] \(.author): \(.text)"' "<VIDEO_ID>.info.json"
```

Top-level comments only (no replies):
```bash
jq '[.comments[] | select(.parent == "root")]' "<VIDEO_ID>.info.json"
```

Filter for a keyword:
```bash
jq '[.comments[] | select(.text | test("keyword"; "i"))]' "<VIDEO_ID>.info.json"
```

## Edge cases

| Symptom | Cause | Fix |
|---|---|---|
| `comments` field is `null` or missing | Comments disabled on video | Tell the user — nothing to fetch |
| Very slow / hangs | Video has 100k+ comments | Ask user for a limit (`max_comments=500`) before retrying |
| `Video unavailable` / `Sign in to confirm your age` | Age-restricted, private, or members-only | Re-run with `--cookies-from-browser chrome` |
| `HTTP Error 429: Too Many Requests` | Rate-limited | Wait 2–5 min, retry with `--cookies-from-browser` |
| `Failed to extract any player response` / JSON parse errors | YouTube changed frontend, yt-dlp outdated | `brew upgrade yt-dlp` (or pip upgrade) |
| Geo-blocked | Region restriction | User needs a VPN, or pick another video |

## Workflow examples

**"Get all comments from https://youtube.com/watch?v=dQw4w9WgXcQ"**
1. Verify yt-dlp installed (install if not)
2. Run the default fetch command
3. Report: total count, file location, top 5 by likes
4. Ask if they want a summary or export format

**"What are people saying about <URL>?"**
1. Fetch with `max_comments=500` (enough signal, fast)
2. Read the `comments` array via jq or Read tool
3. Summarize themes — group by sentiment, topic, recurring questions
4. Quote 2–3 representative comments per theme

**"Find complaints in the comments of <URL>"**
1. Fetch comments
2. Filter for negative sentiment patterns (e.g., "bad", "terrible", "scam", "broken", "doesn't work")
3. Sort by like count (more likes = more agreement)
4. Show top 10 with author + like count

**"Compare reactions across <URL1> and <URL2>"**
1. Fetch both into separate files (`%(id)s` naming keeps them separate automatically)
2. Summarize each independently
3. Highlight contrasts (different concerns, different reception)

## Output hygiene

- Always tell the user the file path and total comment count after fetching
- If the file is large (>5 MB), don't paste contents into chat — work with `jq` queries instead
- When summarizing, preserve a few literal quotes — paraphrased summaries lose the user's actual point
- Don't expose author IDs unless asked (privacy)

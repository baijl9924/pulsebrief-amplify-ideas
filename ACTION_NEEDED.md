# Action Needed: 3-Minute Launch & Submission Packet (AWS Amplify Your Ideas)

**Competition**: AWS Amplify Your Ideas (`builder.aws.com`)  
**Prize Pool**: `$100,000 USD` Cash + `$50,000` AWS Credits (`5 × $15,000` Category Champions + `5 × $5,000` Runners-Up)  
**Deadline**: `January 15, 2027 at 11:59 PM PT`  
**Target Category Tag**: `#workplace-efficiency`  
**Project**: `PulseBrief` — Asynchronous Incident Postmortem, SLA Drift & Action-Item Ownership Hub  
**GitHub Repo**: `https://github.com/baijl9924/pulsebrief-amplify-ideas`

---

## Step 1 (60 seconds): Capture AWS Agent Toolkit Proof & Deploy Live to AWS Amplify Free Tier

Run these commands on your local machine (with latest AWS CLI v2 + `aws login` authenticated):

```bash
# 1. Install the official AWS Amplify skill in the AWS Agent Toolkit & screenshot this output!
aws agent-toolkit add-skill --skill-name aws-amplify

# 2. Clone the repo & verify build locally
git clone https://github.com/baijl9924/pulsebrief-amplify-ideas.git
cd pulsebrief-amplify-ideas
npm ci && npm run build

# 3. Verify credentials, create the Amplify Gen 3 app on Basic plan ($0/month), and deploy!
aws amplifygen3 app list
aws amplifygen3 create --name pulsebrief
aws amplifygen3 deploy
```

> **Note on `aws amplifygen3 deploy`**:
> - Deploys to `preview` first (and prints your live `Visit: https://...amplify.app` URL).
> - Automatically provisions Managed Serverless PostgreSQL 17, runs `migrations/20261226000100_create_pulsebrief_schema.sql`, runs `db lint` to verify RLS, configures Better Auth from `amplify.jsonc`, and injects `AMPLIFY_BACKEND_URL` + `AMPLIFY_BACKEND_PUBLISHABLE_KEY`.
> - Once verified on `preview`, promote to production with `aws amplifygen3 deploy -e production` to get your permanent `https://pulsebrief.amplify.app` URL!
> - **Keep the app live** throughout judging (and visit it once every 5–6 days if needed, since Basic plan backends pause after 7 days of zero traffic).

### Screenshots to Capture as Proof (2 screenshots total)
1. Terminal screenshot showing `aws agent-toolkit add-skill --skill-name aws-amplify` succeeding (required Agent Toolkit Proof!).
2. Terminal screenshot showing `aws amplifygen3 deploy` succeeding with your live `https://...amplify.app` URL (and optionally commit both to `docs/proof/` or attach directly in your `builder.aws.com` article!).

---

## Step 2 (60 seconds): Upload HD Demo Video (`< 3 minutes` requirement)

- Ready-to-upload HD walkthrough video is at:  
  `/root/.gemini/antigravity/scratch/earn-100/aws-amplify-ideas/demo.mp4`
- Specs: `1280×720`, H.264 (`yuv420p`), ~72 seconds, silent with crisp visual step captions showing all 5 interactive views, blameless linter, PostgreSQL 17 RLS matrix, and adaptive dark mode.
- Upload `demo.mp4` to YouTube (Unlisted/Public) or directly into your `builder.aws.com` post, and paste the link into the bottom of the article.

---

## Step 3 (60 seconds): Publish Your Submission Article on `builder.aws.com`

1. Sign in to `https://builder.aws.com` and click **Write Article / Submit to Amplify Your Ideas**.
2. **Exact Category Tag**: `#workplace-efficiency` (do NOT misspell or omit!).
3. **Title**:  
   `Building PulseBrief: Async Incident Postmortems and SLA Drift Tracking on AWS Amplify Gen 3`
4. **Body**: Copy-paste the full contents of:  
   `/root/.gemini/antigravity/scratch/earn-100/aws-amplify-ideas/ARTICLE_BUILDER_AWS.md`
5. Replace the two placeholder links at the bottom of the article with:
   - Your live Amplify URL (`https://pulsebrief.amplify.app` or preview URL)
   - Your uploaded `demo.mp4` video link
6. Attach your Agent Toolkit proof screenshot (`aws agent-toolkit add-skill --skill-name aws-amplify`) and 2–3 app screenshots from `docs/screenshots/` (`01-command-board.png`, `04-postmortem-lint.png`, `08-exec-rls-dashboard.png`).
7. Hit **Publish** and confirm your article appears under the `#workplace-efficiency` Amplify Your Ideas submission tag!

---

## Pre-Submission Checklist

- [x] Real AWS Amplify Gen 3 architecture (`amplify.jsonc`, `migrations/*.sql`, Better Auth, Managed Postgres 17, RLS, `@aws-amplifygen3/backend-client-js`)
- [x] `npm run build` (`tsc --noEmit && vite build`) passes with 0 errors
- [x] 30 / 30 Vitest unit, schema-security, and UI integration tests passing
- [x] Live headless Chrome verification passed with 0 console errors & 10 UI screenshots captured
- [x] HD 720p `demo.mp4` rendered (~72s, under 3-minute cap)
- [x] Publication-grade ~950-word article hitting all 6 official judging prompts (`ARTICLE_BUILDER_AWS.md`)
- [x] Public GitHub repository pushed under `baijl9924/pulsebrief-amplify-ideas` with zero secrets
- [ ] Run `aws agent-toolkit add-skill --skill-name aws-amplify` + `aws amplifygen3 deploy` on your AWS account (Step 1)
- [ ] Upload `demo.mp4` & publish article with `#workplace-efficiency` on `builder.aws.com` (Steps 2–3)

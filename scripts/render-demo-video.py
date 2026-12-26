#!/usr/bin/env python3
"""
Render a 72-second 1280x720 HD silent captioned walkthrough (`demo.mp4`, H.264 yuv420p)
from live rendered Chrome screenshots of PulseBrief.
"""
import os
import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SHOTS_DIR = ROOT / "docs" / "screenshots"
OUT_VIDEO = ROOT / "demo.mp4"

WIDTH, HEIGHT = 1280, 720
FPS = 30

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def make_title_card(
    eyebrow: str,
    title: str,
    subtitle: str,
    pills: list[str],
    footer: str,
) -> Image.Image:
    img = Image.new("RGB", (WIDTH, HEIGHT), (11, 16, 27))
    draw = ImageDraw.Draw(img)

    # Subtle top accent bar & layered gradient bands
    for y in range(HEIGHT):
        ratio = y / HEIGHT
        r = int(11 + 8 * ratio)
        g = int(16 + 14 * ratio)
        b = int(27 + 28 * ratio)
        draw.line([(0, y), (WIDTH, y)], fill=(r, g, b))

    draw.rectangle([(0, 0), (WIDTH, 6)], fill=(37, 99, 235))

    # Subtle geometric grid accent on right
    for x in range(860, WIDTH, 48):
        draw.line([(x, 0), (x, HEIGHT)], fill=(26, 39, 64), width=1)
    for y in range(0, HEIGHT, 48):
        draw.line([(860, y), (WIDTH, y)], fill=(26, 39, 64), width=1)

    # Eyebrow pill
    f_eyebrow = load_font(FONT_MONO, 17)
    ey_w = int(draw.textlength(eyebrow, font=f_eyebrow)) + 28
    draw.rounded_rectangle([(84, 128), (84 + ey_w, 164)], radius=18, fill=(23, 37, 84), outline=(59, 130, 246), width=2)
    draw.text((98, 136), eyebrow, font=f_eyebrow, fill=(147, 197, 253))

    # Main title
    f_title = load_font(FONT_BOLD, 56)
    draw.text((84, 194), title, font=f_title, fill=(248, 250, 252))

    # Subtitle wrapped cleanly
    f_sub = load_font(FONT_REG, 24)
    y_cursor = 278
    for line in subtitle.split("\n"):
        draw.text((84, y_cursor), line, font=f_sub, fill=(148, 163, 184))
        y_cursor += 36

    # Feature pills
    f_pill = load_font(FONT_MONO, 16)
    px = 84
    py = 408
    for p in pills:
        pw = int(draw.textlength(p, font=f_pill)) + 28
        if px + pw > WIDTH - 84:
            px = 84
            py += 46
        draw.rounded_rectangle([(px, py), (px + pw, py + 36)], radius=8, fill=(24, 34, 53), outline=(52, 71, 102), width=1)
        draw.text((px + 14, py + 9), p, font=f_pill, fill=(226, 232, 240))
        px += pw + 12

    # Footer strip
    draw.line([(84, HEIGHT - 96), (WIDTH - 84, HEIGHT - 96)], fill=(36, 50, 74), width=1)
    f_foot = load_font(FONT_REG, 18)
    draw.text((84, HEIGHT - 70), footer, font=f_foot, fill=(129, 146, 168))
    return img


def make_captioned_slide(shot_name: str, step_tag: str, caption: str, subcaption: str) -> Image.Image:
    base = Image.open(SHOTS_DIR / shot_name).convert("RGBA").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)

    overlay = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    # Frosted dark caption bar pinned cleanly along bottom edge
    bar_h = 84
    bar_top = HEIGHT - bar_h
    odraw.rectangle([(0, bar_top), (WIDTH, HEIGHT)], fill=(11, 16, 27, 232))
    odraw.rectangle([(0, bar_top), (WIDTH, bar_top + 2)], fill=(59, 130, 246, 255))

    f_tag = load_font(FONT_MONO, 14)
    f_cap = load_font(FONT_BOLD, 21)
    f_sub = load_font(FONT_REG, 15)

    tag_w = int(odraw.textlength(step_tag, font=f_tag)) + 20
    odraw.rounded_rectangle([(24, bar_top + 14), (24 + tag_w, bar_top + 40)], radius=6, fill=(37, 99, 235, 255))
    odraw.text((34, bar_top + 19), step_tag, font=f_tag, fill=(255, 255, 255, 255))

    odraw.text((36 + tag_w, bar_top + 14), caption, font=f_cap, fill=(248, 250, 252, 255))
    odraw.text((24, bar_top + 49), subcaption, font=f_sub, fill=(186, 200, 220, 255))

    composed = Image.alpha_composite(base, overlay).convert("RGB")
    return composed


def main() -> None:
    scenes: list[tuple[Image.Image, float]] = [
        (
            make_title_card(
                eyebrow="AWS AMPLIFY YOUR IDEAS  •  #workplace-efficiency",
                title="PulseBrief",
                subtitle="Asynchronous Incident Postmortem, SLA Drift & Action-Item Hub\nBuilt with AWS Amplify Gen 3 & the AWS Agent Toolkit (aws-amplify skill)",
                pills=[
                    "amplify.jsonc",
                    "Managed PostgreSQL 17",
                    "Row-Level Security (RLS)",
                    "Better Auth",
                    "@aws-amplifygen3/backend-client-js",
                    "Basic Plan $0/mo",
                ],
                footer="github.com/baijl9924/pulsebrief-amplify-ideas   •   Live Walkthrough (72s, HD 720p)",
            ),
            6.5,
        ),
        (
            make_captioned_slide(
                "01-command-board.png",
                "01 / COMMAND BOARD",
                "Real-Time Incident Command Board & Mitigation SLA Budgets",
                "Live KPI telemetry (Active Incidents, Avg MTTD/MTTR, SLA Compliance, Overdue Actions) with visual SLA drift bars.",
            ),
            7.0,
        ),
        (
            make_captioned_slide(
                "02-declare-dialog.png",
                "02 / DECLARE INCIDENT",
                "Native Accessible <dialog> with Severity-Tiered SLA Auto-Defaults",
                "Choosing SEV-1 through SEV-4 automatically calibrates mitigation SLA ceilings and validates fields after interaction.",
            ),
            6.5,
        ),
        (
            make_captioned_slide(
                "03-timeline-workspace.png",
                "03 / TIMELINE & RUNBOOK",
                "Structured Evidence Timeline, Root Cause & Runbook Verification Gates",
                "Log UTC events with trace IDs/PR refs; Mitigation & Resolution entries automatically freeze SLA clocks.",
            ),
            7.5,
        ),
        (
            make_captioned_slide(
                "04-postmortem-lint.png",
                "04 / BLAMELESS LINTER",
                "Automated Blameless Language Linter Catches Individual-Fault Phrasing",
                "Flags anti-patterns like 'forgot to' or 'human error' before postmortems reach team wikis.",
            ),
            7.0,
        ),
        (
            make_captioned_slide(
                "05-postmortem-clean.png",
                "05 / 1-CLICK REFRAME",
                "1-Click Systemic Reframing & Instant Markdown Postmortem Compiler",
                "Rewrites narratives into guardrail gaps and compiles executive telemetry, UTC timeline, and owned actions.",
            ),
            7.0,
        ),
        (
            make_captioned_slide(
                "06-postmortem-json.png",
                "06 / JSON EXPORT",
                "Structured JSON Schema Export (pulsebrief.postmortem.v1)",
                "Ready for zero-friction ingestion into Jira, Linear, PagerDuty, or GitHub Issues.",
            ),
            5.5,
        ),
        (
            make_captioned_slide(
                "07-action-tracker.png",
                "07 / ACTION SLA TRACKER",
                "Cross-Incident Action Ownership & Role-Gated SLA Escalations",
                "Tracks overdue P0/P1 engineering follow-ups with Responder -> Lead -> Exec escalation guardrails.",
            ),
            6.5,
        ),
        (
            make_captioned_slide(
                "08-exec-rls-dashboard.png",
                "08 / EXEC RELIABILITY",
                "Executive Readiness Score & Service Reliability Scorecard",
                "Compares observed mitigation clocks against severity targets and surfaces service-level SLA hotspots.",
            ),
            6.5,
        ),
        (
            make_captioned_slide(
                "09-amplify-rls-matrix.png",
                "09 / AMPLIFY GEN 3 RLS",
                "PostgreSQL 17 Row-Level Security Across All 6 Tenant Tables",
                "Per-operation RLS policies with (select auth.uid()), private.my_workspace_ids() helpers, and security_invoker views.",
            ),
            6.5,
        ),
        (
            make_captioned_slide(
                "10-dark-mode-board.png",
                "10 / ADAPTIVE DARK MODE",
                "Native light-dark() Adaptive Theme with Zero-FOUC Bootstrap",
                "Respects OS color-scheme by default with a 2-state header override built on Modern Web Guidance.",
            ),
            5.5,
        ),
        (
            make_title_card(
                eyebrow="1-CLI FULL-STACK DEPLOY ON AWS AMPLIFY FREE TIER",
                title="Ship in 2 Minutes",
                subtitle="1. aws agent-toolkit add-skill --skill-name aws-amplify\n2. aws amplifygen3 create --name pulsebrief\n3. aws amplifygen3 deploy   (Hosting + Postgres 17 + Better Auth + RLS)",
                pills=[
                    "30/30 Vitest Tests Passing",
                    "0 Console Errors",
                    "Dual-Mode Cloud + Sandbox",
                    "$0/month Basic Plan",
                ],
                footer="PulseBrief  •  Built for AWS Amplify Your Ideas (#workplace-efficiency)",
            ),
            6.0,
        ),
    ]

    fade = 0.5
    with tempfile.TemporaryDirectory(prefix="pulsebrief-demo-") as tmp:
        tmp_dir = Path(tmp)
        inputs: list[str] = []
        filter_parts: list[str] = []

        for idx, (img, dur) in enumerate(scenes):
            frame_path = tmp_dir / f"scene_{idx:02d}.png"
            img.save(frame_path, "PNG")
            inputs.extend(["-loop", "1", "-t", f"{dur:.2f}", "-i", str(frame_path)])
            filter_parts.append(f"[{idx}:v]fps={FPS},format=yuv420p,setsar=1[v{idx}]")

        # Chain smooth xfade transitions
        prev_label = "v0"
        elapsed = scenes[0][1]
        for idx in range(1, len(scenes)):
            offset = max(0.1, elapsed - fade)
            out_label = f"xf{idx}" if idx < len(scenes) - 1 else "vout"
            filter_parts.append(
                f"[{prev_label}][v{idx}]xfade=transition=fade:duration={fade:.2f}:offset={offset:.2f}[{out_label}]"
            )
            prev_label = out_label
            elapsed = offset + scenes[idx][1]

        filter_complex = ";".join(filter_parts)
        cmd = [
            "ffmpeg",
            "-y",
            *inputs,
            "-filter_complex",
            filter_complex,
            "-map",
            f"[{prev_label}]",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-an",
            str(OUT_VIDEO),
        ]
        subprocess.run(cmd, check=True)
        size_mb = OUT_VIDEO.stat().st_size / (1024 * 1024)
        print(f"Rendered {OUT_VIDEO} ({size_mb:.2f} MB, ~{elapsed:.1f}s)")


if __name__ == "__main__":
    main()

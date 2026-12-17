#!/usr/bin/env python3
"""Draw docs/architecture.png — the read path, the rule engine and the consumers.

Kept as a script (not a binary blob) so the diagram can be regenerated whenever
the seams move: python3 tools/architecture.py
"""
from __future__ import annotations

import os

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

BG = "#ffffff"
INK = "#172b4d"
MUTED = "#5e6c84"
ACCENT = "#0b6a4f"
ACCENT_SOFT = "#e6f4ef"
PANEL = "#f4f5f7"
BORDER = "#c1c7d0"
FAIL = "#ae2a19"

fig, ax = plt.subplots(figsize=(13.2, 8.2), dpi=170)
ax.set_xlim(0, 1)
ax.set_ylim(0, 1)
ax.axis("off")
fig.patch.set_facecolor(BG)


def box(x, y, w, h, title, lines, *, face=PANEL, edge=BORDER, title_color=INK, dashed=False, title_size=10.5):
    patch = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.008,rounding_size=0.012",
        linewidth=1.1,
        edgecolor=edge,
        facecolor=face,
        linestyle=(0, (4, 3)) if dashed else "solid",
        zorder=2,
    )
    ax.add_patch(patch)
    ax.text(x + 0.012, y + h - 0.028, title, fontsize=title_size, fontweight="bold",
            color=title_color, ha="left", va="top", zorder=3)
    for i, line in enumerate(lines):
        ax.text(x + 0.012, y + h - 0.062 - i * 0.034, line, fontsize=8.4, color=MUTED,
                ha="left", va="top", zorder=3)


def arrow(start, end, *, color=INK, style="-|>", width=1.3, dashed=False, label=None,
          label_xy=None, label_size=7.8):
    ax.add_patch(
        FancyArrowPatch(
            start,
            end,
            arrowstyle=style,
            mutation_scale=13,
            linewidth=width,
            color=color,
            linestyle=(0, (4, 3)) if dashed else "solid",
            shrinkA=2,
            shrinkB=2,
            zorder=1,
        )
    )
    if label:
        lx, ly = label_xy or ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)
        ax.text(lx, ly, label, fontsize=label_size, color=color, ha="center", va="center",
                bbox={"boxstyle": "round,pad=0.2", "facecolor": BG, "edgecolor": "none"}, zorder=4)


ax.text(0.012, 0.972, "Greenlight — architecture", fontsize=17, fontweight="bold", color=INK)
ax.text(0.012, 0.938,
        "One read path from Jira to a decision, one write path back. Every consumer (UI, MCP, Rovo) reads the same brief.",
        fontsize=9.4, color=MUTED)

# ── the source of truth ────────────────────────────────────────────────────────
box(0.015, 0.27, 0.175, 0.62, "Jira Cloud",
    ["versions (fixVersion)", "issues + status + priority", "comment threads (ADF)", "issue links", "", "read:jira-work", "write:jira-work"],
    face="#ffffff")

# ── transport ──────────────────────────────────────────────────────────────────
arrow((0.192, 0.70), (0.268, 0.77), color=ACCENT, label="REST v3\nas the user", label_xy=(0.225, 0.62))

box(0.272, 0.68, 0.185, 0.21, "Jira client",
    ["src/jira/client.js", "search/jql → /search fallback", "asUser, then asApp"])

box(0.272, 0.40, 0.185, 0.23, "Normalise",
    ["src/core/normalize.js", "ADF → plain text", "issue → {status category,", "owner, comments, links}"])

arrow((0.365, 0.68), (0.365, 0.635), color=INK)

# ── the rules ──────────────────────────────────────────────────────────────────
box(0.505, 0.44, 0.215, 0.45, "Rules engine",
    ["src/core/readiness.js", "", "blockers      30", "unanswered    20", "ownership     15", "in flight     15", "late scope    10", "freshness     10", "", "warn = half the weight"],
    face=ACCENT_SOFT, edge=ACCENT, title_color=ACCENT)

arrow((0.458, 0.52), (0.503, 0.57), color=INK)

box(0.505, 0.255, 0.215, 0.165, "Brief",
    ["score · verdict · headline", "gaps with receipts", "release-note draft"],
    face="#ffffff")

arrow((0.612, 0.438), (0.612, 0.425), color=INK)

# ── consumers ──────────────────────────────────────────────────────────────────
box(0.775, 0.735, 0.21, 0.125, "Issue panel", ["what this issue costs", "the ship decision"], face="#ffffff")
box(0.775, 0.585, 0.21, 0.125, "Project page", ["six gates, the questions,", "release-note draft"], face="#ffffff")
box(0.775, 0.435, 0.21, 0.125, "MCP tools  (rovo:mcp)", ["ship-readiness · blockers", "questions · notes draft"], face="#ffffff")
box(0.775, 0.285, 0.21, 0.125, "Rovo agent", ["Greenlight Steward", "same four answers in chat"], face="#ffffff")

for y in (0.797, 0.647, 0.497, 0.347):
    arrow((0.722, 0.33), (0.773, y), color=INK, width=1.0)

# ── the write path ─────────────────────────────────────────────────────────────
arrow((0.80, 0.185), (0.10, 0.185), color=FAIL, dashed=True, width=1.2,
      label="one write path: \"Post brief\" → ADF comment (the only mutation in the app)",
      label_xy=(0.47, 0.205), label_size=8.2)

ax.text(0.015, 0.10,
        "41 unit tests plus 9 end-to-end tests run the same scoring code the app runs. "
        "The demo dataset lives in fixtures/demo.mjs.",
        fontsize=8.6, color=MUTED)
ax.text(0.015, 0.062,
        "Nothing is written to Jira until a person presses a button, and the app never transitions, assigns or deletes.",
        fontsize=8.6, color=MUTED)

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "architecture.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
fig.savefig(out, bbox_inches="tight", facecolor=BG)
print(f"wrote {os.path.normpath(out)}")

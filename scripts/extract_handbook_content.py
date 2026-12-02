"""
Extract the reusable body of the 14-11-2026 sample handbook (project
walkthroughs for builds 1-6 and the nine-skill question bank) into a
structured JSON file consumed by scripts/generate_interview_handbook.py.

Front matter, the new build 7 walkthrough and the references section are
authored directly in the generator, so only the parsed pages are stored here.

Usage:
  python3 scripts/extract_handbook_content.py \
      "upload/Vaibhav_Balan_Data_Analyst_Interview_Handbook 14-11-2026.pdf" \
      scripts/handbook-content.json
"""

import json
import re
import sys

import fitz  # PyMuPDF

SECTION_LABELS = {
    "Problem",
    "Data and grain",
    "How it works",
    "KPI mathematics",
    "Billing logic",
    "Data quality logic",
    "Demo sequence",
    "Scenario and action",
    "Validation",
    "Production extension",
    "60-second answer",
    "INTERVIEW WALKTHROUGH",
    "Portfolio dashboard preview with simulated data",
}

WALKTHROUGH_TITLES = {
    "Logistics Operations & MIS Control Tower",
    "Logistics Delivery Performance Analytics",
    "Workforce Attrition & Retention Analytics",
    "Fleet Operations & Utilization Analytics",
    "Real-Time Sales Analytics Platform",
    "Enterprise Data Warehouse & Self-Service BI",
}


def page_lines(page):
    """Reading-order lines with bold / mono / size classification."""
    out = []
    d = page.get_text("dict")
    for block in d["blocks"]:
        if block.get("type") != 0:
            continue
        for line in block["lines"]:
            spans = [s for s in line["spans"] if s["text"].strip()]
            if not spans:
                continue
            text = "".join(s["text"] for s in line["spans"]).strip()
            total = sum(len(s["text"]) for s in spans)
            bold_chars = sum(len(s["text"]) for s in spans if s["flags"] & 16)
            mono = any("Mono" in s["font"] or "Courier" in s["font"] for s in spans)
            size = max(s["size"] for s in spans)
            out.append(
                {
                    "text": text,
                    "bold": bold_chars > total * 0.5,
                    "mono": mono,
                    "size": size,
                    "y": round(line["bbox"][1], 1),
                    "x": round(line["bbox"][0], 1),
                }
            )
    out.sort(key=lambda l: (l["y"], l["x"]))
    return out


def is_label(text):
    if text in SECTION_LABELS:
        return True
    if re.match(r"^Practice .+\(illustrative\)$", text):
        return True
    if re.match(r"^Practice calculation$", text) or re.match(r"^Practice pseudocode$", text):
        return True
    return False


def parse_project(pno1, doc):
    """Parse a two-page project spread (1-indexed page numbers)."""
    lines = page_lines(doc[pno1 - 1]) + page_lines(doc[pno1])
    proj = {"title": [], "roles": "", "link": "", "sections": [], "walkthrough": []}

    state = "title"
    cur_label = None
    cur = None  # current walkthrough token dict

    for line in lines:
        t = line["text"]
        if not t:
            continue

        # Page-1 eyebrow "PROJECT n OF 6"
        if re.match(r"^PROJECT \d+ OF \d+$", t):
            state = "title"
            continue

        big = line["size"] >= 23 and line["bold"]
        if state == "title" and big:
            proj["title"].append(t)
            continue
        if state == "title":
            # first regular line after the big title = roles
            proj["roles"] = t
            state = "link"
            continue
        if state == "link":
            if t.startswith("Open"):
                proj["link"] = t
                state = "body"
            else:
                state = "body"  # fallthrough: treat as first section
            if state == "body":
                cur_label = None
            if state == "link":
                continue

        if state == "body":
            if line["bold"] and is_label(t):
                cur_label = t
                proj["sections"].append({"label": t, "text": ""})
                continue
            if proj["sections"]:
                proj["sections"][-1]["text"] = (proj["sections"][-1]["text"] + " " + t).strip()
            continue

        if state == "walk":
            if line["bold"] and t in WALKTHROUGH_TITLES:
                continue  # repeated title heading on the walkthrough page
            if line["bold"] and is_label(t):
                cur = {"kind": "label", "label": t, "text": "", "items": []}
                proj["walkthrough"].append(cur)
                continue
            if line["bold"]:
                cur = {"kind": "qa", "q": t, "a": ""}
                proj["walkthrough"].append(cur)
                continue
            if cur is None:
                continue
            if cur["kind"] == "label":
                cur["text"] = (cur["text"] + " " + t).strip()
            elif cur["kind"] == "qa":
                cur["a"] = (cur["a"] + " " + t).strip()
            continue

    # detect the walkthrough page: everything before "INTERVIEW WALKTHROUGH"
    # belongs to page 1, so split the collected tokens.
    tokens = proj["walkthrough"]
    proj["walkthrough"] = tokens
    proj["title"] = " ".join(proj["title"]).strip()
    return proj


def parse_projects(doc):
    """Projects live on pages 6-17 as six 2-page spreads."""
    projects = []
    for i in range(6):
        pno1 = 6 + i * 2
        # page 1 -> body sections; page 2 -> walkthrough
        p1 = page_lines(doc[pno1 - 1])
        p2 = page_lines(doc[pno1])
        proj = {"title": [], "roles": "", "link": "", "sections": [], "walkthrough": []}

        mode = "title"
        for line in p1:
            t = line["text"]
            if re.match(r"^PROJECT \d+ OF \d+$", t):
                mode = "title"
                continue
            if mode == "title":
                if line["size"] >= 23 and line["bold"]:
                    proj["title"].append(t)
                    continue
                proj["roles"] = t
                mode = "link"
                continue
            if mode == "link":
                if t.startswith("Open"):
                    proj["link"] = t
                    mode = "body"
                    continue
                # some spreads go straight into the first section
                mode = "body"
            if mode == "body":
                if line["bold"] and is_label(t):
                    proj["sections"].append({"label": t, "text": ""})
                    continue
                if proj["sections"]:
                    proj["sections"][-1]["text"] = (
                        proj["sections"][-1]["text"] + " " + t
                    ).strip()

        mode = "walk"
        cur = None
        for line in p2:
            t = line["text"]
            if mode == "walk":
                if line["bold"] and t in WALKTHROUGH_TITLES:
                    continue
                if line["bold"] and re.match(r"^INTERVIEW WALKTHROUGH$", t):
                    continue
                if line["bold"] and is_label(t):
                    cur = {"kind": "label", "label": t, "text": "", "items": []}
                    proj["walkthrough"].append(cur)
                    continue
                if line["bold"] and line["size"] >= 12:
                    continue  # repeated title in a size variant
                if line["bold"]:
                    cur = {"kind": "qa", "q": t, "a": ""}
                    proj["walkthrough"].append(cur)
                    continue
                if cur is None:
                    continue
                if cur["kind"] == "label":
                    cur["text"] = (cur["text"] + " " + t).strip()
                elif cur["kind"] == "qa":
                    cur["a"] = (cur["a"] + " " + t).strip()

        proj["title"] = " ".join(proj["title"]).strip()
        projects.append(proj)
    return projects


def parse_skills(doc):
    """The question bank spans pages 18-108 (9 skills x 100 Q&A)."""
    skills = []
    cur_skill = None
    cur_topic = None
    cur_q = None
    phase = "header"  # header -> title -> intro -> topics

    for pno in range(17, 108):
        for line in page_lines(doc[pno]):
            t = line["text"]
            if not t:
                continue

            m = re.match(r"^SKILL (\d+) OF 9", t)
            if m:
                cur_skill = {
                    "n": int(m.group(1)),
                    "title": [],
                    "intro": "",
                    "topics": [],
                }
                skills.append(cur_skill)
                cur_topic = None
                cur_q = None
                phase = "title"
                continue

            if cur_skill is None:
                continue

            if phase == "title":
                if line["size"] >= 23 and line["bold"]:
                    cur_skill["title"].append(t)
                    continue
                phase = "intro"

            if phase == "intro":
                if line["bold"] and re.match(r"^\d{2} ", t):
                    cur_topic = {"num": t[:2], "name": t[3:], "qas": []}
                    cur_skill["topics"].append(cur_topic)
                    phase = "topics"
                    cur_q = None
                    continue
                cur_skill["intro"] = (cur_skill["intro"] + " " + t).strip()
                continue

            # topics phase
            if line["bold"] and re.match(r"^\d{2} [A-Za-z]", t) and line["size"] < 14:
                cur_topic = {"num": t[:2], "name": t[3:], "qas": []}
                cur_skill["topics"].append(cur_topic)
                cur_q = None
                continue
            m_q = re.match(r"^Q(\d{3}) (.*)$", t)
            if line["bold"] and m_q:
                cur_q = {"n": int(m_q.group(1)), "q": m_q.group(2).strip(), "a": ""}
                if cur_topic is not None:
                    cur_topic["qas"].append(cur_q)
                continue
            if line["bold"] and cur_q is not None:
                # wrapped bold question line
                cur_q["q"] = (cur_q["q"] + " " + t).strip()
                continue
            if cur_q is not None:
                cur_q["a"] = (cur_q["a"] + " " + t).strip()

    for s in skills:
        s["title"] = " ".join(s["title"]).strip()
        s["intro"] = s["intro"].strip()
    return skills


def main():
    src, dst = sys.argv[1], sys.argv[2]
    doc = fitz.open(src)
    data = {
        "source": src,
        "projects": parse_projects(doc),
        "skills": parse_skills(doc),
    }
    doc.close()

    with open(dst, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)

    # sanity report
    n_q = sum(len(t["qas"]) for s in data["skills"] for t in s["topics"])
    empty_a = sum(
        1 for s in data["skills"] for t in s["topics"] for q in t["qas"] if not q["a"]
    )
    empty_q = sum(
        1 for s in data["skills"] for t in s["topics"] for q in t["qas"] if not q["q"]
    )
    print(f"projects={len(data['projects'])} skills={len(data['skills'])}")
    for s in data["skills"]:
        print(
            f"  skill {s['n']}: '{s['title'][:52]}' topics={len(s['topics'])} "
            f"qas={sum(len(t['qas']) for t in s['topics'])}"
        )
    print(f"total Q&A={n_q} empty_answers={empty_a} empty_questions={empty_q}")
    for i, p in enumerate(data["projects"], 1):
        print(
            f"  project {i}: '{p['title'][:52]}' sections={len(p['sections'])} "
            f"walk_tokens={len(p['walkthrough'])}"
        )


if __name__ == "__main__":
    main()

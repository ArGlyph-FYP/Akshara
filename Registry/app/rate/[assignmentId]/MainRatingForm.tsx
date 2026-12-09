"use client";

import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, Image as ImageIcon, Eraser, Eye, EyeOff, Hand, Info, Languages, Layers, CircleDashed, ZoomIn, Loader2, Minus, PanelRightClose, Plus, SquareDashedMousePointer, X } from "lucide-react";
import Link from "next/link";
import { useNextItem } from "@/lib/useNextItem";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CriterionGuidePanel } from "@/components/CriterionGuidePanel";
import { useSaveExitText } from "@/components/SaveExitButton";
import { ImageAnnotator, FLAG_STYLE, colorFor, type Box } from "@/components/ImageAnnotator";
import { ScoreButtons } from "@/components/ScoreButtons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { formRubric, formRubricEnglish, type ChoiceExamples, type ChoiceRubric, type FormRubric, type HelpGroup, type Hint, type RubricOverview } from "@/lib/rubric/form";
import { RichText } from "@/lib/rubric/rich";
import { BAND_RANGES, bandIndex, type Bands, type Option } from "@/lib/rubric/si";
import type { Region, Scale, Script } from "@/lib/types";
import { cn } from "@/lib/utils";
import { submitRating } from "../actions";

interface C {
  id: string;
  key: string;
  labelEn: string;
  labelLocal: string;
  description: string;
  min: number;
  max: number;
}

/** Box tag: a criterion id, or "flag:<value>" for a flag (illegible, copy error, …). */
const FLAG_PREFIX = "flag:";

/** A box on the page; `uid` is a page-only key (kept stable when boxes are removed) and is not saved. */
type Mark = Region & { uid: number };
const toRegion = ({ uid, ...r }: Mark): Region => (void uid, r);

/** A break prompt after every this many finished paragraphs (tired eyes drift; see the usability review). */
export const BREAK_EVERY = 20;

/**
 * Answers on a paragraph that isn't submitted yet, kept in this browser so a refresh, a closed tab or "Save & continue
 * later" doesn't lose them. Removed on submit; old ones are cleared after DRAFT_DAYS.
 */
interface Draft {
  v: 1;
  savedAt: number;
  /** Time spent on the paragraph so far, so durationMs leaves out the time away. */
  elapsedMs: number;
  overall: number | null;
  legibility: number | null;
  scores: Record<string, number>;
  na: string[];
  copyError: boolean;
  unscorable: boolean;
  unscorableReason: string;
  lineGaps: { lines: number; affected: number } | null;
  /** Which line gaps were tapped (only their count is submitted). */
  gapMarks: number[];
  regions: Mark[];
  comment: string;
}
const DRAFT_PREFIX = "akshara.draft.";
const DRAFT_DAYS = 30;

function readDraft(key: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "null") as Draft | null;
    return d && d.v === 1 ? d : null;
  } catch {
    return null;
  }
}

/** Drops drafts older than DRAFT_DAYS (paragraphs that were reassigned or never finished). */
function pruneDrafts() {
  try {
    const cutoff = Date.now() - DRAFT_DAYS * 86_400_000;
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(DRAFT_PREFIX) && (readDraft(k)?.savedAt ?? 0) < cutoff) localStorage.removeItem(k);
    }
  } catch {}
}

/** The study's rubric text and form wording, for the small components below. */
const RubricCtx = createContext<FormRubric>(formRubric("si"));

/**
 * Main study, one page per paragraph: optional weak-region boxes (criterion, issue tag, severity) and a comment, with
 * Sinhala (Rubric v14): O, L (1–10), A1–A8b all on five levels;
 * or Tamil (v0.3): H1, L1, C1–C8 (1–10).
 */
export function MainRatingForm(props: {
  script: Script;
  assignmentId: string;
  studyId: string;
  imageSrc: string;
  /** 1 = text 1, 2 = text 2. */
  block: number | null;
  /** First sample of the text-2 block in this form. */
  blockChanged: boolean;
  position: number;
  total: number;
  /** Paragraphs this rater has finished in the study (for the break prompt). */
  rated: number;
  /** Open the instructions on arrival (first paragraph of a form, unless the rater just took the intro tour). */
  openHelp: boolean;
  next: { href: string; imageSrc: string | null };
  title: string;
  instructions: string;
  overallScale: Scale;
  legibilityScale: Scale;
  criteria: C[];
}) {
  const { criteria } = props;
  // Tamil forms can switch to English; the rater's choice is remembered on this device.
  const englishR = formRubricEnglish(props.script);
  const [english, setEnglish] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("akshara.formLang") === "en") setEnglish(true);
    } catch {}
  }, []);
  const switchLang = () => {
    setEnglish(!english);
    try {
      localStorage.setItem("akshara.formLang", english ? "local" : "en");
    } catch {}
  };
  const R = english && englishR ? englishR : formRubric(props.script);
  const { ui } = R;
  // "Save & continue later" in the header speaks the form's language too.
  useSaveExitText(ui.saveExit);
  const started = useRef(Date.now());
  const [overall, setOverall] = useState<number | null>(null);
  const [legibility, setLegibility] = useState<number | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  /** Sinhala v12+: criteria answered "not applicable", copy error, and an unscorable image with its reason. */
  const [na, setNa] = useState<Set<string>>(new Set());
  const [copyError, setCopyError] = useState(false);
  const [unscorable, setUnscorable] = useState(false);
  const [unscorableReason, setUnscorableReason] = useState("");
  /** Tamil C7: the number of lines and of affected line gaps the rater wrote (their level goes into `scores`). */
  const [lineGaps, setLineGaps] = useState<{ lines: number; affected: number } | null>(null);
  /**
   * Level questions (Tamil and, since the Dec 2026 pilot, Sinhala): show each level with what it means, as cards, so
   * raters read the definition before they choose. On by default for the first two paragraphs, then one compact row; the rater's own choice of
   * the toggle is remembered on this device.
   */
  const [meanings, setMeanings] = useState(props.position <= 2);
  useEffect(() => {
    try {
      const v = localStorage.getItem("akshara.levelMeanings");
      if (v) setMeanings(v === "on");
    } catch {}
  }, []);
  const toggleMeanings = () => {
    const v = !meanings;
    setMeanings(v);
    try {
      localStorage.setItem("akshara.levelMeanings", v ? "on" : "off");
    } catch {}
  };
  const [regions, setRegions] = useState<Mark[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  /** Boxes the rater has hidden for now (by uid); hidden boxes are still saved. */
  const [hiddenUids, setHiddenUids] = useState<Set<number>>(new Set());
  /** Whole layers (A1, A2, … or a flag) the rater has hidden for now. */
  const [hiddenTags, setHiddenTags] = useState<Set<string>>(new Set());
  const nextUid = useRef(1);
  const [tag, setTag] = useState(criteria[0]?.id ?? `${FLAG_PREFIX}${R.flags[0].value}`);
  /** How strongly boxes show over the scan (0 = hidden), and the last visible level for the eye toggle. */
  const [opacity, setOpacity] = useState(1);
  const [shownOpacity, setShownOpacity] = useState(1);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(props.openHelp);
  const [overviewOpen, setOverviewOpen] = useState(false);

  // Break prompt: after every BREAK_EVERY finished paragraphs, once per milestone (remembered on this device, so
  // coming back from the break doesn't show it again).
  const breakKey = `akshara.break.${props.studyId}`;
  const [pause, setPause] = useState(false);
  useEffect(() => {
    if (props.rated === 0 || props.rated % BREAK_EVERY !== 0) return;
    try {
      if (localStorage.getItem(breakKey) === String(props.rated)) return;
    } catch {}
    setHelp(false);
    setPause(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const breakSeen = () => {
    try {
      localStorage.setItem(breakKey, String(props.rated));
    } catch {}
  };
  const endBreak = () => {
    breakSeen();
    setPause(false);
    // The time in the prompt (or on the break) isn't time spent on this paragraph.
    started.current = Date.now() - elapsedBefore.current;
  };

  // Unsent answers: restored from this browser on arrival, then kept up to date as the rater answers.
  const draftKey = `${DRAFT_PREFIX}${props.assignmentId}`;
  /** Time spent on this paragraph before the page was (re)loaded, from a draft. */
  const elapsedBefore = useRef(0);
  const [gapMarks, setGapMarks] = useState<number[]>([]);
  /** Bumped on restore, so the line-gap question (which keeps its own taps) starts again from the draft. */
  const [restoreGen, setRestoreGen] = useState(0);
  const [draftReady, setDraftReady] = useState(false);
  const submitted = useRef(false);
  useEffect(() => {
    pruneDrafts();
    const d = readDraft(draftKey);
    if (d) {
      setOverall(d.overall);
      setLegibility(d.legibility);
      setScores(d.scores ?? {});
      setNa(new Set(d.na ?? []));
      setCopyError(!!d.copyError);
      setUnscorable(!!d.unscorable);
      setUnscorableReason(d.unscorableReason ?? "");
      setLineGaps(d.lineGaps ?? null);
      setGapMarks(d.gapMarks ?? []);
      setRegions(d.regions ?? []);
      nextUid.current = Math.max(0, ...(d.regions ?? []).map((r) => r.uid)) + 1;
      setComment(d.comment ?? "");
      elapsedBefore.current = Math.max(0, d.elapsedMs || 0);
      started.current = Date.now() - elapsedBefore.current;
      setRestoreGen((g) => g + 1);
      // The language setting loads in the same pass, so read it here rather than from `ui`.
      let en = false;
      try {
        en = localStorage.getItem("akshara.formLang") === "en";
      } catch {}
      toast((en && englishR ? englishR : formRubric(props.script)).ui.draftRestored);
    }
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!draftReady || submitted.current) return;
    const empty =
      overall === null &&
      legibility === null &&
      Object.keys(scores).length === 0 &&
      na.size === 0 &&
      !copyError &&
      !unscorable &&
      !unscorableReason.trim() &&
      lineGaps === null &&
      regions.length === 0 &&
      !comment.trim();
    try {
      if (empty) return localStorage.removeItem(draftKey);
      const d: Draft = {
        v: 1,
        savedAt: Date.now(),
        elapsedMs: Date.now() - started.current,
        overall,
        legibility,
        scores,
        na: [...na],
        copyError,
        unscorable,
        unscorableReason,
        lineGaps,
        gapMarks,
        regions,
        comment,
      };
      localStorage.setItem(draftKey, JSON.stringify(d));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftReady, overall, legibility, scores, na, copyError, unscorable, unscorableReason, lineGaps, gapMarks, regions, comment]);

  const keyOf = Object.fromEntries(criteria.map((c) => [c.id, c.key]));
  /** A criterion's short name for raters: its code (Sinhala), or its label where codes are hidden (Tamil). */
  const code = (id: string) => {
    const t = R.criterionText(keyOf[id] ?? "");
    return (R.showCodes ? t?.code : t?.label) ?? criteria.find((c) => c.id === id)?.labelEn ?? "?";
  };
  const boxLabel = (r: Region) => (r.flag ? (R.flags.find((f) => f.value === r.flag)?.label ?? r.flag) : code(r.criterionId));
  /** Each criterion has its own colour (same as the admin view); flags are dashed near-black. */
  const tagColor = (t: string) =>
    t.startsWith(FLAG_PREFIX) ? FLAG_STYLE.color : colorFor(Math.max(0, criteria.findIndex((c) => c.id === t)));
  const regionTag = (r: Region) => (r.flag ? `${FLAG_PREFIX}${r.flag}` : r.criterionId);
  const isHidden = (r: Mark) => hiddenUids.has(r.uid) || hiddenTags.has(regionTag(r));
  /** Layers: A1–A8 always, then flags that have boxes, with their box counts. */
  const layers = [...new Set([...criteria.map((c) => c.id), ...regions.map(regionTag)])]
    .map((t) => ({ tag: t, count: regions.filter((r) => regionTag(r) === t).length }))
    .sort((a, b) => layerOrder(a.tag) - layerOrder(b.tag));
  function layerOrder(t: string) {
    const i = criteria.findIndex((c) => c.id === t);
    return i >= 0 ? i : criteria.length + R.flags.findIndex((f) => `${FLAG_PREFIX}${f.value}` === t);
  }
  const layerLabel = (t: string) =>
    t.startsWith(FLAG_PREFIX) ? (R.flags.find((f) => `${FLAG_PREFIX}${f.value}` === t)?.label ?? t) : code(t);
  const toggleLayer = (t: string) =>
    setHiddenTags((h) => {
      const n = new Set(h);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  const showMarks = () => opacity === 0 && setOpacity(shownOpacity || 1);
  const next = useNextItem(props.next);

  const missingL = legibility === null ? [{ id: "q-L", label: R.showCodes ? R.legibility.code : R.legibility.label }] : [];
  // Unscorable: only the reason is needed and the rest stays blank.
  const missing: { id: string; label: string }[] = unscorable
    ? unscorableReason.trim()
      ? []
      : [{ id: "q-unscorable", label: `${R.choices?.unscorable?.label} — ${R.choices?.unscorable?.reason}` }]
    : [
        ...(overall === null ? [{ id: "q-O", label: R.showCodes ? R.overall.code : R.overall.label }] : []),
        ...(R.legibilityFirst ? missingL : []),
        ...criteria.filter((c) => scores[c.id] === undefined && !na.has(c.id)).map((c) => ({ id: `q-${c.id}`, label: code(c.id) })),
        ...(R.legibilityFirst ? [] : missingL),
      ];

  /** Questions on this page (overall, legibility, criteria) and how many have an answer, for the progress line. */
  const questionCount = 2 + criteria.length;
  const answeredCount = questionCount - missing.length;
  const isAnswered = (key: string) => {
    const c = criteria.find((x) => x.key === key);
    return !c || scores[c.id] !== undefined || na.has(c.id);
  };

  const setAnswer = (id: string, v: number) => {
    setScores((s) => ({ ...s, [id]: v }));
    setNa((n) => {
      if (!n.has(id)) return n;
      const m = new Set(n);
      m.delete(id);
      return m;
    });
  };
  const toggleNa = (id: string) => {
    const on = !na.has(id);
    setNa((n) => {
      const m = new Set(n);
      if (on) m.add(id);
      else m.delete(id);
      return m;
    });
    if (on) setScores(({ [id]: _, ...rest }) => (void _, rest));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [role=combobox]")) return;
      if (e.key === "d" && R.boxTool !== false) setDrawMode((v) => !v);
      if (e.key === "m") setDrawMode(false);
      if (e.key === "Escape") {
        setDrawMode(false);
        setSelected(null);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selected !== null) removeRegion(selected);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, regions]);

  function addRegion(b: Box) {
    const flag = tag.startsWith(FLAG_PREFIX) ? tag.slice(FLAG_PREFIX.length) : null;
    const uid = nextUid.current++;
    setRegions((r) => [...r, { uid, ...b, criterionId: flag ? "" : tag, flag, issueTag: null, part: null, severity: 2, note: "" }]);
    // Drawing into a hidden layer shows that layer again, so the new box is visible.
    setHiddenTags((h) => {
      if (!h.has(tag)) return h;
      const n = new Set(h);
      n.delete(tag);
      return n;
    });
    setSelected(regions.length);
    showMarks();
  }

  const toggleHidden = (uid: number) =>
    setHiddenUids((h) => {
      const n = new Set(h);
      if (n.has(uid)) n.delete(uid);
      else n.add(uid);
      return n;
    });

  // Phones: once the scan has scrolled out of view, a button opens it in a panel at the bottom of the screen, so the
  // rater can look at the handwriting while answering. The panel closes by itself when the scan is back in view.
  const scanRef = useRef<HTMLDivElement>(null);
  const [scanInView, setScanInView] = useState(true);
  const [scanDock, setScanDock] = useState(false);
  useEffect(() => {
    const el = scanRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      setScanInView(e.isIntersecting);
      if (e.isIntersecting) setScanDock(false);
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // On wide screens the list of boxes scrolls on its own: bring the selected box to its top (without moving the page).
  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const row = selected === null ? null : document.getElementById(`mark-${regions[selected]?.uid}`);
    if (!list || !row || !window.matchMedia("(min-width: 1024px)").matches) return;
    list.scrollTo({ top: row.offsetTop - 40, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  /** Removes one box (or all of them) with an Undo in the toast, so a slip costs nothing. */
  function removeRegion(i: number | "all") {
    const before = regions;
    const beforeSel = selected;
    if (i === "all") {
      setRegions([]);
      setSelected(null);
    } else {
      setRegions((rs) => rs.filter((_, j) => j !== i));
      setSelected((s) => (s === null || s === i ? null : s > i ? s - 1 : s));
    }
    toast(i === "all" ? ui.removedAll : ui.removedOne, {
      action: { label: "Undo", onClick: () => (setRegions(before), setSelected(beforeSel)) },
    });
  }

  const patch = (i: number, p: Partial<Region>) => setRegions((rs) => rs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function submit() {
    if (missing.length) {
      setError(`${ui.missing}${missing.map((m) => m.label).join(", ")}`);
      document.getElementById(missing[0].id)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    setError(null);
    const res = await submitRating({
      assignmentId: props.assignmentId,
      overall: unscorable ? null : overall,
      legibility: unscorable ? null : legibility,
      criterionScores: unscorable ? {} : scores,
      notApplicable: unscorable ? [] : [...na],
      copyError,
      unscorable,
      unscorableReason: unscorable ? unscorableReason : "",
      regions: unscorable ? [] : regions.map(toRegion),
      lineGaps: unscorable ? null : lineGaps,
      comment,
      durationMs: Date.now() - started.current,
    });
    if (res.error) {
      setBusy(false);
      return setError(res.error);
    }
    submitted.current = true;
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    next();
  }

  const annotBoxes = regions.map((r, i) => ({
    ...r,
    color: tagColor(regionTag(r)),
    dashed: !!r.flag,
    label: `${boxLabel(r)}${r.severity === 3 && !r.flag ? " · 3" : ""}`,
    hidden: isHidden(r),
    dim: selected !== null && selected !== i,
  }));

  const legibilityQuestion = (
    <ScoreQuestion
      id="q-L"
      code={R.legibility.code}
      label={R.legibility.label}
      question={R.legibility.question}
      help={R.legibility.help}
      bands={R.legibility.bands}
      scale={props.legibilityScale}
      value={legibility}
      onChange={setLegibility}
      low={R.legibility.low}
      high={R.legibility.high}
    />
  );

  return (
    <RubricCtx.Provider value={R}>
    <main
      className={cn(
        "mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_420px]",
        // Room under the last question for the scan panel on phones.
        scanDock && "pb-[52vh] lg:pb-4",
      )}
    >
      <div className="flex min-w-0 flex-col gap-2 lg:h-[calc(100vh-5rem)]">
        <div className="flex items-center gap-2 text-sm">
          {props.block && (
            <Badge variant="secondary" className="bg-brand-soft text-primary">
              {ui.block(props.block)}
            </Badge>
          )}
          <span className="truncate text-muted-foreground">{props.title}</span>
          <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
            {ui.paragraph(props.position, props.total)}
          </span>
          {englishR && (
            <Button variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={switchLang}>
              <Languages /> {ui.switchLang}
            </Button>
          )}
          {R.overview && (
            <Button variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={() => setOverviewOpen(true)}>
              <BookOpen /> {R.overview.button}
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={ui.help} onClick={() => setHelp(true)}>
            <Info />
          </Button>
        </div>
        <Progress value={(100 * (props.position - 1)) / props.total} />
        {props.blockChanged && (
          <p className="rounded-lg border border-primary/30 bg-brand-soft px-3 py-2 text-sm">
            {ui.blockChanged}
          </p>
        )}
        {R.boxTool !== false && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-1.5">
          <div className="flex rounded-md border p-0.5" role="radiogroup" aria-label="Tool">
            <button
              type="button"
              role="radio"
              aria-checked={!drawMode}
              title="Move / zoom (M)"
              onClick={() => setDrawMode(false)}
              className={cn(
                "flex items-center gap-1.5 rounded px-2.5 py-1 text-sm",
                !drawMode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Hand className="size-4 shrink-0" /> {ui.move}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={drawMode}
              title="Draw a box (D)"
              onClick={() => {
                setDrawMode(true);
                showMarks();
              }}
              className={cn(
                // A long label (Tamil) wraps to two lines on phones: keep the icon full size and the text left-aligned.
                "flex items-center gap-1.5 rounded px-2.5 py-1 text-left text-sm leading-tight",
                drawMode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <SquareDashedMousePointer className="size-4 shrink-0" /> {ui.draw}
            </button>
          </div>
          {regions.length > 0 && (
            <div className="ml-auto flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={opacity === 0 ? ui.showBoxes : ui.hideBoxes}
                title={opacity === 0 ? ui.showBoxes : ui.hideBoxes}
                onClick={() => (opacity === 0 ? showMarks() : (setShownOpacity(opacity), setOpacity(0)))}
              >
                {opacity === 0 ? <EyeOff /> : <Eye />}
              </Button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(opacity * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  setOpacity(v);
                  if (v > 0) setShownOpacity(v);
                }}
                aria-label={ui.opacity}
                title={ui.opacity}
                className="w-20 accent-primary sm:w-28"
              />
            </div>
          )}
        </div>
        )}
        {drawMode && (
          <div className="shrink-0 space-y-1.5 rounded-lg border bg-card p-2">
            <p className="text-xs font-medium">{ui.drawPrompt}</p>
            <TagPanel value={tag} onChange={setTag} criteria={criteria} color={tagColor} />
          </div>
        )}
        {R.hints ? (
          <HintChips hints={drawMode ? R.hints.draw : R.hints.move} />
        ) : (
          <p className="px-0.5 text-xs text-muted-foreground">{drawMode ? ui.hintDraw : ui.hintMove}</p>
        )}
        <div className="flex flex-col gap-2 lg:min-h-[200px] lg:flex-1 lg:flex-row">
          <div ref={scanRef} className="min-w-0 lg:flex-1">
          <ImageAnnotator
            src={props.imageSrc}
            heightClass="h-[45vh] lg:h-full"
            minScale={1}
            fitHeightBelow={1024}
            drawMode={drawMode}
            onDraw={addRegion}
            selected={selected}
            onSelect={setSelected}
            showLabels
            onRemove={removeRegion}
            overlayOpacity={opacity}
            draftColor={tagColor(tag)}
            boxes={annotBoxes}
          />
          </div>
          {/* The layers only matter once there is a box to show or hide. */}
          {regions.length > 0 && (
          <LayersPanel
            layers={layers.map(({ tag: t }) => ({
              tag: t,
              label: layerLabel(t),
              // Where codes are hidden the label already is the name; the folded strip then shows colour only.
              name: t.startsWith(FLAG_PREFIX) || !R.showCodes ? undefined : R.criterionText(keyOf[t] ?? "")?.label,
              mark: t.startsWith(FLAG_PREFIX) ? "!" : R.showCodes ? layerLabel(t) : "",
              color: tagColor(t),
              dashed: t.startsWith(FLAG_PREFIX),
              boxes: regions.flatMap((r, i) => (regionTag(r) === t ? [{ i, uid: r.uid, hidden: hiddenUids.has(r.uid) }] : [])),
            }))}
            hiddenTags={hiddenTags}
            allHidden={opacity === 0}
            selected={selected}
            onToggleAll={() => (opacity === 0 ? showMarks() : (setShownOpacity(opacity), setOpacity(0)))}
            onToggleLayer={toggleLayer}
            onToggleBox={(uid, t) => {
              // A box in a hidden layer: show the layer again, with this box visible.
              if (hiddenTags.has(t)) {
                toggleLayer(t);
                if (hiddenUids.has(uid)) toggleHidden(uid);
              } else toggleHidden(uid);
            }}
            onSelect={(i) => setSelected(selected === i ? null : i)}
            onRemove={removeRegion}
          />
          )}
        </div>
        {regions.length > 0 && (
          <section ref={listRef} className="relative shrink-0 rounded-lg border bg-card lg:max-h-[45%] lg:overflow-y-auto">
            <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-card px-2.5 py-1.5">
              <span className="text-sm font-semibold">{ui.weakTitle} ({regions.length})</span>
              <span className="hidden text-xs text-muted-foreground sm:inline">{ui.weakHint}</span>
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => removeRegion("all")}>
                <Eraser /> {ui.clearAll}
              </Button>
            </div>
            <ul className="divide-y">
              {regions.map((r, i) => {
                const open = selected === i;
                const hiddenNow = isHidden(r);
                const key = keyOf[r.criterionId];
                const issue = r.flag ? null : R.issueTags[key]?.find((t) => t.value === r.issueTag)?.label;
                return (
                  <li key={r.uid} id={`mark-${r.uid}`} className={cn(open && "bg-muted/40")}>
                    <div className="flex items-center gap-2 px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={() => setSelected(open ? null : i)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                        aria-expanded={open}
                      >
                        <Dot color={tagColor(regionTag(r))} dashed={!!r.flag} />
                        <span className={cn("min-w-0 truncate", hiddenNow && "text-muted-foreground line-through")}>
                          <b className="font-semibold">{boxLabel(r)}</b>
                          {!r.flag && R.showCodes && <span className="text-muted-foreground"> · {R.criterionText(key ?? "")?.label}</span>}
                        </span>
                        {issue && <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:inline">— {issue}</span>}
                        {!r.flag && (
                          <span className="ml-auto shrink-0 rounded border px-1.5 text-xs tabular-nums" title={ui.severity}>
                            {r.severity ?? 2}
                          </span>
                        )}
                        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition", r.flag && "ml-auto", open && "rotate-180")} />
                      </button>
                      <Button variant="ghost" size="icon-sm" aria-label={ui.clearBox} title="Clear" onClick={() => removeRegion(i)}>
                        <X />
                      </Button>
                    </div>
                    {open && (
                      <RegionEditor
                        region={r}
                        criteria={criteria}
                        color={tagColor}
                        criterionKey={key}
                        onPatch={(p) => patch(i, p)}
                        onDone={() => setSelected(null)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <aside className="space-y-4 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto lg:pr-1">
        {props.instructions && props.position === 1 && (
          <p className="rounded-xl border bg-muted/60 p-3 text-sm whitespace-pre-line">{props.instructions}</p>
        )}

        {unscorable && R.choices?.unscorable && (
          <p className="rounded-xl border border-primary/30 bg-brand-soft p-3 text-sm">{R.choices.unscorable.question}</p>
        )}

        {!unscorable && <AnsweredBar done={answeredCount} of={questionCount} label={ui.answered(answeredCount, questionCount)} />}

        <section inert={unscorable} className={cn("space-y-4 rounded-xl border bg-card p-4", unscorable && "opacity-40")}>
          <ScoreQuestion
            id="q-O"
            code={R.overall.code}
            label={R.overall.label}
            question={R.overall.question}
            help={R.overall.help}
            bands={R.overall.bands}
            scale={props.overallScale}
            value={overall}
            onChange={setOverall}
            low={R.overall.low}
            high={R.overall.high}
            note={R.choices?.withinBand}
          />
          {R.legibilityFirst && legibilityQuestion}
        </section>

        {criteria.length > 0 && (
          <section inert={unscorable} className={cn("space-y-4 rounded-xl border bg-card p-4", unscorable && "opacity-40")}>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
              {/* At least 16rem wide, so in the narrow side panel the toggle drops below the text instead of squeezing it. */}
              <p className="min-w-[16rem] flex-1 text-xs text-muted-foreground">{R.criteriaIntro}</p>
              {R.choices && (
                <Button variant="outline" size="sm" className="h-8 shrink-0 text-xs" aria-pressed={meanings} onClick={toggleMeanings}>
                  {meanings ? ui.meaningsHide : ui.meaningsShow}
                </Button>
              )}
            </div>
            {/* Kept out of the instructions dialog so it stays short; open it here whenever a problem is hard to place. */}
            {R.choices && <ProblemTable choices={R.choices} />}
            {criteria.map((c) => {
              const text = R.criterionText(c.key);
              const choice = R.choices?.criterion(c.key);
              if (R.choices && choice) {
                const gaps = R.choices.lineGaps;
                const q =
                  gaps && gaps.key === c.key ? (
                    <LineGapsQuestion
                      key={`${c.id}-${restoreGen}`}
                      id={`q-${c.id}`}
                      guideKey={c.key}
                      code={choice.code}
                      label={choice.label}
                      question={choice.question}
                      lookFor={choice.lookFor}
                      notJudged={choice.notJudged}
                      examples={R.choices.examples(c.key)}
                      options={R.choices.options(c.key)}
                      text={gaps.text}
                      levelOf={gaps.level}
                      value={lineGaps}
                      marked={gapMarks}
                      onChange={(v, level, marks) => {
                        setLineGaps(v);
                        setGapMarks(marks);
                        if (level === null) setScores(({ [c.id]: _, ...rest }) => (void _, rest));
                        else setAnswer(c.id, level);
                      }}
                    />
                  ) : (
                  <LevelQuestion
                    key={c.id}
                    id={`q-${c.id}`}
                    guideKey={c.key}
                    fullLabel={choice.label}
                    hintEn={choice.hintEn}
                    code={choice.code}
                    label={choice.group ? choice.question : choice.label}
                    question={choice.group ? "" : choice.question}
                    lookFor={choice.lookFor}
                    notJudged={choice.notJudged}
                    examples={R.choices.examples(c.key)}
                    options={R.choices.options(c.key)}
                    value={scores[c.id] ?? null}
                    onChange={(v) => setAnswer(c.id, v)}
                    na={na.has(c.id)}
                    onNa={() => toggleNa(c.id)}
                    sub={!!choice.group}
                    detailed={meanings}
                  />
                  );
                // The first criterion of a block (Sinhala A6a; each Tamil group) opens it with a heading and shared guidance.
                const gi = R.choices.groups.findIndex((x) => x.first === choice.key);
                const g = R.choices.groups[gi];
                if (!g) return q;
                const groupCount = R.choices.groups.length;
                return (
                  <div key={`group-${g.first}`} className="space-y-3">
                    <GroupHeading
                      guideKey={g.code.toLowerCase() || g.first}
                      code={g.code}
                      label={g.label}
                      question={g.question}
                      help={g.lookFor}
                      done={g.keys.every(isAnswered)}
                      part={groupCount > 1 ? ui.partOf(gi + 1, groupCount) : undefined}
                    />
                    {q}
                  </div>
                );
              }
              return (
                <ScoreQuestion
                  key={c.id}
                  id={`q-${c.id}`}
                  code={text?.code ?? ""}
                  label={text?.label ?? (c.labelLocal || c.labelEn)}
                  question=""
                  help={text?.lookFor ?? c.description}
                  helpLabel={ui.lookFor}
                  bands={text?.bands ?? null}
                  scale={{ min: c.min, max: c.max }}
                  value={scores[c.id] ?? null}
                  onChange={(v) => setScores((s) => ({ ...s, [c.id]: v }))}
                />
              );
            })}
          </section>
        )}

        {!R.legibilityFirst && <section className="rounded-xl border bg-card p-4">{legibilityQuestion}</section>}

        {R.choices?.copyError && R.choices.unscorable && (
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <Check2 id="q-copy" checked={copyError} onChange={setCopyError} label={R.choices.copyError.label} hint={R.choices.copyError.question} />
            <div id="q-unscorable" className="scroll-mt-24 space-y-2">
              <Check2 checked={unscorable} onChange={setUnscorable} label={R.choices.unscorable.label} hint={R.choices.unscorable.question} />
              {unscorable && (
                <Input
                  autoFocus
                  className="h-9 text-sm"
                  placeholder={`${R.choices.unscorable.reason} ${R.choices.required}`}
                  value={unscorableReason}
                  onChange={(e) => setUnscorableReason(e.target.value)}
                  maxLength={500}
                />
              )}
            </div>
          </section>
        )}

        <section className="space-y-3 rounded-xl border bg-card p-4">
          <div>
            <Label htmlFor="rate-comment" className="mb-1.5 leading-snug">
              {R.commentQ} <span className="font-normal text-muted-foreground">{ui.optional}</span>
            </Label>
            <Textarea id="rate-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button className="h-10 w-full" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {props.position === props.total ? ui.finish : ui.next}
          </Button>
        </section>
      </aside>

      <Dialog open={pause} onOpenChange={(o) => !o && endBreak()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{ui.breakTitle}</DialogTitle>
            <DialogDescription className="leading-relaxed">{ui.breakBody(props.rated)}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" asChild>
              <Link href="/rate" onClick={breakSeen}>
                {ui.breakLater}
              </Link>
            </Button>
            <Button onClick={endBreak}>{ui.breakContinue}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={help} onOpenChange={setHelp}>
        {/* Header and start button stay put; only the middle scrolls, so the start button is always in view. */}
        <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b px-4 pt-4 pr-12 pb-3">
            <DialogTitle>{ui.helpTitle}</DialogTitle>
            <DialogDescription>{ui.help}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {R.helpGroups ? (
            <HelpGroups groups={R.helpGroups} onSwitchLang={englishR ? switchLang : null} />
          ) : (
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              {R.instructions.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <div className="rounded-lg bg-muted/60 p-3 text-sm">
            <p className="mb-2">{R.bandHowto}</p>
            <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
              {BAND_RANGES.map((r, i) => (
                <div key={r} className="contents">
                  <span className="font-medium tabular-nums">{r}</span>
                  <span>{R.bandNames[i]}</span>
                </div>
              ))}
            </div>
          </div>
          {R.choices && <p className="text-xs text-muted-foreground">{ui.problemsWhere(R.choices.problemTitle)}</p>}
          </div>
          <DialogFooter className="mx-0 mb-0 shrink-0">
            <Button className="w-full" onClick={() => setHelp(false)}>
              {ui.start}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {R.overview && <OverviewDialog open={overviewOpen} onOpenChange={setOverviewOpen} overview={R.overview} showCodes={R.showCodes} />}

      {/* Phones only: look at the scan while answering. */}
      {scanDock ? (
        <section
          aria-label={ui.showScan}
          className="fixed inset-x-0 bottom-0 z-40 flex h-[50vh] flex-col rounded-t-2xl border-t bg-card shadow-[0_-8px_30px_rgba(0,0,0,0.15)] lg:hidden"
        >
          <div className="flex shrink-0 items-center gap-2 border-b px-3 py-1.5 text-sm">
            <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
            <span className="font-medium">{ui.paragraph(props.position, props.total)}</span>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setScanDock(false)}>
              <X /> {ui.hideScan}
            </Button>
          </div>
          <div className="min-h-0 flex-1 p-1.5">
            <ImageAnnotator
              src={props.imageSrc}
              heightClass="h-full"
              minScale={1}
              selected={selected}
              onSelect={setSelected}
              showLabels
              overlayOpacity={opacity}
              boxes={annotBoxes}
            />
          </div>
        </section>
      ) : (
        !scanInView && (
          <Button
            className="fixed right-4 bottom-4 z-40 h-11 rounded-full px-4 shadow-lg lg:hidden"
            onClick={() => setScanDock(true)}
          >
            <ImageIcon /> {ui.showScan}
          </Button>
        )
      )}
    </main>
    </RubricCtx.Provider>
  );
}

/** A 1–10 question: code + label, optional question and expandable help, buttons, and the chosen band's description. */
function ScoreQuestion(props: {
  id: string;
  code: string;
  label: string;
  question: string;
  help: string;
  helpLabel?: string;
  bands: Bands | null;
  scale: Scale;
  value: number | null;
  onChange: (v: number) => void;
  low?: string;
  high?: string;
  /** Shown under the bands in the help (e.g. how to pick inside a band). */
  note?: string;
}) {
  const { bandNames, ui, showCodes } = useContext(RubricCtx);
  const [open, setOpen] = useState(false);
  const tenPoint = props.scale.min === 1 && props.scale.max === 10;
  const band = props.value !== null && props.bands && tenPoint ? props.bands[bandIndex(props.value)] : null;
  return (
    <div id={props.id} className="scroll-mt-24">
      <div className="flex items-baseline gap-1.5 text-sm">
        {showCodes && props.code && <span className="font-mono text-xs text-muted-foreground">{props.code}</span>}
        <span className="font-semibold">{props.label}</span>
        {(props.help || props.bands) && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-xs text-primary"
            aria-expanded={open}
          >
            {props.helpLabel ?? ui.details} <ChevronDown className={cn("size-3.5 transition", open && "rotate-180")} />
          </button>
        )}
      </div>
      {props.question && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{props.question}</p>}
      {open && (
        <div className="mt-1.5 space-y-2 rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed">
          {props.help && <p className="whitespace-pre-line"><RichText text={props.help} /></p>}
          {props.bands && tenPoint && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {props.bands.map((b, i) => (
                <div key={i} className="contents">
                  <dt className="font-medium tabular-nums">{BAND_RANGES[i]}</dt>
                  <dd>{b}</dd>
                </div>
              ))}
            </dl>
          )}
          {props.note && <p className="text-muted-foreground">{props.note}</p>}
        </div>
      )}
      <ScoreButtons compact scale={props.scale} value={props.value} onChange={props.onChange} lowLabel={props.low} highLabel={props.high} />
      {band && (
        <p className="mt-1 text-xs text-primary">
          {bandNames[bandIndex(props.value!)]}: {band}
        </p>
      )}
    </div>
  );
}

/** The whole rubric on one screen: one plain line per question (form order), then the answer scales. */
function OverviewDialog(props: { open: boolean; onOpenChange: (v: boolean) => void; overview: RubricOverview; showCodes: boolean }) {
  const o = props.overview;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b px-4 pt-4 pr-12 pb-3">
          <DialogTitle>{o.title}</DialogTitle>
          <DialogDescription>{o.intro}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">
          <ul className="divide-y rounded-lg border">
            {o.rows.map((r) => (
              <li key={r.code} className="flex gap-3 px-3 py-2">
                {props.showCodes && <span className="w-9 shrink-0 font-mono text-xs leading-6 text-muted-foreground">{r.code}</span>}
                <div className="min-w-0">
                  <p className="font-semibold">{r.label}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{r.line}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="grid gap-3 sm:grid-cols-3">
            {o.scales.map((s) => (
              <div key={s.title} className="rounded-lg bg-muted/60 p-2.5 text-xs">
                <p className="mb-1.5 font-semibold">{s.title}</p>
                <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
                  {s.items.map((it) => (
                    <div key={it.name} className="contents">
                      <span className="font-medium tabular-nums">{it.name}</span>
                      <span>{it.line}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{o.note}</p>
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0">
          <Button className="w-full" onClick={() => props.onOpenChange(false)}>
            {o.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The help dialog's short groups: a coloured card with a code badge, a title and one to three points each, plus the language switch. */
export function HelpGroups({ groups, onSwitchLang }: { groups: HelpGroup[]; onSwitchLang: (() => void) | null }) {
  const { ui } = useContext(RubricCtx);
  const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
  return (
    <div className="space-y-2">
      {onSwitchLang && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={onSwitchLang}>
            <Languages /> {ui.switchLang}
          </Button>
        </div>
      )}
      <ol className="space-y-2">
        {groups.map((g) => {
          const { color } = g;
          return (
            <li
              key={g.code}
              className="relative flex gap-3 overflow-hidden rounded-lg border py-2.5 pr-2.5 pl-4"
              style={{ background: tint(color, 6), borderColor: tint(color, 25) }}
            >
              <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} />
              <span
                className="flex h-6 min-w-10 shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-xs font-semibold"
                style={{ background: tint(color, 15), color }}
              >
                {g.code}
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold" style={{ color }}>
                  {g.title}
                </p>
                {g.points.map((p) => (
                  <p key={p} className="text-sm leading-relaxed text-muted-foreground">
                    {p}
                  </p>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const HINT_ICONS = { zoom: ZoomIn, drag: Hand, draw: SquareDashedMousePointer, optional: CircleDashed };

/** Scan hints as small icon chips; "optional" is dashed so it reads as a note, not an action. */
function HintChips({ hints }: { hints: Hint[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5 px-0.5">
      {hints.map((h) => {
        const Icon = HINT_ICONS[h.icon];
        return (
          <li
            key={h.text}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground",
              h.icon === "optional" && "border-dashed bg-transparent",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {h.text}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A criterion answered by picking one described option (five levels; four for the Tamil count criteria), with an
 * expandable "what to judge" and option list, the chosen option's description, and a "not applicable" choice.
 */
function LevelQuestion(props: {
  id: string;
  /** Criterion key, for its guide panel. */
  guideKey: string;
  /** The criterion's own name, for the guide panel title (A6a–A6c show their short question as the label). */
  fullLabel?: string;
  /** Short English name under the label (A7 "Stroke quality"). */
  hintEn?: string;
  code: string;
  label: string;
  question: string;
  lookFor: string;
  notJudged: string;
  /** Example pictures (Tamil); null or missing when the criterion has none. */
  examples?: ChoiceExamples | null;
  options: Option[];
  value: number | null;
  onChange: (v: number) => void;
  na: boolean;
  onNa: () => void;
  /** One of the A6 sub-questions (indented under the A6 heading). */
  sub?: boolean;
  /** Show each level as a card with what it means, instead of one row of names (Tamil and Sinhala). */
  detailed?: boolean;
}) {
  const { ui, choices, showCodes } = useContext(RubricCtx);
  const worstFirst = !!choices?.worstFirst;
  const cards = !!props.detailed;
  const [open, setOpen] = useState(false);
  const guide = choices?.guide ?? null;
  const chosen = props.options.find((o) => o.value === props.value);
  return (
    <div id={props.id} className={cn("scroll-mt-24", props.sub && "border-l-2 pl-3")}>
      <div className="flex items-baseline gap-1.5 text-sm">
        {showCodes && <span className="font-mono text-xs text-muted-foreground">{props.code}</span>}
        <span className="font-semibold">{props.label}</span>
        <LookForButton open={open} panel={!!guide} onClick={() => setOpen((v) => !v)} label={ui.lookFor} />
      </div>
      {props.hintEn && <p className="text-xs font-medium text-muted-foreground">{props.hintEn}</p>}
      {props.question && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{props.question}</p>}
      {open && !guide && (
        <div className="mt-1.5 space-y-2 rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed">
          <p className="whitespace-pre-line"><RichText text={props.lookFor} /></p>
          {props.notJudged && <p className="text-muted-foreground"><RichText text={props.notJudged} /></p>}
          {props.examples && <ExampleStrip examples={props.examples} />}
          {/* The level cards below already give each level's meaning; the compact row of names doesn't. */}
          {!cards && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {props.options.map((o) => (
              <div key={o.value} className="contents">
                <dt className="font-medium whitespace-nowrap">{o.name}</dt>
                <dd>{o.description}</dd>
              </div>
            ))}
          </dl>
          )}
        </div>
      )}
      {guide && (
        <CriterionGuidePanel
          open={open}
          onOpenChange={setOpen}
          code={props.code}
          showCode={showCodes}
          label={props.fullLabel ?? props.label}
          labelHint={props.hintEn}
          question={props.question}
          lookFor={props.lookFor}
          notJudged={props.notJudged}
          // The level cards on the form already give each level's meaning.
          options={cards ? [] : props.options}
          guide={guide.get(props.guideKey)}
          ui={guide.ui}
          extra={props.examples && <ExampleStrip examples={props.examples} />}
        />
      )}
      {cards ? (
        <div className="mt-1.5 space-y-1" role="radiogroup" aria-label={showCodes ? `${props.code} ${props.label}` : props.label}>
          {props.options.map((o, i) => {
            const on = props.value === o.value && !props.na;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => props.onChange(o.value)}
                className={cn(
                  "flex w-full items-stretch gap-2.5 overflow-hidden rounded-md border text-left text-xs transition",
                  on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50",
                )}
              >
                {/* Red (worst) to green (best), the same colours as the scale bar; Sinhala lists the best option first. */}
                <span
                  aria-hidden
                  className="w-1.5 shrink-0"
                  style={{ background: scaleColor(worstFirst ? i : props.options.length - 1 - i, props.options.length) }}
                />
                <span className="min-w-0 flex-1 py-1.5 pr-2">
                  <span className="font-semibold">{o.name}</span>
                  <span className={cn("block leading-snug", on ? "text-primary-foreground/90" : "text-muted-foreground")}>{o.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
      <div
        className={cn("mt-1.5 gap-1", worstFirst ? "grid" : "flex flex-wrap")}
        // Worst-first scales sit on one row of equal cells, so they read as a scale like the 1–10 buttons.
        style={worstFirst ? { gridTemplateColumns: `repeat(${props.options.length}, minmax(0, 1fr))` } : undefined}
        role="radiogroup"
        aria-label={showCodes ? `${props.code} ${props.label}` : props.label}
      >
        {props.options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={props.value === o.value && !props.na}
            title={o.description}
            onClick={() => props.onChange(o.value)}
            className={cn(
              "rounded-md border px-2.5 py-1.5 text-xs font-medium transition",
              worstFirst && "flex min-h-10 items-center justify-center px-1 text-center leading-tight",
              props.value === o.value && !props.na ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50",
            )}
          >
            {o.name}
          </button>
        ))}
        {choices?.na && (
          <button
            type="button"
            role="radio"
            aria-checked={props.na}
            onClick={props.onNa}
            className={cn(
              "rounded-md border border-dashed px-2.5 py-1.5 text-xs transition",
              props.na ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:border-primary/50",
            )}
          >
            {choices.na}
          </button>
        )}
      </div>
      )}
      {worstFirst && !cards && <ScaleBar />}
      {chosen && !props.na && !cards && <p className="mt-1 text-xs text-primary">{chosen.description}</p>}
    </div>
  );
}

/** Colour of step i of n on a worst-first scale: rose → amber → emerald, as in ScaleBar. */
function scaleColor(i: number, n: number) {
  const stops = ["#e11d48", "#f59e0b", "#059669"];
  const t = n <= 1 ? 1 : i / (n - 1);
  return t <= 0.5 ? mix(stops[0], stops[1], t * 2) : mix(stops[1], stops[2], (t - 0.5) * 2);
}
function mix(a: string, b: string, t: number) {
  const c = (h: string, k: number) => parseInt(h.slice(1 + 2 * k, 3 + 2 * k), 16);
  return `rgb(${[0, 1, 2].map((k) => Math.round(c(a, k) + (c(b, k) - c(a, k)) * t)).join(", ")})`;
}

/** A red → green strip under a worst-first scale, so its direction reads at a glance (same colours as the 1–10 ends). */
function ScaleBar() {
  return (
    <div aria-hidden className="mt-1 flex items-center gap-1">
      <ArrowLeft className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
      <span className="h-1 flex-1 rounded-full" style={{ background: "linear-gradient(to right, #e11d48, #f59e0b, #059669)" }} />
      <ArrowRight className="size-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
    </div>
  );
}

/** How many questions on this page have an answer; sticks to the top while the rater scrolls the questions. */
function AnsweredBar(props: { done: number; of: number; label: string }) {
  const complete = props.done === props.of;
  return (
    <div
      className={cn(
        "sticky top-12 z-20 space-y-1.5 rounded-xl border bg-card/95 px-3 py-2 backdrop-blur lg:top-0",
        complete && "border-emerald-600/40",
      )}
      role="status"
    >
      <div className={cn("flex items-center gap-1.5 text-sm font-medium", complete ? "text-emerald-700 dark:text-emerald-400" : "text-foreground")}>
        {complete && <Check className="size-4" aria-hidden />}
        <span className="tabular-nums">{props.label}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", complete ? "bg-emerald-600" : "bg-primary")}
          style={{ width: `${(props.done / props.of) * 100}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Tamil C7: the rater sets the number of lines with − / +, then taps each line gap with a problem while looking at the
 * scan. The form counts the tapped gaps, so nobody has to count in their head; the level (None … Many) follows from the
 * two numbers. Only the two numbers are saved, as before.
 */
const MAX_LINES = 50; // the most lineGapLevel accepts
function LineGapsQuestion(props: {
  id: string;
  guideKey: string;
  code: string;
  label: string;
  question: string;
  lookFor: string;
  notJudged: string;
  /** Example pictures (Tamil); null or missing when the criterion has none. */
  examples?: ChoiceExamples | null;
  options: Option[];
  text: NonNullable<ChoiceRubric["lineGaps"]>["text"];
  levelOf: (lines: number, affected: number) => number | null;
  value: { lines: number; affected: number } | null;
  /** The tapped gaps, when known (a restored draft); otherwise the first `affected` gaps. */
  marked?: number[];
  onChange: (v: { lines: number; affected: number } | null, level: number | null, marked: number[]) => void;
}) {
  const { ui, showCodes, choices } = useContext(RubricCtx);
  const [open, setOpen] = useState(false);
  const guide = choices?.guide ?? null;
  const [lines, setLines] = useState<number | null>(props.value?.lines ?? null);
  /** Tapped gaps: gap g lies between lines g and g + 1. Only their count is saved. */
  const [marked, setMarked] = useState<Set<number>>(() =>
    props.marked?.length === props.value?.affected
      ? new Set(props.marked)
      : new Set(Array.from({ length: props.value?.affected ?? 0 }, (_, i) => i + 1)),
  );
  const gaps = lines === null ? 0 : lines - 1;
  const level = lines === null ? null : props.levelOf(lines, marked.size);
  const chosen = level === null ? null : props.options.find((o) => o.value === level);
  const update = (l: number | null, m: Set<number>) => {
    // Fewer lines: drop taps on gaps that no longer exist.
    const kept = l === null ? new Set<number>() : new Set([...m].filter((g) => g < l));
    setLines(l);
    setMarked(kept);
    const lv = l === null ? null : props.levelOf(l, kept.size);
    props.onChange(lv === null || l === null ? null : { lines: l, affected: kept.size }, lv, [...kept].sort((a, b) => a - b));
  };
  const setLineCount = (raw: number) => update(Number.isFinite(raw) ? Math.min(MAX_LINES, Math.max(1, Math.round(raw))) : null, marked);
  const toggle = (g: number) => {
    const m = new Set(marked);
    if (m.has(g)) m.delete(g);
    else m.add(g);
    update(lines, m);
  };
  const step = "flex size-10 shrink-0 items-center justify-center rounded-md border bg-card transition hover:bg-muted disabled:opacity-40";
  return (
    <div id={props.id} className="scroll-mt-24">
      <div className="flex items-baseline gap-1.5 text-sm">
        {showCodes && <span className="font-mono text-xs text-muted-foreground">{props.code}</span>}
        <span className="font-semibold">{props.label}</span>
        <LookForButton open={open} panel={!!guide} onClick={() => setOpen((v) => !v)} label={ui.lookFor} />
      </div>
      {props.question && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{props.question}</p>}
      {open && !guide && (
        <div className="mt-1.5 space-y-2 rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed">
          <p className="whitespace-pre-line"><RichText text={props.lookFor} /></p>
          {props.notJudged && <p className="text-muted-foreground"><RichText text={props.notJudged} /></p>}
          {props.examples && <ExampleStrip examples={props.examples} />}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {props.options.map((o) => (
              <div key={o.value} className="contents">
                <dt className="font-medium whitespace-nowrap">{o.name}</dt>
                <dd>{o.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {guide && (
        <CriterionGuidePanel
          open={open}
          onOpenChange={setOpen}
          code={props.code}
          showCode={showCodes}
          label={props.label}
          question={props.question}
          lookFor={props.lookFor}
          notJudged={props.notJudged}
          options={props.options}
          guide={guide.get(props.guideKey)}
          ui={guide.ui}
          extra={props.examples && <ExampleStrip examples={props.examples} />}
        />
      )}
      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
        <span className="block">{props.text.lines}</span>
        <div className="flex items-center gap-1.5">
          <button type="button" className={step} aria-label={props.text.fewer} disabled={lines === null || lines <= 1} onClick={() => lines !== null && setLineCount(lines - 1)}>
            <Minus className="size-4" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_LINES}
            aria-label={props.text.lines}
            className="h-10 w-16 rounded-md border bg-card px-2 text-center text-base font-semibold text-foreground tabular-nums"
            value={lines ?? ""}
            onChange={(e) => setLineCount(e.target.value === "" ? NaN : Number(e.target.value))}
          />
          <button type="button" className={step} aria-label={props.text.more} disabled={lines !== null && lines >= MAX_LINES} onClick={() => setLineCount((lines ?? 0) + 1)}>
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      {lines !== null && gaps === 0 && <p className="mt-2 text-xs text-muted-foreground">{props.text.oneLine}</p>}
      {gaps > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{props.text.affected}.</span> {props.text.tapGaps}
          </p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={props.text.affected}>
            {Array.from({ length: gaps }, (_, i) => i + 1).map((g) => {
              const on = marked.has(g);
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(g)}
                  className={cn(
                    "flex h-10 min-w-12 items-center justify-center gap-1 rounded-md border px-2 text-sm font-medium tabular-nums transition",
                    on ? "border-rose-600 bg-rose-600 text-white" : "bg-card hover:border-primary",
                  )}
                >
                  {on && <X className="size-3.5" aria-hidden />}
                  {g}–{g + 1}
                </button>
              );
            })}
          </div>
          <p className="text-xs font-medium text-foreground tabular-nums">{props.text.count(marked.size, gaps)}</p>
        </div>
      )}
      {chosen && (
        <p className="mt-2 text-xs">
          <span className="rounded-md border border-primary bg-primary px-2 py-0.5 font-medium text-primary-foreground">{chosen.name}</span>{" "}
          <span className="text-primary">{chosen.description}</span>
        </p>
      )}
    </div>
  );
}

/** Heading for a block of questions (Sinhala A6; the Tamil groups), with its shared guidance behind the look-for toggle. */
function GroupHeading(props: { guideKey: string; code: string; label: string; question: string; help: string; done?: boolean; part?: string }) {
  const { ui, showCodes, choices } = useContext(RubricCtx);
  const [open, setOpen] = useState(false);
  const guide = choices?.guide ?? null;
  // A coloured band across the card, so a block reads as a section and not as one more question.
  return (
    <div className="-mx-4 mt-2 border-y border-primary/20 bg-brand-soft px-4 py-2.5">
      {props.part && <p className="text-[11px] font-semibold tracking-wide text-primary uppercase">{props.part}</p>}
      <div className="flex items-baseline gap-1.5 text-base">
        {showCodes && props.code && <span className="font-mono text-xs text-muted-foreground">{props.code}</span>}
        <span className="font-semibold">{props.label}</span>
        {props.done && <Check className="size-4 shrink-0 self-center text-emerald-600" aria-hidden />}
        <LookForButton open={open} panel={!!guide} onClick={() => setOpen((v) => !v)} label={ui.lookFor} />
      </div>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{props.question}</p>
      {open && !guide && <p className="mt-1.5 rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed"><RichText text={props.help} /></p>}
      {guide && (
        <CriterionGuidePanel
          open={open}
          onOpenChange={setOpen}
          code={props.code}
          showCode={showCodes && !!props.code}
          label={props.label}
          question={props.question}
          lookFor={props.help}
          options={[]}
          guide={guide.get(props.guideKey)}
          ui={guide.ui}
        />
      )}
    </div>
  );
}

/** "Look for" next to a criterion: opens its guide panel when the rubric has one, otherwise expands the text inline. */
function LookForButton(props: { open: boolean; panel: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-xs text-primary"
      aria-expanded={props.open}
      aria-haspopup={props.panel ? "dialog" : undefined}
    >
      {props.panel ? (
        <>
          <Info className="size-3.5" aria-hidden /> {props.label}
        </>
      ) : (
        <>
          {props.label} <ChevronDown className={cn("size-3.5 transition", props.open && "rotate-180")} />
        </>
      )}
    </button>
  );
}

/** A tick box with a bold label and a one-line hint. */
function Check2(props: { id?: string; checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label id={props.id} className="flex scroll-mt-24 cursor-pointer items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-primary"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span>
        <span className="font-semibold">{props.label}</span>
        <span className="block text-xs leading-relaxed text-muted-foreground">{props.hint}</span>
      </span>
    </label>
  );
}

/** Folded reference above the questions (Sinhala v12): which criterion a problem belongs to, and the quick tie-breaks. */
/** Above this many crops, a criterion first shows only its first stronger and first weaker crop. */
const EXAMPLES_AT_ONCE = 4;

/**
 * A criterion's example pictures (Tamil rubric): crops of real writing, each with a green or red tag and what to notice
 * underneath, then any drawn single faults side by side. Pictures load only when the help is opened; tapping one shows
 * it full size.
 */
function ExampleStrip({ examples }: { examples: ChoiceExamples }) {
  const [big, setBig] = useState<ChoiceExamples["items"][number] | null>(null);
  const [all, setAll] = useState(false);
  const crops = examples.items.filter((x) => !x.small);
  const drawings = examples.items.filter((x) => x.small);
  const firsts = [crops.find((x) => x.tone === "good"), crops.find((x) => x.tone === "weak")].filter((x) => x !== undefined);
  const shown = all || crops.length <= EXAMPLES_AT_ONCE ? crops : firsts;
  const tag = (tone: "good" | "weak") =>
    cn(
      "m-1 inline-block rounded px-1.5 py-0.5 text-left text-[10px] leading-tight font-semibold text-white",
      tone === "good" ? "bg-emerald-700" : "bg-red-700",
    );
  const caption = (x: ChoiceExamples["items"][number]) =>
    (x.title || x.caption) && (
      <>
        {x.title && <span className="font-semibold">{x.title}</span>}
        {x.title && x.caption && <span className="text-muted-foreground">: </span>}
        {x.caption && <span className="text-muted-foreground"><RichText text={x.caption} /></span>}
      </>
    );
  const picture = (x: ChoiceExamples["items"][number]) => (
    <button
      type="button"
      onClick={() => setBig(x)}
      aria-label={`${x.tag}${x.title ? ` · ${x.title}` : ""}. ${examples.enlarge}`}
      className={cn(
        "overflow-hidden rounded-md border bg-white text-left transition hover:ring-2 hover:ring-primary/40",
        x.small ? "w-28" : "max-w-full",
      )}
    >
      <span className={tag(x.tone)}>{x.tag}</span>
      {/* Never wider than the crop itself: upscaling blurs the handwriting. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- small static crops; next/image adds nothing here */}
      <img src={x.src} alt={x.title ?? x.tag} loading="lazy" className={cn("block h-auto", x.small ? "w-full" : "max-w-full")} />
    </button>
  );
  return (
    <div className="space-y-1.5 border-t pt-2">
      <p className="font-medium">{examples.title}</p>
      <p className="text-muted-foreground"><RichText text={examples.intro} /></p>
      <div className="space-y-3">
        {shown.map((x) => (
          <figure key={x.src} className="space-y-1">
            {picture(x)}
            {(x.title || x.caption) && <figcaption className="text-xs leading-relaxed">{caption(x)}</figcaption>}
          </figure>
        ))}
      </div>
      {shown.length < crops.length && (
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setAll(true)}>
          <ChevronDown /> {examples.more(crops.length - shown.length)}
        </Button>
      )}
      {drawings.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {drawings.map((x) => (
            <div key={x.src}>{picture(x)}</div>
          ))}
        </div>
      )}
      {examples.note && <p><RichText text={examples.note} /></p>}
      <p className="text-muted-foreground">{examples.enlarge}</p>
      <Dialog open={!!big} onOpenChange={(o) => !o && setBig(null)}>
        <DialogContent className="max-w-[min(96vw,64rem)] p-3 sm:max-w-[min(96vw,64rem)]">
          <DialogHeader>
            <DialogTitle className="text-sm">{big && (big.title ? `${big.tag} · ${big.title}` : big.tag)}</DialogTitle>
            <DialogDescription className={cn(!big?.caption && "sr-only")}><RichText text={big?.caption ?? examples.intro} /></DialogDescription>
          </DialogHeader>
          {big && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={big.src} alt={big.title ?? big.tag} className={cn("mx-auto h-auto max-h-[75dvh] w-auto max-w-full", big.small && "w-48")} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProblemTable({ choices }: { choices: ChoiceRubric }) {
  const { showCodes } = useContext(RubricCtx);
  return (
    <details className="group rounded-lg border bg-muted/30 px-3 py-2 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
        <Info className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">{choices.problemTitle}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <p className="mt-2 text-xs text-muted-foreground">{choices.problemNote}</p>
      {showCodes ? (
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-xs leading-relaxed">
          {choices.problemMap.map((p) => (
            <div key={p.problem} className="contents">
              <dd>{p.problem}</dd>
              <dt className="font-mono font-semibold">{p.code}</dt>
            </div>
          ))}
        </dl>
      ) : (
        // Criterion names are too long for a side column: each problem with its criterion under it.
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed">
          {choices.problemMap.map((p) => (
            <li key={p.problem}>
              {p.problem}
              <span className="block font-semibold">→ {p.code}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs font-medium">{choices.tieBreaksTitle}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-relaxed">
        {choices.tieBreaks.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </details>
  );
}

/** A button in a choice panel; filled with `color` (or the primary blue) when chosen. */
function Chip(props: {
  active: boolean;
  onClick: () => void;
  color?: string;
  dashed?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  const fill = props.color ?? "var(--primary)";
  return (
    <button
      type="button"
      aria-pressed={props.active}
      title={props.title}
      onClick={props.onClick}
      className={cn(
        "flex min-h-8 min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-left text-xs leading-snug transition",
        props.active ? "text-white shadow-sm" : "bg-card hover:bg-muted",
      )}
      style={props.active ? { background: fill, borderColor: fill } : undefined}
    >
      {props.color && <Dot color={props.active ? "#fff" : props.color} dashed={props.dashed} />}
      <span className="min-w-0">{props.children}</span>
    </button>
  );
}

/** Picks what a box is about: one of A1–A8 (each in its own colour), or a flag (folded away until needed). */
function TagPanel(props: { value: string; onChange: (v: string) => void; criteria: C[]; color: (tag: string) => string }) {
  const R = useContext(RubricCtx);
  const [flagsOpen, setFlagsOpen] = useState(props.value.startsWith(FLAG_PREFIX));
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {props.criteria.map((c) => {
          const t = R.criterionText(c.key);
          return (
            <Chip key={c.id} active={props.value === c.id} color={props.color(c.id)} onClick={() => props.onChange(c.id)}>
              {R.showCodes && <b className="font-semibold">{t?.code ?? c.labelEn}</b>} {t?.label ?? c.labelLocal}
            </Chip>
          );
        })}
      </div>
      {flagsOpen ? (
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 xl:grid-cols-3">
          {R.flags.map((f) => {
            const v = `${FLAG_PREFIX}${f.value}`;
            return (
              <Chip key={v} active={props.value === v} color={props.color(v)} dashed onClick={() => props.onChange(v)}>
                {f.label}
              </Chip>
            );
          })}
        </div>
      ) : (
        <button type="button" className="text-xs text-primary hover:underline" onClick={() => setFlagsOpen(true)}>
          {R.ui.moreFlags}
        </button>
      )}
    </div>
  );
}

/**
 * Photoshop-style layers beside the scan: one layer per criterion (or flag) that has boxes. The eye shows or hides
 * the whole layer; open a layer to show/hide, select or clear its boxes one by one. Hidden boxes are still saved.
 */
function LayersPanel(props: {
  className?: string;
  layers: { tag: string; label: string; name?: string; mark: string; color: string; dashed: boolean; boxes: { i: number; uid: number; hidden: boolean }[] }[];
  hiddenTags: Set<string>;
  allHidden: boolean;
  selected: number | null;
  onToggleAll: () => void;
  onToggleLayer: (tag: string) => void;
  onToggleBox: (uid: number, tag: string) => void;
  onSelect: (i: number) => void;
  onRemove: (i: number) => void;
}) {
  const { ui } = useContext(RubricCtx);
  const [open, setOpen] = useState<Set<string>>(new Set());
  // Folded by default so the scan gets the full width; the rater's choice is remembered on this device.
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("akshara.layersPanel") === "open") setExpanded(true);
    } catch {}
  }, []);
  const setPanel = (v: boolean) => {
    setExpanded(v);
    try {
      localStorage.setItem("akshara.layersPanel", v ? "open" : "closed");
    } catch {}
  };
  // Open the layer of the selected box, so it can be seen in the list.
  const selectedTag = props.layers.find((l) => l.boxes.some((b) => b.i === props.selected))?.tag;
  useEffect(() => {
    if (selectedTag) setOpen((o) => (o.has(selectedTag) ? o : new Set(o).add(selectedTag)));
  }, [selectedTag, props.selected]);
  const toggleOpen = (t: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  const eye = (on: boolean, faded = false) =>
    on ? <Eye className={cn("size-4", faded && "opacity-40")} /> : <EyeOff className="size-4 opacity-60" />;

  // Folded: a thin strip (a row on phones) with the open button and one quick show/hide button per layer.
  if (!expanded) {
    return (
      <section
        aria-label={ui.layers}
        className={cn(
          "flex shrink-0 flex-wrap items-center gap-1 rounded-lg border bg-card p-1 lg:w-11 lg:flex-col lg:flex-nowrap lg:overflow-y-auto",
          props.className,
        )}
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={ui.layersOpen}
          title={ui.layersOpenTitle}
          aria-expanded={false}
          onClick={() => setPanel(true)}
        >
          <Layers />
        </Button>
        <span className="hidden h-px w-6 bg-border lg:block" />
        {props.layers.map((l) => {
          const off = props.hiddenTags.has(l.tag);
          const empty = l.boxes.length === 0;
          return (
            <button
              key={l.tag}
              type="button"
              disabled={empty}
              aria-pressed={!off}
              aria-label={`${l.label} ${off ? ui.show : ui.hide}`}
              title={empty ? `${l.label}: ${ui.noBoxes}` : `${l.label} (${l.boxes.length}) — ${off ? ui.show : ui.hide}`}
              onClick={() => props.onToggleLayer(l.tag)}
              className={cn(
                "relative flex h-7 min-w-8 shrink-0 items-center justify-center rounded-md border-2 px-1 text-[11px] font-semibold transition",
                empty ? "border-transparent text-muted-foreground/50" : off ? "bg-card text-muted-foreground line-through" : "text-white",
                l.dashed && "border-dashed",
              )}
              style={empty ? undefined : { borderColor: l.color, background: off ? undefined : l.color }}
            >
              {l.mark}
              {!empty && (
                <span className="absolute -top-1.5 -right-1.5 rounded-full bg-foreground px-1 text-[9px] leading-tight text-background tabular-nums">
                  {l.boxes.length}
                </span>
              )}
            </button>
          );
        })}
      </section>
    );
  }

  return (
    <section
      aria-label={ui.layers}
      className={cn("flex shrink-0 flex-col overflow-hidden rounded-lg border bg-card lg:w-64", props.className)}
    >
      <div className="flex items-center gap-1 border-b px-2 py-1.5">
        <Layers className="size-4 text-muted-foreground" />
        <span className="text-sm font-semibold">{ui.layers}</span>
        <span className="text-xs text-muted-foreground">(layers)</span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="order-last"
          aria-label={ui.layersFold}
          title={ui.layersFoldTitle}
          aria-expanded
          onClick={() => setPanel(false)}
        >
          <PanelRightClose />
        </Button>
        {props.layers.some((l) => l.boxes.length > 0) && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            aria-label={props.allHidden ? ui.allShow : ui.allHide}
            title={props.allHidden ? ui.allShow : ui.allHide}
            onClick={props.onToggleAll}
          >
            {eye(!props.allHidden)}
          </Button>
        )}
      </div>
      {props.layers.length === 0 ? (
        <p className="p-3 text-xs text-muted-foreground">{ui.noLayers}</p>
      ) : (
        <ul className={cn("divide-y overflow-y-auto", props.allHidden && "opacity-50")}>
          {props.layers.map((l) => {
            const off = props.hiddenTags.has(l.tag);
            const empty = l.boxes.length === 0;
            const isOpen = open.has(l.tag) && !empty;
            return (
              <li key={l.tag}>
                <div className={cn("flex items-center gap-0.5 px-1 py-0.5", empty && "text-muted-foreground")}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={empty}
                    aria-pressed={!off}
                    aria-label={`${l.label} ${off ? ui.show : ui.hide}`}
                    title={off ? ui.layerShow : ui.layerHide}
                    onClick={() => props.onToggleLayer(l.tag)}
                  >
                    {eye(!off)}
                  </Button>
                  <button
                    type="button"
                    disabled={empty}
                    onClick={() => toggleOpen(l.tag)}
                    aria-expanded={isOpen}
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-1 text-left text-sm enabled:hover:bg-muted",
                      off && "text-muted-foreground",
                    )}
                  >
                    <Dot color={l.color} dashed={l.dashed} />
                    <b className={cn("font-semibold", l.name ? "shrink-0" : "min-w-0 truncate")}>{l.label}</b>
                    {l.name && <span className="min-w-0 truncate text-xs text-muted-foreground">{l.name}</span>}
                    <span className="ml-auto shrink-0 rounded-full bg-muted px-1.5 text-xs tabular-nums">{l.boxes.length}</span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition", empty && "invisible", isOpen && "rotate-180")} />
                  </button>
                </div>
                {isOpen && (
                  <ul className="pb-1">
                    {l.boxes.map((b, n) => {
                      const sel = props.selected === b.i;
                      return (
                        <li
                          key={b.uid}
                          className={cn("flex items-center gap-0.5 py-0.5 pr-1 pl-4", sel && "bg-brand-soft")}
                        >
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={b.hidden || off ? ui.show : ui.hide}
                            title={b.hidden || off ? ui.show : ui.hide}
                            onClick={() => props.onToggleBox(b.uid, l.tag)}
                          >
                            {eye(!b.hidden, off)}
                          </Button>
                          <button
                            type="button"
                            onClick={() => props.onSelect(b.i)}
                            className={cn(
                              "flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-1 text-left text-xs hover:bg-muted",
                              (b.hidden || off) && "text-muted-foreground line-through",
                              sel && "font-semibold",
                            )}
                          >
                            <span
                              aria-hidden
                              className={cn("inline-block size-3 shrink-0 rounded-[2px] border-2", l.dashed && "border-dashed")}
                              style={{ borderColor: l.color }}
                            />
                            {l.label} · {n + 1}
                          </button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={ui.clearBox}
                            title="Clear"
                            onClick={() => props.onRemove(b.i)}
                          >
                            <X />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Dot({ color, dashed }: { color: string; dashed?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2.5 shrink-0 rounded-full", dashed && "border-[1.5px] border-dashed bg-transparent")}
      style={dashed ? { borderColor: color } : { background: color }}
    />
  );
}

/** Details of one box, opened from the list under the scan: what it is about, issue, letter part, severity, note. */
function RegionEditor(props: {
  region: Region;
  criteria: C[];
  color: (tag: string) => string;
  criterionKey: string | undefined;
  onPatch: (p: Partial<Region>) => void;
  onDone: () => void;
}) {
  const R = useContext(RubricCtx);
  const { ui } = R;
  const r = props.region;
  const value = r.flag ? `${FLAG_PREFIX}${r.flag}` : r.criterionId;
  const tags = r.flag ? [] : (R.issueTags[props.criterionKey ?? ""] ?? []);
  const [changing, setChanging] = useState(false);
  return (
    <div className="space-y-2.5 border-l-4 px-3 pt-1 pb-3" style={{ borderLeftColor: props.color(value) }}>
      {changing ? (
        <Field label={ui.whatAbout}>
          <TagPanel
            value={value}
            onChange={(v) => {
              props.onPatch(
                v.startsWith(FLAG_PREFIX)
                  ? { flag: v.slice(FLAG_PREFIX.length), criterionId: "", issueTag: null, part: null }
                  : { flag: null, criterionId: v, issueTag: null, part: null },
              );
              setChanging(false);
            }}
            criteria={props.criteria}
            color={props.color}
          />
        </Field>
      ) : (
        <button type="button" className="text-xs text-primary hover:underline" onClick={() => setChanging(true)}>
          {ui.changeCriterion}
        </button>
      )}
      {tags.length > 0 && (
        <Field label={ui.issue}>
          <div className="flex flex-wrap gap-1">
            {tags.map((t) => (
              <Chip key={t.value} active={r.issueTag === t.value} onClick={() => props.onPatch({ issueTag: r.issueTag === t.value ? null : t.value })}>
                {t.label}
              </Chip>
            ))}
          </div>
        </Field>
      )}
      {R.partsKey !== null && props.criterionKey === R.partsKey && (
        <Field label={ui.part}>
          <div className="flex flex-wrap gap-1">
            {R.parts.map((p) => (
              <Chip key={p.value} active={r.part === p.value} onClick={() => props.onPatch({ part: r.part === p.value ? null : p.value })}>
                {p.label}
              </Chip>
            ))}
          </div>
        </Field>
      )}
      {!r.flag && (
        <Field label={ui.severity}>
          <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={ui.severity}>
            {([2, 3] as const).map((sv) => (
              <Chip key={sv} active={r.severity === sv} onClick={() => props.onPatch({ severity: sv })}>
                <b>{sv}</b> · {R.severity[sv]}
              </Chip>
            ))}
          </div>
        </Field>
      )}
      <div className="flex gap-2">
        <Input
          className="h-8 flex-1 text-sm"
          placeholder={ui.note}
          value={r.note}
          onChange={(e) => props.onPatch({ note: e.target.value })}
        />
        <Button size="sm" onClick={props.onDone}>
          <Check /> {ui.ok}
        </Button>
      </div>
    </div>
  );
}

function Field(props: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{props.label}</p>
      {props.children}
    </div>
  );
}

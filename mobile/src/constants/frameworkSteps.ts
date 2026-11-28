/** Framework step definitions, guide metadata, and category-fit messaging. */

export interface FrameworkStep {
  label: string;
  question: string;
}

export interface FrameworkReminder {
  name: string;
  headline: string;
  steps: FrameworkStep[];
}

export interface FrameworkGuideItem {
  id: string;
  name: string;
  tier: 'core' | 'specialized';
  bestFor: string;
  summary: string;
  steps: FrameworkStep[];
}

interface FrameworkEntry extends FrameworkGuideItem {
  match: string[];
}

const FRAMEWORKS: FrameworkEntry[] = [
  {
    id: 'prep',
    match: ['PREP'],
    name: 'PREP Framework',
    tier: 'core',
    bestFor: 'Argumentation · Self-Expression',
    summary: 'Open with a crisp stance, back it with logic and one real example, then land the point again.',
    steps: [
      { label: 'Point', question: 'What is your main position?' },
      { label: 'Reason', question: 'Why do you believe it?' },
      { label: 'Example', question: 'What concrete example supports it?' },
      { label: 'Point', question: 'Reinforce your position.' },
    ],
  },
  {
    id: 'bluf',
    match: ['BLUF'],
    name: 'BLUF Method',
    tier: 'core',
    bestFor: 'Professional Comm · Spontaneous Thinking',
    summary: 'Put the conclusion first so busy listeners immediately grasp your stance before supporting detail.',
    steps: [
      { label: 'Bottom Line', question: 'State your conclusion first.' },
      { label: 'Up Front', question: 'Why does it matter to your audience?' },
      { label: 'Support', question: 'What evidence backs it?' },
      { label: 'Action', question: 'What should happen next?' },
    ],
  },
  {
    id: 'scqa',
    match: ['SCQA'],
    name: 'SCQA Framework',
    tier: 'core',
    bestFor: 'Problem-Solving · Critical Thinking',
    summary: 'Build tension from shared context and a clear complication, then resolve it with your recommendation.',
    steps: [
      { label: 'Situation', question: 'What is the current context?' },
      { label: 'Complication', question: 'What problem or tension arose?' },
      { label: 'Question', question: 'What question does this raise?' },
      { label: 'Answer', question: 'What is your recommended answer?' },
    ],
  },
  {
    id: 'star',
    match: ['STAR'],
    name: 'STAR Method',
    tier: 'core',
    bestFor: 'Storytelling · Interviews',
    summary: 'Turn lived experiences into tight stories focused on action taken and measurable results.',
    steps: [
      { label: 'Situation', question: 'What was the context?' },
      { label: 'Task', question: 'What were you responsible for?' },
      { label: 'Action', question: 'What specific actions did you take?' },
      { label: 'Result', question: 'What was the measurable outcome?' },
    ],
  },
  {
    id: 'pyramid',
    match: ['PYRAMID'],
    name: 'Pyramid Principle',
    tier: 'core',
    bestFor: 'Executive Pitches · General Knowledge',
    summary: 'Lead with one governing recommendation, then support it with distinct pillars grounded in evidence.',
    steps: [
      { label: 'Core Recommendation', question: 'State your top-line conclusion.' },
      { label: 'Pillar 1', question: 'First supporting reason?' },
      { label: 'Pillar 2', question: 'Second supporting reason?' },
      { label: 'Evidence', question: 'What data or examples back your pillars?' },
    ],
  },
  {
    id: 'rule-of-three',
    match: ['RULE OF THREE'],
    name: 'Rule of Three',
    tier: 'specialized',
    bestFor: 'General Knowledge · Personal Creed',
    summary: 'Group ideas in threes so listeners remember your message effortlessly without getting overwhelmed.',
    steps: [
      { label: 'Opening Hook', question: 'Introduce your topic and preview three ideas.' },
      { label: 'Three Pillars', question: 'Deliver three distinct, memorable points.' },
      { label: 'Synthesis', question: 'Tie all three together into one takeaway.' },
    ],
  },
  {
    id: 'dialectical',
    match: ['DIALECTICAL'],
    name: 'Dialectical Method',
    tier: 'specialized',
    bestFor: 'Critical Thinking · Nuanced Debates',
    summary: 'Weigh a strong thesis against its strongest counter-view to arrive at a mature synthesis.',
    steps: [
      { label: 'Thesis', question: 'Present the primary perspective clearly.' },
      { label: 'Antithesis', question: 'Explore the strongest counter-argument.' },
      { label: 'Synthesis', question: 'Reconcile both into a balanced conclusion.' },
    ],
  },
  {
    id: 'toulmin',
    match: ['TOULMIN'],
    name: 'Toulmin Argument Model',
    tier: 'specialized',
    bestFor: 'Critical Thinking · Policy & Ethics',
    summary: 'Make rigorous arguments bulletproof by connecting evidence to your claim and preempting objections.',
    steps: [
      { label: 'Claim', question: 'What assertion are you defending?' },
      { label: 'Grounds', question: 'What facts or evidence support it?' },
      { label: 'Warrant', question: 'Why does that evidence prove your claim?' },
      { label: 'Rebuttal', question: 'How do you answer the strongest objection?' },
    ],
  },
  {
    id: 'problem-solution-impact',
    match: ['PROBLEM-SOLUTION', 'PROBLEM SOLUTION'],
    name: 'Problem–Solution–Impact',
    tier: 'specialized',
    bestFor: 'Problem-Solving · Civic & Product Ideas',
    summary: 'Keep proposals practical by anchoring on root friction, a realistic fix, and tangible upside.',
    steps: [
      { label: 'Problem', question: 'What is broken and who feels the friction?' },
      { label: 'Solution', question: 'What concrete fix do you propose?' },
      { label: 'Impact', question: 'What measurable outcome will follow?' },
    ],
  },
  {
    id: 'stakeholder',
    match: ['STAKEHOLDER'],
    name: 'Stakeholder Tradeoff',
    tier: 'specialized',
    bestFor: 'Problem-Solving · Strategy',
    summary: 'Show systems-level judgment by mapping who gains, who pays, and how to balance competing constraints.',
    steps: [
      { label: 'Stakeholders', question: 'Who benefits and who absorbs the cost?' },
      { label: 'Tradeoffs', question: 'What competing priorities must be weighed?' },
      { label: 'Path Forward', question: 'What balanced decision minimizes downside?' },
    ],
  },
  {
    id: 'heros-journey',
    match: ['HERO'],
    name: "Hero's Journey",
    tier: 'specialized',
    bestFor: 'Storytelling · Resilience',
    summary: 'Compress personal transformation into three beats: adversity, the pivotal shift, and hard-won insight.',
    steps: [
      { label: 'Conflict', question: 'What obstacle or setback set things in motion?' },
      { label: 'Pivot', question: 'What realization or choice changed direction?' },
      { label: 'Resolution', question: 'What emerged on the other side?' },
    ],
  },
  {
    id: 'analogy-bridge',
    match: ['ANALOGY'],
    name: 'Analogy Bridge',
    tier: 'specialized',
    bestFor: 'Professional Comm · Explaining Complex Ideas',
    summary: 'Demystify technical or abstract concepts by bridging from everyday intuition to the core mechanic.',
    steps: [
      { label: 'Familiar Concept', question: 'Anchor on something your listener already grasps.' },
      { label: 'Bridge', question: 'Connect the shared mechanic between both worlds.' },
      { label: 'New Concept', question: 'Land the unfamiliar idea with clarity.' },
    ],
  },
  {
    id: 'comparative',
    match: ['COMPARATIVE'],
    name: 'Comparative Advantage',
    tier: 'specialized',
    bestFor: 'Argumentation · Decision Debates',
    summary: 'Resolve A-vs-B prompts cleanly by picking clear evaluation criteria instead of listing pros and cons.',
    steps: [
      { label: 'Contenders', question: 'Frame the two options side by side.' },
      { label: 'Key Criteria', question: 'Compare them on the factors that matter most.' },
      { label: 'Verdict', question: 'Show where your chosen path pulls ahead.' },
    ],
  },
  {
    id: 'trend',
    match: ['TREND'],
    name: 'Trend Extrapolation',
    tier: 'specialized',
    bestFor: 'General Knowledge · Future Forecasting',
    summary: 'Ground forward-looking predictions in observable signals today rather than vague speculation.',
    steps: [
      { label: 'Signal Today', question: 'What clear shift is already visible?' },
      { label: 'Trajectory', question: 'Where does momentum carry it next?' },
      { label: 'Synthesis', question: 'What will that mean in practice?' },
    ],
  },
  {
    id: 'what-if',
    match: ['WHAT IF'],
    name: 'What If → Why → Ripple',
    tier: 'specialized',
    bestFor: 'Spontaneous Thinking · Thought Experiments',
    summary: 'Turn imaginative prompts into compelling arguments by tracing why the change matters and its second-order effects.',
    steps: [
      { label: 'What If', question: 'State your bold change or premise.' },
      { label: 'Why', question: 'What underlying flaw or insight motivates it?' },
      { label: 'Ripple Effect', question: 'Trace how society or behavior shifts as a result.' },
    ],
  },
  {
    id: 'symbolic',
    match: ['SYMBOLIC'],
    name: 'Symbolic Resonance',
    tier: 'specialized',
    bestFor: 'Spontaneous Thinking · Metaphor',
    summary: 'Choose one concrete object, explain why it embodies the moment, and leave listeners with lasting meaning.',
    steps: [
      { label: 'Artifact', question: 'Name the concrete object or symbol you chose.' },
      { label: 'Justification', question: 'Why does it capture this moment best?' },
      { label: 'Legacy', question: 'What story will it tell generations later?' },
    ],
  },
];

export const FRAMEWORK_GUIDE: FrameworkGuideItem[] = FRAMEWORKS.map(
  ({ match: _match, ...item }) => item
);

const CATEGORY_HEADLINES: Record<string, string> = {
  'storytelling': 'Your sharpest Storytelling arc — turns experiences into vivid, memorable narratives.',
  'argumentation': 'Built for persuasive Argumentation — locks in your stance with clear, structured proof.',
  'problem-solving': 'A natural fit for Problem-Solving — guides listeners cleanly from root friction to impact.',
  'critical thinking': 'Tailored for Critical Thinking — unpacks nuance and tension without losing your thread.',
  'self-expression': 'Ideal for Self-Expression — shapes personal insight into a clear, resonant takeaway.',
  'professional communication': 'Executive edge for Professional Communication — crisp, persuasive, and easy to act on.',
  'general knowledge': 'Best match for General Knowledge — distills broad ideas into memorable pillars.',
  'spontaneous thinking': 'Your fast anchor for Spontaneous Thinking — keeps off-the-cuff answers focused.',
};

function getCategoryHeadline(category: string | null | undefined): string {
  const clean = (category ?? '').trim();
  const mapped = CATEGORY_HEADLINES[clean.toLowerCase()];
  if (mapped) return mapped;
  return clean
    ? `Tailor-made for ${clean} — gives your thoughts a clear, natural arc.`
    : 'A proven blueprint to keep your ideas clear from opening to close.';
}

/** Dynamically parse "(A, B, C)" or "A -> B -> C" frameworks when not in preset table. */
function parseCustomFramework(raw: string): { name: string; steps: FrameworkStep[] } | null {
  const arrowParts = raw.split(/->|→/).map((s) => s.trim()).filter(Boolean);
  if (arrowParts.length >= 2) {
    const parenIdx = raw.indexOf('(');
    const name = parenIdx > 0 ? raw.slice(0, parenIdx).trim() : 'Guided Structure';
    const stepsSource =
      parenIdx > 0
        ? raw
            .slice(parenIdx + 1, raw.endsWith(')') ? -1 : undefined)
            .split(/->|→/)
            .map((s) => s.trim())
            .filter(Boolean)
        : arrowParts;

    if (stepsSource.length >= 2) {
      return {
        name,
        steps: stepsSource.map((label) => ({
          label,
          question: `Develop your ${label.toLowerCase()} clearly before moving on.`,
        })),
      };
    }
  }

  const parenMatch = raw.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (parenMatch) {
    const parts = parenMatch[2].split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return {
        name: parenMatch[1].trim(),
        steps: parts.map((label) => ({
          label,
          question: `Anchor this part with a clear point on ${label.toLowerCase()}.`,
        })),
      };
    }
  }

  return null;
}

/** Returns framework name, category-fit headline, and ordered steps for the prep reminder. */
export function getFrameworkReminder(
  suggestedFramework: string | null | undefined,
  category?: string | null
): FrameworkReminder {
  const raw = (suggestedFramework ?? '').trim();
  const upper = raw.toUpperCase();
  const headline = getCategoryHeadline(category);

  for (const entry of FRAMEWORKS) {
    if (entry.match.some((m) => upper.includes(m))) {
      return { name: entry.name, headline, steps: entry.steps };
    }
  }

  if (raw) {
    const custom = parseCustomFramework(raw);
    if (custom) {
      return { name: custom.name, headline, steps: custom.steps };
    }
  }

  // Always fall back to PREP so prep phase always shows a concrete structure guide
  return {
    name: raw || FRAMEWORKS[0].name,
    headline,
    steps: FRAMEWORKS[0].steps,
  };
}

/** Returns steps for the given `suggested_framework` string, or PREP fallback. */
export function getFrameworkSteps(suggestedFramework: string | null | undefined): FrameworkStep[] {
  return getFrameworkReminder(suggestedFramework).steps;
}

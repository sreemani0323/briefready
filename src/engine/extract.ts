import type { Kind, Message, Point, Reason, Status } from "./types";
import * as lex from "./lexicon";
import { clauses, overlaps, sentenceCase, sentences, trimSpan, type Span } from "./text";
import { receiptAt, whyNotConfirmed } from "./receipts";

/**
 * The rules. They read one client message and return points, each with a receipt.
 * They never add a detail: a point's text is always the client's own wording.
 */

type Mood = "plain" | "hedged" | "negated" | "open";

interface Clause extends Span {
  mood: Mood;
  /** Where the "no" starts. Words before it are not negated. */
  negatedFrom: number;
  hedge: Span | null;
  softOnly: boolean;
}

interface Found extends Span {
  kind: Kind;
  status: Status;
  reason?: Reason;
  partial?: boolean;
}

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)day";
const COUNT = "(?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const LEAD = "(?:(?:no later than|by|before|until|till|on|for)\\s+(?:the\\s+)?)?";

const EXACT_DATE = `${LEAD}(?:\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH}\\b(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?!\\s*pages)(?:,?\\s+\\d{4})?|\\d{4}-\\d{2}-\\d{2})`;
const NUMERIC_DATE = `${LEAD}\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}`;
const RELATIVE_DATE =
  `(?:by|before|until|on|this|next|coming)\\s+(?:this\\s+|next\\s+|coming\\s+)?${DAY}` +
  `|${LEAD}(?:this|next)\\s+(?:week(?:end)?|month|year|${MONTH})\\b` +
  `|${LEAD}(?:end|middle|start|beginning)\\s+of\\s+(?:the\\s+|this\\s+|next\\s+)?(?:week|month|year|${MONTH})\\b|month[- ]end` +
  `|(?:in|within|in about|under)\\s+${COUNT}(?:\\s*(?:-|–|to|or)\\s*\\d+)?\\s+(?:days?|weeks?|months?)` +
  `|(?:by|before)\\s+(?:tomorrow|today|tonight|christmas|new year|diwali|holi|eid|easter|${MONTH})\\b|\\b(?:tomorrow|tonight)\\b`;
const FINISH_CUE =
  /\b(?:by|before|until|till|deadline|due|live|launch\w*|deliver\w*|ready|finish\w*|complet\w*|need\w*|want\w*|done|later than|in|within|under)\b/i;

const MONEY =
  "(?:(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)\\s?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|cr)?\\b|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|rupees|rs|inr|dollars|usd|euros|pounds)\\b)";
const LANGUAGE =
  "(?:english|hindi|telugu|tamil|kannada|malayalam|marathi|bengali|gujarati|punjabi|urdu|spanish|french|german|arabic|chinese|portuguese|italian)";
const COLOUR =
  "(?:(?:dark|light|navy|sky) )?(?:red|blue|green|yellow|orange|purple|pink|black|white|gr[ae]y|brown|gold|silver|teal|maroon|beige|navy|cream)";

export function readClauses(text: string): Clause[] {
  const out: Clause[] = [];
  for (const sentence of sentences(text)) {
    const open = sentence.isQuestion && !lex.POLITE_REQUEST.test(text.slice(sentence.start, sentence.end));
    let carried: Mood = "plain";
    for (const span of clauses(text, sentence)) {
      const body = text.slice(span.start, span.end);
      const hedge = lex.HEDGE.exec(body);
      const negator = lex.NEGATOR.exec(body);
      const notNeeded = lex.NOT_NEEDED.test(body);
      const fresh = lex.FRESH_START.test(body);
      let mood: Mood = "plain";
      let negatedFrom = span.start;
      if (hedge) mood = "hedged";
      else if (negator || notNeeded) {
        mood = "negated";
        // In "login is not needed" the "no" reaches back over the whole clause.
        if (!notNeeded && negator) negatedFrom = span.start + negator.index;
      } else if (open) mood = "open";
      else if (!fresh && carried === "negated") {
        // "No login, blog or shop" rules out all three. "No login, blog" could mean either.
        mood = /\b(?:or|nor)\b/i.test(text.slice(span.start, sentence.end)) ? "negated" : "hedged";
      } else if (!fresh && carried === "hedged") mood = "hedged";
      carried = mood;
      out.push({
        ...span,
        mood,
        negatedFrom,
        hedge: hedge ? { start: span.start + hedge.index, end: span.start + hedge.index + hedge[0].length } : null,
        softOnly: !!hedge && !lex.HEDGE.test(body.replace(lex.SOFT_HEDGE, "")),
      });
    }
  }
  return out;
}

export function extract(message: Message): Omit<Point, "id">[] {
  const { text } = message;
  const all = readClauses(text);
  const found: Found[] = [];
  const sentenceAt = (i: number) => sentences(text).find((x) => i >= x.start && i < x.end) ?? { start: 0, end: text.length };
  const clauseAt = (i: number) => all.find((c) => i >= c.start && i < c.end) ?? all[all.length - 1];
  const taken = (span: Span, ...kinds: Kind[]) =>
    found.some((f) => (kinds.length === 0 || kinds.includes(f.kind)) && overlaps(f, span));

  const each = (pattern: string, visit: (span: Span, match: RegExpMatchArray) => void) => {
    for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, "giu"))) {
      const span = trimSpan(text, { start: m.index, end: m.index + m[0].length });
      if (span.end > span.start) visit(span, m);
    }
  };

  /** Adds a point whose certainty depends on the clause around it. */
  const add = (kind: Kind, span: Span, extra: Partial<Found> = {}) => {
    const clause = clauseAt(span.start);
    const f: Found = { kind, status: "confirmed", ...span, ...extra };
    if (f.status === "confirmed" && lex.ROUGH_NUMBER.test(text.slice(f.start, f.end))) {
      f.status = "unclear";
      f.reason = "hedged";
    } else if (f.status === "confirmed" && (clause.mood === "hedged" || clause.mood === "open")) {
      f.status = "unclear";
      f.reason = "hedged";
      // Show the hedge in the receipt: "maybe 5 pages", not "5 pages".
      if (clause.hedge && Math.max(clause.hedge.start - f.end, f.start - clause.hedge.end) < 30) {
        f.start = Math.min(f.start, clause.hedge.start);
        f.end = Math.max(f.end, clause.hedge.end);
      }
    }
    found.push(f);
  };

  // What counts as finished
  each("(?:done|finished|completed?|successful|success|happy|accepted?|sign(?:ed)? off)\\s+(?:is\\s+)?(?:when|once|if|means)\\s+[^.!?\\n;]+", (s) =>
    add("done", s),
  );

  // Who supplies the content
  const supplier = "(?:we|i|you|they|(?:my|our) \\p{L}+(?: \\p{L}+)?|the client)";
  const supply = "(?:send|provide|share|give|supply|write|handle|upload|email|prepare|take care of)";
  each(`${supplier}(?:['’]ll|['’]d| will| can| shall| would| should| could)?(?: also| then)? ${supply}\\b[^,.;!?\\n]*`, (s) => {
    const quote = text.slice(s.start, s.end);
    if (!lex.CONTENT_NOUN.test(quote) || taken(s)) return;
    const unsure = clauseAt(s.start).mood === "negated" || /\bcould\b/i.test(quote);
    // "I will provide the product information, images and copy": take the whole list.
    const more = /^(?:\s*,\s*(?:and\s+)?(?:\p{L}+\s+)?(?:information|images|photos|pictures|copy|text|content|logos?|videos?|materials|descriptions|details|files)\b)+/iu.exec(text.slice(s.end));
    if (more) s = { start: s.start, end: s.end + more[0].length };
    add("content", s, { partial: !lex.WRITTEN_CONTENT.test(text.slice(s.start, s.end)), ...(unsure && { status: "unclear", reason: "hedged" }) });
  });
  each("(?:we|i|he|she|they)(?:['’]ve)?(?: already)?(?: have| has| got| don['’]?t have| do not have)(?: already)?\\b(?:(?! but\\b)[^,.;!?\\n])*", (s) => {
    const quote = text.slice(s.start, s.end);
    if (!lex.CONTENT_NOUN.test(quote) || taken(s)) return;
    const unsure = clauseAt(s.start).mood === "negated";
    add("content", s, { partial: !lex.WRITTEN_CONTENT.test(quote), ...(unsure && { status: "unclear", reason: "mentioned" }) });
  });
  each("(?:the |all )?(?:photos|pictures|images|content|text|copy|logo|materials?)(?: (?:and|&) \\p{L}+)? (?:will be|are|is) (?:provided|supplied|sent|written|ready|shared)[^,.;!?\\n]*", (s) => {
    const quote = text.slice(s.start, s.end);
    if (taken(s)) return;
    if (/ready (?:to|for)\b/i.test(quote)) return;
    const known = /\bready\b|\bby (?:us|me|you|our|my)\b/i.test(quote);
    add("content", s, { partial: !lex.WRITTEN_CONTENT.test(quote), ...(!known && { status: "unclear", reason: "mentioned" }) });
  });

  each("no (?:text|content|copy|photos|pictures|images|logo)(?: yet| ready)*", (s) => {
    if (!taken(s)) add("content", s, { partial: true, status: "unclear", reason: "mentioned" });
  });

  // Pages
  const pageList = `${lex.PAGE_NAME}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+|\\s*&\\s*|\\s*/\\s*)${lex.PAGE_NAME})`;
  each(`(?:pages?\\s*(?::|like|such as|are|-)\\s*${pageList}*|${pageList}{2,}(?:\\s+pages?)?|${pageList}*\\s+pages?)`, (s) => {
    const clause = clauseAt(s.start);
    if (taken(s)) return;
    if (clause.mood === "negated" && s.start >= clause.negatedFrom) return;
    add("page", s);
  });
  each(`(?:an? |the )?${lex.PAGE_NAME} (?:sections?|pages?)|(?:all )?(?:the |our |my )?(?:same|existing|current) pages`, (s) => {
    const clause = clauseAt(s.start);
    if (!taken(s) && !(clause.mood === "negated" && s.start >= clause.negatedFrom)) add("page", s);
  });
  each(`${lex.PAGE_NAME}(?:\\s+${lex.PAGE_NAME}){2,}`, (s) => {
    if (!taken(s) && clauseAt(s.start).mood !== "negated") add("page", s);
  });
  each(`(?:(?:about|around|maybe|approximately|roughly|up to|at least)\\s+)?${COUNT}(?:\\s*(?:-|–|to|or)\\s*${COUNT})?(?:\\s*-\\s*|\\s+)(?:\\p{L}+\\s+)?pages?`, (s) => {
    const quote = text.slice(s.start, s.end);
    if (/^an?\s/i.test(quote) || taken(s, "page")) return;
    // "A one-page website" names the job. It is not a page count on its own.
    if (/^(?:one|single|1)\b/i.test(quote) && new RegExp(`^\\s+(?:${lex.DELIVERABLE_PREFIX} )*${lex.DELIVERABLE_NOUN}\\b`, "i").test(text.slice(s.end))) return;
    const range = /\d\s*(?:-|–|to|or)\s*\d|\b(?:up to|at least|about|around|roughly)\b|\bor\b/i.test(quote);
    add("page", s, range ? { status: "unclear", reason: "hedged" } : {});
  });

  // Deliverables
  const redo = "(?:redesign(?:ing)?|revamp(?:ing)?|rebuild(?:ing)?|refresh(?:ing)?|updat(?:e|ing)|fix(?:ing)?)(?: of)?(?: (?:our|my|the|an?))?(?: (?:current|existing|old))? ";
  const stopWord =
    "(?:and|with|that|which|where|by|so|to|in|on|at|asap|before|within|it|please|under|but|as|using|quickly|urgently|soon|maybe|because|since|around|about|like)";
  const word = `(?!(?!it (?:company|firm|business|services?|consultancy)\\b)${stopWord}\\b)[\\p{L}\\d'’&-]+`;
  const purpose = `(?: for (?!(?:now|free|sale|cheap|me|us|it|this|that|under)\\b)${word}(?: ${word}){0,5})?`;
  each(`(?:${redo})?(?:${lex.DELIVERABLE_PREFIX} )*${lex.DELIVERABLE_NOUN}${purpose}`, (s) => {
    if (taken(s, "page", "done", "content")) return;
    const before = text.slice(Math.max(0, s.start - 40), s.start);
    const after = text.slice(s.end, s.end + 40);
    const reworked = /^\s+(?:to be )?(?:migrated|moved|redesigned|rebuilt|redone|fixed|updated|converted|improved|revamped)\b/i.test(after);
    // "both platforms", "another chat app" and "the admin dashboard" are not the job itself.
    if (/\b(?:both|each|every|all|another|any|other|admin|management|across|optimi[sz]ing)\s+(?:\S+\s+){0,2}$/i.test(before)) return;
    if (/\b(?:my|our)\s+$/i.test(before) && /^\s+(?:needs?|is|has|was)\b/i.test(after)) return;
    // "Descriptions for my online store" and "website content" ask for the writing, not the site.
    if (/\b(?:for|used? (?:on|in|for)) (?:my|our|the)\s+$/i.test(before) || /^(?: or \p{L}+)?\s+(?:content|copy|text|descriptions?)\b/iu.test(after)) return;
    const cut = / for (?:my|our|the|an?|your)$/i.exec(text.slice(s.start, s.end));
    if (cut) s = { start: s.start, end: s.end - cut[0].length };
    if (!reworked && /\b(?:like|similar to|unlike|current|existing|old|previous|competitor['’]?s?)\s+(?:\S+\s+){0,2}$/i.test(before)) return;
    const clause = clauseAt(s.start);
    if (clause.mood === "negated" && s.start >= clause.negatedFrom) return;
    if (clause.mood === "hedged" && clause.softOnly) found.push({ kind: "deliverable", status: "confirmed", ...s });
    else add("deliverable", s);
  });
  each("(?<!-)" + lex.ASKED_NOUN + purpose, (s) => {
    const sentence = sentenceAt(s.start);
    const before = text.slice(sentence.start, s.start);
    const clause = clauseAt(s.start);
    if (taken(s) || clause.mood !== "plain" || !/\b(?:need|want|require|looking for|create|design|build|develop|make)\s+(?!to\b)(?:[\p{L}\d-]+,?\s+){0,5}$/iu.test(before)) return;
    add("deliverable", s);
  });
  keepTheJob(found, text);
  keepMostSpecificDeliverables(found, text);
  // "Our current website is slow. Please redesign it."
  if (!found.some((f) => f.kind === "deliverable" && family(text.slice(f.start, f.end)) === "web")) {
    each("(?:re-?design|revamp|rebuild|refresh) (?:it|this|everything|the (?:whole|entire) thing)", (s) => {
      if (clauseAt(s.start).mood !== "negated" && !taken(s, "deliverable")) add("deliverable", s);
    });
  }

  // Features the client describes in a sentence: "People should be able to see the menu"
  each(
    "(?:customers?|people|users?|visitors?|clients?|students?|patients?|guests?|buyers?|members?|parents|everyone|they|staff|admins?|we|i)\\s+(?:should be able to|must be able to|to be able to|will be able to|can|should|must|need to|want to)\\s+[^,.;!?\\n]+",
    (s) => {
      const quote = text.slice(s.start, s.end);
      const body = /(?:\S+\s+)?be able to\s+|\b(?:can|should|must|(?:need|want) to)\s+/i.exec(quote)!;
      if (/^(?:we|i)\s+(?!\S+ (?:to )?be able to)/i.test(quote)) return;
      // "…shows where they can be used" describes, it does not ask.
      if (/\b(?:where|how|when|why)\s+$/i.test(text.slice(Math.max(0, s.start - 8), s.start))) return;
      let end = s.end;
      const stop = /\s+(?:but|although|maybe|by \d|(?<!\b(?:minutes?|hours?|days?|nights?|evening|morning|weeks?)\s+)before(?!\s+\d{1,2}(?:[:.]\d\d)?\s*[ap]\.?m)|asap|please|thanks)\b/i.exec(quote.slice(body.index + body[0].length));
      if (stop) end = s.start + body.index + body[0].length + stop.index;
      const span = trimSpan(text, { start: s.start + body.index + body[0].length, end });
      const clause = clauseAt(s.start);
      if (taken(span) || clause.mood === "negated" || span.end - span.start < 4) return;
      add("feature", span);
      // "…see timings, book a slot and pay online": the list goes on in the next clauses.
      for (const next of all.slice(all.indexOf(clause) + 1)) {
        const gap = text.slice(clause.end, next.start);
        if (/[.!?;\n]/.test(gap) || next.mood !== "plain" || stop) break;
        const item = trimSpan(text, next);
        const and = /^and\s+/i.exec(text.slice(item.start, item.end));
        if (and) item.start += and[0].length;
        if (lex.FRESH_START.test(text.slice(item.start, item.end)) || taken(item)) break;
        add("feature", item);
      }
    },
  );

  // "…helping users find outfit ideas", "The integration must support creating projects"
  const thing = "(?:app|application|site|website|store|software|system|platform|integration|tool|bot|plug-?in|dashboard|it)";
  const doing = "(?!(?:know|be|look|feel|have|load|work|run|help|clearly|also|not|reflect|match)\\b)";
  each(`(?:help(?:ing|s)?|allow(?:ing|s)?|let(?:ting|s)?|enabl(?:e|es|ing)) (?:customers|users|people|visitors|members|clients|students|me|us|them)(?: to)? ${doing}\\p{L}+[^,.;!?\\n]*`, (s) => {
    const lead = /^\S+ \S+(?: to)? /i.exec(text.slice(s.start, s.end))!;
    const span = trimSpan(text, { start: s.start + lead[0].length, end: s.end });
    if (!taken(span, "feature", "done", "content") && clauseAt(s.start).mood !== "negated") add("feature", span);
  });
  each(`${thing} (?:that (?:can|will)|(?:should|must|needs to|has to|will)(?: be able to)?) ${doing}\\p{L}+[^,.;!?\\n]*`, (s) => {
    const lead = /^.*?\b(?:can|will|should|must|needs to|has to)(?: be able to)? /i.exec(text.slice(s.start, s.end))!;
    const span = trimSpan(text, { start: s.start + lead[0].length, end: s.end });
    const clause = clauseAt(s.start);
    if (taken(span) || clause.mood === "negated") return;
    add("feature", span);
    // "It should show daily revenue, top products and low stock": keep the whole list.
    const rest = text.slice(clause.end, sentenceAt(s.start).end);
    const list = /^(?:,(?: and)? (?:(?!and )[\p{L}\d-]+ ?){1,4})*,? ?and (?:[\p{L}\d-]+ ?){1,4}$/iu.exec(rest);
    if (!list || clause.mood !== "plain" || lex.FRESH_START.test(rest)) return;
    for (const next of all.filter((c) => c.start >= clause.end && c.end <= clause.end + rest.length)) {
      const item = trimSpan(text, next);
      const and = /^and\s+/i.exec(text.slice(item.start, item.end));
      if (and) item.start += and[0].length;
      if (next.mood === "plain" && !taken(item)) add("feature", item);
    }
  });

  // Features named directly, and the ones ruled out
  const excluded = new Map<Clause, Span>();
  const lacks = (c: Clause) => lex.LACKS.test(text.slice(c.start, c.end));
  each(lex.FEATURES.join("|"), (s) => {
    if (taken(s, "page", "deliverable", "feature", "content", "done")) return;
    const clause = clauseAt(s.start);
    if (lacks(clause)) return;
    if (clause.mood === "negated" && s.start >= clause.negatedFrom) {
      const from = excluded.get(clause);
      excluded.set(clause, { start: from?.start ?? Math.min(clause.negatedFrom, s.start), end: s.end });
    } else add("feature", s);
  });
  each(lex.NEGATED_ONLY, (s) => {
    const clause = clauseAt(s.start);
    if (clause.mood !== "negated" || s.start < clause.negatedFrom || lacks(clause) || taken(s, "feature")) return;
    const from = excluded.get(clause);
    excluded.set(clause, { start: from?.start ?? Math.min(clause.negatedFrom, s.start), end: Math.max(from?.end ?? 0, s.end) });
  });
  // "We don't need multi-language support": ruled out by name, whatever it is.
  each("(?:do not|don['’]?t) (?:need|want) (?!(?:it|this|that|these|those|to|the|you|us|people|any(?:thing|one|body)|something|much|too|more)\\b)(?:[\\p{L}\\d-]+ ?){1,4}", (s) => {
    const clause = clauseAt(s.start);
    if (clause.mood !== "negated" || excluded.has(clause) || taken(s) || text.slice(s.end, clause.end).trim()) return;
    excluded.set(clause, s);
  });
  for (const [clause, span] of excluded) {
    const tail = /^(?:\s+\p{L}+){0,2}?\s+(?:for now|yet|at this stage|at the moment|right now|in this version|is not needed|are not needed|not needed|not required|needed|required|necessary|isn['’]?t needed|aren['’]?t needed)\b/iu.exec(
      text.slice(span.end, clause.end),
    );
    found.push({ kind: "exclusion", status: "confirmed", ...trimSpan(text, { start: span.start, end: span.end + (tail?.[0].length ?? 0) }) });
  }

  // Dates. "We'll send the text by Friday" is about the text, not the project.
  const aboutSupply = (s: Span) =>
    taken(s, "content") || /\b(?:send|provide|share|give|supply|email|upload)\b/i.test(text.slice(clauseAt(s.start).start, s.start));
  const aboutTalking = (s: Span) => lex.TALKING.test(text.slice(clauseAt(s.start).start, s.start));
  each(EXACT_DATE, (s) => {
    if (taken(s, "page") || aboutSupply(s) || aboutTalking(s)) return;
    const c = clauseAt(s.start);
    // "before the new branch opens on 5 Feb" means before that date, so quote all of it.
    const lead = /\b(?:before|by|until|no later than)\b[^,]*$/i.exec(text.slice(c.start, s.start));
    if (lead) s = { start: c.start + lead.index, end: s.end };
    add("deadline", s, FINISH_CUE.test(text.slice(c.start, s.end)) ? {} : { status: "unclear", reason: "mentioned" });
  });
  each(NUMERIC_DATE, (s) => {
    if (taken(s, "deadline") || aboutSupply(s)) return;
    const [a, b] = (text.slice(s.start, s.end).match(/\d+/g) ?? []).map(Number);
    add("deadline", s, a <= 12 && b <= 12 && a !== b ? { status: "unclear", reason: "ambiguous" } : {});
  });
  each(RELATIVE_DATE, (s) => {
    if (taken(s, "deadline") || aboutSupply(s) || aboutTalking(s)) return;
    const c = clauseAt(s.start);
    if (/^on\b/i.test(text.slice(s.start, s.end)) && !FINISH_CUE.test(text.slice(c.start, s.start))) return;
    add("deadline", s, { status: "unclear", reason: "relative" });
  });

  // Once the finish date is known, asking about every other date only adds noise.
  if (found.some((f) => f.kind === "deadline" && f.status === "confirmed")) {
    for (let i = found.length - 1; i >= 0; i--) if (found[i].kind === "deadline" && found[i].reason === "mentioned") found.splice(i, 1);
  }

  // Budget, technology, languages, domain
  each(`(?:budget[^,.;!?\\d₹$€£\\n]{0,20})?(?:(?:under|max(?:imum)?|up ?to|around|about|less than)\\s+)?${MONEY}(?:\\s*(?:-|–|to)\\s*${MONEY})?`, (s) => {
    const c = sentences(text).find((x) => s.start >= x.start && s.start < x.end) ?? s;
    if (/\b(?:budget|spend|pay|cost|max|maximum|under|up ?to|afford)\b/i.test(text.slice(c.start, c.end)) && !taken(s, "constraint")) add("constraint", s);
  });
  each("(?:(?:in|on|using|with|use) )?(?:wordpress|shopify|wix|squarespace|react|next\\.?js|webflow|framer|laravel|django|flutter|woocommerce)", (s) => {
    const c = clauseAt(s.start);
    if (taken(s, "deliverable")) return;
    if (c.mood === "negated" && s.start >= c.negatedFrom) found.push({ kind: "exclusion", status: "confirmed", start: c.negatedFrom, end: s.end });
    else add("constraint", s);
  });
  each(`in (?:both )?${LANGUAGE}(?:(?:,| and| &|, and) ${LANGUAGE})*`, (s) => add("constraint", s));
  each("(?:we|i)(?: already)? have (?:an? |the |our |my )?(?:domain|hosting)(?: name)?(?: and (?:domain|hosting))?", (s) => add("constraint", s));
  each("(?:we|i) (?:don['’]?t|do not) have (?:\\p{L}+ ){0,3}?(?:domain|hosting)\\b[^,.;!?\\n]*", (s) => {
    if (!taken(s)) found.push({ kind: "constraint", status: "confirmed", ...s });
  });

  each("(?:(?:around|about|approximately|roughly|over|up to) )?\\d[\\d,]*\\+? (?:products?|items?|users?|customers|members|locations|branches|languages|listings|images|photos)", (s) => {
    if (!taken(s)) add("constraint", s);
  });
  each("(?:the|my|our) \\p{L}+ (?:has to|have to|must|will|needs? to) (?:approve|sign off|review|check|decide)\\b[^,.;!?\\n]*", (s) => {
    if (!taken(s)) add("constraint", s);
  });

  // Style the client pinned down, then every vague word
  each(`(?:colou?rs?(?: should be| are|:)? )?${COLOUR}(?:(?:,| and| &) ${COLOUR})*(?: colou?rs?| theme)?`, (s) => {
    // "Gold" alone may be a name. It needs the word "colour" or "theme" beside it.
    if (/colou?r|theme/i.test(text.slice(s.start, s.end)) && !taken(s, "style")) add("style", s);
  });
  each("(?:like|similar to) (?:the )?[A-Z][\\p{L}\\d.]+(?:['’]s)?(?: (?:website|site|app))?", (s, m) => {
    const name = /(?:like|similar to) (?:the )?(\S)/i.exec(m[0])?.[1] ?? "";
    if (/[A-Z]/.test(name) && !taken(s)) add("style", s, { status: "unclear", reason: "vague" });
  });
  each("(?:web ?site|site|apps?|store|shop|platform) (?:like|similar to) (?!(?:this|that|it|these|those|the|an?|my|our|your)\\b)[\\p{L}\\d.]+", (s) => {
    const like = s.start + text.slice(s.start, s.end).search(/\b(?:like|similar to) /i);
    if (!taken({ start: like, end: s.end }, "style")) add("style", { start: like, end: s.end }, { status: "unclear", reason: "vague" });
  });
  each("something (?:(?:really|very|quite|bit|a|more) )*(?!(?:like|that|to|for|else|which|similar|where|we|i|they|people|customers|with|on|in|by)\\b)\\p{L}+(?:(?:, | and | & |, and )(?!(?:not|no|nothing|but|with|for|that)\\b)\\p{L}+)?", (s) => {
    const from = s.start + /^something\s+/i.exec(text.slice(s.start, s.end))![0].length;
    if (!taken({ start: from, end: s.end })) add("style", { start: from, end: s.end }, { status: "unclear", reason: "vague" });
  });
  // "The page should load quickly" is not about the deadline.
  const aboutSpeed = (s: Span) => /\b(?:loads?|loading|runs?|responds?|works?|opens?|moves?)\s+(?:\p{L}+\s+)?$/iu.test(text.slice(Math.max(0, s.start - 30), s.start));
  for (const group of lex.VAGUE) {
    const spans: Span[] = [];
    each(group.pattern, (s) => {
      const last = spans[spans.length - 1];
      if (last && lex.VAGUE_JOIN.test(text.slice(last.end, s.start))) last.end = s.end;
      else spans.push({ ...s });
    });
    for (const s of spans) {
      // "I don't want anything fancy" must not be quoted as "fancy".
      const c = clauseAt(s.start);
      if (c.mood === "negated" && s.start >= c.negatedFrom) s.start = c.negatedFrom;
      if (group.kind === "deadline" && aboutSpeed(s)) continue;
      if (found.some((f) => f.kind === group.kind && overlaps(f, s)) || taken(s, "content", "done")) continue;
      found.push({ kind: group.kind, status: "unclear", reason: "vague", ...s });
    }
  }

  // Anything else the client asked for by name. Kept as Unclear so it is not lost.
  each("(?:need|want|add|include|require|like)\\s+(?:also\\s+)?(?:an?|some)\\s+(?:[\\p{L}-]+\\s?){1,4}", (s) => {
    const thing = /\b(?:an?|some)\s+/i.exec(text.slice(s.start, s.end))!;
    let end = s.end;
    const stop = /\s(?:and|with|for|that|which|to|by|on|in|so|but|asap|please|or|as)\b/i.exec(text.slice(s.start + thing.index, s.end));
    if (stop) end = s.start + thing.index + stop.index;
    const span = trimSpan(text, { start: s.start + thing.index, end });
    const c = clauseAt(span.start);
    // "A polished, engaging brochure": the quote would stop at the adjective.
    if (/^\s*,/.test(text.slice(span.end)) && !/ .* /.test(text.slice(span.start, span.end))) return;
    if (c.mood === "negated" || taken(span) || lex.NOT_A_THING.test(text.slice(span.start, span.end))) return;
    found.push({ kind: "feature", status: "unclear", reason: "mentioned", ...span });
  });

  // "The ideal freelancer has experience with Shopify" is not a project detail.
  const kept = found.filter((f) => {
    const x = sentenceAt(f.start);
    return f.kind === "deliverable" || f.kind === "deadline" || !lex.ABOUT_HIRING.test(text.slice(x.start, x.end));
  });
  return joinVagueStyle(toPoints(kept, message));
}

/** Groups names for the same thing, so "website" and "site" are not two jobs. */
function family(quote: string): string {
  const t = quote.toLowerCase();
  const print = /logo|brochure|posts?\b|creatives|poster|flyer|banner|designs|card|packaging|presentation|deck|video/.exec(t)?.[0];
  if (print) return print;
  if (/web|site|store|shop|landing|portal|marketplace|redesign/.test(t)) return "web";
  return /\bapp(?:lication)?s?\b|platform|dashboard/.test(t) ? "app" : "tool";
}

/**
 * The first thing the client asks for is the job. Things mentioned in later sentences
 * count only when the client adds them: "we also need", "instagram posts too".
 */
function keepTheJob(found: Found[], text: string) {
  const all = sentences(text);
  const sentenceOf = (f: Found) => all.find((x) => f.start >= x.start && f.start < x.end);
  const asked = (f: Found) => {
    const x = sentenceOf(f);
    return !!x && lex.ASKING.test(text.slice(x.start, f.start + 1));
  };
  const things = found.filter((f) => f.kind === "deliverable").sort((a, b) => a.start - b.start);
  const job = things.find(asked);
  if (!job) return;
  for (const f of things) {
    const x = sentenceOf(f);
    const same = x === sentenceOf(job);
    const extra = asked(f) && !!x && /\b(?:also|too|as well|plus|another|need|want)\b/i.test(text.slice(x.start, x.end));
    const sameThing = family(text.slice(f.start, f.end)) === family(text.slice(job.start, job.end));
    if (!same && !extra && !sameThing) found.splice(found.indexOf(f), 1);
  }
}

/** "A website for our bakery … the site must be fast" is one deliverable, not two. */
function keepMostSpecificDeliverables(found: Found[], text: string) {
  const best = new Map<string, Found>();
  for (const f of found.filter((f) => f.kind === "deliverable")) {
    const current = best.get(family(text.slice(f.start, f.end)));
    if (!current || f.end - f.start > current.end - current.start) best.set(family(text.slice(f.start, f.end)), f);
  }
  const keep = new Set(best.values());
  for (let i = found.length - 1; i >= 0; i--) if (found[i].kind === "deliverable" && !keep.has(found[i])) found.splice(i, 1);
}

/** Five vague words about style are one question for the client, not five. */
function joinVagueStyle(points: Omit<Point, "id">[]): Omit<Point, "id">[] {
  const isVague = (p: Omit<Point, "id">) => p.kind === "style" && p.status === "unclear" && p.reason === "vague";
  const [first, ...rest] = points.filter(isVague);
  if (!rest.length) return points;
  const receipts = [first, ...rest].flatMap((p) => p.receipts).slice(0, 6);
  return points.filter((p) => !rest.includes(p)).map((p) => (p === first ? { ...p, receipts } : p));
}

function toPoints(found: Found[], message: Message): Omit<Point, "id">[] {
  const seen = new Set<string>();
  const points: Omit<Point, "id">[] = [];
  for (const f of [...found].sort((a, b) => a.start - b.start)) {
    const receipt = receiptAt(message, f.start, f.end);
    const point: Omit<Point, "id"> = {
      kind: f.kind,
      text: sentenceCase(receipt.quote),
      status: f.status,
      receipts: [receipt],
      ...(f.reason && { reason: f.reason }),
      ...(f.partial && { partial: true }),
    };
    const key = `${f.kind}:${point.text.toLowerCase().replace(/^(?:the|our|a|an|with|in|on|using|use) /, "")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // The rules face the same gate as everyone else.
    if (point.status === "confirmed" && whyNotConfirmed(point, [message])) {
      point.status = "unclear";
      point.reason ??= "vague";
    }
    points.push(point);
  }
  return points;
}

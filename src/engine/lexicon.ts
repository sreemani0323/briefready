import type { Kind } from "./types";

/** Word lists used by the rules. Adding a word here is the usual way to improve the review. */

export const HEDGE =
  /\b(?:maybe|may be|perhaps|probably|possibly|might|not (?:really |quite )?sure|unsure|i think|i guess|if possible|ideally|(?:would|might) be nice|nice to have|optional(?:ly)?|tbd|to be decided|haven['’]?t decided|not decided|still deciding|(?<!no )later|in (?:the )?future|eventually|someday|at some point)\b/i;

/** These weaken only the number beside them: "around 200 products" says nothing about the rest. */
export const ROUGH_NUMBER = /\b(?:around|about|approximately|approx|roughly)\s+(?=[\d₹$€£]|rs)|\bor so\b/i;

/** "I think we need a website" still asks for a website, so these do not weaken a deliverable. */
export const SOFT_HEDGE = /\b(?:i think|i guess)\b/gi;

export const NEGATOR =
  /\b(?:no(?! (?:problem|worries|idea|rush|hurry|later|matter|doubt|longer than|more than))|without|never|skip|exclude|excluding|(?:do not|does not|will not|(?:do|does|wo|should|must|need|ca)n['’]?t|not)(?! (?:forget|only|sure|really sure|quite sure|know|mind|hesitate|worry|later|decided|wait)))\b/i;

export const NOT_NEEDED = /\b(?:not|isn['’]?t|aren['’]?t|n['’]t) (?:be )?(?:needed|required|necessary|wanted|important)\b/i;

/** Words that start a new thought, ending the reach of an earlier "no" or "maybe". */
export const FRESH_START =
  /\b(?:we|we['’]ll|i|i['’]ll|you|they|it|just|only|with|please|need|want|should|must|can|will|is|are|also|plus|include|add)\b/i;

/** "Can you build…?" is a polite request, not an open question. */
export const POLITE_REQUEST =
  /\b(?:can|could|would|will) (?:you|u|someone|anyone)\b|\bwould you mind\b|\bis it possible to\b/i;

export const VAGUE: { kind: Kind; pattern: string }[] = [
  {
    kind: "deadline",
    pattern:
      "as soon as possible|a\\.?s\\.?a\\.?p\\b\\.?|as early as possible|as quickly as possible|(?<!coming )soon|quickly|quick|urgent(?:ly)?|immediately|right away|in a hurry|no rush|no hurry",
  },
  {
    kind: "page",
    pattern: "(?:a few|few|some|several|a couple of|multiple|the usual|usual|standard|basic|normal) pages",
  },
  {
    kind: "feature",
    pattern:
      "(?:basic|standard|usual|normal|all the|some|necessary|common) (?:features|functionality|functions|stuff|things)|etc\\b\\.?|and so on|and more|stuff like that|things like that|and all that",
  },
  {
    kind: "constraint",
    pattern:
      "cheap(?:ly)?|affordable|low budget|small budget|tight budget|limited budget|budget is (?:very |quite |a bit |really )?(?:tight|low|small|limited)|reasonabl[ey] (?:price|priced|cost|budget)|budget[- ]friendly|not too expensive",
  },
  {
    kind: "style",
    pattern:
      "modern|simple|clean|professional|nice(?! to have)|beautiful|sleek|minimal(?:ist|istic)?|elegant|attractive|cool|stylish|trendy|premium|classy|catchy|eye[- ]catching|fancy|awesome|amazing|great looking|good looking|user[- ]friendly|easy to use|intuitive|unique|creative|fresh|cute|aesthetic|high[- ]quality|world[- ]class|nothing (?:too )?fancy",
  },
];

/** Two vague words joined like this are one point: "modern and simple". */
export const VAGUE_JOIN = /^\s*(?:,|and|&|but|,\s*and|\/)\s*$/i;

export const FEATURES: string[] = [
  "(?:contact|enquiry|inquiry|feedback|quote|registration|order|application|booking|sign[- ]?up) forms?",
  "(?:order )?(?:enquiries|inquiries)",
  "online (?:orders?|ordering)|order(?:ing)? online",
  "(?:online|card|upi) payments?|payment gateway|(?:accept|take) payments?|pay online|checkout",
  "(?:user |customer |member |social |email )?(?:log[- ]?ins?|sign[- ]?ups?|sign[- ]?ins?|registration)(?: pages?)?|(?:user|customer|member) accounts?|members?(?:hip)? area",
  "(?:online )?(?:table |appointment )?(?:bookings?|reservations?)(?: system| calendar)?|book (?:an? )?(?:tables?|appointments?|slots?|rooms?|class(?:es)?|calls?|tickets?|online)|appointments?(?: scheduling)?",
  "shopping cart|add to cart|wish ?list",
  "search (?:bar|box|function|feature)|site search|filters?",
  "google maps?|location map|map",
  "(?:photo |image |picture |video )?gallery|slideshow|carousel",
  "blog(?: section)?",
  "newsletter(?: sign[- ]?up)?",
  "live chat|chat ?bot|whatsapp (?:button|chat|link|integration)",
  "testimonials?|(?:customer |client )?reviews",
  "admin (?:panel|area|page|dashboard)|cms|content management(?: system)?",
  "(?:social media|instagram|facebook) (?:links?|feed|icons?|buttons?)",
  "faqs?(?: section)?",
  "seo|search engine optimi[sz]ation",
  "mobile[- ]friendly|mobile responsive|responsive|works? on (?:mobiles?|phones?)",
  "dark (?:mode|theme)",
  "(?:push |email |sms )?notifications?|(?:email|sms) alerts?",
  "(?:food |drinks? |our |the )?menu",
  "price list|pricing table",
  "(?!(?:the|an?|and|with|any|no|full|easy) )(?!(?:completed|finished|this|your|smooth|seamless)\\b)[\\p{L}\\d]+ integration|razorpay|stripe|paypal|paytm",
  "analytics",
  "(?:order|delivery) tracking|track (?:their |an )?orders?",
  "events? calendar|calendar",
  "product (?:catalog(?:ue)?|listings?|list)|catalog(?:ue)?",
  "donations?(?: button)?",
  "animations?",
];

/** "We don't have hosting login" says what the client lacks, not what they want left out. */
export const LACKS =
  /\b(?:we|i|he|she|they)\s+(?:currently\s+|still\s+)?(?:(?:do|does)(?:n['’]?t|\s+not)\s+(?:currently\s+)?have(?!\s+to\b)|(?:have|has)\s+no)\b/i;

/** "Let's discuss on call tomorrow" is about talking, not about the deadline. */
export const TALKING = /\b(?:discuss|talk|meet(?:ing)?|speak|connect|call (?:me|you|us)|(?:on|over) (?:a |the )?(?:quick )?(?:call|phone)|(?:have|do|schedule) a (?:quick )?call)\b/i;

/** Bare words that count as a feature only when the client rules them out: "no payment". */
export const NEGATED_ONLY = "payments?|accounts?|video|music|ads|pop[- ]?ups?|chat|shop|e-?commerce";

export const DELIVERABLE_PREFIX =
  "(?:e-?commerce|online|business|company|portfolio|personal|wedding|restaurant|booking|corporate|one[- ]page|single[- ]page|web|mobile|android|ios|iphone|delivery|school|college|event|wordpress|shopify|static|marketing)";
export const DELIVERABLE_NOUN =
  "(?:web ?sites?|web[- ]?pages?|site|web ?app(?:lication)?s?|apps?|landing page|dashboard|portal|platform|logo|marketplace|brochure|poster|flyer|banner|(?:online|web|e-?commerce|shopify|woocommerce) ?(?:store|shop)|(?:instagram|facebook|linkedin|social media) (?:posts?|creatives|banners?))";

/** Things that count as the job only when the client asks for them: "need a plugin", not "we use a plugin". */
export const ASKED_NOUN =
  "(?:(?:\\d+ )?(?:\\p{L}+ )?designs(?: (?:per|a|each) (?:week|month))?|business cards?|packaging|presentation|pitch deck|invitations?|catalog(?:ue)?|infographics?|illustrations?|videos?|chat ?bot|bot|plug-?in|(?:browser |chrome )?extension|software(?: solution| tool| system)?|(?:mobile |desktop |android |ios )?application|automation|crm|(?:\\p{L}+ )?integration|(?:mcp |api )?server|game|(?:(?!(?:an?|the|new|need|want|require|create|build|develop|make|design)\\b)\\p{L}+ )?management system|(?:\\p{L}+ )?system|(?:\\p{L}+ )?tool|(?:\\p{L}+ )?(?:standee|labels?|stickers?|signage|mock-?ups?)(?: design)?|(?:[\\p{L}\\d-]+ )?design(?! (?:should|must|and|with|that|is|to)\\b)|(?:\\p{L}+ )?(?:profile|newsletter|report|e-?book|translation|content|copywriting|articles?|descriptions?))";
export const ASKING = /\b(?:need|want|requires?|looking for|looking to|seeking|create|design|build|develop|make|redesign|migrate|revamp|rebuild)\b/i;

/** Sentences about the person being hired. They say nothing about the project. */
export const ABOUT_HIRING =
  /\b(?:experience (?:with|in|of|leading|building)|years['’]? (?:of )?experience|expertise|track record|ideal (?:freelancer|candidate|skills)|in your (?:bid|proposal)|your (?:portfolio|experience)|previous work|past work)\b/i;

export const PAGE_NAME =
  "(?:home ?page|home|about(?: us)?|contact(?: us)?|services?|menu|products?|gallery|portfolio|blog|faqs?|pricing|prices|team|testimonials|reviews|locations?|events?|schedule|speakers|agenda|sponsors|careers|shop|projects|bookings?)";

export const CONTENT_NOUN =
  /\b(?:photos?|photographs?|pictures?|images?|pics?|content|texts?|copy|words|wording|logos?|videos?|menu|materials?|details|descriptions?|brochure|files|info(?:rmation)?|data|everything|articles?)\b/i;
/** Content nouns that settle who writes the words. Photos or a logo alone do not. */
export const WRITTEN_CONTENT = /\b(?:content|texts?|copy|words|wording|materials?|descriptions?|everything|articles?)\b/i;

export const NOT_A_THING =
  /\b(?:developer|designer|freelancer|agency|someone|person|quote|quotation|price|estimate|call|meeting|reply|response|team|help|hand|favou?r|chat|idea|look|lot|bit|project|work|job|week|day|month|good|great|new|professional|proper)\b/i;

import { describe, expect, it } from "vitest";
import type { Brief, Kind } from "@/engine/types";
import * as b from "@/engine/brief";
import { findReceipt, isGenuine, unsupported, whyNotConfirmed } from "@/engine/receipts";
import { isReady, missingKinds, openKinds } from "@/engine/gaps";
import { MAX_QUESTIONS, questions } from "@/engine/questions";
import { briefText, checklist } from "@/engine/format";

const quotes = (brief: Brief, status: string, kind?: Kind) =>
  brief.points.filter((p) => p.status === status && (!kind || p.kind === kind)).map((p) => p.receipts[0].quote);
const review = b.reviewRequest;

const BAKERY =
  "Hi! We need a website for our bakery. Something modern and simple. People should be able to see the menu and send us an order enquiry. No online payment for now. We'll send the photos. Need it ASAP!";

describe("problem statement example", () => {
  const brief = review("Build a modern website quickly");
  it("confirms only the website", () => expect(quotes(brief, "confirmed")).toEqual(["website"]));
  it("flags both vague words", () => {
    expect(quotes(brief, "unclear", "style")).toEqual(["modern"]);
    expect(quotes(brief, "unclear", "deadline")).toEqual(["quickly"]);
  });
  it("lists what was never said", () => expect(missingKinds(brief)).toEqual(["page", "feature", "content", "done"]));
  it("asks at most five questions, the deadline first", () => {
    const ask = questions(brief).slice(0, MAX_QUESTIONS);
    expect(ask).toHaveLength(5);
    expect(ask[0].text).toContain("“quickly”");
  });
});

describe("bakery example from the Round 1 plan", () => {
  const brief = review(BAKERY);
  it("confirms exactly what was stated", () =>
    expect(quotes(brief, "confirmed")).toEqual([
      "website for our bakery",
      "see the menu and send us an order enquiry",
      "No online payment for now",
      "We'll send the photos",
    ]));
  it("joins neighbouring vague words", () => expect(quotes(brief, "unclear")).toEqual(["modern and simple", "ASAP"]));
  it("has four must-answer points open", () => expect(openKinds(brief)).toEqual(["deadline", "page", "content", "done"]));
  it("becomes ready once the client answers", () => {
    const reply = "Live by 20 January. Home, menu and contact pages. I'll write the text. It's done when people can send an enquiry.";
    let next = brief;
    const deadline = brief.points.find((p) => p.kind === "deadline")!;
    const answers: [Kind, string, string?][] = [
      ["deadline", "Live by 20 January", deadline.id],
      ["page", "Home, menu and contact pages"],
      ["content", "I'll write the text"],
      ["done", "It's done when people can send an enquiry"],
    ];
    for (const [kind, quote, pointId] of answers) next = b.recordAnswer(next, { kind, quote, pointId, reply }).brief;
    expect(isReady(next)).toBe(true);
    expect(next.messages).toHaveLength(2);
    expect(checklist(next).map((i) => i.text)).toContain("Contact page");
    expect(briefText(next)).toContain("To be confirmed: the client said “modern and simple”");
  });
});

describe("reading certainty", () => {
  const cases: [string, string, Kind, string][] = [
    ["We need a website. Maybe 5 pages.", "unclear", "page", "Maybe 5 pages"],
    ["We need a website with 5 pages.", "confirmed", "page", "5 pages"],
    ["A site with 5-6 pages", "unclear", "page", "5-6 pages"],
    ["A website, home, about and contact pages", "confirmed", "page", "home, about and contact pages"],
    ["Website please. No login needed.", "confirmed", "exclusion", "No login needed"],
    ["Website. Login is not needed.", "confirmed", "exclusion", "Login is not needed"],
    ["Website without a blog or gallery", "confirmed", "exclusion", "without a blog or gallery"],
    ["Website with a contact form and maybe a blog", "confirmed", "feature", "contact form"],
    ["Website with a contact form and maybe a blog", "unclear", "feature", "maybe a blog"],
    ["Website. Should we have a gallery?", "unclear", "feature", "gallery"],
    ["Can you build a website for my gym with online booking?", "confirmed", "feature", "online booking"],
    ["Website, launch by 20 January", "confirmed", "deadline", "by 20 January"],
    ["Website by next Friday", "unclear", "deadline", "by next Friday"],
    ["Wedding website. The wedding is on 14 February.", "unclear", "deadline", "on 14 February"],
    ["Website due 03/04/2027", "unclear", "deadline", "03/04/2027"],
    ["Website due 23/04/2027", "confirmed", "deadline", "23/04/2027"],
    ["Website. Budget is ₹20,000.", "confirmed", "constraint", "Budget is ₹20,000"],
    ["Website. Budget around ₹20,000.", "unclear", "constraint", "Budget around ₹20,000"],
    ["A cheap website", "unclear", "constraint", "cheap"],
    ["Website. We already have the content.", "confirmed", "content", "We already have the content"],
    ["Website. We don't have the content yet.", "unclear", "content", "We don't have the content yet"],
    ["Redesign our existing website", "confirmed", "deliverable", "Redesign our existing website"],
    ["Website like Airbnb", "unclear", "style", "like Airbnb"],
    ["Website with contact form etc.", "unclear", "feature", "etc"],
  ];
  it.each(cases)("%s → %s %s", (text, status, kind, quote) => expect(quotes(review(text), status, kind)).toContain(quote));

  it("does not take a content date for the project deadline", () => {
    for (const text of ["Website. We will provide all content by 15 January.", "Website. Our designer will share the file by Tuesday"])
      expect(review(text).points.filter((p) => p.kind === "deadline")).toEqual([]);
  });
  it("lets a rough number weaken only itself", () => {
    const brief = review("Online store with around 200 products, order tracking and WhatsApp button");
    expect(quotes(brief, "confirmed", "feature")).toEqual(["order tracking", "WhatsApp button"]);
    expect(quotes(brief, "unclear", "constraint")).toEqual(["around 200 products"]);
  });
  it("reads every item in a list of things people can do", () =>
    expect(quotes(review("Website. Members should see timings, book a slot and pay the fee online."), "confirmed", "feature")).toEqual([
      "see timings",
      "book a slot and pay the fee online",
    ]));
  it("keeps the 'not' in a vague quote", () =>
    expect(quotes(review("I don't want anything fancy, just a website"), "unclear", "style")).toEqual(["don't want anything fancy"]));
  it("quotes the whole condition around a date", () =>
    expect(quotes(review("Website. Must be live before the new branch opens on 5th Feb."), "confirmed", "deadline")).toEqual([
      "before the new branch opens on 5th Feb",
    ]));
  it("records who has to approve", () =>
    expect(quotes(review("Website. The principal has to approve the final design."), "confirmed", "constraint")).toHaveLength(1));

  it("does not settle the text when the client has only photos", () =>
    expect(openKinds(review("Website. He has photos but no text."))).toContain("content"));
  it("keeps the purpose with the deliverable", () =>
    expect(quotes(review("We require an e-commerce website for our saree store with a gallery"), "confirmed", "deliverable")).toEqual([
      "e-commerce website for our saree store",
    ]));

  it("never lists a ruled-out item as a feature", () => {
    for (const text of ["No login, blog or shop. Website.", "Website. We don't need a blog.", "Website, no payments"])
      expect(quotes(review(text), "confirmed", "feature")).toEqual([]);
  });
  it("does not guess when a list after a 'no' could mean either", () => {
    const brief = review("Website. No login, gallery");
    expect(quotes(brief, "confirmed", "feature")).toEqual([]);
    expect(quotes(brief, "unclear", "feature")).toContain("gallery");
  });
  it("does not take a price in the content for a budget", () =>
    expect(review("Website for our cake shop. Cakes start at ₹500.").points.filter((p) => p.kind === "constraint")).toEqual([]));
  it("does not take opening hours for a deadline", () =>
    expect(review("Website. We are open on Monday to Saturday.").points.filter((p) => p.kind === "deadline")).toEqual([]));
  it("asks for no pages when the job is a logo", () => expect(openKinds(review("I need a logo for my cafe"))).not.toContain("page"));
});

describe("no receipt, no confirm", () => {
  const samples = [
    BAKERY,
    "Build a modern website quickly",
    "hey, need an app for my gym?? members can book classes, pay online and see trainers. budget 50k. launch before 1 March 2027",
    "Hello,\n- 5 pages\n- contact form\n- in Hindi and English\nNo blog. You write the text.\nThanks",
    "İstanbul’daki dükkân için website 🙂 asap",
    "hello",
    "",
  ];
  it.each(samples)("every confirmed point quotes the message exactly: %s", (text) => {
    const brief = review(text);
    for (const p of brief.points) for (const r of p.receipts) expect(isGenuine(r, brief.messages)).toBe(true);
    for (const p of brief.points.filter((p) => p.status === "confirmed")) expect(whyNotConfirmed(p, brief.messages)).toBeNull();
  });
  it("never changes the original message", () => expect(review(BAKERY).messages[0].text).toBe(BAKERY));

  const brief = review("We need a website with 5 pages. No login needed. ASAP");
  const page = brief.points.find((p) => p.kind === "page")!;
  it("downgrades an edit that goes beyond the quote, and reopens the question", () => {
    const next = b.editPoint(brief, page.id, "8 pages with a shop");
    expect(next.points.find((p) => p.id === page.id)!.status).toBe("added");
    expect(openKinds(next)).toContain("page");
    expect(briefText(next)).toContain("8 pages with a shop (added by us, not yet confirmed by the client)");
    expect(b.restorePoint(next, page.id).points.find((p) => p.id === page.id)!.status).toBe("confirmed");
  });
  it("keeps a harmless rewording confirmed", () =>
    expect(b.editPoint(brief, page.id, "The site has five pages").points.find((p) => p.id === page.id)!.status).toBe("confirmed"));
  it("will not confirm a vague word on the user's say-so", () => {
    const asap = brief.points.find((p) => p.kind === "deadline")!;
    expect(b.confirmPoint(brief, asap.id).refusal).toBe("vague");
  });
  it("keeps the user's own detail apart and the gap open", () => {
    const next = b.addOwnPoint(brief, "done", "Client signs off by email");
    expect(next.points.at(-1)!.status).toBe("added");
    expect(openKinds(next)).toContain("done");
  });
  it("rejects a quote that is not in the reply", () =>
    expect(b.recordAnswer(brief, { kind: "done", reply: "When it works", quote: "When it is fast" }).problem).toBe("not-in-reply"));
  it("leaves a vague or hedged answer unclear", () => {
    for (const reply of ["soon", "maybe 20 January", "next week"])
      expect(b.recordAnswer(brief, { kind: "deadline", reply }).stillUnclear).toBe(true);
    expect(b.recordAnswer(brief, { kind: "deadline", reply: "20 January" }).stillUnclear).toBe(false);
  });
});

describe("receipt helpers", () => {
  const message = { id: "m", from: "request" as const, text: "We’ll  send\nthe photos" };
  it("matches across spacing, case and quote marks but returns the original characters", () =>
    expect(findReceipt(message, "we'll send the PHOTOS")!.quote).toBe(message.text));
  it("returns null for invented quotes", () => expect(findReceipt(message, "we'll send the text")).toBeNull());
  it("spots invented numbers, words and flipped meaning", () => {
    expect(unsupported("6 pages", ["5 pages"])).toEqual(["6"]);
    expect(unsupported("Contact form with captcha", ["contact form"])).not.toEqual([]);
    expect(unsupported("Login needed", ["No login needed"])).not.toEqual([]);
  });
});

it("keeps the timing of a feature, but not the project's deadline", () => {
  expect(quotes(review("They should get a reminder on WhatsApp the day before a test."), "confirmed", "feature")).toEqual(["get a reminder on WhatsApp the day before a test"]);
  expect(quotes(review("People should be able to book a table before 5 March."), "confirmed", "feature")).toEqual(["book a table"]);
});

describe("everyday messages", () => {
  it("reads a redesign request", () => {
    const brief = review(
      "Our current website is very slow and looks old. Please redesign it. Keep the same pages but add a careers page and WhatsApp chat button. We don't have hosting login, old developer is not responding. Let's discuss on call tomorrow.",
    );
    expect(quotes(brief, "confirmed", "deliverable")).toEqual(["redesign it"]);
    expect(quotes(brief, "confirmed", "constraint")).toEqual(["We don't have hosting login"]);
    expect(brief.points.filter((p) => p.kind === "exclusion" || p.kind === "deadline")).toEqual([]);
  });
  it("reads a logo and social posts request", () => {
    const brief = review("I want logo and instagram posts for my boutique. Something classy, not too girly. Colours maroon and gold.");
    expect(quotes(brief, "confirmed", "deliverable")).toEqual(["logo", "instagram posts for my boutique"]);
    expect(quotes(brief, "confirmed", "style")).toEqual(["Colours maroon and gold"]);
    expect(quotes(brief, "unclear", "style")).toEqual(["classy"]);
  });
  it("reads a formal event request", () => {
    const brief = review(
      "We are organising our fest on 14 and 15 February 2027 and require an event website. It should have a home page, schedule, speakers and a registration form. Kindly complete it by 25 January.",
    );
    expect(quotes(brief, "confirmed", "page")).toEqual(["home page, schedule, speakers"]);
    expect(brief.points.filter((p) => p.kind === "deadline").map((p) => p.receipts[0].quote)).toEqual(["by 25 January"]);
  });
  it("keeps a time of day with its feature, and still hears a real refusal", () => {
    expect(quotes(review("customer can see todays menu and order before 10am"), "confirmed", "feature")).toEqual(["see todays menu and order before 10am"]);
    expect(quotes(review("Need a website. We don't want login. It should not have ads."), "confirmed", "exclusion")).toEqual(["don't want login", "not have ads"]);
    expect(quotes(review("Need a site with a gold membership page"), "confirmed", "style")).toEqual([]);
  });
});

describe("wording found in public job posts", () => {
  const job = (text: string) => quotes(review(text), "confirmed", "deliverable");
  it("finds the job itself", () => {
    expect(job("I need a one-page website for my grocery store, inspired by the bright shopping experience of X.")).toEqual(["one-page website for my grocery store"]);
    expect(job("I need a professional, eye-catching standee design for our stall.")).toEqual(["standee design for our stall"]);
    expect(job("I need a mobile app for Android and iOS. It should feel the same across both platforms.")).toEqual(["mobile app for Android"]);
    expect(job("I need software that reads bank statements.")).toEqual(["software"]);
  });
  it("does not take the shop for the job when only writing is asked for", () => {
    expect(job("Please write product descriptions for my online store.")).not.toContain("online store");
  });
  it("does not confirm a request for information, or a place where the work is used", () => {
    expect(quotes(review("I need an automation. Please let me know if there will be any regular costs."), "confirmed", "feature")).toEqual([]);
    expect(job("I need 10 product images. They will be used on our website course pages.")).not.toContain("website");
  });
  it("does not read page speed as a deadline", () => {
    expect(review("I need a landing page. It should load quickly.").points.filter((p) => p.kind === "deadline")).toEqual([]);
  });
  it("ignores what is said about the person being hired", () => {
    expect(quotes(review("I need a logo. The ideal freelancer has experience with Shopify."), "confirmed", "constraint")).toEqual([]);
  });
});

describe("messages a new visitor is likely to paste", () => {
  it("keeps every item of a list the client asked for", () => {
    const brief = review("I need a dashboard to track sales. It should show daily revenue, top products and low stock.");
    expect(quotes(brief, "confirmed", "feature")).toEqual(["show daily revenue", "top products and low stock"]);
  });
  it("does not turn a polite ending or a new sentence into a feature", () => {
    expect(quotes(review("I need an app. It should send alerts, thanks."), "confirmed", "feature")).toEqual(["send alerts"]);
    expect(quotes(review("I need an app. It should send alerts, we will add photos and text later."), "confirmed", "feature")).toEqual(["send alerts"]);
  });
  it("keeps what the client ruled out, whatever it is called", () => {
    const brief = review("Our website needs a redesign. We don't need multi-language support.");
    expect(quotes(brief, "confirmed", "exclusion")).toEqual(["don't need multi-language support"]);
    for (const text of ["I don't want it to look old.", "We don't need anything fancy.", "I don't want to wait."])
      expect(quotes(review("Need a website. " + text), "confirmed", "exclusion")).toEqual([]);
  });
  it("reads a named colleague as the one who sends the content", () =>
    expect(quotes(review("Need a website. My colleague Priya will send the content next week."), "confirmed", "content")).toEqual(["My colleague Priya will send the content next week"]));
  it("names the kind of management system", () => {
    expect(quotes(review("Create a school management system with parent login."), "confirmed", "deliverable")).toEqual(["school management system"]);
    expect(quotes(review("Need a management system for my shop."), "confirmed", "deliverable")).toEqual(["management system for my shop"]);
  });
});

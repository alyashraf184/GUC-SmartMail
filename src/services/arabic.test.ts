import { describe, expect, it } from "vitest";
import type { MailMessage } from "../types";
import { analyzeMessages } from "./analyzer";
import { isMostlyArabic, toEnglishHints } from "./arabic";
import { extractDeadlines } from "./deadlines";
import { searchMail } from "./search";
import { groupThreads } from "./threads";
import { buildTodos } from "./todos";

const now = Date.parse("2026-12-15T10:00:00.000Z"); // a Tuesday
const dates = (text: string) =>
  extractDeadlines(text, { receivedAt: "2026-12-15T08:00:00.000Z", now, timezoneOffset: 120 }).map(({ kind, due, hasTime, cancelled }) => [kind, due, hasTime, ...(cancelled ? ["cancelled"] : [])]);
const mail = (id: string, hoursAgo: number, subject: string, body: string, sender = "د. منى حمدي"): MailMessage => ({
  id,
  subject,
  sender,
  receivedAt: new Date(now - hoursAgo * 36e5).toISOString(),
  preview: body,
  body
});

describe("Arabic dates", () => {
  it.each([
    ["آخر موعد لتسليم المشروع هو يوم الخميس القادم.", [["deadline", "2026-12-17T21:59:00.000Z", false]]],
    ["يرجى تسليم التقرير قبل ٢٠ ديسمبر الساعة ١١:٥٩ مساءً", [["deadline", "2026-12-20T21:59:00.000Z", true]]],
    ["يُعقد الامتحان يوم الأحد ٢٠/١٢ الساعة ١٠ صباحًا في قاعة H14.", [["event", "2026-12-20T08:00:00.000Z", true]]],
    ["المحاضرة غدًا الساعة العاشرة صباحًا", [["event", "2026-12-16T08:00:00.000Z", true]]],
    ["كويز يوم الاثنين الساعة 2 م", [["event", "2026-12-21T12:00:00.000Z", true]]],
    ["التسجيل مفتوح حتى 24 ديسمبر", [["deadline", "2026-12-24T21:59:00.000Z", false]]],
    ["تم تأجيل الكويز من يوم الخميس إلى يوم الأحد", [["event", "2026-12-20T10:00:00.000Z", false]]],
    ["تم إلغاء محاضرة يوم الأربعاء", [["event", "2026-12-16T10:00:00.000Z", false, "cancelled"]]]
  ])("%s", (text, expected) => {
    expect(dates(text)).toEqual(expected);
  });

  it("finds no date in ordinary sentences", () => {
    expect(dates("نتمنى لكم التوفيق في الامتحانات.")).toEqual([]);
    expect(dates("على كل طالب حضور أحد السكاشن.")).toEqual([]);
    expect(dates("القاعة على بعد 20 م من المكتبة.")).toEqual([]);
  });

  it("keeps the sentence as it was written", () => {
    const [deadline] = extractDeadlines("آخر موعد للتسليم الخميس.", { receivedAt: "2026-12-15T08:00:00.000Z", now });
    expect(deadline!.label).toBe("آخر موعد للتسليم الخميس");
  });
});

describe("Arabic mail", () => {
  const items = analyzeMessages(
    [
      mail("old", 48, "كويز CSEN 704", "الكويز الثاني يوم الخميس ١٧ ديسمبر الساعة ١٠ صباحًا."),
      mail("new", 2, "تأجيل كويز CSEN 704", "تم تأجيل الكويز الثاني إلى يوم الاثنين ٢١ ديسمبر الساعة ١٠ صباحًا."),
      mail("form", 3, "استمارة الإرشاد", "برجاء إرسال الاستمارة الموقعة قبل يوم الأحد.", "شئون الطلاب")
    ],
    { now }
  );
  const byId = Object.fromEntries(items.map((item) => [item.id, item]));

  it("knows the sender, what changed, and what to do", () => {
    expect(byId.new!.senderRole).toBe("professor");
    expect(byId.form!.senderRole).toBe("administration");
    expect(byId.new!.change).toMatchObject({ kind: "postponed", sentence: "تأجيل كويز CSEN 704" });
    expect(byId.old!.deadlines[0]).toMatchObject({ replaced: true });
    const [todo] = buildTodos(groupThreads(items), new Map(), {}, now);
    expect(todo!.text).toBe("برجاء إرسال الاستمارة الموقعة قبل يوم الأحد");
    expect(new Date(todo!.due!.due).getDay()).toBe(0);
  });

  it("is found by questions in either language", () => {
    const conversations = groupThreads(items);
    expect(searchMail(conversations, "متى الكويز؟", now)[0]?.id).toBe("new");
    expect(searchMail(conversations, "when is the quiz", now)[0]?.id).toBe("new");
  });
});

describe("reading Arabic", () => {
  it("leaves English alone and tells Arabic mail from an Arabic name", () => {
    expect(toEnglishHints("Submit by Sunday")).toBe("Submit by Sunday");
    expect(isMostlyArabic("Dear منى, please submit your report before Thursday.")).toBe(false);
    expect(isMostlyArabic("برجاء تسليم التقرير قبل يوم الخميس القادم")).toBe(true);
  });
});

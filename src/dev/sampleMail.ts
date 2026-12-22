import type { MailMessage } from "../types";

const HOUR = 36e5;
const DAY = 24 * HOUR;

/**
 * Made-up GUC-style mail for the dev preview and demos. Dates are generated relative to
 * `now` so the deadlines in it are always upcoming. No real people or messages.
 */
export function createSampleMail(now = Date.now()): MailMessage[] {
  const at = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const dayMonth = (days: number) => {
    const date = new Date(now + days * DAY);
    return `${date.getDate()}/${date.getMonth() + 1}`;
  };
  const longDate = (days: number) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(now + days * DAY);

  const messages: Array<Omit<MailMessage, "preview" | "webLink"> & { body: string }> = [
    {
      id: "sample-csen704-a3",
      conversationId: "sample-conv-a3",
      subject: "CSEN 704 Assignment 3 released",
      sender: "Dr. Mona Hamdy",
      senderAddress: "mona.hamdy@example.guc.edu.eg",
      receivedAt: at(-3 * HOUR),
      isRead: false,
      hasAttachments: true,
      importance: "High",
      body: `Dear students,\n\nAssignment 3 is now available on the CMS. You must submit your solution by ${dayMonth(1)} at 11:59 PM. Late submissions will not be accepted.\n\nPlease work in teams of two and upload a single PDF.\n\nBest regards,\nDr. Mona Hamdy`
    },
    {
      id: "sample-csen704-a3-faq",
      conversationId: "sample-conv-a3",
      subject: "Re: CSEN 704 Assignment 3 released",
      sender: "Dr. Mona Hamdy",
      senderAddress: "mona.hamdy@example.guc.edu.eg",
      receivedAt: at(-1 * HOUR),
      isRead: false,
      body: "Dear students,\n\nSeveral of you asked: teams of three are not allowed, and handwritten solutions are fine as long as they are readable.\n\nDr. Mona Hamdy"
    },
    {
      id: "sample-advising",
      subject: "Action required: advising form missing signature",
      sender: "Student Affairs",
      senderAddress: "student.affairs@example.guc.edu.eg",
      receivedAt: at(-7 * HOUR),
      isRead: false,
      body: `Dear student,\n\nYour advising form is missing your academic advisor's signature. Please reply to this email with the signed form before ${longDate(2)} at 12 PM to avoid registration delays.\n\nStudent Affairs Office`
    },
    {
      id: "sample-dmet-lab",
      subject: "DMET 502 Lab 5 submission",
      sender: "Eng. Karim Adel",
      senderAddress: "karim.adel@example.guc.edu.eg",
      receivedAt: at(-20 * HOUR),
      isRead: false,
      body: `Hello all,\n\nA reminder that Lab 5 should be uploaded to the CMS before ${dayMonth(3)}. Make sure your code compiles; submissions that do not compile get zero.\n\nEng. Karim`
    },
    {
      id: "sample-arabic",
      subject: "استمارة تحديث البيانات",
      sender: "شئون الطلاب",
      senderAddress: "student.affairs@example.guc.edu.eg",
      receivedAt: at(-22 * HOUR),
      isRead: false,
      body: `السادة الطلاب،\n\nبرجاء تسليم استمارة تحديث البيانات في مكتب شئون الطلاب، وآخر موعد هو ${new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long" }).format(now + 4 * DAY)} الساعة ٢ مساءً.\n\nمع تحيات شئون الطلاب`
    },
    {
      id: "sample-german",
      subject: "German lecture moved to H14 tomorrow",
      sender: "Language Center",
      senderAddress: "language.center@example.guc.edu.eg",
      receivedAt: at(-26 * HOUR),
      isRead: true,
      body: `Dear students,\n\nPlease note that tomorrow's German 3 lecture will be held in H14 instead of C7.\n\nLanguage Center`
    },
    {
      id: "sample-quiz2",
      subject: "CSEN 704 Quiz 2 postponed",
      sender: "Dr. Mona Hamdy",
      senderAddress: "mona.hamdy@example.guc.edu.eg",
      receivedAt: at(-30 * HOUR),
      isRead: true,
      body: `Dear students,\n\nQuiz 2 has been postponed to ${longDate(5)} at 10:00 AM in the exam hall. The syllabus is unchanged: lectures 5 to 8.\n\nDr. Mona Hamdy`
    },
    {
      id: "sample-quiz2-first",
      subject: "CSEN 704 Quiz 2",
      sender: "Dr. Mona Hamdy",
      senderAddress: "mona.hamdy@example.guc.edu.eg",
      receivedAt: at(-6 * DAY),
      isRead: true,
      body: `Dear students,\n\nQuiz 2 will be held on ${longDate(2)} at 10:00 AM in the exam hall. It covers lectures 5 to 8.\n\nDr. Mona Hamdy`
    },
    {
      id: "sample-choir",
      subject: "Choir auditions on Thursday",
      sender: "Student Union",
      senderAddress: "student.union@example.guc.edu.eg",
      receivedAt: at(-2 * DAY - 2 * HOUR),
      isRead: false,
      body: "Hello,\n\nThe GUC choir is looking for singers. Auditions are on Thursday in the music room.\n\nStudent Union"
    },
    {
      id: "sample-internship",
      subject: "Summer internship program: applications open",
      sender: "Career Office",
      senderAddress: "career.office@example.guc.edu.eg",
      receivedAt: at(-2 * DAY),
      isRead: false,
      body: `Dear students,\n\nApplications for the summer internship program are now open. Apply through the career portal no later than ${longDate(10)}. Shortlisted candidates will be invited for interviews.\n\nCareer Office`
    },
    {
      id: "sample-mun",
      subject: "MUN club recruitment fair this week",
      sender: "GUC MUN Club",
      senderAddress: "mun.club@example.guc.edu.eg",
      receivedAt: at(-2 * DAY - 5 * HOUR),
      isRead: true,
      body: `Hey everyone!\n\nOur recruitment fair is on ${longDate(4)} at 1 PM in the main lobby. Come meet the board and register for the interviews.\n\nGUC MUN`
    },
    {
      id: "sample-newsletter",
      subject: "Campus newsletter: winter events and club booths",
      sender: "GUC Events",
      senderAddress: "events@example.guc.edu.eg",
      receivedAt: at(-3 * DAY),
      isRead: true,
      body: "This week's newsletter covers club booths, sports activities and the winter volunteer program.\n\nYou are receiving this because you are subscribed to campus announcements. Unsubscribe from this mailing list."
    },
    {
      id: "sample-final",
      subject: "DMET 502 final exam",
      sender: "Dr. Hany Mostafa",
      senderAddress: "hany.mostafa@example.guc.edu.eg",
      receivedAt: at(-3 * DAY - 4 * HOUR),
      isRead: true,
      body: `Dear students,\n\nThe final exam is on ${longDate(12)} at 9:00 AM in Exam Hall 1. Bring your student ID.\n\nDr. Hany`
    },
    {
      id: "sample-tutorial",
      subject: "CSEN 704 tutorial 7 slides uploaded",
      sender: "Eng. Salma Nabil",
      senderAddress: "salma.nabil@example.guc.edu.eg",
      receivedAt: at(-4 * DAY),
      isRead: true,
      hasAttachments: true,
      body: "Hello,\n\nThe slides for tutorial 7 are uploaded on the CMS. Practice problems are at the end.\n\nEng. Salma"
    },
    {
      id: "sample-it",
      subject: "Your password expires soon",
      sender: "IT Helpdesk",
      senderAddress: "it.helpdesk@example.guc.edu.eg",
      receivedAt: at(-5 * DAY),
      isRead: true,
      body: "Your GUC account password will expire in 14 days. You can change it from the account portal on campus."
    },
    {
      id: "sample-grades",
      subject: "Midterm grades published",
      sender: "Dr. Hany Mostafa",
      senderAddress: "hany.mostafa@example.guc.edu.eg",
      receivedAt: at(-9 * DAY),
      isRead: true,
      body: "Dear students,\n\nMidterm grades for DMET 502 are now available on the CMS. Grade review requests were due yesterday.\n\nDr. Hany"
    }
  ];

  return messages
    .map((message) => ({
      ...message,
      preview: message.body.replace(/\s+/g, " ").slice(0, 200),
      webLink: `https://mail.guc.edu.eg/owa/#sample=${message.id}`
    }))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

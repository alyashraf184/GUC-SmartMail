import type { MailMessage } from "../types";

export const mockMessages: MailMessage[] = [
  {
    id: "mock-1",
    subject: "CSEN 704 Quiz 2 postponed and new deadline",
    sender: "Dr. Nadia Farouk",
    senderAddress: "nadia.farouk@guc.edu.eg",
    receivedAt: "2026-06-04T08:10:00+03:00",
    preview:
      "Quiz 2 has been postponed to Sunday. Please submit the revised lab report by Saturday 11:59 PM.",
    isRead: false,
    hasAttachments: true
  },
  {
    id: "mock-2",
    subject: "Action required: advising form missing signature",
    sender: "Student Affairs",
    senderAddress: "student.affairs@guc.edu.eg",
    receivedAt: "2026-06-03T16:42:00+03:00",
    preview:
      "Your advising form is missing one signature. Reply to this email before Thursday noon to avoid registration delays.",
    isRead: false
  },
  {
    id: "mock-3",
    subject: "Reminder: German language lecture moved to H14",
    sender: "Language Department",
    senderAddress: "languages@guc.edu.eg",
    receivedAt: "2026-06-03T10:00:00+03:00",
    preview: "Tomorrow's German lecture will be held in H14 instead of C7.",
    isRead: true
  },
  {
    id: "mock-4",
    subject: "Campus newsletter: summer events and club booths",
    sender: "GUC Events",
    senderAddress: "events@guc.edu.eg",
    receivedAt: "2026-06-02T13:15:00+03:00",
    preview:
      "This week's newsletter includes club booths, sports activities, and a summer volunteer program.",
    isRead: true
  },
  {
    id: "mock-5",
    subject: "MET project proposal feedback",
    sender: "Teaching Assistant Omar",
    senderAddress: "omar.ta@guc.edu.eg",
    receivedAt: "2026-06-01T21:33:00+03:00",
    preview:
      "Your proposal direction is good. Please revise the scope and send an updated version by Friday.",
    isRead: false
  }
];

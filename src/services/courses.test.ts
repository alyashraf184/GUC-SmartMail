import { describe, expect, it } from "vitest";
import { countCourses } from "./courses";

describe("countCourses", () => {
  it("puts the student's own courses first", () => {
    const items = [{ courses: ["CSEN 704", "DMET 502"] }, { courses: ["CSEN 704"] }, { courses: ["MATH 301"] }, { courses: [] }];
    expect(countCourses(items, ["MATH 301"])).toEqual([
      { course: "MATH 301", count: 1 },
      { course: "CSEN 704", count: 2 },
      { course: "DMET 502", count: 1 }
    ]);
  });
});

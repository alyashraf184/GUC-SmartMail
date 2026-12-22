/** Courses that appear in the mail, the student's own first, then by how much mail they have. */
export function countCourses(items: Array<{ courses: string[] }>, own: string[]) {
  const counts = new Map<string, number>();
  items.forEach((item) => item.courses.forEach((course) => counts.set(course, (counts.get(course) ?? 0) + 1)));
  const isOwn = (course: string) => own.includes(course);
  return [...counts]
    .map(([course, count]) => ({ course, count }))
    .sort((a, b) => Number(isOwn(b.course)) - Number(isOwn(a.course)) || b.count - a.count || a.course.localeCompare(b.course));
}

import { describe, expect, it } from "vitest";
import type { TrainingPlayerResponse } from "@/lib/training-player-types";
import { quizForRef } from "@/lib/training-course-utils";
import { lessonHref, quizHref } from "@/components/training/training-outline-nav-state";

function collectOutlineLinks(courseId: string, data: TrainingPlayerResponse): string[] {
  const links: string[] = [];
  for (const mod of data.outline) {
    for (const sec of mod.sections) {
      for (const les of sec.lessons) {
        links.push(lessonHref(courseId, les.id));
      }
      const sq = quizForRef(data, "section", sec.id);
      if (sq) links.push(quizHref(courseId, sq.id));
    }
    const mq = quizForRef(data, "module", mod.id);
    if (mq?.gated) links.push(quizHref(courseId, mq.id));
  }
  return links;
}

describe("training outline links", () => {
  it("assigns a unique href per lesson and quiz ref", () => {
    const courseId = "course-1";
    const data = {
      outline: [
        {
          id: "m1",
          title: "M1",
          sections: [
            {
              id: "s1",
              title: "S1",
              lessons: [
                { id: "l1", title: "L1" },
                { id: "l2", title: "L2" },
                { id: "l3", title: "L3" },
                { id: "l4", title: "L4" },
                { id: "l5", title: "L5" },
                { id: "l6", title: "L6" },
                { id: "l7", title: "L7" },
              ],
            },
          ],
        },
      ],
      quizzes: [
        { id: "q-sec", scope: "section", refId: "s1", title: "Section quiz" },
        { id: "q-mod", scope: "module", refId: "m1", gated: true, title: "Module quiz" },
      ],
      stats: { moduleCount: 1, lessonCount: 7, estMinutes: 10, quizCount: 2 },
    } as unknown as TrainingPlayerResponse;

    const links = collectOutlineLinks(courseId, data);
    expect(links).toHaveLength(9);
    const lessonLinks = links.filter((h) => h.includes("/lessons/"));
    expect(lessonLinks).toHaveLength(7);
    expect(new Set(lessonLinks).size).toBe(7);
    expect(links.filter((h) => h.includes("/quizzes/")).length).toBe(2);
    expect(new Set(links).size).toBe(links.length);
  });
});
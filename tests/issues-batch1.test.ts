import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject, validateProject } from "../src/engine/schema";
import { usages } from "../src/studio/discovery";
import { issuePosition } from "../src/studio/issuePosition";
import type { AuthorProject } from "../src/studio/model";

test("#113 usages indexes opening.images and records ending.image once under ending", () => {
  const project = assertProject(blankProject("modern")) as AuthorProject;
  project.media = {
    ...project.media,
    opening: {
      audio: "/assets/op.mp3",
      duration: 10,
      images: ["/assets/op-1.png", "/assets/op-2.png"],
    },
    ending: {
      audio: "/assets/ed.mp3",
      image: "/assets/ed-bg.png",
      duration: 10,
    },
  };
  const all = usages(project);
  const edImages = all.filter((u) => u.target === "/assets/ed-bg.png");
  assert.equal(edImages.length, 1);
  assert.equal(edImages[0].position.section, "presentations");
  assert.equal(edImages[0].position.mode, "ending");

  const op1 = all.filter((u) => u.target === "/assets/op-1.png");
  const op2 = all.filter((u) => u.target === "/assets/op-2.png");
  assert.equal(op1.length, 1);
  assert.equal(op1[0].position.section, "presentations");
  assert.equal(op1[0].position.mode, "opening");
  assert.equal(op2.length, 1);
  assert.equal(op2[0].position.section, "presentations");
  assert.equal(op2[0].position.mode, "opening");
});

test("#114 validateProject rejects unsafe media.opening.credits.studioUrl and maps issuePosition", () => {
  const project = assertProject(blankProject("modern"));
  project.media = {
    ...project.media,
    opening: {
      audio: "assets/op.mp3",
      duration: 10,
      credits: {
        studio: "Test Studio",
        studioUrl: "javascript:alert(1)",
      },
    },
  };
  const issues = validateProject(project);
  const hit = issues.find((i) => i.path === "media.opening.credits.studioUrl");
  assert.ok(hit, "expected validation issue for unsafe opening studioUrl");

  const pos = issuePosition(project as AuthorProject, hit.path.split("."));
  assert.equal(pos?.section, "presentations");
  assert.equal(pos?.mode, "opening");
  assert.equal(pos?.field, "工作室链接");

  project.media.opening!.credits!.studioUrl = "https://example.com";
  assert.equal(
    validateProject(project).some(
      (i) => i.path === "media.opening.credits.studioUrl",
    ),
    false,
  );
});

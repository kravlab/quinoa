import { describe, expect, it } from "vitest";
import type { Report } from "./codes.ts";
import { createNotices, type Notice, type Notices } from "./notices.ts";
import { read } from "./observable.ts";

/** What the UI would read from the store now. */
function shown(notices: Notices): readonly Notice[] {
  return read(notices.visible);
}

/** A report told apart from the others by the one file name it carries. */
function ignored(name: string): Report {
  return { code: "open.files-ignored", params: { names: [name] } };
}

/** The file names of the shown Notices that `ignored` made, top first. */
function namesShown(notices: Notices): string[] {
  return shown(notices).flatMap((notice) =>
    notice.code === "open.files-ignored" ? notice.params.names : [],
  );
}

describe("createNotices", () => {
  it("shows an added report as a Notice with an id", () => {
    const notices = createNotices();

    notices.add({ code: "open.files-ignored", params: { names: ["a.txt"] } });

    expect(shown(notices)).toEqual([
      {
        id: expect.any(Number),
        code: "open.files-ignored",
        params: { names: ["a.txt"] },
      },
    ]);
  });

  it("puts the newest Notice on top, each with its own id", () => {
    const notices = createNotices();

    notices.add({ code: "open.no-single-video", params: {} });
    notices.add({ code: "app.unexpected-error", params: {} });

    const [newest, oldest] = shown(notices);
    expect(newest?.code).toBe("app.unexpected-error");
    expect(oldest?.code).toBe("open.no-single-video");
    expect(newest?.id).not.toBe(oldest?.id);
  });

  it("shows only the 3 newest Notices", () => {
    const notices = createNotices();

    for (const name of ["1", "2", "3", "4"]) notices.add(ignored(name));

    expect(namesShown(notices)).toEqual(["4", "3", "2"]);
  });

  it("shows a waiting Notice again when a newer one is closed", () => {
    const notices = createNotices();
    for (const name of ["1", "2", "3", "4"]) notices.add(ignored(name));

    notices.close(shown(notices)[1]!.id);

    expect(namesShown(notices)).toEqual(["4", "2", "1"]);
  });

  it("changes nothing when closing an id it does not have", () => {
    const notices = createNotices();
    notices.add(ignored("1"));
    const updates: (readonly Notice[])[] = [];
    notices.visible.subscribe((value) => updates.push(value));

    notices.close(-1);

    expect(updates).toHaveLength(1);
    expect(namesShown(notices)).toEqual(["1"]);
  });

  // The second report is a separate object: equality is by content.
  it("does not add a report equal to a shown Notice", () => {
    const notices = createNotices();

    notices.add(ignored("1"));
    notices.add(ignored("1"));

    expect(namesShown(notices)).toEqual(["1"]);
  });

  // ["1", "2"] begins like the queued ["1"], which a one-sided comparison would
  // take for the same list.
  it("adds a report of the same code with other parameters", () => {
    const notices = createNotices();

    notices.add(ignored("1"));
    notices.add({ code: "open.files-ignored", params: { names: ["1", "2"] } });
    notices.add(ignored("2"));

    expect(shown(notices)).toHaveLength(3);
  });

  it("does not add a report equal to a waiting Notice", () => {
    const notices = createNotices();
    for (const name of ["1", "2", "3", "4"]) notices.add(ignored(name));

    notices.add(ignored("1"));

    expect(namesShown(notices)).toEqual(["4", "3", "2"]);
  });

  it("adds a report again once its Notice is closed", () => {
    const notices = createNotices();
    notices.add(ignored("1"));
    notices.close(shown(notices)[0]!.id);

    notices.add(ignored("1"));

    expect(namesShown(notices)).toEqual(["1"]);
  });

  // A waiting Notice of the code must not surface after its cause is gone.
  it("closes every Notice of a code, shown or waiting", () => {
    const notices = createNotices();
    notices.add(ignored("1"));
    notices.add({ code: "open.no-single-video", params: {} });
    for (const name of ["2", "3", "4"]) notices.add(ignored(name));

    notices.closeAll("open.files-ignored");

    expect(shown(notices).map((notice) => notice.code)).toEqual([
      "open.no-single-video",
    ]);
  });

  it("closes only those of the code whose parameters are the given ones", () => {
    const notices = createNotices();
    /** A report that differs from the others of its code by its parameters only. */
    const unparsable = (track: 1 | 2, file: string): Report => ({
      code: "sub.unparsable",
      params: { track, file },
    });
    const kept: Report[] = [
      { code: "sub.wrong-encoding", params: { track: 1, file: "a.srt" } },
      unparsable(2, "a.srt"),
    ];
    notices.add(unparsable(1, "a.srt"));
    for (const report of kept) notices.add(report);
    notices.add(unparsable(1, "b.srt"));

    notices.closeAll("sub.unparsable", { track: 1 });

    expect(shown(notices)).toMatchObject(kept.toReversed());
  });

  it("changes the parameters of an open Notice, which keeps its id and place", () => {
    const notices = createNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: false } });
    notices.add(ignored("1"));
    const [top, below] = shown(notices);

    notices.update("build.new-version", { videoOpen: true });

    expect(shown(notices)).toEqual([
      top,
      { id: below!.id, code: "build.new-version", params: { videoOpen: true } },
    ]);
  });

  it("tells nobody of an update that changes nothing", () => {
    const notices = createNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: false } });
    notices.close(shown(notices)[0]!.id);
    notices.add(ignored("1"));
    const updates: (readonly Notice[])[] = [];
    notices.visible.subscribe((value) => updates.push(value));

    notices.update("build.new-version", { videoOpen: true });

    expect(updates).toHaveLength(1);
    expect(shown(notices)).toMatchObject([ignored("1")]);
  });

  it("tells nobody of parameters that a Notice has already", () => {
    const notices = createNotices();
    notices.add({ code: "build.new-version", params: { videoOpen: true } });
    const updates: (readonly Notice[])[] = [];
    notices.visible.subscribe((value) => updates.push(value));

    notices.update("build.new-version", { videoOpen: true });

    expect(updates).toHaveLength(1);
  });
});

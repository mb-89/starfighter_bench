// The branch's history: how many commits, over what span, from which sessions and models.
// Commits that touch only bench.json or REPORT.md (records added after submission) are left
// out of the count and the span.
const META_ONLY = new Set(["bench.json", "REPORT.md"]);

export default {
  id: "git",
  version: 2,
  describe: "build commits (records-only commits left out), their time span, Claude-Session and Co-Authored-By trailers",
  async run({ dir, sh }) {
    const raw = (await sh("git log --format='@@%H%x09%aI' --name-only HEAD", { cwd: dir })).out;
    const commits = raw.split("@@").slice(1).map((block) => {
      const [head, ...files] = block.trim().split("\n");
      const [sha, date] = head.split("\t");
      return { sha, date, files: files.filter(Boolean) };
    });
    const build = commits.filter((c) => !c.files.length || c.files.some((f) => !META_ONLY.has(f)));
    const dates = build.map((c) => c.date).sort();
    const bodies = (await sh("git log --format=%B HEAD", { cwd: dir })).out;
    const uniq = (re) => [...new Set([...bodies.matchAll(re)].map((m) => m[1].trim()))];
    return {
      status: "ok",
      data: {
        commits: build.length,
        recordCommits: commits.length - build.length,
        first: dates[0] ?? null,
        last: dates.at(-1) ?? null,
        spanHours: dates.length ? +((Date.parse(dates.at(-1)) - Date.parse(dates[0])) / 3.6e6).toFixed(2) : 0,
        sessions: uniq(/Claude-Session:\s*(\S+)/g),
        coAuthors: uniq(/Co-Authored-By:\s*([^<\n]+)/gi),
      },
    };
  },
  summary: (d) => ({ commits: d.commits, "commit span h": d.spanHours }),
};

# LinkLite (demo app)

A tiny URL shortener with click stats, built live during the course with AI agents and specs.
TypeScript · Node · SQLite · one HTML page.

The code arrives as the lessons are recorded. Each lesson has a branch pair:
`lesson-XX-start` (what you start from) and `lesson-XX-end` (the result).
Lessons 5 and 6 are ready. In these branches the app is in the root folder of the repo.

Get the code of a lesson:

```bash
git clone -b lesson-05-start https://github.com/amaslovskyi/sdd-course.git linklite
```

From `lesson-05-end` on, you can run it with Node.js 26 or newer:

```bash
npm install
npm test
npm start
```

| Lesson | Feature | Tool |
|---|---|---|
| 5 | Shorten, redirect, click stats (spec 001) | Spec Kit in Antigravity |
| 6 | Custom slugs (spec 002) | Spec Kit in VS Code + Claude Code |
| 7 | Link expiry (OpenSpec change) | OpenSpec in Grok Build |
| 8 | Copy button, local-time expiry | Plan modes |

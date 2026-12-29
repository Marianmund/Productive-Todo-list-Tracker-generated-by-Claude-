# Planner
Upload all files to a GitHub repository, enable Settings > Pages (deploy from branch), open the URL in Safari on the iPad, then Share > Add to Home Screen.

Data stays on the device. Export a backup regularly (Focus tab).

Architecture: vanilla HTML/CSS/JS PWA. Data model: tasks, sessions, intentions, timer, settings.

Web limitations: no widgets, Live Activities, haptics or Liquid Glass; the timer keeps correct time in the background but cannot alert you while the app is closed.

Roadmap: habits; insights and reviews; goals, milestones, subtasks, recurrence, tags, calendar and timeline views; notifications and polish.

## Run locally
`python3 -m http.server 8000`, then open http://localhost:8000. No install, build step, dependencies or environment variables.

## Effort and starting
The daily effort slider changes recommendations only; tasks and deadlines stay untouched. "Start 5 min" continues automatically up to the suggested session length.

## Planner
`planner.js` adds daily and weekly planning, the sidebar and settings. New data keys: pref, plans, obj, slim.

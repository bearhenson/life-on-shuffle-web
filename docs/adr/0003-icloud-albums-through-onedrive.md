# 0003. iCloud albums reach the web through OneDrive

Date: 2026-12-30 · Status: Accepted, built in the Mac app (its record 0004)

## Context
Many of Scott's photos are only in iCloud Photos, and Apple gives web pages no way to read it. PhotoKit works only in apps.

## Decision
The Mac app will copy the iCloud albums Scott ticks into a OneDrive folder (his choice). The web version plays that folder like any other.

## Consequences
- The Mac app makes a folder for each album in `Apps/Life on Shuffle/Albums` in OneDrive. The web version lists those folders at the top of **Your albums**, ready to tick.
- Copies of those photos will be stored in OneDrive as well as iCloud, and use its space.
- The Mac app needs permission to write to its own OneDrive folder (`Files.ReadWrite.AppFolder`), where before it only read. That change, and its own decision record, belong in `bearhenson/life-on-shuffle`. The web version still only reads.
